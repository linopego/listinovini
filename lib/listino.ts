/**
 * Regole del listino: una sola fonte di verità per vetrina e retro.
 *
 * Solo funzioni pure: ricevono i dati e l'ora (`now`), non leggono il database né l'orologio.
 * Nessuna dipendenza dal server, quindi il modulo è utilizzabile ovunque.
 * Tutti gli importi sono in centesimi; gli orari "HH:mm" sono nel fuso del locale.
 */

// ───────────────────────── Tipi ─────────────────────────

export type ListMode = "AUTO" | "DINNER" | "LATE";
/** Il listino effettivamente mostrato. */
export type Mode = "DINNER" | "LATE";
export type PromoType = "FIXED_PRICE" | "PERCENT_OFF";
export type PromoScope = "BOTH" | "DINNER" | "LATE";

export type ModeRules = {
  listMode: ListMode;
  lateStartsAt: string;
  lateEndsAt: string;
  timezone: string;
};

export type PriceRules = {
  lateThresholdCents: number;
  lateMarkupLowCents: number;
  lateMarkupHighCents: number;
};

export type StockRules = {
  lowStockAt: number;
  hideWhenOut: boolean;
};

export type VenueRules = ModeRules & PriceRules & StockRules;

export type WinePrices = {
  priceCents: number;
  latePriceCents: number | null;
};

export type WineStock = {
  isActive: boolean;
  trackStock: boolean;
  stock: number;
  lowStockAt: number | null;
};

export type PromoRule = {
  id: string;
  title: string;
  type: PromoType;
  value: number;
  scope: PromoScope;
  startsAt: Date | null;
  endsAt: Date | null;
  isActive: boolean;
};

// ───────────────────────── 5.1 Modalità ─────────────────────────

export const MODE_LABEL: Record<Mode, string> = { DINNER: "Cena", LATE: "Dopocena" };

/**
 * Listini con un indirizzo (e un QR) fisso: /gelsi/cena, /gelsi/dopocena, /gelsi/natale aprono
 * sempre il loro, a qualunque ora e qualunque cosa sia scelta nel retro. /gelsi segue l'orario.
 * `extraCents` si aggiunge al prezzo di ogni vino di quella modalità, promo comprese (il doppio
 * alle magnum che costano il doppio della loro bottiglia).
 */
export type FixedKey = "cena" | "dopocena" | "natale";
export type FixedList = { key: FixedKey; label: string; mode: Mode; extraCents: number };

export const FIXED_LISTS: Record<FixedKey, FixedList> = {
  cena: { key: "cena", label: MODE_LABEL.DINNER, mode: "DINNER", extraCents: 0 },
  dopocena: { key: "dopocena", label: MODE_LABEL.LATE, mode: "LATE", extraCents: 0 },
  natale: { key: "natale", label: "Aperitivo di Natale", mode: "LATE", extraCents: 1000 },
};

/** "cena", "dopocena" (anche "Dopo-Cena"), "natale" (anche "aperitivo-di-natale") → listino fisso; altrimenti null. */
export function fixedFromPath(segment: string): FixedList | null {
  const s = segment.toLowerCase().replace(/[-_]/g, "");
  if (s === "cena" || s === "dopocena" || s === "natale") return FIXED_LISTS[s];
  if (s === "aperitivodinatale" || s === "aperitivonatale") return FIXED_LISTS.natale;
  return null;
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "23:30" → 1410 minuti dalla mezzanotte. */
export function parseHHmm(value: string): number {
  const m = HHMM.exec(value);
  if (!m) throw new Error(`Orario non valido: "${value}" (atteso HH:mm)`);
  return Number(m[1]) * 60 + Number(m[2]);
}

export function isValidHHmm(value: string): boolean {
  return HHMM.test(value);
}

const timeFormatters = new Map<string, Intl.DateTimeFormat>();

/** Minuti dalla mezzanotte, ora locale del fuso indicato. */
export function localMinutes(now: Date, timeZone: string): number {
  let fmt = timeFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    timeFormatters.set(timeZone, fmt);
  }
  let hour = 0;
  let minute = 0;
  for (const part of fmt.formatToParts(now)) {
    if (part.type === "hour") hour = Number(part.value) % 24;
    else if (part.type === "minute") minute = Number(part.value);
  }
  return hour * 60 + minute;
}

/**
 * true se `minutes` cade in [start, end). L'intervallo può scavalcare la mezzanotte.
 * Con start === end l'intervallo è vuoto: il dopocena automatico non scatta mai.
 */
export function isInWindow(minutes: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}

export type ResolvedMode = {
  mode: Mode;
  /** true se la modalità è stata forzata a mano (listMode ≠ AUTO). */
  forced: boolean;
};

export function resolveMode(venue: ModeRules, now: Date): ResolvedMode {
  if (venue.listMode === "DINNER") return { mode: "DINNER", forced: true };
  if (venue.listMode === "LATE") return { mode: "LATE", forced: true };
  const late = isInWindow(
    localMinutes(now, venue.timezone),
    parseHHmm(venue.lateStartsAt),
    parseHHmm(venue.lateEndsAt),
  );
  return { mode: late ? "LATE" : "DINNER", forced: false };
}

// ───────────────────────── 5.2 Prezzo di listino ─────────────────────────

/** Prezzo dopocena secondo la regola del locale (senza il prezzo forzato del vino). */
export function lateRulePrice(priceCents: number, rules: PriceRules): number {
  const markup = priceCents < rules.lateThresholdCents ? rules.lateMarkupLowCents : rules.lateMarkupHighCents;
  return priceCents + markup;
}

export function latePrice(wine: WinePrices, rules: PriceRules): number {
  return wine.latePriceCents ?? lateRulePrice(wine.priceCents, rules);
}

export function listPrice(wine: WinePrices, rules: PriceRules, mode: Mode): number {
  return mode === "LATE" ? latePrice(wine, rules) : wine.priceCents;
}

// ───────────────────────── 5.3 Promo ─────────────────────────

/** In corso: attiva, dentro la finestra [startsAt, endsAt) e valida per la modalità corrente. */
export function isPromoRunning(promo: PromoRule, mode: Mode, now: Date): boolean {
  if (!promo.isActive) return false;
  if (promo.startsAt && now.getTime() < promo.startsAt.getTime()) return false;
  if (promo.endsAt && now.getTime() >= promo.endsAt.getTime()) return false;
  return promo.scope === "BOTH" || promo.scope === mode;
}

/** Arrotonda all'euro intero (metà per eccesso). */
export function roundToEuro(cents: number): number {
  return Math.round(cents / 100) * 100;
}

/** Prezzo che la promo darebbe su un prezzo di listino; null se la promo non è applicabile. */
export function promoPrice(promo: Pick<PromoRule, "type" | "value">, listPriceCents: number): number | null {
  if (!Number.isFinite(promo.value)) return null;
  if (promo.type === "FIXED_PRICE") return promo.value >= 0 ? Math.round(promo.value) : null;
  if (promo.value <= 0 || promo.value >= 100) return null;
  return roundToEuro((listPriceCents * (100 - promo.value)) / 100);
}

export type ResolvedPrice = {
  /** Prezzo di listino della modalità corrente. */
  listPriceCents: number;
  /** Prezzo da pagare: uguale al listino se non c'è una promo che lo abbassa. */
  finalPriceCents: number;
  /** La promo applicata (quella col prezzo più basso), se c'è. */
  promo: { id: string; title: string } | null;
};

/**
 * Prezzo in vigore per un vino: listino della modalità, poi la promo in corso più conveniente.
 * Le promo che non abbassano il prezzo vengono ignorate. A parità di prezzo vince la prima.
 */
export function resolvePrice(
  wine: WinePrices,
  rules: PriceRules,
  promos: readonly PromoRule[],
  mode: Mode,
  now: Date,
): ResolvedPrice {
  const list = listPrice(wine, rules, mode);
  let best: ResolvedPrice = { listPriceCents: list, finalPriceCents: list, promo: null };
  for (const promo of promos) {
    if (!isPromoRunning(promo, mode, now)) continue;
    const price = promoPrice(promo, list);
    if (price === null || price >= best.finalPriceCents) continue;
    best = { listPriceCents: list, finalPriceCents: price, promo: { id: promo.id, title: promo.title } };
  }
  return best;
}

// ───────────────────────── 5.4 Visibilità e giacenza ─────────────────────────

export type StockBadge = "SOLD_OUT" | "LOW_STOCK";

export type Visibility = { visible: false } | { visible: true; badge: StockBadge | null };

export function lowStockThreshold(wine: Pick<WineStock, "lowStockAt">, venue: StockRules): number {
  return wine.lowStockAt ?? venue.lowStockAt;
}

export function isLowStock(wine: WineStock, venue: StockRules): boolean {
  return wine.trackStock && wine.stock <= lowStockThreshold(wine, venue);
}

export function visibility(wine: WineStock, venue: StockRules): Visibility {
  if (!wine.isActive) return { visible: false };
  if (!wine.trackStock) return { visible: true, badge: null };
  if (wine.stock <= 0) return venue.hideWhenOut ? { visible: false } : { visible: true, badge: "SOLD_OUT" };
  if (wine.stock <= lowStockThreshold(wine, venue)) return { visible: true, badge: "LOW_STOCK" };
  return { visible: true, badge: null };
}

export const BADGE_LABEL: Record<StockBadge, string> = { SOLD_OUT: "Esaurito", LOW_STOCK: "Ultime bottiglie" };

// ───────────────────────── Nome e prezzo in vetrina ─────────────────────────

const NAMED_FORMATS: Record<number, string> = { 1500: "Magnum", 3000: "Jeroboam 3L" };

/** Formato da mostrare dopo il nome: 750 → null, 1500 → "Magnum", 3000 → "Jeroboam 3L", altri in cl/L. */
export function formatLabel(sizeMl: number): string | null {
  if (sizeMl === 750) return null;
  const named = NAMED_FORMATS[sizeMl];
  if (named) return named;
  const nf = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 });
  return sizeMl >= 1000 ? `${nf.format(sizeMl / 1000)} L` : `${nf.format(sizeMl / 10)} cl`;
}

export function isLargeFormat(sizeMl: number): boolean {
  return sizeMl > 750;
}

/** name + annata (se c'è) + formato (se non è 750 ml). */
export function displayName(wine: { name: string; vintage: number | null; sizeMl: number }): string {
  return [wine.name, wine.vintage, formatLabel(wine.sizeMl)].filter((p) => p != null && p !== "").join(" ");
}

/** "€ 50" — simbolo, spazio, nessun decimale (i centesimi compaiono solo se ci sono). */
export function formatEuro(cents: number): string {
  const hasCents = cents % 100 !== 0;
  const nf = new Intl.NumberFormat("it-IT", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  });
  return `€ ${nf.format(cents / 100)}`;
}

// ───────────────────────── Prossimo cambiamento ─────────────────────────

const MINUTE = 60_000;

/**
 * Primo istante dopo `now` in cui l'ora locale vale `hhmm`.
 * Tiene conto dei cambi d'ora: se quel giorno l'orario non esiste (salto in avanti
 * dell'ora legale) restituisce l'istante in cui l'orologio lo scavalca.
 */
export function nextLocalTime(now: Date, timeZone: string, hhmm: string): Date {
  const target = parseHHmm(hhmm);
  const startOfMinute = Math.floor(now.getTime() / MINUTE) * MINUTE;

  // Stima in minuti locali, poi correzione se nel mezzo c'è un cambio d'ora.
  let delta = (target - localMinutes(now, timeZone) + 1440) % 1440;
  if (delta === 0) delta = 1440;
  let candidate = startOfMinute + delta * MINUTE;
  for (let i = 0; i < 3; i++) {
    let diff = target - localMinutes(new Date(candidate), timeZone);
    if (diff === 0) break;
    if (diff > 720) diff -= 1440;
    if (diff < -720) diff += 1440;
    candidate += diff * MINUTE;
  }
  if (candidate > now.getTime() && localMinutes(new Date(candidate), timeZone) === target) {
    return new Date(candidate);
  }

  // Orario che quel giorno non esiste: si scorre minuto per minuto fino a quando
  // l'orologio locale, andando avanti, lo raggiunge o lo scavalca.
  let prev = localMinutes(new Date(startOfMinute), timeZone);
  for (let t = startOfMinute + MINUTE; t <= startOfMinute + 1500 * MINUTE; t += MINUTE) {
    const cur = localMinutes(new Date(t), timeZone);
    const step = (cur - prev + 1440) % 1440; // > 180 = orologio tornato indietro
    const ahead = (target - prev + 1440) % 1440;
    if (step >= 1 && step <= 180 && ahead >= 1 && ahead <= step) return new Date(t);
    prev = cur;
  }
  return new Date(startOfMinute + 1440 * MINUTE);
}

/**
 * Prossimo istante in cui la vetrina cambia da sola: cambio di modalità (solo in AUTO)
 * o inizio/fine di una promo attiva. null se non è previsto nulla.
 */
export function nextChangeAt(venue: ModeRules, promos: readonly PromoRule[], now: Date): Date | null {
  const t = now.getTime();
  const candidates: number[] = [];
  if (venue.listMode === "AUTO" && venue.lateStartsAt !== venue.lateEndsAt) {
    candidates.push(nextLocalTime(now, venue.timezone, venue.lateStartsAt).getTime());
    candidates.push(nextLocalTime(now, venue.timezone, venue.lateEndsAt).getTime());
  }
  for (const p of promos) {
    if (!p.isActive) continue;
    if (p.startsAt && p.startsAt.getTime() > t) candidates.push(p.startsAt.getTime());
    if (p.endsAt && p.endsAt.getTime() > t) candidates.push(p.endsAt.getTime());
  }
  return candidates.length > 0 ? new Date(Math.min(...candidates)) : null;
}

// ───────────────────────── Vetrina: dati già risolti ─────────────────────────

export type ListinoSection = {
  id: string;
  key: string;
  title: string;
  subtitle: string | null;
  sortOrder: number;
};

export type ListinoWine = WinePrices &
  WineStock & {
    id: string;
    sectionId: string;
    sortOrder: number;
    producer: string;
    origin: string;
    region: string;
    country: string;
    name: string;
    vintage: number | null;
    sizeMl: number;
    grapes: string[];
    description: string | null;
    featured: boolean;
    /** Id delle promo collegate al vino. */
    promoIds: readonly string[];
    /** Prezzo dell'aperitivo di Natale scritto nella scheda; assente o null = dopocena + 10 €. */
    natalePriceCents?: number | null;
  };

/**
 * Vino come arriva al browser. Solo dati pubblici: niente costo, giacenza numerica,
 * soglie né prezzo dell'altra modalità.
 */
export type PublicWine = {
  id: string;
  producer: string;
  origin: string;
  region: string;
  country: string;
  name: string;
  vintage: number | null;
  /** "Magnum", "Jeroboam 3L" o null. */
  format: string | null;
  largeFormat: boolean;
  grapes: string[];
  description: string | null;
  featured: boolean;
  /** Prezzo da pagare nella modalità corrente. */
  priceCents: number;
  /** Prezzo di listino da mostrare barrato, solo se c'è una promo. */
  listPriceCents: number | null;
  promoTitle: string | null;
  badge: StockBadge | null;
};

export type PublicSection = {
  key: string;
  title: string;
  subtitle: string | null;
  wines: PublicWine[];
};

export type PublicListino = {
  mode: Mode;
  /** ISO 8601: quando la pagina deve ricaricarsi da sola; null se non è previsto nulla. */
  nextChangeAt: string | null;
  sections: PublicSection[];
  /** Vini in evidenza o in promo, nell'ordine di carta. */
  highlights: PublicWine[];
};

function byOrder<T extends { sortOrder: number; id: string }>(a: T, b: T): number {
  return a.sortOrder - b.sortOrder || a.id.localeCompare(b.id);
}

/** Tutto quello che serve alla vetrina, calcolato dai dati del locale e dall'ora. */
export function resolveListino(input: {
  venue: VenueRules;
  sections: readonly ListinoSection[];
  wines: readonly ListinoWine[];
  promos: readonly PromoRule[];
  now: Date;
}): PublicListino {
  const { venue, now } = input;
  const { mode } = resolveMode(venue, now);
  const promosById = new Map(input.promos.map((p) => [p.id, p]));

  const winesBySection = new Map<string, PublicWine[]>();
  const highlightIds = new Set<string>();

  for (const wine of [...input.wines].sort(byOrder)) {
    const vis = visibility(wine, venue);
    if (!vis.visible) continue;

    const promos = wine.promoIds.map((id) => promosById.get(id)).filter((p): p is PromoRule => !!p);
    const price = resolvePrice(wine, venue, promos, mode, now);

    const pub: PublicWine = {
      id: wine.id,
      producer: wine.producer,
      origin: wine.origin,
      region: wine.region,
      country: wine.country,
      name: wine.name,
      vintage: wine.vintage,
      format: formatLabel(wine.sizeMl),
      largeFormat: isLargeFormat(wine.sizeMl),
      grapes: [...wine.grapes],
      description: wine.description,
      featured: wine.featured,
      priceCents: price.finalPriceCents,
      listPriceCents: price.promo ? price.listPriceCents : null,
      promoTitle: price.promo?.title ?? null,
      badge: vis.badge,
    };

    const list = winesBySection.get(wine.sectionId) ?? [];
    list.push(pub);
    winesBySection.set(wine.sectionId, list);
    // Un vino esaurito non va in evidenza: in testa alla carta solo ciò che si può ordinare.
    if ((wine.featured || price.promo) && vis.badge !== "SOLD_OUT") highlightIds.add(wine.id);
  }

  const sections: PublicSection[] = [];
  const highlights: PublicWine[] = [];
  for (const s of [...input.sections].sort(byOrder)) {
    const wines = winesBySection.get(s.id);
    if (!wines || wines.length === 0) continue;
    sections.push({ key: s.key, title: s.title, subtitle: s.subtitle, wines });
    for (const w of wines) if (highlightIds.has(w.id)) highlights.push(w);
  }

  const next = nextChangeAt(venue, input.promos, now);
  return { mode, nextChangeAt: next ? next.toISOString() : null, sections, highlights };
}

/**
 * Magnum che in questa modalità costano esattamente il doppio della loro bottiglia (stesso
 * produttore e sezione). Guarda tutti i vini, anche finiti o archiviati: così il prezzo della
 * magnum non cambia quando la bottiglia si esaurisce.
 */
export function magnumsAtDouble(
  wines: readonly (WinePrices & { id: string; sectionId: string; producer: string; sizeMl: number })[],
  rules: PriceRules,
  mode: Mode,
): Set<string> {
  const key = (w: { sectionId: string; producer: string }, cents: number) => `${w.sectionId}|${w.producer}|${cents}`;
  const bottles = new Set(wines.filter((w) => w.sizeMl === 750).map((w) => key(w, listPrice(w, rules, mode) * 2)));
  return new Set(wines.filter((w) => w.sizeMl === 1500 && bottles.has(key(w, listPrice(w, rules, mode)))).map((w) => w.id));
}

/** Prezzi di Natale scritti nella scheda dei vini (chi non ce l'ha segue dopocena + 10 €). */
export function natalePrices(wines: readonly { id: string; natalePriceCents?: number | null }[]): Map<string, number> {
  return new Map(wines.flatMap((w) => (w.natalePriceCents == null ? [] : [[w.id, w.natalePriceCents] as const])));
}

/**
 * Lo stesso listino con ogni prezzo aumentato di `extraCents` (anche quello barrato delle promo).
 * I vini in `twice` (magnumsAtDouble) aumentano del doppio: restano il doppio della bottiglia.
 * I vini in `own` hanno un prezzo scritto a mano, che vale così com'è, senza promo.
 */
export function withExtra(listino: PublicListino, extraCents: number, twice: ReadonlySet<string> = new Set(), own: ReadonlyMap<string, number> = new Map()): PublicListino {
  if (extraCents === 0 && own.size === 0) return listino;
  const raise = (w: PublicWine): PublicWine => {
    const written = own.get(w.id);
    if (written !== undefined) return { ...w, priceCents: written, listPriceCents: null, promoTitle: null };
    const extra = twice.has(w.id) ? extraCents * 2 : extraCents;
    return {
      ...w,
      priceCents: w.priceCents + extra,
      listPriceCents: w.listPriceCents === null ? null : w.listPriceCents + extra,
    };
  };
  return {
    ...listino,
    sections: listino.sections.map((s) => ({ ...s, wines: s.wines.map(raise) })),
    highlights: listino.highlights.map(raise),
  };
}
