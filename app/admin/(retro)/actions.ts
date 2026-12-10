"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { resolveMode, resolvePrice, MODE_LABEL } from "@/lib/listino";
import { getRetroVenue, type RetroVenue } from "@/lib/retro";
import { authorize, ForbiddenError, type SessionUser } from "@/lib/session";
import { applyCount, MAX_QUANTITY, moveStock, reverseMovement, StockError, type CountResult } from "@/lib/stock";
import { venueTag } from "@/lib/venue-data";

/*
 * Azioni del magazzino. Ognuna controlla sessione e ruolo per prima cosa (authorize),
 * valida l'input con zod e verifica che il vino sia del locale dell'utente.
 * Rispondono sempre con { ok: true, … } oppure { ok: false, error } in italiano.
 */

export type ActionResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

/** Lo STAFF può annullare solo i propri movimenti, entro questo tempo. */
const STAFF_UNDO_MS = 15 * 60_000;

const id = z.string().trim().min(1).max(64);
const quantity = z.coerce.number().int().min(1).max(MAX_QUANTITY);
const note = z.string().trim().max(200).optional().nullable();

async function run<T extends object>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (err) {
    if (err instanceof ForbiddenError || err instanceof StockError) return { ok: false, error: err.message };
    if (err instanceof z.ZodError) return { ok: false, error: "Dati non validi." };
    console.error("[magazzino]", err);
    return { ok: false, error: "Operazione non riuscita. Riprova." };
  }
}

async function wineOfVenue(venue: RetroVenue, wineId: string) {
  const wine = await db.wine.findFirst({
    where: { id: wineId, venueId: venue.id },
    select: {
      id: true,
      trackStock: true,
      priceCents: true,
      latePriceCents: true,
      promos: {
        where: { isActive: true },
        select: { id: true, title: true, type: true, value: true, scope: true, startsAt: true, endsAt: true, isActive: true },
      },
    },
  });
  if (!wine) throw new StockError("Vino non trovato.");
  if (!wine.trackStock) throw new StockError("Questo vino non è ancora stato contato: fai prima la conta.");
  return wine;
}

async function context(...roles: SessionUser["role"][]) {
  const user = await authorize(...roles);
  const venue = await getRetroVenue(user);
  return { user, venue };
}

/** −1 vendita. Salva il prezzo in vigore in questo momento (modalità e promo comprese). */
export async function sellOne(wineId: string): Promise<ActionResult<{ movementId: string; stockAfter: number }>> {
  return run(async () => {
    const { user, venue } = await context("ADMIN", "STAFF");
    const wine = await wineOfVenue(venue, id.parse(wineId));
    const now = new Date();
    const { mode } = resolveMode(venue, now);
    const price = resolvePrice(wine, venue, wine.promos, mode, now);
    const result = await moveStock(db, {
      wineId: wine.id,
      delta: -1,
      reason: "SALE",
      unitPriceCents: price.finalPriceCents,
      userId: user.id,
    });
    updateTag(venueTag(venue.slug));
    return result;
  });
}

/** Carico da fornitore (+n). */
export async function restock(
  wineId: string,
  qty: number,
  noteText?: string | null,
): Promise<ActionResult<{ movementId: string; stockAfter: number }>> {
  return run(async () => {
    const { user, venue } = await context("ADMIN", "STAFF");
    const wine = await wineOfVenue(venue, id.parse(wineId));
    const result = await moveStock(db, {
      wineId: wine.id,
      delta: quantity.parse(qty),
      reason: "RESTOCK",
      note: note.parse(noteText),
      userId: user.id,
    });
    updateTag(venueTag(venue.slug));
    return result;
  });
}

/** Rottura, tappo, omaggio (−n). */
export async function recordLoss(
  wineId: string,
  qty: number,
  noteText?: string | null,
): Promise<ActionResult<{ movementId: string; stockAfter: number }>> {
  return run(async () => {
    const { user, venue } = await context("ADMIN", "STAFF");
    const wine = await wineOfVenue(venue, id.parse(wineId));
    const result = await moveStock(db, {
      wineId: wine.id,
      delta: -quantity.parse(qty),
      reason: "LOSS",
      note: note.parse(noteText),
      userId: user.id,
    });
    updateTag(venueTag(venue.slug));
    return result;
  });
}

/** "Annulla": movimento contrario. Lo STAFF solo sui propri, entro 15 minuti; l'ADMIN su tutti. */
export async function undoMovement(movementId: string): Promise<ActionResult<{ wineId: string; stockAfter: number; delta: number }>> {
  return run(async () => {
    const { user, venue } = await context("ADMIN", "STAFF");
    const movement = await db.stockMovement.findFirst({
      where: { id: id.parse(movementId), wine: { venueId: venue.id } },
      select: { id: true },
    });
    if (!movement) throw new StockError("Movimento non trovato.");
    const result = await reverseMovement(db, movement.id, user.id, (m) =>
      user.role === "ADMIN" || (m.userId === user.id && Date.now() - m.createdAt.getTime() < STAFF_UNDO_MS),
    );
    updateTag(venueTag(venue.slug));
    return { wineId: result.wineId, stockAfter: result.stockAfter, delta: result.delta };
  });
}

const countSchema = z
  .array(z.object({ wineId: id, counted: z.coerce.number().int().min(0).max(MAX_QUANTITY) }))
  .min(1)
  .max(1000)
  .refine((entries) => new Set(entries.map((e) => e.wineId)).size === entries.length, "Vino ripetuto nella conta.");

/** Conta inventario: ADJUSTMENT per ogni differenza e trackStock acceso per ogni vino contato. */
export async function saveCount(entries: { wineId: string; counted: number }[]): Promise<ActionResult<CountResult>> {
  return run(async () => {
    const { user, venue } = await context("ADMIN", "STAFF");
    const parsed = countSchema.parse(entries);
    const owned = await db.wine.count({ where: { venueId: venue.id, id: { in: parsed.map((e) => e.wineId) } } });
    if (owned !== parsed.length) throw new StockError("Alcuni vini non sono di questo locale.");
    const result = await applyCount(db, parsed, user.id);
    updateTag(venueTag(venue.slug));
    return result;
  });
}

/** Comando rapido del listino (solo ADMIN): Auto, Cena o Dopocena. */
export async function setListMode(mode: string): Promise<ActionResult<{ label: string }>> {
  return run(async () => {
    const { venue } = await context("ADMIN");
    const listMode = z.enum(["AUTO", "DINNER", "LATE"]).parse(mode);
    const updated = await db.venue.update({
      where: { id: venue.id },
      data: { listMode },
      select: { listMode: true, timezone: true, lateStartsAt: true, lateEndsAt: true },
    });
    updateTag(venueTag(venue.slug));
    const resolved = resolveMode(updated, new Date());
    return { label: `${MODE_LABEL[resolved.mode]} · ${resolved.forced ? "forzato" : "auto"}` };
  });
}
