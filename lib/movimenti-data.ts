import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { displayName, isLowStock, lowStockThreshold } from "@/lib/listino";
import { dayBoundary, serviceDay, type Period, type Reason } from "@/lib/movimenti";
import type { RetroVenue } from "@/lib/retro";
import { reversalNote } from "@/lib/stock";

/*
 * Letture per Movimenti e riordino (punto 7.6), solo ADMIN.
 * I movimenti non si cancellano mai: un "Annulla" è un movimento contrario con la nota
 * "Annullamento del movimento <id>", così i totali qui sotto tornano giusti da soli.
 */

const REVERSAL_PREFIX = reversalNote("");

const timeFormatters = new Map<string, Intl.DateTimeFormat>();
function formatTime(date: Date, timeZone: string): string {
  let fmt = timeFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("it-IT", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    timeFormatters.set(timeZone, fmt);
  }
  return fmt.format(date);
}

export type WineOption = { id: string; producer: string; label: string };

/** Tutti i vini, per il filtro "vino". */
export async function getWineOptions(venue: RetroVenue): Promise<WineOption[]> {
  const wines = await db.wine.findMany({
    where: { venueId: venue.id },
    select: { id: true, producer: true, name: true, vintage: true, sizeMl: true },
    orderBy: [{ section: { sortOrder: "asc" } }, { sortOrder: "asc" }, { id: "asc" }],
  });
  return wines.map((w) => ({ id: w.id, producer: w.producer, label: displayName(w) }));
}

export type LogFilters = { reason: Reason | null; wineId: string | null };

function movementWhere(venue: RetroVenue, period: Period, filters: Partial<LogFilters>): Prisma.StockMovementWhereInput {
  return {
    wine: { venueId: venue.id },
    createdAt: { gte: period.from, lt: period.to },
    ...(filters.reason ? { reason: filters.reason } : {}),
    ...(filters.wineId ? { wineId: filters.wineId } : {}),
  };
}

// ───────────────────────── Registro ─────────────────────────

export type LogEntry = {
  id: string;
  /** Giornata di servizio ("2026-12-10"): l'1:30 di notte resta nella sera prima. */
  day: string;
  time: string;
  wineId: string;
  producer: string;
  label: string;
  reason: Reason;
  delta: number;
  stockAfter: number;
  unitPriceCents: number | null;
  /** Nota scritta a mano; null per gli annullamenti (vedi `undoes`). */
  note: string | null;
  user: string | null;
  /** Questo movimento annulla un altro: l'ora dell'originale se è nello stesso elenco, altrimenti "". */
  undoes: string | null;
  /** Questo movimento è stato annullato in seguito. */
  undone: boolean;
};

export type ReasonTotal = { reason: Reason; count: number; delta: number };

export async function getMovementLog(
  venue: RetroVenue,
  period: Period,
  filters: LogFilters,
  limit: number,
): Promise<{ entries: LogEntry[]; hasMore: boolean; totals: ReasonTotal[] }> {
  const where = movementWhere(venue, period, filters);
  const [rows, grouped] = await Promise.all([
    db.stockMovement.findMany({
      where,
      select: {
        id: true,
        wineId: true,
        delta: true,
        stockAfter: true,
        reason: true,
        unitPriceCents: true,
        note: true,
        createdAt: true,
        user: { select: { name: true } },
        wine: { select: { producer: true, name: true, vintage: true, sizeMl: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    }),
    db.stockMovement.groupBy({ by: ["reason"], where, _sum: { delta: true }, _count: { _all: true } }),
  ]);

  const shown = rows.slice(0, limit);
  const undoneIds = new Set(
    (
      await db.stockMovement.findMany({
        where: { note: { in: shown.map((m) => reversalNote(m.id)) } },
        select: { note: true },
      })
    ).map((m) => (m.note ?? "").slice(REVERSAL_PREFIX.length)),
  );
  const timeById = new Map(shown.map((m) => [m.id, formatTime(m.createdAt, venue.timezone)]));
  const boundary = venueBoundary(venue);

  const entries = shown.map((m): LogEntry => {
    const isReversal = m.note?.startsWith(REVERSAL_PREFIX) ?? false;
    return {
      id: m.id,
      day: serviceDay(m.createdAt, venue.timezone, boundary),
      time: timeById.get(m.id) ?? "",
      wineId: m.wineId,
      producer: m.wine.producer,
      label: displayName(m.wine),
      reason: m.reason,
      delta: m.delta,
      stockAfter: m.stockAfter,
      unitPriceCents: m.unitPriceCents,
      note: isReversal ? null : m.note,
      user: m.user?.name ?? null,
      undoes: isReversal ? (timeById.get((m.note ?? "").slice(REVERSAL_PREFIX.length)) ?? "") : null,
      undone: undoneIds.has(m.id),
    };
  });

  const order: Reason[] = ["SALE", "RESTOCK", "ADJUSTMENT", "LOSS"];
  const totals = grouped
    .map((g) => ({ reason: g.reason, count: g._count._all, delta: g._sum.delta ?? 0 }))
    .sort((a, b) => order.indexOf(a.reason) - order.indexOf(b.reason));
  return { entries, hasMore: rows.length > limit, totals };
}

// ───────────────────────── Venduto per etichetta ─────────────────────────

export type SoldRow = {
  wineId: string;
  producer: string;
  label: string;
  bottles: number;
  valueCents: number;
  /** Vendite senza prezzo registrato (non dovrebbero esserci): contano nelle bottiglie, non nel valore. */
  missingPrice: number;
};

export type SoldReport = { rows: SoldRow[]; bottles: number; valueCents: number; losses: number };

/**
 * Bottiglie e valore per etichetta nel periodo, dai prezzi salvati su ogni vendita
 * (cena, dopocena o promo, com'erano in quel momento). Gli annullamenti si sottraggono da soli.
 */
export async function getSoldReport(venue: RetroVenue, period: Period, wineId: string | null): Promise<SoldReport> {
  const wineFilter = wineId ? Prisma.sql`AND m."wineId" = ${wineId}` : Prisma.empty;
  const [sold, losses] = await Promise.all([
    db.$queryRaw<{ wineId: string; bottles: number; value: bigint; missing: number }[]>`
      SELECT m."wineId",
             SUM(-m."delta")::int AS bottles,
             SUM(-m."delta" * COALESCE(m."unitPriceCents", 0))::bigint AS value,
             COUNT(*) FILTER (WHERE m."unitPriceCents" IS NULL)::int AS missing
      FROM "StockMovement" m
      JOIN "Wine" w ON w."id" = m."wineId"
      WHERE w."venueId" = ${venue.id}
        AND m."reason" = 'SALE'
        AND m."createdAt" >= ${period.from} AND m."createdAt" < ${period.to}
        ${wineFilter}
      GROUP BY m."wineId"`,
    db.stockMovement.aggregate({
      where: movementWhere(venue, period, { reason: "LOSS", wineId }),
      _sum: { delta: true },
    }),
  ]);

  const kept = sold.filter((s) => s.bottles !== 0);
  const wines = await db.wine.findMany({
    where: { id: { in: kept.map((s) => s.wineId) } },
    select: { id: true, producer: true, name: true, vintage: true, sizeMl: true },
  });
  const byId = new Map(wines.map((w) => [w.id, w]));
  const rows = kept
    .map((s): SoldRow => {
      const w = byId.get(s.wineId);
      return {
        wineId: s.wineId,
        producer: w?.producer ?? "",
        label: w ? displayName(w) : "Vino eliminato",
        bottles: s.bottles,
        valueCents: Number(s.value),
        missingPrice: s.missing,
      };
    })
    .sort((a, b) => b.bottles - a.bottles || b.valueCents - a.valueCents || a.label.localeCompare(b.label, "it"));

  return {
    rows,
    bottles: rows.reduce((n, r) => n + r.bottles, 0),
    valueCents: rows.reduce((n, r) => n + r.valueCents, 0),
    losses: -(losses._sum.delta ?? 0),
  };
}

// ───────────────────────── Da riordinare ─────────────────────────

export type ReorderItem = {
  id: string;
  label: string;
  stock: number;
  threshold: number;
  /** Bottiglie vendute negli ultimi 30 giorni: aiuta a decidere quante ordinarne. */
  sold30: number;
};

export type ReorderData = {
  groups: { producer: string; wines: ReorderItem[] }[];
  /** Vini in carta non ancora contati: senza giacenza non si sa se vanno riordinati. */
  untracked: number;
};

/** Vini in carta sotto soglia, raggruppati per produttore. */
export async function getReorder(venue: RetroVenue, now: Date): Promise<ReorderData> {
  const [wines, untracked] = await Promise.all([
    db.wine.findMany({
      where: { venueId: venue.id, isActive: true, trackStock: true },
      select: { id: true, producer: true, name: true, vintage: true, sizeMl: true, stock: true, lowStockAt: true, isActive: true, trackStock: true },
    }),
    db.wine.count({ where: { venueId: venue.id, isActive: true, trackStock: false } }),
  ]);
  const low = wines.filter((w) => isLowStock(w, venue));
  const sold = low.length
    ? await db.stockMovement.groupBy({
        by: ["wineId"],
        where: { wineId: { in: low.map((w) => w.id) }, reason: "SALE", createdAt: { gte: new Date(now.getTime() - 30 * 86_400_000) } },
        _sum: { delta: true },
      })
    : [];
  const sold30 = new Map(sold.map((s) => [s.wineId, -(s._sum.delta ?? 0)]));

  const groups = new Map<string, ReorderItem[]>();
  for (const w of low) {
    const list = groups.get(w.producer) ?? [];
    list.push({ id: w.id, label: displayName(w), stock: w.stock, threshold: lowStockThreshold(w, venue), sold30: sold30.get(w.id) ?? 0 });
    groups.set(w.producer, list);
  }
  return {
    groups: [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b, "it"))
      .map(([producer, list]) => ({ producer, wines: list.sort((a, b) => a.stock - b.stock || a.label.localeCompare(b.label, "it")) })),
    untracked,
  };
}

/** Ora d'inizio della giornata di servizio del locale. */
export function venueBoundary(venue: Pick<RetroVenue, "lateEndsAt">): string {
  return dayBoundary(venue.lateEndsAt);
}
