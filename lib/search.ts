/**
 * Ricerca della vetrina: tutta in memoria, nel browser. Nessuna distinzione
 * di maiuscole e accenti ("perle" trova "Perlé", "cà" trova "Ca'").
 */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’'`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Testo su cui cercare: produttore, luogo, nome, vitigni, regione, annata. */
export function haystack(wine: {
  producer: string;
  origin: string;
  name: string;
  grapes: readonly string[];
  region: string;
  vintage: number | null;
}): string {
  return normalize([wine.producer, wine.origin, wine.name, wine.grapes.join(" "), wine.region, wine.vintage ?? ""].join(" "));
}

/** true se ogni parola cercata compare nel testo (in qualunque ordine). */
export function matches(text: string, query: string): boolean {
  const terms = normalize(query).split(" ").filter(Boolean);
  return terms.every((t) => text.includes(t));
}
