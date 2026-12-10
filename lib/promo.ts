/**
 * Promo nel retro (punto 7.5): stato, date nel fuso del locale, anteprima del prezzo.
 *
 * Solo funzioni pure, come lib/listino.ts: niente database né orologio, `now` arriva da fuori.
 * Le regole su quando una promo vale e quale vince restano in lib/listino.ts (5.3).
 */
import {
  formatEuro,
  listPrice,
  promoPrice,
  type Mode,
  type PriceRules,
  type PromoRule,
  type PromoScope,
  type PromoType,
  type WinePrices,
} from "@/lib/listino";
import { parseEuro } from "@/lib/prezzi";

// ───────────────────────── Stato ─────────────────────────

export type PromoStatus = "RUNNING" | "SCHEDULED" | "EXPIRED" | "OFF";

export const PROMO_STATUS_LABEL: Record<PromoStatus, string> = {
  RUNNING: "In corso",
  SCHEDULED: "Programmata",
  EXPIRED: "Scaduta",
  OFF: "Disattivata",
};

/** Ordine dell'elenco: prima quelle in corso, poi programmate, disattivate, scadute. */
export const PROMO_STATUS_ORDER: Record<PromoStatus, number> = { RUNNING: 0, SCHEDULED: 1, OFF: 2, EXPIRED: 3 };

/**
 * Stato per l'elenco. Una promo finita è "Scaduta" anche se era stata spenta: non tornerà comunque.
 * "In corso" guarda solo date e interruttore: la modalità (solo cena / solo dopocena) si mostra a parte.
 */
export function promoStatus(promo: Pick<PromoRule, "isActive" | "startsAt" | "endsAt">, now: Date): PromoStatus {
  const t = now.getTime();
  if (promo.endsAt && t >= promo.endsAt.getTime()) return "EXPIRED";
  if (!promo.isActive) return "OFF";
  if (promo.startsAt && t < promo.startsAt.getTime()) return "SCHEDULED";
  return "RUNNING";
}

export const PROMO_SCOPE_LABEL: Record<PromoScope, string> = {
  BOTH: "Cena e dopocena",
  DINNER: "Solo cena",
  LATE: "Solo dopocena",
};

export const PROMO_TYPE_LABEL: Record<PromoType, string> = {
  FIXED_PRICE: "Prezzo fisso",
  PERCENT_OFF: "Sconto %",
};

/** "€ 30" per un prezzo fisso, "−15%" per uno sconto. */
export function promoValueLabel(promo: Pick<PromoRule, "type" | "value">): string {
  return promo.type === "FIXED_PRICE" ? formatEuro(promo.value) : `−${promo.value}%`;
}

export const PERCENT_MIN = 1;
export const PERCENT_MAX = 90;
export const FIXED_MIN_CENTS = 100;
export const TITLE_MAX = 40;

/**
 * Valore scritto a mano: per il prezzo fisso un importo in euro ("30", "29,50") → centesimi,
 * per lo sconto un intero tra 1 e 90 ("15" o "15%"). null se non valido.
 */
export function parsePromoValue(type: PromoType, text: string): number | null {
  if (type === "FIXED_PRICE") {
    const cents = parseEuro(text);
    return cents != null && cents >= FIXED_MIN_CENTS ? cents : null;
  }
  const m = /^\s*(\d{1,2})\s*%?\s*$/.exec(text);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= PERCENT_MIN && n <= PERCENT_MAX ? n : null;
}

// ───────────────────────── Date nel fuso del locale ─────────────────────────

const MINUTE = 60_000;
const DAY = 86_400_000;

type Parts = { year: number; month: number; day: number; hour: number; minute: number };

const partFormatters = new Map<string, Intl.DateTimeFormat>();

function zonedParts(date: Date, timeZone: string): Parts {
  let fmt = partFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    partFormatters.set(timeZone, fmt);
  }
  const p: Parts = { year: 0, month: 0, day: 0, hour: 0, minute: 0 };
  for (const part of fmt.formatToParts(date)) {
    if (part.type in p) p[part.type as keyof Parts] = Number(part.value);
  }
  p.hour %= 24; // alcuni motori scrivono "24" per la mezzanotte
  return p;
}

const pad = (n: number, len = 2) => String(n).padStart(len, "0");

/** Scarto del fuso rispetto a UTC in quell'istante, in millisecondi (Roma: +1 h d'inverno, +2 h d'estate). */
function offsetAt(t: number, timeZone: string): number {
  const p = zonedParts(new Date(t), timeZone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - (t - (((t % MINUTE) + MINUTE) % MINUTE));
}

/** Istante → valore per <input type="datetime-local">, nel fuso del locale: "2026-12-10T15:00". */
export function toLocalInput(date: Date, timeZone: string): string {
  const p = zonedParts(date, timeZone);
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Valore di <input type="datetime-local"> letto come ora del locale → istante. null se non valido.
 * Cambi d'ora: un orario che non esiste (salto in avanti) slitta in avanti di un'ora,
 * uno che esiste due volte (ritorno all'ora solare) vale la prima volta.
 */
export function fromLocalInput(value: string, timeZone: string): Date | null {
  const m = LOCAL_INPUT.exec(value.trim());
  if (!m) return null;
  const [year, month, day, hour, minute] = m.slice(1, 6).map(Number);
  const asUtc = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(asUtc);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || hour > 23 || minute > 59) {
    return null;
  }
  const before = offsetAt(asUtc - DAY, timeZone);
  const after = offsetAt(asUtc + DAY, timeZone);
  const wanted = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
  const matches = [...new Set([before, after])]
    .map((offset) => asUtc - offset)
    .filter((t) => toLocalInput(new Date(t), timeZone) === wanted);
  if (matches.length > 0) return new Date(Math.min(...matches));
  return new Date(asUtc - before);
}

/** Lo stesso orario locale `days` giorni dopo (non 24 h × giorni: a cavallo del cambio d'ora resta alla stessa ora). */
export function addLocalDays(value: string, days: number, timeZone: string): string | null {
  const m = LOCAL_INPUT.exec(value.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  const shifted = `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${m[4]}:${m[5]}`;
  const instant = fromLocalInput(shifted, timeZone);
  return instant ? toLocalInput(instant, timeZone) : null;
}

export const WEEK_TITLE = "Vino della settimana";

/** "Vino della settimana": da adesso a fra 7 giorni, alla stessa ora. */
export function weekPreset(now: Date, timeZone: string): { startsAt: string; endsAt: string } {
  const startsAt = toLocalInput(now, timeZone);
  return { startsAt, endsAt: addLocalDays(startsAt, 7, timeZone) ?? startsAt };
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

/** "gio 10 dic, 15:00" (con l'anno se diverso da quello di `now`). */
export function formatPromoDate(date: Date, timeZone: string, now: Date): string {
  let fmt = dateFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("it-IT", {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    dateFormatters.set(timeZone, fmt);
  }
  const p: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) p[part.type] = part.value;
  const sameYear = zonedParts(now, timeZone).year === Number(p.year);
  return `${p.weekday} ${p.day} ${p.month}${sameYear ? "" : ` ${p.year}`}, ${p.hour}:${p.minute}`;
}

/** Periodo leggibile: "dal … al …", "dal …", "fino al …" o "Sempre, finché è attiva". */
export function formatPromoWhen(
  promo: Pick<PromoRule, "startsAt" | "endsAt">,
  timeZone: string,
  now: Date,
): string {
  const from = promo.startsAt ? formatPromoDate(promo.startsAt, timeZone, now) : null;
  const to = promo.endsAt ? formatPromoDate(promo.endsAt, timeZone, now) : null;
  if (from && to) return `dal ${from} al ${to}`;
  if (from) return `dal ${from}, senza fine`;
  if (to) return `fino al ${to}`;
  return "Sempre, finché è attiva";
}

// ───────────────────────── Anteprima del prezzo ─────────────────────────

export type PromoPreview = {
  mode: Mode;
  /** Prezzo di listino in quella modalità. */
  listCents: number;
  /** Prezzo con la promo; null se il valore non è ancora valido. */
  promoCents: number | null;
  /** false se la promo non abbassa il prezzo: in carta viene ignorata (5.3). */
  lowers: boolean;
};

/** Prezzo risultante per ogni modalità in cui la promo vale. */
export function previewPromo(
  wine: WinePrices,
  rules: PriceRules,
  promo: { type: PromoType; value: number | null; scope: PromoScope },
): PromoPreview[] {
  const modes: Mode[] = promo.scope === "BOTH" ? ["DINNER", "LATE"] : [promo.scope];
  return modes.map((mode) => {
    const list = listPrice(wine, rules, mode);
    const price = promo.value == null ? null : promoPrice({ type: promo.type, value: promo.value }, list);
    return { mode, listCents: list, promoCents: price, lowers: price != null && price < list };
  });
}
