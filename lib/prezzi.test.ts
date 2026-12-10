import { describe, expect, it } from "vitest";
import { bulkPrice, euroInput, margin, parseEuro, roundTo5, slugify } from "./prezzi";

describe("parseEuro", () => {
  it("legge gli importi scritti come in Italia", () => {
    expect(parseEuro("50")).toBe(5000);
    expect(parseEuro("50,5")).toBe(5050);
    expect(parseEuro("50,50")).toBe(5050);
    expect(parseEuro("€ 50")).toBe(5000);
    expect(parseEuro(" 1.200 ")).toBe(120000);
    expect(parseEuro("1.200,50")).toBe(120050);
    expect(parseEuro("12.5")).toBe(1250);
    expect(parseEuro("0")).toBe(0);
  });
  it("rifiuta ciò che non è un importo", () => {
    for (const s of ["", "abc", "-5", "5,555", "1,2,3", "50€x", "1e3", "200000"]) expect(parseEuro(s)).toBeNull();
  });
  it("euroInput è il contrario di parseEuro", () => {
    for (const c of [0, 500, 5000, 5050, 5005, 120000]) expect(parseEuro(euroInput(c))).toBe(c);
    expect(euroInput(5050)).toBe("50,50");
    expect(euroInput(null)).toBe("");
  });
});

describe("modifica prezzi in blocco", () => {
  it("arrotonda ai 5 € più vicini", () => {
    expect(roundTo5(5240)).toBe(5000);
    expect(roundTo5(5250)).toBe(5500);
    expect(roundTo5(5499)).toBe(5500);
  });
  it("± importo e ± percentuale", () => {
    expect(bulkPrice(5000, { kind: "amount", delta: 500 })).toBe(5500);
    expect(bulkPrice(5000, { kind: "amount", delta: -300 })).toBe(4500); // 47 → 45
    expect(bulkPrice(5000, { kind: "percent", delta: 10 })).toBe(5500);
    expect(bulkPrice(4200, { kind: "percent", delta: 10 })).toBe(4500); // 46,20 → 45
    expect(bulkPrice(12000, { kind: "percent", delta: -15 })).toBe(10000); // 102 → 100
  });
});

describe("margine e chiavi", () => {
  it("margine in euro e percentuale", () => {
    expect(margin(5000, 2000)).toEqual({ cents: 3000, percent: 60 });
    expect(margin(5000, null)).toBeNull();
    expect(margin(5000, 6000)).toEqual({ cents: -1000, percent: -20 });
  });
  it("slugify", () => {
    expect(slugify("Bollicine · Pépites de France")).toBe("bollicine-pepites-de-france");
    expect(slugify("  Rossi  ")).toBe("rossi");
  });
});
