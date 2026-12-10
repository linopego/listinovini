import { describe, expect, it } from "vitest";
import { haystack, matches, normalize } from "./search";

const perle = { producer: "Ferrari", origin: "Trento, Trentino", name: "Trento DOC Perlé Brut", grapes: ["Chardonnay"], region: "Trentino", vintage: null };
const cadelbosco = { producer: "Ca' del Bosco", origin: "Erbusco, Lombardia", name: "Franciacorta DOCG “Cuvée Prestige” 47° Brut", grapes: ["Chardonnay", "Pinot Nero"], region: "Lombardia", vintage: null };
const pepites = { producer: "Christine Nadalie", origin: "Macau, Bordeaux", name: "Château Beau Rivage — Bordeaux Supérieur", grapes: ["Merlot"], region: "Bordeaux", vintage: 2016 };

describe("ricerca", () => {
  it("ignora accenti e maiuscole", () => {
    expect(normalize("PERLÉ Château Cà")).toBe("perle chateau ca");
    expect(matches(haystack(perle), "perle")).toBe(true);
    expect(matches(haystack(pepites), "chateau superieur")).toBe(true);
  });
  it("apostrofi e virgolette non contano", () => {
    expect(matches(haystack(cadelbosco), "ca del bosco")).toBe(true);
    expect(matches(haystack(cadelbosco), "cuvee prestige")).toBe(true);
  });
  it("cerca anche vitigni, regione e annata; tutte le parole devono comparire", () => {
    expect(matches(haystack(cadelbosco), "pinot nero lombardia")).toBe(true);
    expect(matches(haystack(pepites), "2016")).toBe(true);
    expect(matches(haystack(perle), "pinot")).toBe(false);
  });
  it("ricerca vuota trova tutto", () => {
    expect(matches(haystack(perle), "   ")).toBe(true);
  });
});
