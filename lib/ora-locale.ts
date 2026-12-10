/**
 * Date e ore nel fuso del locale, senza librerie: solo Intl.
 *
 * Funzioni pure. Il formato "2026-12-10T15:00" è quello di <input type="datetime-local">;
 * "2026-12-10" quello di <input type="date">.
 */

const MINUTE = 60_000;
const DAY = 86_400_000;

export type LocalParts = { year: number; month: number; day: number; hour: number; minute: number };

const partFormatters = new Map<string, Intl.DateTimeFormat>();

/** Data e ora locali (fuso del locale) di un istante. */
export function localParts(date: Date, timeZone: string): LocalParts {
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
  const p: LocalParts = { year: 0, month: 0, day: 0, hour: 0, minute: 0 };
  for (const part of fmt.formatToParts(date)) {
    if (part.type in p) p[part.type as keyof LocalParts] = Number(part.value);
  }
  p.hour %= 24; // alcuni motori scrivono "24" per la mezzanotte
  return p;
}

const pad = (n: number, len = 2) => String(n).padStart(len, "0");

/** Scarto del fuso rispetto a UTC in quell'istante, in millisecondi (Roma: +1 h d'inverno, +2 h d'estate). */
function offsetAt(t: number, timeZone: string): number {
  const p = localParts(new Date(t), timeZone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - (t - (((t % MINUTE) + MINUTE) % MINUTE));
}

/** Istante → valore per <input type="datetime-local">, nel fuso del locale: "2026-12-10T15:00". */
export function toLocalInput(date: Date, timeZone: string): string {
  const p = localParts(date, timeZone);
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
