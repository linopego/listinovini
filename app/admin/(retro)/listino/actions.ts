"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { ActionError, retroContext, run, type ActionResult } from "@/lib/action";
import { db } from "@/lib/db";
import { displayName } from "@/lib/listino";
import { BULK_MIN_CENTS, bulkPrice, MAX_CENTS, slugify } from "@/lib/prezzi";
import type { RetroVenue } from "@/lib/retro";
import { venueTag } from "@/lib/venue-data";

/*
 * Azioni del Listino (punto 7.4): solo ADMIN, controllato dentro ogni azione.
 * Ogni modifica invalida la cache della vetrina: il nuovo prezzo è in carta alla richiesta successiva.
 */

const id = z.string().trim().min(1).max(64);
const cents = z.number().int().min(0).max(MAX_CENTS);
const direction = z.enum(["up", "down"]);

const admin = () => retroContext("ADMIN");
const invalidate = (venue: RetroVenue) => updateTag(venueTag(venue.slug));

async function wineOf(venue: RetroVenue, wineId: string) {
  const wine = await db.wine.findFirst({ where: { id: id.parse(wineId), venueId: venue.id }, select: { id: true, sectionId: true } });
  if (!wine) throw new ActionError("Vino non trovato.");
  return wine;
}

async function sectionOf(venue: RetroVenue, sectionId: string) {
  const section = await db.section.findFirst({ where: { id: id.parse(sectionId), venueId: venue.id }, select: { id: true } });
  if (!section) throw new ActionError("Sezione non trovata.");
  return section;
}

/** Sposta un elemento di un posto e rinumera l'elenco 10, 20, 30… (solo le righe cambiate). */
function reorderUpdates(items: { id: string; sortOrder: number }[], itemId: string, dir: "up" | "down") {
  const list = [...items];
  const i = list.findIndex((x) => x.id === itemId);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return [];
  [list[i], list[j]] = [list[j], list[i]];
  return list.map((x, k) => ({ id: x.id, sortOrder: (k + 1) * 10, changed: x.sortOrder !== (k + 1) * 10 })).filter((x) => x.changed);
}

// ───────────────────────── Riga del listino ─────────────────────────

export async function setWinePrice(wineId: string, priceCents: number): Promise<ActionResult<{ priceCents: number }>> {
  return run("listino", async () => {
    const { venue } = await admin();
    const wine = await wineOf(venue, wineId);
    const price = cents.min(100, "Il prezzo deve essere almeno € 1.").parse(priceCents);
    await db.wine.update({ where: { id: wine.id }, data: { priceCents: price } });
    invalidate(venue);
    return { priceCents: price };
  });
}

export async function setWineFlag(
  wineId: string,
  flag: "isActive" | "featured",
  value: boolean,
): Promise<ActionResult<{ value: boolean }>> {
  return run("listino", async () => {
    const { venue } = await admin();
    const wine = await wineOf(venue, wineId);
    const field = z.enum(["isActive", "featured"]).parse(flag);
    const on = z.boolean().parse(value);
    await db.wine.update({ where: { id: wine.id }, data: { [field]: on } });
    invalidate(venue);
    return { value: on };
  });
}

export async function moveWine(wineId: string, dir: "up" | "down"): Promise<ActionResult> {
  return run("listino", async () => {
    const { venue } = await admin();
    const wine = await wineOf(venue, wineId);
    const siblings = await db.wine.findMany({
      where: { venueId: venue.id, sectionId: wine.sectionId },
      select: { id: true, sortOrder: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    const updates = reorderUpdates(siblings, wine.id, direction.parse(dir));
    await db.$transaction(updates.map((u) => db.wine.update({ where: { id: u.id }, data: { sortOrder: u.sortOrder } })));
    invalidate(venue);
    return {};
  });
}

// ───────────────────────── Prezzi in blocco ─────────────────────────

const bulkSchema = z.object({
  scope: z.union([
    z.object({ kind: z.literal("section"), sectionId: id }),
    z.object({ kind: z.literal("selection"), wineIds: z.array(id).min(1).max(500) }),
  ]),
  change: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("amount"), delta: z.number().int().min(-100_000).max(100_000) }),
    z.object({ kind: z.literal("percent"), delta: z.number().min(-90).max(300) }),
  ]),
});

export type BulkInput = z.infer<typeof bulkSchema>;

/**
 * ± importo o ± percentuale, arrotondato ai 5 €, su una sezione o sui vini scelti.
 * Il calcolo si rifà qui sui prezzi del database (l'anteprima del browser è solo indicativa).
 * Anche il prezzo dopocena forzato, se c'è, segue la stessa modifica.
 */
export async function applyBulkPrice(input: BulkInput): Promise<ActionResult<{ changed: number }>> {
  return run("listino", async () => {
    const { venue } = await admin();
    const { scope, change } = bulkSchema.parse(input);
    const where: Prisma.WineWhereInput =
      scope.kind === "section" ? { venueId: venue.id, sectionId: scope.sectionId } : { venueId: venue.id, id: { in: scope.wineIds } };
    const wines = await db.wine.findMany({
      where,
      select: { id: true, name: true, vintage: true, sizeMl: true, priceCents: true, latePriceCents: true },
    });
    if (scope.kind === "selection" && wines.length !== new Set(scope.wineIds).size) throw new ActionError("Alcuni vini non sono stati trovati.");

    const updates: { id: string; priceCents: number; latePriceCents: number | null }[] = [];
    for (const w of wines) {
      const price = bulkPrice(w.priceCents, change);
      const late = w.latePriceCents == null ? null : bulkPrice(w.latePriceCents, change);
      if (price < BULK_MIN_CENTS || (late != null && late < BULK_MIN_CENTS)) {
        throw new ActionError(`Con questa modifica «${displayName(w)}» scenderebbe sotto € 5.`);
      }
      if (price !== w.priceCents || late !== w.latePriceCents) updates.push({ id: w.id, priceCents: price, latePriceCents: late });
    }
    await db.$transaction(
      updates.map((u) => db.wine.update({ where: { id: u.id }, data: { priceCents: u.priceCents, latePriceCents: u.latePriceCents } })),
    );
    if (updates.length > 0) invalidate(venue);
    return { changed: updates.length };
  });
}

// ───────────────────────── Scheda del vino ─────────────────────────

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v ? v : null));

const wineSchema = z.object({
  sectionId: id,
  producer: z.string().trim().min(1, "Scrivi il produttore.").max(120),
  name: z.string().trim().min(1, "Scrivi il nome del vino.").max(200),
  origin: z.string().trim().min(1, "Scrivi il luogo come compare in carta.").max(120),
  region: z.string().trim().min(1, "Scrivi la regione (serve per i filtri).").max(80),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Paese: due lettere, per esempio IT o FR."),
  vintage: z.number().int().min(1900, "Annata non valida.").max(2100, "Annata non valida.").nullable(),
  sizeMl: z.number().int().min(100, "Formato non valido.").max(30_000, "Formato non valido."),
  grapes: z.array(z.string().trim().min(1).max(60)).max(12, "Al massimo 12 vitigni."),
  description: optionalText(1000),
  priceCents: cents.min(100, "Scrivi il prezzo cena."),
  latePriceCents: cents.nullable(),
  natalePriceCents: cents.nullable(),
  costCents: cents.nullable(),
  lowStockAt: z.number().int().min(0).max(999).nullable(),
  isActive: z.boolean(),
  featured: z.boolean(),
});

export type WineInput = z.input<typeof wineSchema>;

/** Crea (senza wineId) o aggiorna un vino. Giacenza e movimenti non si toccano da qui. */
export async function saveWine(wineId: string | null, input: WineInput): Promise<ActionResult<{ id: string }>> {
  return run("listino", async () => {
    const { venue } = await admin();
    const data = wineSchema.parse(input);
    await sectionOf(venue, data.sectionId);

    if (wineId) {
      const current = await db.wine.findFirst({ where: { id: id.parse(wineId), venueId: venue.id }, select: { id: true, sectionId: true } });
      if (!current) throw new ActionError("Vino non trovato.");
      const moved = current.sectionId !== data.sectionId;
      const sortOrder = moved ? await nextWineOrder(venue, data.sectionId) : undefined;
      await db.wine.update({ where: { id: current.id }, data: { ...data, ...(sortOrder != null && { sortOrder }) } });
      invalidate(venue);
      return { id: current.id };
    }

    const created = await db.wine.create({
      data: { ...data, venueId: venue.id, sortOrder: await nextWineOrder(venue, data.sectionId) },
      select: { id: true },
    });
    invalidate(venue);
    return { id: created.id };
  });
}

async function nextWineOrder(venue: RetroVenue, sectionId: string) {
  const last = await db.wine.aggregate({ where: { venueId: venue.id, sectionId }, _max: { sortOrder: true } });
  return (last._max.sortOrder ?? 0) + 10;
}

/** Eliminazione definitiva: solo per i vini senza movimenti di magazzino (gli altri si archiviano). */
export async function deleteWine(wineId: string): Promise<ActionResult> {
  return run("listino", async () => {
    const { venue } = await admin();
    const wine = await wineOf(venue, wineId);
    const movements = await db.stockMovement.count({ where: { wineId: wine.id } });
    if (movements > 0) {
      throw new ActionError("Questo vino ha movimenti di magazzino: si può solo archiviare, così lo storico resta.");
    }
    await db.wine.delete({ where: { id: wine.id } });
    invalidate(venue);
    return {};
  });
}

// ───────────────────────── Sezioni ─────────────────────────

const sectionSchema = z.object({
  title: z.string().trim().min(1, "Scrivi il nome della sezione (es. Rossi).").max(60),
  subtitle: optionalText(80),
});

export async function createSection(input: { title: string; subtitle: string | null }): Promise<ActionResult<{ id: string }>> {
  return run("sezioni", async () => {
    const { venue } = await admin();
    const data = sectionSchema.parse(input);
    const base = slugify([data.title, data.subtitle].filter(Boolean).join(" ")) || "sezione";
    const taken = new Set((await db.section.findMany({ where: { venueId: venue.id }, select: { key: true } })).map((s) => s.key));
    let key = base;
    for (let n = 2; taken.has(key); n++) key = `${base}-${n}`;
    const last = await db.section.aggregate({ where: { venueId: venue.id }, _max: { sortOrder: true } });
    const section = await db.section.create({
      data: { ...data, key, venueId: venue.id, sortOrder: (last._max.sortOrder ?? 0) + 10 },
      select: { id: true },
    });
    invalidate(venue);
    return { id: section.id };
  });
}

/** Rinomina: titolo (la scheda in vetrina) e sottotitolo. La chiave resta la stessa. */
export async function updateSection(sectionId: string, input: { title: string; subtitle: string | null }): Promise<ActionResult> {
  return run("sezioni", async () => {
    const { venue } = await admin();
    const section = await sectionOf(venue, sectionId);
    await db.section.update({ where: { id: section.id }, data: sectionSchema.parse(input) });
    invalidate(venue);
    return {};
  });
}

export async function moveSection(sectionId: string, dir: "up" | "down"): Promise<ActionResult> {
  return run("sezioni", async () => {
    const { venue } = await admin();
    const section = await sectionOf(venue, sectionId);
    const all = await db.section.findMany({
      where: { venueId: venue.id },
      select: { id: true, sortOrder: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    const updates = reorderUpdates(all, section.id, direction.parse(dir));
    await db.$transaction(updates.map((u) => db.section.update({ where: { id: u.id }, data: { sortOrder: u.sortOrder } })));
    invalidate(venue);
    return {};
  });
}

export async function deleteSection(sectionId: string): Promise<ActionResult> {
  return run("sezioni", async () => {
    const { venue } = await admin();
    const section = await sectionOf(venue, sectionId);
    const wines = await db.wine.count({ where: { sectionId: section.id } });
    if (wines > 0) throw new ActionError("La sezione contiene dei vini: spostali prima in un'altra sezione.");
    await db.section.delete({ where: { id: section.id } });
    invalidate(venue);
    return {};
  });
}
