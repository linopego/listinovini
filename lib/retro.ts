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

// ───────────────────────── Listino (solo ADMIN) ─────────────────────────

export type ListinoSectionAdmin = {
  id: string;
  key: string;
  title: string;
  subtitle: string | null;
  sortOrder: number;
  wineCount: number;
};

export type ListinoWineAdmin = {
  id: string;
  sectionId: string;
  sortOrder: number;
  producer: string;
  name: string;
  label: string;
  origin: string;
  region: string;
  grapes: string[];
  vintage: number | null;
  sizeMl: number;
  priceCents: number;
  latePriceCents: number | null;
  isActive: boolean;
  featured: boolean;
  sectionOrder: number;
};

export type PriceRulesView = {
  lateThresholdCents: number;
  lateMarkupLowCents: number;
  lateMarkupHighCents: number;
};

export async function getListinoAdmin(venue: RetroVenue): Promise<{
  sections: ListinoSectionAdmin[];
  wines: ListinoWineAdmin[];
  rules: PriceRulesView;
}> {
  const [sections, wines] = await Promise.all([
    db.section.findMany({
      where: { venueId: venue.id },
      select: { id: true, key: true, title: true, subtitle: true, sortOrder: true, _count: { select: { wines: true } } },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    db.wine.findMany({
      where: { venueId: venue.id },
      select: {
        id: true,
        sectionId: true,
        sortOrder: true,
        producer: true,
        name: true,
        origin: true,
        region: true,
        grapes: true,
        vintage: true,
        sizeMl: true,
        priceCents: true,
        latePriceCents: true,
        isActive: true,
        featured: true,
        section: { select: { sortOrder: true } },
      },
      orderBy: [{ section: { sortOrder: "asc" } }, { sectionId: "asc" }, { sortOrder: "asc" }, { id: "asc" }],
    }),
  ]);
  return {
    sections: sections.map(({ _count, ...s }) => ({ ...s, wineCount: _count.wines })),
    wines: wines.map(({ section, ...w }) => ({ ...w, label: displayName(w), sectionOrder: section.sortOrder })),
    rules: {
      lateThresholdCents: venue.lateThresholdCents,
      lateMarkupLowCents: venue.lateMarkupLowCents,
      lateMarkupHighCents: venue.lateMarkupHighCents,
    },
  };
}

/** Scheda completa del vino, costo compreso (solo ADMIN). */
export type WineDetail = {
  id: string;
  sectionId: string;
  producer: string;
  name: string;
  origin: string;
  region: string;
  country: string;
  vintage: number | null;
  sizeMl: number;
  grapes: string[];
  description: string | null;
  priceCents: number;
  latePriceCents: number | null;
  costCents: number | null;
  lowStockAt: number | null;
  isActive: boolean;
  featured: boolean;
  stock: number;
  trackStock: boolean;
  movements: number;
};

export async function getWineDetail(venue: RetroVenue, wineId: string): Promise<WineDetail | null> {
  const wine = await db.wine.findFirst({
    where: { id: wineId, venueId: venue.id },
    select: {
      id: true,
      sectionId: true,
      producer: true,
      name: true,
      origin: true,
      region: true,
      country: true,
      vintage: true,
      sizeMl: true,
      grapes: true,
      description: true,
      priceCents: true,
      latePriceCents: true,
      costCents: true,
      lowStockAt: true,
      isActive: true,
      featured: true,
      stock: true,
      trackStock: true,
      _count: { select: { movements: true } },
    },
  });
  if (!wine) return null;
  const { _count, ...rest } = wine;
  return { ...rest, movements: _count.movements };
}

export type WineFormOptions = {
  sections: { id: string; name: string }[];
  regions: string[];
  countries: string[];
  rules: PriceRulesView;
  venueLowStockAt: number;
};

export async function getWineFormOptions(venue: RetroVenue): Promise<WineFormOptions> {
  const [sections, places] = await Promise.all([
    db.section.findMany({
      where: { venueId: venue.id },
      select: { id: true, title: true, subtitle: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    db.wine.findMany({ where: { venueId: venue.id }, select: { region: true, country: true }, distinct: ["region", "country"] }),
  ]);
  const sorted = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "it"));
  return {
    sections: sections.map((s) => ({ id: s.id, name: [s.title, s.subtitle].filter(Boolean).join(" · ") })),
    regions: sorted(places.map((p) => p.region)),
    countries: sorted(["IT", "FR", ...places.map((p) => p.country)]),
    rules: {
      lateThresholdCents: venue.lateThresholdCents,
      lateMarkupLowCents: venue.lateMarkupLowCents,
      lateMarkupHighCents: venue.lateMarkupHighCents,
    },
    venueLowStockAt: venue.lowStockAt,
  };
}

// ───────────────────────── Impostazioni (solo ADMIN) ─────────────────────────

export type SettingsUser = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "STAFF";
  active: boolean;
  isMe: boolean;
};

export type SettingsData = {
  listino: {
    listMode: ListMode;
    lateStartsAt: string;
    lateEndsAt: string;
    lateThresholdCents: number;
    lateMarkupLowCents: number;
    lateMarkupHighCents: number;
  };
  stock: { lowStockAt: number; hideWhenOut: boolean };
  footerNote: string;
  users: SettingsUser[];
};

export async function getSettings(venue: RetroVenue, meId: string): Promise<SettingsData> {
  const [extra, users] = await Promise.all([
    db.venue.findUniqueOrThrow({ where: { id: venue.id }, select: { footerNote: true } }),
    db.user.findMany({
      where: { OR: [{ venueId: venue.id }, { venueId: null }] },
      select: { id: true, name: true, email: true, role: true, active: true },
      orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
    }),
  ]);
  return {
    listino: {
      listMode: venue.listMode,
      lateStartsAt: venue.lateStartsAt,
      lateEndsAt: venue.lateEndsAt,
      lateThresholdCents: venue.lateThresholdCents,
      lateMarkupLowCents: venue.lateMarkupLowCents,
      lateMarkupHighCents: venue.lateMarkupHighCents,
    },
    stock: { lowStockAt: venue.lowStockAt, hideWhenOut: venue.hideWhenOut },
    footerNote: extra.footerNote ?? "",
    users: users.map((u) => ({ ...u, isMe: u.id === meId })),
  };
}
