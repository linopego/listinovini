"use server";

import bcrypt from "bcryptjs";
import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { ActionError, retroContext, run, type ActionResult } from "@/lib/action";
import { db } from "@/lib/db";
import { isValidHHmm } from "@/lib/listino";
import { MAX_CENTS } from "@/lib/prezzi";
import type { RetroVenue } from "@/lib/retro";
import { venueTag } from "@/lib/venue-data";

/*
 * Impostazioni (punto 7.7): solo ADMIN, controllato dentro ogni azione.
 */

const admin = () => retroContext("ADMIN");
const invalidate = (venue: RetroVenue) => updateTag(venueTag(venue.slug));
const hhmm = z.string().trim().refine(isValidHHmm, "Orario non valido: usa il formato 23:30.");
const cents = z.number().int().min(0).max(MAX_CENTS);

// ───────────────────────── Listino ─────────────────────────

const listinoSchema = z
  .object({
    listMode: z.enum(["AUTO", "DINNER", "LATE"]),
    lateStartsAt: hhmm,
    lateEndsAt: hhmm,
    lateThresholdCents: cents,
    lateMarkupLowCents: cents,
    lateMarkupHighCents: cents,
  })
  .refine((v) => v.lateStartsAt !== v.lateEndsAt, "Inizio e fine del dopocena devono essere diversi.");

export async function saveListinoSettings(input: z.input<typeof listinoSchema>): Promise<ActionResult> {
  return run("impostazioni", async () => {
    const { venue } = await admin();
    await db.venue.update({ where: { id: venue.id }, data: listinoSchema.parse(input) });
    invalidate(venue);
    return {};
  });
}

// ───────────────────────── Locale ─────────────────────────

/** "https://www.esempio.it/" → "www.esempio.it": in carta il sito si mostra senza protocollo. */
function cleanWebsite(value: string): string {
  return value.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
}

const venueSchema = z.object({
  name: z.string().trim().min(1, "Scrivi il nome del locale.").max(80, "Nome troppo lungo: al massimo 80 caratteri."),
  address: z.string().trim().max(160, "Indirizzo troppo lungo: al massimo 160 caratteri."),
  website: z
    .string()
    .transform(cleanWebsite)
    .refine((v) => v === "" || /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(v), "Sito non valido: scrivilo come www.lacasadeigelsi.it.")
    .refine((v) => v.length <= 120, "Sito troppo lungo."),
});

/** Nome, indirizzo e sito: compaiono in fondo alla carta e nel titolo della pagina. */
export async function saveVenueInfo(input: z.input<typeof venueSchema>): Promise<ActionResult<{ website: string }>> {
  return run("impostazioni", async () => {
    const { venue } = await admin();
    const data = venueSchema.parse(input);
    await db.venue.update({
      where: { id: venue.id },
      data: { name: data.name, address: data.address || null, website: data.website || null },
    });
    invalidate(venue);
    refresh(); // il nome compare anche in fondo alle pagine del retro
    return { website: data.website };
  });
}

// ───────────────────────── Magazzino e nota ─────────────────────────

const stockSchema = z.object({
  lowStockAt: z.number().int().min(0, "Soglia non valida.").max(999, "Soglia non valida."),
  hideWhenOut: z.boolean(),
});

export async function saveStockSettings(input: z.input<typeof stockSchema>): Promise<ActionResult> {
  return run("impostazioni", async () => {
    const { venue } = await admin();
    await db.venue.update({ where: { id: venue.id }, data: stockSchema.parse(input) });
    invalidate(venue);
    return {};
  });
}

export async function saveFooterNote(note: string): Promise<ActionResult> {
  return run("impostazioni", async () => {
    const { venue } = await admin();
    const text = z.string().trim().max(400, "Al massimo 400 caratteri.").parse(note);
    await db.venue.update({ where: { id: venue.id }, data: { footerNote: text || null } });
    invalidate(venue);
    return {};
  });
}

// ───────────────────────── Utenti ─────────────────────────

const password = z.string().min(10, "La password deve avere almeno 10 caratteri.").max(200);
const role = z.enum(["ADMIN", "STAFF"]);
const userId = z.string().trim().min(1).max(64);
/** Chiave del lock che mette in fila le modifiche agli utenti (deve restare almeno un admin attivo). */
const USERS_LOCK = 74610002;

/** Utenti del locale: quelli assegnati e quelli senza locale (il primo amministratore). */
const ofVenue = (venue: RetroVenue) => ({ OR: [{ venueId: venue.id }, { venueId: null }] });

const newUserSchema = z.object({
  name: z.string().trim().min(1, "Scrivi il nome.").max(80),
  email: z.string().trim().toLowerCase().email("Email non valida.").max(200),
  password,
  role,
});

export async function createUser(input: z.input<typeof newUserSchema>): Promise<ActionResult<{ id: string }>> {
  return run("utenti", async () => {
    const { venue } = await admin();
    const data = newUserSchema.parse(input);
    if (await db.user.findUnique({ where: { email: data.email }, select: { id: true } })) {
      throw new ActionError("Esiste già un utente con questa email.");
    }
    const user = await db.user.create({
      data: { name: data.name, email: data.email, role: data.role, venueId: venue.id, passwordHash: await bcrypt.hash(data.password, 12) },
      select: { id: true },
    });
    refresh();
    return { id: user.id };
  });
}

/**
 * Cambia ruolo o stato di un utente controllando, nella stessa transazione,
 * che resti almeno un amministratore attivo.
 */
async function changeUser(venue: RetroVenue, targetId: string, data: { role?: "ADMIN" | "STAFF"; active?: boolean }) {
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${USERS_LOCK})`;
    const target = await tx.user.findFirst({ where: { id: targetId, ...ofVenue(venue) }, select: { id: true } });
    if (!target) throw new ActionError("Utente non trovato.");
    await tx.user.update({ where: { id: target.id }, data });
    const admins = await tx.user.count({ where: { role: "ADMIN", active: true, ...ofVenue(venue) } });
    if (admins === 0) throw new ActionError("Deve restare almeno un amministratore attivo.");
  });
}

export async function setUserRole(targetId: string, newRole: string): Promise<ActionResult> {
  return run("utenti", async () => {
    const { venue } = await admin();
    await changeUser(venue, userId.parse(targetId), { role: role.parse(newRole) });
    refresh();
    return {};
  });
}

export async function setUserActive(targetId: string, active: boolean): Promise<ActionResult> {
  return run("utenti", async () => {
    const { user, venue } = await admin();
    const id = userId.parse(targetId);
    const on = z.boolean().parse(active);
    if (!on && id === user.id) throw new ActionError("Non puoi disattivare il tuo account.");
    await changeUser(venue, id, { active: on });
    refresh();
    return {};
  });
}

export async function setUserPassword(targetId: string, newPassword: string): Promise<ActionResult> {
  return run("utenti", async () => {
    const { venue } = await admin();
    const target = await db.user.findFirst({ where: { id: userId.parse(targetId), ...ofVenue(venue) }, select: { id: true } });
    if (!target) throw new ActionError("Utente non trovato.");
    await db.user.update({ where: { id: target.id }, data: { passwordHash: await bcrypt.hash(password.parse(newPassword), 12) } });
    return {};
  });
}
