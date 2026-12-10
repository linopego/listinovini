/**
 * Movimenti e riordino (punto 7.6): periodi, giornata di servizio, etichette, testo da copiare.
 *
 * Solo funzioni pure: `now`, fuso e orari arrivano da fuori.
 *
 * Giornata di servizio: per un locale con dopocena fino all'alba, una bottiglia venduta all'1:30
 * appartiene alla sera prima. La giornata parte quindi dall'ora di fine del dopocena
 * (es. 06:00 → 06:00 del giorno dopo); se quell'ora è dopo mezzogiorno si usa la mezzanotte.
 */
import { isValidHHmm, parseHHmm } from "@/lib/listino";
import { fromLocalInput, localParts } from "@/lib/ora-locale";

// ───────────────────────── Giorni ─────────────────────────

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad = (n: number, len = 2) => String(n).padStart(len, "0");

/** true per una data reale nel formato "2026-12-10". */
export function isValidDay(day: string): boolean {
  const m = DAY_RE.exec(day);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

function dayToUtc(day: string): Date {
  const m = DAY_RE.exec(day);
  if (!m) throw new Error(`Data non valida: "${day}"`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function utcToDay(d: Date): string {
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** "2026-12-10" + n giorni (di calendario). */
export function addDays(day: string, n: number): string {
  const d = dayToUtc(day);
  d.setUTCDate(d.getUTCDate() + n);
  return utcToDay(d);
}

function daysBetween(a: string, b: string): number {
  return Math.round((dayToUtc(b).getTime() - dayToUtc(a).getTime()) / 86_400_000);
}

/** Ora d'inizio della giornata di servizio: la fine del dopocena se è prima di mezzogiorno, altrimenti mezzanotte. */
export function dayBoundary(lateEndsAt: string): string {
  return isValidHHmm(lateEndsAt) && parseHHmm(lateEndsAt) < 12 * 60 ? lateEndsAt : "00:00";
}

/** Giornata di servizio di un istante: prima dell'ora di confine vale ancora il giorno prima. */
export function serviceDay(instant: Date, timeZone: string, boundary: string): string {
  const p = localParts(instant, timeZone);
  const day = `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`;
  return p.hour * 60 + p.minute < parseHHmm(boundary) ? addDays(day, -1) : day;
}

/** Istanti [from, to) che coprono le giornate di servizio da `fromDay` a `toDay` comprese. */
export function dayRange(fromDay: string, toDay: string, timeZone: string, boundary: string): { from: Date; to: Date } {
  const from = fromLocalInput(`${fromDay}T${boundary}`, timeZone);
  const to = fromLocalInput(`${addDays(toDay, 1)}T${boundary}`, timeZone);
  if (!from || !to) throw new Error("Intervallo non valido");
  return { from, to };
}

const dayFormatter = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });
const monthFormatter = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", month: "long", year: "numeric" });

/** "gio 10 dic" (con l'anno se diverso da quello di `today`). */
export function formatDay(day: string, today: string): string {
  const p: Record<string, string> = {};
  for (const part of dayFormatter.formatToParts(dayToUtc(day))) p[part.type] = part.value;
  return `${p.weekday} ${p.day} ${p.month}${day.slice(0, 4) === today.slice(0, 4) ? "" : ` ${p.year}`}`;
}

/** "Giovedì 10 dicembre", per le intestazioni del registro. */
export function formatDayLong(day: string, today: string): string {
  const d = dayToUtc(day);
  const text = new Intl.DateTimeFormat("it-IT", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  }).format(d);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ───────────────────────── Periodi ─────────────────────────

export type PeriodKey = "oggi" | "ieri" | "7g" | "30g" | "mese" | "mese-scorso" | "date";

export const PERIOD_PRESETS: { key: Exclude<PeriodKey, "date">; label: string }[] = [
  { key: "oggi", label: "Oggi" },
  { key: "ieri", label: "Ieri" },
  { key: "7g", label: "7 giorni" },
  { key: "30g", label: "30 giorni" },
  { key: "mese", label: "Questo mese" },
  { key: "mese-scorso", label: "Mese scorso" },
];

export const DEFAULT_PERIOD: PeriodKey = "7g";
/** Al massimo un anno per volta: oltre, l'elenco non servirebbe più a niente sul telefono. */
export const MAX_PERIOD_DAYS = 366;

export type Period = {
  key: PeriodKey;
  /** Prima e ultima giornata di servizio comprese ("2026-12-01", "2026-12-07"). */
  fromDay: string;
  toDay: string;
  from: Date;
  to: Date;
  /** "Ultimi 7 giorni · dal ven 4 dic al gio 10 dic". */
  label: string;
};

/** Periodo dai parametri dell'indirizzo (?periodo=7g oppure ?periodo=date&dal=…&al=…). Valori non validi → 7 giorni. */
export function resolvePeriod(
  input: { periodo?: string | null; dal?: string | null; al?: string | null },
  now: Date,
  timeZone: string,
  boundary: string,
): Period {
  const today = serviceDay(now, timeZone, boundary);
  let key = (input.periodo ?? DEFAULT_PERIOD) as PeriodKey;
  let fromDay: string;
  let toDay: string;
  let name: string;

  if (key === "date" && input.dal && isValidDay(input.dal) && (!input.al || isValidDay(input.al))) {
    fromDay = input.dal;
    toDay = input.al || input.dal;
    if (fromDay > toDay) [fromDay, toDay] = [toDay, fromDay];
    if (daysBetween(fromDay, toDay) >= MAX_PERIOD_DAYS) fromDay = addDays(toDay, -(MAX_PERIOD_DAYS - 1));
    name = fromDay === toDay ? formatDay(fromDay, today) : "Date scelte";
  } else {
    if (!PERIOD_PRESETS.some((p) => p.key === key)) key = DEFAULT_PERIOD;
    const first = `${today.slice(0, 7)}-01`;
    switch (key) {
      case "oggi":
        [fromDay, toDay, name] = [today, today, "Oggi"];
        break;
      case "ieri":
        [fromDay, toDay, name] = [addDays(today, -1), addDays(today, -1), "Ieri"];
        break;
      case "30g":
        [fromDay, toDay, name] = [addDays(today, -29), today, "Ultimi 30 giorni"];
        break;
      case "mese":
        [fromDay, toDay, name] = [first, today, "Questo mese"];
        break;
      case "mese-scorso": {
        const lastOfPrev = addDays(first, -1);
        const month = monthFormatter.format(dayToUtc(lastOfPrev));
        [fromDay, toDay, name] = [`${lastOfPrev.slice(0, 7)}-01`, lastOfPrev, month.charAt(0).toUpperCase() + month.slice(1)];
        break;
      }
      default:
        key = "7g";
        [fromDay, toDay, name] = [addDays(today, -6), today, "Ultimi 7 giorni"];
    }
  }

  const span = fromDay === toDay ? formatDay(fromDay, today) : `dal ${formatDay(fromDay, today)} al ${formatDay(toDay, today)}`;
  const label = name === span ? name : `${name} · ${span}`;
  return { key, fromDay, toDay, ...dayRange(fromDay, toDay, timeZone, boundary), label };
}

// ───────────────────────── Motivi ─────────────────────────

export type Reason = "SALE" | "RESTOCK" | "ADJUSTMENT" | "LOSS";

export const REASON_LABEL: Record<Reason, string> = {
  SALE: "Vendita",
  RESTOCK: "Carico",
  ADJUSTMENT: "Rettifica da conta",
  LOSS: "Rottura / omaggio",
};

export const REASON_FILTERS: { key: Reason; label: string }[] = [
  { key: "SALE", label: "Vendite" },
  { key: "RESTOCK", label: "Carichi" },
  { key: "ADJUSTMENT", label: "Rettifiche" },
  { key: "LOSS", label: "Rotture e omaggi" },
];

export function parseReason(value: string | null | undefined): Reason | null {
  return value === "SALE" || value === "RESTOCK" || value === "ADJUSTMENT" || value === "LOSS" ? value : null;
}

/** "+6", "−1" (segno meno tipografico), "0". */
export function formatDelta(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0";
}

// ───────────────────────── Da riordinare ─────────────────────────

export type ReorderWine = { id: string; label: string };
export type ReorderGroup = { producer: string; wines: ReorderWine[] };

/**
 * Elenco in testo semplice da incollare in WhatsApp o in una mail:
 *
 *   Da riordinare · La Casa dei Gelsi · 10/12/2026
 *
 *   Maison Lallier
 *   - Champagne R.21 “Réflexion” Brut — 6 bottiglie
 *
 * Le quantità sono facoltative: senza, resta solo il nome del vino.
 */
export function reorderText(
  groups: readonly ReorderGroup[],
  opts: { venueName: string; date: string; quantities?: Readonly<Record<string, number | undefined>> },
): string {
  const lines = [`Da riordinare · ${opts.venueName} · ${opts.date}`];
  for (const g of groups) {
    if (g.wines.length === 0) continue;
    lines.push("", g.producer);
    for (const w of g.wines) {
      const q = opts.quantities?.[w.id];
      lines.push(q && q > 0 ? `- ${w.label} — ${q} ${q === 1 ? "bottiglia" : "bottiglie"}` : `- ${w.label}`);
    }
  }
  return lines.join("\n");
}

const numericDate = new Map<string, Intl.DateTimeFormat>();

/** "10/12/2026" nel fuso del locale. */
export function formatNumericDate(instant: Date, timeZone: string): string {
  let fmt = numericDate.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("it-IT", { timeZone, day: "2-digit", month: "2-digit", year: "numeric" });
    numericDate.set(timeZone, fmt);
  }
  return fmt.format(instant);
}
