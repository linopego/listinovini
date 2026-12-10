import { describe, expect, it } from "vitest";
import { applyMovement, StockError } from "./stock";

/*
 * Prova della logica di applyMovement con una transazione finta in memoria.
 * L'atomicità vera (UPDATE condizionato, lock di riga) la garantisce PostgreSQL:
 * qui si controllano le regole e i messaggi, senza toccare il database.
 */
function fakeTx(stock: number) {
  const state = { stock, movements: [] as Record<string, unknown>[] };
  const tx = {
    wine: {
      async update({ where, data }: { where: { id: string; stock?: { gte: number } }; data: { stock: { increment: number } } }) {
        if (where.id !== "w1" || (where.stock && state.stock < where.stock.gte)) {
          throw Object.assign(new Error("Record not found"), { code: "P2025" });
        }
        state.stock += data.stock.increment;
        return { stock: state.stock };
      },
      async findUnique({ where }: { where: { id: string } }) {
        return where.id === "w1" ? { stock: state.stock } : null;
      },
    },
    stockMovement: {
      async create({ data }: { data: Record<string, unknown> }) {
        state.movements.push(data);
        return { id: `m${state.movements.length}` };
      },
    },
  };
  return { tx: tx as never, state };
}

describe("applyMovement", () => {
  it("vendita: −1, stockAfter e prezzo unitario salvati", async () => {
    const { tx, state } = fakeTx(3);
    const r = await applyMovement(tx, { wineId: "w1", delta: -1, reason: "SALE", unitPriceCents: 5000, userId: "u1" });
    expect(r).toEqual({ movementId: "m1", stockAfter: 2 });
    expect(state.movements[0]).toMatchObject({ delta: -1, stockAfter: 2, reason: "SALE", unitPriceCents: 5000, userId: "u1" });
  });

  it("il prezzo unitario si salva solo per le vendite", async () => {
    const { tx, state } = fakeTx(3);
    await applyMovement(tx, { wineId: "w1", delta: 6, reason: "RESTOCK", unitPriceCents: 5000, note: "  Bolla 12  " });
    expect(state.movements[0]).toMatchObject({ delta: 6, stockAfter: 9, unitPriceCents: null, note: "Bolla 12" });
  });

  it("mai sotto zero: a zero «Giacenza già a zero», altrimenti dice quante ne restano", async () => {
    const zero = fakeTx(0);
    await expect(applyMovement(zero.tx, { wineId: "w1", delta: -1, reason: "SALE" })).rejects.toThrow(
      new StockError("Giacenza già a zero"),
    );
    const few = fakeTx(2);
    await expect(applyMovement(few.tx, { wineId: "w1", delta: -3, reason: "LOSS" })).rejects.toThrow(
      "Giacenza insufficiente: ne restano 2.",
    );
    expect(zero.state.movements).toHaveLength(0);
    expect(few.state.stock).toBe(2);
  });

  it("vino inesistente e quantità non valide", async () => {
    const { tx } = fakeTx(5);
    await expect(applyMovement(tx, { wineId: "w2", delta: -1, reason: "SALE" })).rejects.toThrow("Vino non trovato.");
    for (const delta of [0, 1.5, 10_000, -10_000, Number.NaN]) {
      await expect(applyMovement(tx, { wineId: "w1", delta, reason: "ADJUSTMENT" })).rejects.toThrow("Quantità non valida.");
    }
  });
});
