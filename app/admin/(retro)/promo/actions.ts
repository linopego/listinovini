"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { ActionError, retroContext, run, type ActionResult } from "@/lib/action";
import { db } from "@/lib/db";
import { MAX_CENTS } from "@/lib/prezzi";
import { fromLocalInput } from "@/lib/ora-locale";
import { FIXED_MIN_CENTS, PERCENT_MAX, PERCENT_MIN, TITLE_MAX } from "@/lib/promo";
import type { RetroVenue } from "@/lib/retro";
import { venueTag } from "@/lib/venue-data";

/*
 * Azioni delle Promo (punto 7.5): solo ADMIN, controllato dentro ogni azione.
 * Ogni modifica invalida la cache della vetrina. L'inizio e la fine non richiedono
 * nient'altro: la vetrina calcola a ogni richiesta quali promo sono in corso e si
 * ricarica da sola all'istante del prossimo inizio o fine.
 */

const id = z.string().trim().min(1).max(64);
const localDateTime = z.string().trim().max(25).nullable();

const promoSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Scrivi il titolo: compare come etichetta in carta (es. Vino della settimana).")
      .max(TITLE_MAX, `Titolo troppo lungo: al massimo ${TITLE_MAX} caratteri.`),
    type: z.enum(["FIXED_PRICE", "PERCENT_OFF"]),
    value: z.number().int(),
    scope: z.enum(["BOTH", "DINNER", "LATE"]),
    startsAt: localDateTime,
    endsAt: localDateTime,
    isActive: z.boolean(),
    wineIds: z.array(id).min(1, "Scegli almeno un vino.").max(200, "Al massimo 200 vini per promo."),
  })
  .superRefine((d, ctx) => {
    if (d.type === "FIXED_PRICE" && (d.value < FIXED_MIN_CENTS || d.value > MAX_CENTS)) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Scrivi il prezzo promo, almeno € 1." });
    }
    if (d.type === "PERCENT_OFF" && (d.value < PERCENT_MIN || d.value > PERCENT_MAX)) {
      ctx.addIssue({ code: "custom", path: ["value"], message: `Lo sconto va da ${PERCENT_MIN}% a ${PERCENT_MAX}%.` });
    }
  });

export type PromoInput = z.input<typeof promoSchema>;

const admin = () => retroContext("ADMIN");
const invalidate = (venue: RetroVenue) => updateTag(venueTag(venue.slug));

async function promoOf(venue: RetroVenue, promoId: string) {
  const promo = await db.promo.findFirst({
    where: { id: id.parse(promoId), venueId: venue.id },
    select: { id: true, endsAt: true },
  });
  if (!promo) throw new ActionError("Promo non trovata.");
  return promo;
}

function parseDate(value: string | null, venue: RetroVenue, label: string): Date | null {
  if (value === null || value === "") return null;
  const date = fromLocalInput(value, venue.timezone);
  if (!date) throw new ActionError(`${label} non valida.`);
  return date;
}

/** Crea (promoId null) o modifica una promo. */
export async function savePromo(promoId: string | null, input: PromoInput): Promise<ActionResult<{ id: string }>> {
  return run("promo", async () => {
    const { venue } = await admin();
    const now = new Date();
    const data = promoSchema.parse(input);
    const existing = promoId === null ? null : await promoOf(venue, promoId);

    const startsAt = parseDate(data.startsAt, venue, "Data di inizio");
    const endsAt = parseDate(data.endsAt, venue, "Data di fine");
    if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime()) {
      throw new ActionError("La fine deve venire dopo l'inizio.");
    }
    // Una fine già passata è ammessa solo se era già così (si sta ritoccando una promo scaduta).
    const endChanged = existing === null || existing.endsAt?.getTime() !== endsAt?.getTime();
    if (endsAt && endsAt.getTime() <= now.getTime() && endChanged) {
      throw new ActionError("La fine è già passata: la promo non comparirebbe mai in carta.");
    }

    const wineIds = [...new Set(data.wineIds)];
    const found = await db.wine.count({ where: { id: { in: wineIds }, venueId: venue.id } });
    if (found !== wineIds.length) throw new ActionError("Uno dei vini scelti non esiste più: ricarica la pagina.");

    const fields = {
      title: data.title,
      type: data.type,
      value: data.value,
      scope: data.scope,
      startsAt,
      endsAt,
      isActive: data.isActive,
    };
    const wines = wineIds.map((wineId) => ({ id: wineId }));
    const saved = existing
      ? await db.promo.update({ where: { id: existing.id }, data: { ...fields, wines: { set: wines } }, select: { id: true } })
      : await db.promo.create({ data: { ...fields, venueId: venue.id, wines: { connect: wines } }, select: { id: true } });
    invalidate(venue);
    return { id: saved.id };
  });
}

/** Interruttore attiva / disattivata dall'elenco o dalla scheda. */
export async function setPromoActive(promoId: string, value: boolean): Promise<ActionResult<{ value: boolean }>> {
  return run("promo", async () => {
    const { venue } = await admin();
    const promo = await promoOf(venue, promoId);
    const on = z.boolean().parse(value);
    if (on && promo.endsAt && promo.endsAt.getTime() <= Date.now()) {
      throw new ActionError("È scaduta: per riattivarla sposta la data di fine nella scheda.");
    }
    await db.promo.update({ where: { id: promo.id }, data: { isActive: on } });
    invalidate(venue);
    return { value: on };
  });
}

/** Eliminazione definitiva: le vendite fatte durante la promo tengono comunque il prezzo pagato. */
export async function deletePromo(promoId: string): Promise<ActionResult> {
  return run("promo", async () => {
    const { venue } = await admin();
    const promo = await promoOf(venue, promoId);
    await db.promo.delete({ where: { id: promo.id } });
    invalidate(venue);
    return {};
  });
}
