import "server-only";
import { db } from "@/lib/db";
import { displayName, lowStockThreshold, resolveMode, type Mode } from "@/lib/listino";
import type { ListMode } from "@/generated/prisma/enums";
import type { SessionUser } from "@/lib/session";

/** Campi del locale che servono al retro (regole di modalità, prezzi e giacenza). */
const VENUE_SELECT = {
  id: true,
  slug: true,
  name: true,
  timezone: true,
  listMode: true,
  lateStartsAt: true,
  lateEndsAt: true,
  lateThresholdCents: true,
  lateMarkupLowCents: true,
  lateMarkupHighCents: true,
  lowStockAt: true,
  hideWhenOut: true,
} as const;

/**
 * Il locale su cui lavora l'utente: quello assegnato, altrimenti il primo creato
 * (oggi ce n'è uno solo; lo schema è già pronto per altri).
 */
export async function getRetroVenue(user: Pick<SessionUser, "venueId">) {
  const venue = user.venueId
    ? await db.venue.findUnique({ where: { id: user.venueId }, select: VENUE_SELECT })
    : await db.venue.findFirst({ orderBy: { createdAt: "asc" }, select: VENUE_SELECT });
  if (!venue) throw new Error("Nessun locale configurato: esegui il seed.");
  return venue;
}

export type RetroVenue = Awaited<ReturnType<typeof getRetroVenue>>;

export type ListStatus = { listMode: ListMode; mode: Mode; forced: boolean };

export function listStatus(venue: RetroVenue, now: Date): ListStatus {
  const { mode, forced } = resolveMode(venue, now);
  return { listMode: venue.listMode, mode, forced };
}

/** Vino come lo vede il magazzino: niente prezzi né costi, solo quello che serve a contare. */
export type StockWine = {
  id: string;
  sectionId: string;
  producer: string;
  label: string;
  origin: string;
  region: string;
  grapes: string[];
  vintage: number | null;
  stock: number;
  trackStock: boolean;
  threshold: number;
  isActive: boolean;
};

export type StockSection = { id: string; title: string; subtitle: string | null };

export async function getStockList(venue: RetroVenue): Promise<{ sections: StockSection[]; wines: StockWine[] }> {
  const [sections, wines] = await Promise.all([
    db.section.findMany({
      where: { venueId: venue.id },
      select: { id: true, title: true, subtitle: true },
      orderBy: { sortOrder: "asc" },
    }),
    db.wine.findMany({
      where: { venueId: venue.id },
      select: {
        id: true,
        sectionId: true,
        producer: true,
        name: true,
        vintage: true,
        sizeMl: true,
        origin: true,
        region: true,
        grapes: true,
        stock: true,
        trackStock: true,
        lowStockAt: true,
        isActive: true,
        section: { select: { sortOrder: true } },
      },
      orderBy: [{ section: { sortOrder: "asc" } }, { sortOrder: "asc" }, { id: "asc" }],
    }),
  ]);
  return {
    sections,
    wines: wines.map((w) => ({
      id: w.id,
      sectionId: w.sectionId,
      producer: w.producer,
      label: displayName(w),
      origin: w.origin,
      region: w.region,
      grapes: w.grapes,
      vintage: w.vintage,
      stock: w.stock,
      trackStock: w.trackStock,
      threshold: lowStockThreshold(w, venue),
      isActive: w.isActive,
    })),
  };
}
