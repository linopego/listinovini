/**
 * Prezzi nel retro: lettura degli importi scritti a mano, modifiche in blocco, margine.
 * Funzioni pure, usate sia nel browser (anteprime) sia nelle Server Actions (dove si ricalcola tutto).
 */

/** Importo massimo accettato: 100.000 €. */
export const MAX_CENTS = 10_000_000;

/**
 * "50", "50,5", "50,50", "€ 1.200", "1200.00" → centesimi. null se non è un importo valido.
 * Il punto seguito da tre cifre è il separatore delle migliaia (uso italiano).
 */
export function parseEuro(text: string): number | null {
  let s = text.replace(/€|eur|\s/gi, "");
  if (!s) return null;
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isSafeInteger(cents) && cents <= MAX_CENTS ? cents : null;
}

/** Valore per un campo di testo: 5000 → "50", 5050 → "50,50". */
export function euroInput(cents: number | null | undefined): string {
  if (cents == null) return "";
  const euros = Math.trunc(cents / 100);
  const rest = Math.abs(cents % 100);
  return rest === 0 ? String(euros) : `${euros},${String(rest).padStart(2, "0")}`;
}

/** Arrotonda ai 5 € più vicini (metà per eccesso). */
export function roundTo5(cents: number): number {
  return Math.round(cents / 500) * 500;
}

export type BulkChange = {
  kind: "amount" | "percent";
  /** Con segno: centesimi per "amount", punti percentuali per "percent" (+10 = +10%). */
  delta: number;
};

/** Il prezzo minimo che una modifica in blocco può lasciare. */
export const BULK_MIN_CENTS = 500;

/** Nuovo prezzo dopo una modifica in blocco, arrotondato ai 5 €. */
export function bulkPrice(cents: number, change: BulkChange): number {
  const raw = change.kind === "amount" ? cents + change.delta : (cents * (100 + change.delta)) / 100;
  return roundTo5(raw);
}

/** Margine sul prezzo di vendita: importo e percentuale. null senza costo o con prezzo nullo. */
export function margin(priceCents: number, costCents: number | null | undefined): { cents: number; percent: number } | null {
  if (costCents == null || priceCents <= 0) return null;
  const cents = priceCents - costCents;
  return { cents, percent: Math.round((cents / priceCents) * 100) };
}

/** "Bollicine · I Classici" → "bollicine-i-classici". */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
