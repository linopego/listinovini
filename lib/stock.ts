/**
 * Movimenti di magazzino (punto 5.5). OGNI variazione di giacenza passa da qui.
 *
 * - In transazione: Wine.stock con incremento atomico + una riga di StockMovement con stockAfter.
 * - La giacenza non scende mai sotto zero: lo scarico è un UPDATE condizionato (stock >= quantità).
 *   Due scarichi simultanei si mettono in fila sul lock della riga: nessun movimento perso.
 * - I movimenti non si modificano né si cancellano: "Annulla" crea il movimento contrario.
 *
 * Le funzioni ricevono il client Prisma (o la transazione): nessun import lato server,
 * così si possono provare anche da uno script contro un database di prova.
 */
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { MovementReason } from "@/generated/prisma/enums";

type Tx = Prisma.TransactionClient;

export class StockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StockError";
  }
}

export type MovementInput = {
  wineId: string;
  delta: number;
  reason: MovementReason;
  note?: string | null;
  userId?: string | null;
  /** Solo per SALE: prezzo in vigore al momento della vendita (modalità e promo comprese). */
  unitPriceCents?: number | null;
};

export type MovementResult = { movementId: string; stockAfter: number };

export const MAX_QUANTITY = 9999;

function isRecordNotFound(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2025";
}

/** Applica un movimento dentro una transazione già aperta. */
export async function applyMovement(tx: Tx, input: MovementInput): Promise<MovementResult> {
  const { wineId, delta, reason } = input;
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > MAX_QUANTITY) {
    throw new StockError("Quantità non valida.");
  }

  let stockAfter: number;
  try {
    const wine = await tx.wine.update({
      // Scarico condizionato: se la giacenza non basta, nessuna riga viene toccata.
      where: delta < 0 ? { id: wineId, stock: { gte: -delta } } : { id: wineId },
      data: { stock: { increment: delta } },
      select: { stock: true },
    });
    stockAfter = wine.stock;
  } catch (err) {
    if (!isRecordNotFound(err)) throw err;
    const current = await tx.wine.findUnique({ where: { id: wineId }, select: { stock: true } });
    if (!current) throw new StockError("Vino non trovato.");
    throw new StockError(current.stock <= 0 ? "Giacenza già a zero" : `Giacenza insufficiente: ne restano ${current.stock}.`);
  }

  const movement = await tx.stockMovement.create({
    data: {
      wineId,
      delta,
      stockAfter,
      reason,
      note: input.note?.trim() || null,
      userId: input.userId ?? null,
      unitPriceCents: reason === "SALE" ? (input.unitPriceCents ?? null) : null,
    },
    select: { id: true },
  });
  return { movementId: movement.id, stockAfter };
}

/** Un movimento nella sua transazione. */
export function moveStock(db: PrismaClient, input: MovementInput): Promise<MovementResult> {
  return db.$transaction((tx) => applyMovement(tx, input));
}

/** Blocca la riga del vino fino alla fine della transazione e ne restituisce la giacenza. */
async function lockWine(tx: Tx, wineId: string): Promise<{ stock: number; trackStock: boolean } | null> {
  const rows = await tx.$queryRaw<{ stock: number; trackStock: boolean }[]>`
    SELECT "stock", "trackStock" FROM "Wine" WHERE "id" = ${wineId} FOR UPDATE`;
  return rows[0] ?? null;
}

export function reversalNote(movementId: string): string {
  return `Annullamento del movimento ${movementId}`;
}

/**
 * "Annulla": crea il movimento contrario (stesso motivo, quantità opposta, stesso prezzo unitario),
 * così anche il venduto del periodo torna giusto. Un movimento si annulla una volta sola.
 */
export async function reverseMovement(
  db: PrismaClient,
  movementId: string,
  userId: string | null,
  canReverse: (m: { userId: string | null; createdAt: Date; wineId: string }) => boolean = () => true,
): Promise<MovementResult & { wineId: string; delta: number }> {
  return db.$transaction(async (tx) => {
    const original = await tx.stockMovement.findUnique({ where: { id: movementId } });
    if (!original) throw new StockError("Movimento non trovato.");
    if (!canReverse(original)) throw new StockError("Questo movimento non si può più annullare da qui.");
    await lockWine(tx, original.wineId); // in fila con gli altri movimenti dello stesso vino
    const note = reversalNote(movementId);
    if (await tx.stockMovement.findFirst({ where: { wineId: original.wineId, note }, select: { id: true } })) {
      throw new StockError("Movimento già annullato.");
    }
    const result = await applyMovement(tx, {
      wineId: original.wineId,
      delta: -original.delta,
      reason: original.reason,
      unitPriceCents: original.unitPriceCents,
      note,
      userId,
    });
    return { ...result, wineId: original.wineId, delta: -original.delta };
  });
}

export type CountEntry = { wineId: string; counted: number };
export type CountResult = { adjusted: number; activated: number; unchanged: number };

/**
 * Conta inventario: per ogni vino contato registra un ADJUSTMENT con la differenza rispetto
 * alla giacenza del momento (riga bloccata, quindi coerente con eventuali vendite in corso)
 * e accende trackStock.
 */
export async function applyCount(db: PrismaClient, entries: CountEntry[], userId: string | null): Promise<CountResult> {
  for (const e of entries) {
    if (!Number.isInteger(e.counted) || e.counted < 0 || e.counted > MAX_QUANTITY) {
      throw new StockError("Quantità non valida nella conta.");
    }
  }
  return db.$transaction(
    async (tx) => {
      const result: CountResult = { adjusted: 0, activated: 0, unchanged: 0 };
      // Ordine fisso: due conte simultanee non si bloccano a vicenda.
      for (const { wineId, counted } of [...entries].sort((a, b) => a.wineId.localeCompare(b.wineId))) {
        const current = await lockWine(tx, wineId);
        if (!current) throw new StockError("Vino non trovato.");
        const delta = counted - current.stock;
        if (delta !== 0) {
          await applyMovement(tx, { wineId, delta, reason: "ADJUSTMENT", note: "Conta inventario", userId });
          result.adjusted++;
        } else {
          result.unchanged++;
        }
        if (!current.trackStock) {
          await tx.wine.update({ where: { id: wineId }, data: { trackStock: true } });
          result.activated++;
        }
      }
      return result;
    },
    { timeout: 20_000 },
  );
}
