import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import type { ListinoSection, ListinoWine, PromoRule, VenueRules } from "@/lib/listino";

/**
 * Tag della cache di un locale: ogni modifica dal retro chiama updateTag(venueTag(slug)).
 * Usato anche per lo slug di un locale che ancora non esiste (la risposta "non trovato" è in cache).
 */
export const venueTag = (slug: string) => `venue:${slug}`;
/** Tag dell'elenco dei locali (redirect della home). */
export const VENUES_TAG = "venues";

export type VenueInfo = {
  id: string;
  slug: string;
  name: string;
  address: string | null;
  website: string | null;
  footerNote: string | null;
};

/**
 * Tutto ciò che serve alla vetrina, così come sta nel database.
 * Contiene anche giacenze e soglie (servono a decidere la visibilità): resta sul server,
 * al browser arriva solo l'uscita di resolveListino. Il costo d'acquisto non viene nemmeno letto.
 */
export type VenueSnapshot = {
  venue: VenueInfo & VenueRules;
  sections: ListinoSection[];
  wines: ListinoWine[];
  promos: PromoRule[];
};

/**
 * Lettura in cache condivisa tra le istanze ("use cache: remote"), invalidata dal tag del locale.
 * Modalità, promo in corso e visibilità NON sono in cache: si calcolano a ogni richiesta.
 * La rilettura periodica (revalidate) è solo una rete di sicurezza.
 */
export async function getVenueSnapshot(slug: string): Promise<VenueSnapshot | null> {
  "use cache: remote";
  cacheTag(venueTag(slug));
  cacheLife({ stale: 30, revalidate: 300, expire: 86400 });

  const venue = await db.venue.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      address: true,
      website: true,
      footerNote: true,
      timezone: true,
      listMode: true,
      lateStartsAt: true,
      lateEndsAt: true,
      lateThresholdCents: true,
      lateMarkupLowCents: true,
      lateMarkupHighCents: true,
      lowStockAt: true,
      hideWhenOut: true,
    },
  });
  if (!venue) return null;

  const [sections, wines, promos] = await Promise.all([
    db.section.findMany({
      where: { venueId: venue.id },
      select: { id: true, key: true, title: true, subtitle: true, sortOrder: true },
      orderBy: { sortOrder: "asc" },
    }),
    db.wine.findMany({
      where: { venueId: venue.id },
      select: {
        id: true,
        sectionId: true,
        sortOrder: true,
        producer: true,
        origin: true,
        region: true,
        country: true,
        name: true,
        vintage: true,
        sizeMl: true,
        grapes: true,
        description: true,
        featured: true,
        priceCents: true,
        latePriceCents: true,
        natalePriceCents: true,
        isActive: true,
        trackStock: true,
        stock: true,
        lowStockAt: true,
        promos: { where: { isActive: true }, select: { id: true } },
      },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    db.promo.findMany({
      where: { venueId: venue.id, isActive: true },
      select: { id: true, title: true, type: true, value: true, scope: true, startsAt: true, endsAt: true, isActive: true },
    }),
  ]);

  return {
    venue,
    sections,
    wines: wines.map(({ promos: linked, ...w }) => ({ ...w, promoIds: linked.map((p) => p.id) })),
    promos,
  };
}

/** Slug del primo locale creato: la home reindirizza lì. */
export async function getDefaultVenueSlug(): Promise<string | null> {
  "use cache: remote";
  cacheTag(VENUES_TAG);
  cacheLife("days");
  const venue = await db.venue.findFirst({ orderBy: { createdAt: "asc" }, select: { slug: true } });
  return venue?.slug ?? null;
}
