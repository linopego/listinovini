import { describe, expect, it } from "vitest";
import wines from "@/prisma/wines.json";
import {
  FIXED_LISTS,
  fixedFromPath,
  magnumsAtDouble,
  natalePrices,
  withExtra,
  displayName,
  formatEuro,
  formatLabel,
  isInWindow,
  isPromoRunning,
  latePrice,
  listPrice,
  localMinutes,
  nextChangeAt,
  nextLocalTime,
  parseHHmm,
  promoPrice,
  resolveListino,
  resolveMode,
  resolvePrice,
  visibility,
  type ListinoSection,
  type ListinoWine,
  type ModeRules,
  type PriceRules,
  type PromoRule,
  type PublicListino,
  type PublicWine,
  type StockRules,
  type VenueRules,
} from "./listino";

// Orari locali di Rosà espressi con l'offset esplicito: +01:00 d'inverno, +02:00 d'estate.
const at = (iso: string) => new Date(iso);

const AUTO: ModeRules = { listMode: "AUTO", lateStartsAt: "23:30", lateEndsAt: "06:00", timezone: "Europe/Rome" };
const PRICES: PriceRules = { lateThresholdCents: 5000, lateMarkupLowCents: 1500, lateMarkupHighCents: 2000 };
const STOCK: StockRules = { lowStockAt: 2, hideWhenOut: true };
const VENUE: VenueRules = { ...AUTO, ...PRICES, ...STOCK };

const euro = (n: number) => n * 100;

function promo(over: Partial<PromoRule> = {}): PromoRule {
  return {
    id: "p1",
    title: "Vino della settimana",
    type: "FIXED_PRICE",
    value: euro(30),
    scope: "BOTH",
    startsAt: null,
    endsAt: null,
    isActive: true,
    ...over,
  };
}

// ───────────────────────── 5.1 ─────────────────────────

describe("5.1 Modalità cena / dopocena", () => {
  it.each([
    ["23:29", "DINNER"],
    ["23:30", "LATE"],
    ["02:00", "LATE"],
    ["05:59", "LATE"],
    ["06:00", "DINNER"],
  ] as const)("AUTO 23:30 → 06:00, alle %s è %s (inverno)", (hhmm, expected) => {
    const day = hhmm < "12:00" ? "2026-12-11" : "2026-12-10";
    expect(resolveMode(AUTO, at(`${day}T${hhmm}:00+01:00`))).toEqual({ mode: expected, forced: false });
  });

  it.each([
    ["23:29", "DINNER"],
    ["23:30", "LATE"],
    ["05:59", "LATE"],
    ["06:00", "DINNER"],
  ] as const)("AUTO 23:30 → 06:00, alle %s è %s (ora legale)", (hhmm, expected) => {
    const day = hhmm < "12:00" ? "2026-07-11" : "2026-07-10";
    expect(resolveMode(AUTO, at(`${day}T${hhmm}:00+02:00`)).mode).toBe(expected);
  });

  it("conta i secondi: 23:29:59 è ancora cena", () => {
    expect(resolveMode(AUTO, at("2026-12-10T23:29:59+01:00")).mode).toBe("DINNER");
  });

  it("forzata a mano ignora l'orario", () => {
    const night = at("2026-12-11T02:00:00+01:00");
    const noon = at("2026-12-10T12:00:00+01:00");
    expect(resolveMode({ ...AUTO, listMode: "DINNER" }, night)).toEqual({ mode: "DINNER", forced: true });
    expect(resolveMode({ ...AUTO, listMode: "LATE" }, noon)).toEqual({ mode: "LATE", forced: true });
  });

  it("intervallo che non scavalca la mezzanotte", () => {
    const rules: ModeRules = { ...AUTO, lateStartsAt: "21:00", lateEndsAt: "23:00" };
    expect(resolveMode(rules, at("2026-12-10T20:59:00+01:00")).mode).toBe("DINNER");
    expect(resolveMode(rules, at("2026-12-10T21:00:00+01:00")).mode).toBe("LATE");
    expect(resolveMode(rules, at("2026-12-10T22:59:00+01:00")).mode).toBe("LATE");
    expect(resolveMode(rules, at("2026-12-10T23:00:00+01:00")).mode).toBe("DINNER");
  });

  it("inizio uguale alla fine: il dopocena automatico non scatta mai", () => {
    expect(isInWindow(parseHHmm("02:00"), parseHHmm("06:00"), parseHHmm("06:00"))).toBe(false);
  });

  it("ora locale nel fuso del locale, non in quello del server", () => {
    expect(localMinutes(at("2026-12-10T22:30:00Z"), "Europe/Rome")).toBe(23 * 60 + 30);
    expect(localMinutes(at("2026-07-10T21:30:00Z"), "Europe/Rome")).toBe(23 * 60 + 30);
    expect(localMinutes(at("2026-12-10T23:00:00Z"), "Europe/Rome")).toBe(0);
  });

  it("rifiuta orari malformati", () => {
    expect(() => parseHHmm("24:00")).toThrow();
    expect(() => parseHHmm("7:30")).toThrow();
    expect(parseHHmm("00:00")).toBe(0);
  });
});

// ───────────────────────── 5.2 ─────────────────────────

describe("5.2 Prezzo di listino", () => {
  it.each([
    [20, 35],
    [45, 60],
    [50, 70],
    [55, 75],
    [750, 770],
  ])("cena € %i → dopocena € %i", (dinner, late) => {
    const wine = { priceCents: euro(dinner), latePriceCents: null };
    expect(listPrice(wine, PRICES, "DINNER")).toBe(euro(dinner));
    expect(listPrice(wine, PRICES, "LATE")).toBe(euro(late));
  });

  it("49,99 € è sotto soglia", () => {
    expect(latePrice({ priceCents: 4999, latePriceCents: null }, PRICES)).toBe(4999 + 1500);
  });

  it("il prezzo dopocena forzato vince sulla regola", () => {
    const wine = { priceCents: euro(50), latePriceCents: euro(65) };
    expect(listPrice(wine, PRICES, "LATE")).toBe(euro(65));
    expect(listPrice(wine, PRICES, "DINNER")).toBe(euro(50));
  });

  it("riproduce la carta stampata: 61 vini, 8.040 € cena, 9.140 € dopocena", () => {
    const list = wines.wines.map((w) => ({ priceCents: w.priceCents, latePriceCents: null }));
    const sum = (mode: "DINNER" | "LATE") => list.reduce((s, w) => s + listPrice(w, PRICES, mode), 0);
    expect(list).toHaveLength(61);
    expect(sum("DINNER")).toBe(euro(8040));
    expect(sum("LATE")).toBe(euro(9140));
  });
});

// ───────────────────────── 5.3 ─────────────────────────

describe("5.3 Promo", () => {
  const now = at("2026-12-10T20:00:00+01:00");
  const wine35 = { priceCents: euro(35), latePriceCents: null };

  describe("in corso", () => {
    it("attiva e senza finestra", () => {
      expect(isPromoRunning(promo(), "DINNER", now)).toBe(true);
    });
    it("disattivata", () => {
      expect(isPromoRunning(promo({ isActive: false }), "DINNER", now)).toBe(false);
    });
    it("finestra: inizio incluso, fine esclusa", () => {
      const p = promo({ startsAt: now, endsAt: at("2026-12-17T20:00:00+01:00") });
      expect(isPromoRunning(p, "DINNER", at("2026-12-10T19:59:59+01:00"))).toBe(false);
      expect(isPromoRunning(p, "DINNER", now)).toBe(true);
      expect(isPromoRunning(p, "DINNER", at("2026-12-17T19:59:59+01:00"))).toBe(true);
      expect(isPromoRunning(p, "DINNER", at("2026-12-17T20:00:00+01:00"))).toBe(false);
    });
    it("estremi nulli = aperti", () => {
      expect(isPromoRunning(promo({ endsAt: at("2027-01-01T00:00:00Z") }), "DINNER", now)).toBe(true);
      expect(isPromoRunning(promo({ startsAt: at("2026-01-01T00:00:00Z") }), "DINNER", now)).toBe(true);
    });
    it("modalità: BOTH sempre, altrimenti solo la sua", () => {
      expect(isPromoRunning(promo({ scope: "BOTH" }), "LATE", now)).toBe(true);
      expect(isPromoRunning(promo({ scope: "DINNER" }), "DINNER", now)).toBe(true);
      expect(isPromoRunning(promo({ scope: "DINNER" }), "LATE", now)).toBe(false);
      expect(isPromoRunning(promo({ scope: "LATE" }), "DINNER", now)).toBe(false);
    });
  });

  it("FIXED_PRICE: il prezzo promo è value", () => {
    const r = resolvePrice(wine35, PRICES, [promo({ value: euro(30) })], "DINNER", now);
    expect(r).toEqual({ listPriceCents: euro(35), finalPriceCents: euro(30), promo: { id: "p1", title: "Vino della settimana" } });
  });

  it("PERCENT_OFF: sul listino della modalità corrente, arrotondato all'euro (15% su 35 € → 30 €)", () => {
    expect(promoPrice({ type: "PERCENT_OFF", value: 15 }, euro(35))).toBe(euro(30));
    // Dopocena: un vino da 20 € a cena costa 35 €; il 15% si applica ai 35 €.
    const wine20 = { priceCents: euro(20), latePriceCents: null };
    const r = resolvePrice(wine20, PRICES, [promo({ type: "PERCENT_OFF", value: 15 })], "LATE", now);
    expect(r.listPriceCents).toBe(euro(35));
    expect(r.finalPriceCents).toBe(euro(30));
  });

  it("PERCENT_OFF: arrotondamento a metà per eccesso", () => {
    expect(promoPrice({ type: "PERCENT_OFF", value: 10 }, euro(45))).toBe(euro(41)); // 40,50 → 41
    expect(promoPrice({ type: "PERCENT_OFF", value: 10 }, euro(44))).toBe(euro(40)); // 39,60 → 40
  });

  it("più promo in corso: vince il prezzo più basso", () => {
    const promos = [
      promo({ id: "a", title: "A", value: euro(32) }),
      promo({ id: "b", title: "B", type: "PERCENT_OFF", value: 20 }), // 28 €
      promo({ id: "c", title: "C", value: euro(29) }),
    ];
    const r = resolvePrice(wine35, PRICES, promos, "DINNER", now);
    expect(r.finalPriceCents).toBe(euro(28));
    expect(r.promo?.id).toBe("b");
  });

  it("una promo che non abbassa il prezzo viene ignorata", () => {
    for (const p of [promo({ value: euro(35) }), promo({ value: euro(40) })]) {
      const r = resolvePrice(wine35, PRICES, [p], "DINNER", now);
      expect(r).toEqual({ listPriceCents: euro(35), finalPriceCents: euro(35), promo: null });
    }
    // 1% su 35 € = 34,65 → arrotondato a 35 €: non abbassa, ignorata.
    expect(resolvePrice(wine35, PRICES, [promo({ type: "PERCENT_OFF", value: 1 })], "DINNER", now).promo).toBeNull();
  });

  it("promo non in corso o fuori modalità: prezzo di listino", () => {
    const promos = [promo({ isActive: false }), promo({ id: "x", scope: "LATE" })];
    expect(resolvePrice(wine35, PRICES, promos, "DINNER", now).promo).toBeNull();
  });

  it("valori non validi vengono ignorati", () => {
    expect(promoPrice({ type: "PERCENT_OFF", value: 0 }, euro(35))).toBeNull();
    expect(promoPrice({ type: "PERCENT_OFF", value: 100 }, euro(35))).toBeNull();
    expect(promoPrice({ type: "FIXED_PRICE", value: -100 }, euro(35))).toBeNull();
  });
});

// ───────────────────────── 5.4 ─────────────────────────

describe("5.4 Visibilità e giacenza", () => {
  const base = { isActive: true, trackStock: true, stock: 10, lowStockAt: null };

  it("isActive = false → nascosto", () => {
    expect(visibility({ ...base, isActive: false }, STOCK)).toEqual({ visible: false });
    expect(visibility({ ...base, isActive: false, trackStock: false }, STOCK)).toEqual({ visible: false });
  });

  it("trackStock = false → visibile, nessuna etichetta, anche a giacenza 0", () => {
    expect(visibility({ ...base, trackStock: false, stock: 0 }, STOCK)).toEqual({ visible: true, badge: null });
  });

  it("giacenza 0 con hideWhenOut → nascosto", () => {
    expect(visibility({ ...base, stock: 0 }, { ...STOCK, hideWhenOut: true })).toEqual({ visible: false });
  });

  it("giacenza 0 senza hideWhenOut → visibile, Esaurito", () => {
    expect(visibility({ ...base, stock: 0 }, { ...STOCK, hideWhenOut: false })).toEqual({ visible: true, badge: "SOLD_OUT" });
  });

  it("giacenza ≤ soglia del locale → Ultime bottiglie", () => {
    expect(visibility({ ...base, stock: 2 }, STOCK)).toEqual({ visible: true, badge: "LOW_STOCK" });
    expect(visibility({ ...base, stock: 1 }, STOCK)).toEqual({ visible: true, badge: "LOW_STOCK" });
    expect(visibility({ ...base, stock: 3 }, STOCK)).toEqual({ visible: true, badge: null });
  });

  it("la soglia del vino vince su quella del locale", () => {
    expect(visibility({ ...base, stock: 5, lowStockAt: 6 }, STOCK)).toEqual({ visible: true, badge: "LOW_STOCK" });
    expect(visibility({ ...base, stock: 2, lowStockAt: 0 }, STOCK)).toEqual({ visible: true, badge: null });
  });
});

// ───────────────────────── Nome e prezzo ─────────────────────────

describe("Nome composto e prezzo", () => {
  it("name + annata + formato", () => {
    expect(displayName({ name: "Champagne Brut Prestige", vintage: null, sizeMl: 750 })).toBe("Champagne Brut Prestige");
    expect(displayName({ name: "Champagne Brut Prestige", vintage: null, sizeMl: 1500 })).toBe("Champagne Brut Prestige Magnum");
    expect(displayName({ name: "Champagne Brut Prestige", vintage: null, sizeMl: 3000 })).toBe("Champagne Brut Prestige Jeroboam 3L");
    expect(displayName({ name: "Champagne Vintage Brut", vintage: 2015, sizeMl: 750 })).toBe("Champagne Vintage Brut 2015");
  });

  it("formati non previsti in cl o L", () => {
    expect(formatLabel(375)).toBe("37,5 cl");
    expect(formatLabel(5000)).toBe("5 L");
  });

  it("€ 50: simbolo, spazio, nessun decimale", () => {
    expect(formatEuro(euro(50))).toBe("€ 50");
    expect(formatEuro(euro(770))).toBe("€ 770");
    expect(formatEuro(4250)).toBe("€ 42,50");
  });
});

// ───────────────────────── Prossimo cambiamento ─────────────────────────

describe("Prossimo cambiamento", () => {
  it("in AUTO: prossimo inizio o fine del dopocena", () => {
    expect(nextChangeAt(AUTO, [], at("2026-12-10T20:00:00+01:00"))).toEqual(at("2026-12-10T23:30:00+01:00"));
    expect(nextChangeAt(AUTO, [], at("2026-12-10T23:30:00+01:00"))).toEqual(at("2026-12-11T06:00:00+01:00"));
    expect(nextChangeAt(AUTO, [], at("2026-12-11T06:00:00+01:00"))).toEqual(at("2026-12-11T23:30:00+01:00"));
  });

  it("mai nel passato né adesso", () => {
    const now = at("2026-12-10T23:29:59.500+01:00");
    expect(nextChangeAt(AUTO, [], now)).toEqual(at("2026-12-10T23:30:00+01:00"));
  });

  it("notte del ritorno all'ora solare (25/10/2026): 7 ore e mezza tra 23:30 e 06:00", () => {
    const next = nextChangeAt(AUTO, [], at("2026-10-24T23:30:00+02:00"));
    expect(next).toEqual(at("2026-10-25T06:00:00+01:00"));
    expect(resolveMode(AUTO, at("2026-10-25T05:59:00+01:00")).mode).toBe("LATE");
    expect(resolveMode(AUTO, next!).mode).toBe("DINNER");
  });

  it("notte del passaggio all'ora legale (29/03/2026): 5 ore e mezza tra 23:30 e 06:00", () => {
    expect(nextChangeAt(AUTO, [], at("2026-03-28T23:30:00+01:00"))).toEqual(at("2026-03-29T06:00:00+02:00"));
  });

  it("orario che non esiste quel giorno (02:30 il 29/03/2026): scatta alle 03:00", () => {
    expect(nextLocalTime(at("2026-03-29T01:00:00+01:00"), "Europe/Rome", "02:30")).toEqual(at("2026-03-29T03:00:00+02:00"));
  });

  it("forzata a mano: contano solo le promo", () => {
    const forced: ModeRules = { ...AUTO, listMode: "DINNER" };
    expect(nextChangeAt(forced, [], at("2026-12-10T20:00:00+01:00"))).toBeNull();
    const promos = [
      promo({ id: "a", startsAt: at("2026-12-12T12:00:00+01:00"), endsAt: at("2026-12-19T12:00:00+01:00") }),
      promo({ id: "b", startsAt: at("2026-12-01T12:00:00+01:00"), endsAt: at("2026-12-11T18:00:00+01:00") }),
      promo({ id: "c", isActive: false, startsAt: at("2026-12-10T21:00:00+01:00") }),
    ];
    expect(nextChangeAt(forced, promos, at("2026-12-10T20:00:00+01:00"))).toEqual(at("2026-12-11T18:00:00+01:00"));
  });

  it("vince l'evento più vicino tra modalità e promo", () => {
    const promos = [promo({ startsAt: at("2026-12-10T22:00:00+01:00") })];
    expect(nextChangeAt(AUTO, promos, at("2026-12-10T20:00:00+01:00"))).toEqual(at("2026-12-10T22:00:00+01:00"));
  });
});

// ───────────────────────── Vetrina ─────────────────────────

describe("resolveListino: dati per la vetrina", () => {
  const sections: ListinoSection[] = [
    { id: "s-rossi", key: "rossi", title: "Rossi", subtitle: null, sortOrder: 90 },
    { id: "s-bolle", key: "bollicine", title: "Bollicine", subtitle: "I Classici", sortOrder: 10 },
    { id: "s-vuota", key: "bianchi", title: "Bianchi", subtitle: null, sortOrder: 70 },
  ];

  function wine(over: Partial<ListinoWine> & Pick<ListinoWine, "id" | "sectionId">): ListinoWine {
    return {
      sortOrder: 10,
      producer: "Produttore",
      origin: "Luogo",
      region: "Regione",
      country: "IT",
      name: "Vino",
      vintage: null,
      sizeMl: 750,
      grapes: ["Uva"],
      description: null,
      featured: false,
      priceCents: euro(40),
      latePriceCents: null,
      isActive: true,
      trackStock: false,
      stock: 0,
      lowStockAt: null,
      promoIds: [],
      ...over,
    };
  }

  const list = [
    wine({ id: "w-barolo", sectionId: "s-rossi", sortOrder: 20, name: "Barolo", priceCents: euro(60), featured: true }),
    wine({ id: "w-chianti", sectionId: "s-rossi", sortOrder: 10, name: "Chianti", priceCents: euro(35), promoIds: ["promo"] }),
    wine({ id: "w-taitt", sectionId: "s-bolle", name: "Brut Prestige", sizeMl: 1500, priceCents: euro(180), trackStock: true, stock: 1 }),
    wine({ id: "w-nascosto", sectionId: "s-vuota", isActive: false }),
    wine({ id: "w-finito", sectionId: "s-vuota", trackStock: true, stock: 0 }),
  ];
  const promos = [promo({ id: "promo", title: "Vino della settimana", value: euro(30), scope: "BOTH" })];
  const dinner = at("2026-12-10T20:00:00+01:00");
  const late = at("2026-12-11T01:00:00+01:00");

  it("sezioni in ordine di carta, vini per sortOrder; sezione senza vini visibili omessa", () => {
    const r = resolveListino({ venue: VENUE, sections, wines: list, promos, now: dinner });
    expect(r.sections.map((s) => s.key)).toEqual(["bollicine", "rossi"]);
    expect(r.sections[1].wines.map((w) => w.id)).toEqual(["w-chianti", "w-barolo"]);
  });

  it("prezzi, formato, promo ed etichette già risolti", () => {
    const r = resolveListino({ venue: VENUE, sections, wines: list, promos, now: dinner });
    const [taitt] = r.sections[0].wines;
    const [chianti, barolo] = r.sections[1].wines;
    expect(r.mode).toBe("DINNER");
    expect(taitt).toMatchObject({ format: "Magnum", largeFormat: true, priceCents: euro(180), badge: "LOW_STOCK", listPriceCents: null });
    expect(chianti).toMatchObject({ priceCents: euro(30), listPriceCents: euro(35), promoTitle: "Vino della settimana" });
    expect(barolo).toMatchObject({ priceCents: euro(60), listPriceCents: null, promoTitle: null, badge: null });
  });

  it("in dopocena i prezzi sono quelli maggiorati", () => {
    const r = resolveListino({ venue: VENUE, sections, wines: list, promos, now: late });
    expect(r.mode).toBe("LATE");
    const prices = Object.fromEntries(r.sections.flatMap((s) => s.wines).map((w) => [w.id, [w.priceCents, w.listPriceCents]]));
    expect(prices).toEqual({
      "w-taitt": [euro(200), null],
      "w-chianti": [euro(30), euro(50)],
      "w-barolo": [euro(80), null],
    });
  });

  it("In evidenza: vini featured e in promo, nell'ordine di carta", () => {
    const r = resolveListino({ venue: VENUE, sections, wines: list, promos, now: dinner });
    expect(r.highlights.map((w) => w.id)).toEqual(["w-chianti", "w-barolo"]);
  });

  it("al browser non arrivano costo, giacenza, soglie né il prezzo dell'altra modalità", () => {
    const withPrivate = list.map((w) => ({ ...w, costCents: 1234, latePriceCents: euro(99), lowStockAt: 7, stock: 50 }));
    const r = resolveListino({ venue: VENUE, sections, wines: withPrivate, promos, now: dinner });
    const json = JSON.stringify(r);
    for (const key of ["costCents", "stock", "lowStockAt", "latePriceCents", "trackStock", "isActive", "promoIds", "hideWhenOut", "sortOrder"]) {
      expect(json).not.toContain(`"${key}"`);
    }
    expect(json).not.toContain(String(euro(99)));
    const keys = new Set(r.sections.flatMap((s) => s.wines).flatMap((w) => Object.keys(w)));
    expect([...keys].sort()).toEqual(
      [
        "badge", "country", "description", "featured", "format", "grapes", "id", "largeFormat",
        "listPriceCents", "name", "origin", "priceCents", "producer", "promoTitle", "region", "vintage",
      ].sort(),
    );
  });

  it("indica quando ricaricare la pagina", () => {
    const r = resolveListino({ venue: VENUE, sections, wines: list, promos, now: dinner });
    expect(r.nextChangeAt).toBe(at("2026-12-10T23:30:00+01:00").toISOString());
  });

  it("QR del dopocena alle 19: dopocena, prezzi maggiorati, nessun cambio automatico", () => {
    const seven = at("2026-12-10T19:00:00+01:00");
    const r = resolveListino({ venue: { ...VENUE, listMode: "LATE" }, sections, wines: list, promos, now: seven });
    expect(r.mode).toBe("LATE");
    expect(r.sections[1].wines.find((w) => w.id === "w-barolo")?.priceCents).toBe(euro(80));
    expect(r.nextChangeAt).toBeNull();
  });

  it("QR della cena all'una di notte: resta cena", () => {
    const r = resolveListino({ venue: { ...VENUE, listMode: "DINNER" }, sections, wines: list, promos, now: late });
    expect(r.mode).toBe("DINNER");
    expect(r.sections[1].wines.find((w) => w.id === "w-barolo")?.priceCents).toBe(euro(60));
  });
});

describe("Listini con indirizzo fisso", () => {
  it("cena, dopocena e natale, con qualche variante di scrittura", () => {
    expect(fixedFromPath("cena")).toBe(FIXED_LISTS.cena);
    expect(fixedFromPath("dopocena")).toBe(FIXED_LISTS.dopocena);
    expect(fixedFromPath("Dopo-Cena")).toBe(FIXED_LISTS.dopocena);
    expect(fixedFromPath("natale")).toBe(FIXED_LISTS.natale);
    expect(fixedFromPath("aperitivo-di-natale")).toBe(FIXED_LISTS.natale);
    expect(fixedFromPath("pranzo")).toBeNull();
    expect(fixedFromPath("constructor")).toBeNull();
    expect(fixedFromPath("")).toBeNull();
  });

  it("cena e dopocena senza aumenti; natale è il dopocena + 10 €", () => {
    expect(FIXED_LISTS.cena).toMatchObject({ mode: "DINNER", extraCents: 0 });
    expect(FIXED_LISTS.dopocena).toMatchObject({ mode: "LATE", extraCents: 0 });
    expect(FIXED_LISTS.natale).toMatchObject({ mode: "LATE", extraCents: 1000 });
  });

  it("withExtra alza ogni prezzo, anche in evidenza e in promo, senza toccare l'originale", () => {
    const wine = (id: string, priceCents: number, listPriceCents: number | null) => ({ id, priceCents, listPriceCents }) as PublicWine;
    const base: PublicListino = {
      mode: "LATE",
      nextChangeAt: null,
      sections: [{ key: "rossi", title: "Rossi", subtitle: null, wines: [wine("a", 8000, null), wine("b", 3000, 5000)] }],
      highlights: [wine("b", 3000, 5000)],
    };
    const r = withExtra(base, 1000);
    expect(r.sections[0].wines.map((w) => [w.priceCents, w.listPriceCents])).toEqual([[9000, null], [4000, 6000]]);
    expect(r.highlights[0]).toMatchObject({ priceCents: 4000, listPriceCents: 6000 });
    expect(base.sections[0].wines[0].priceCents).toBe(8000);
    expect(withExtra(base, 0)).toBe(base);
    // Una magnum al doppio della bottiglia aumenta del doppio
    expect(withExtra(base, 1000, new Set(["a"])).sections[0].wines.map((w) => w.priceCents)).toEqual([10000, 4000]);
  });

  it("il prezzo di Natale scritto nella scheda vale così com'è; gli altri seguono il dopocena", () => {
    const own = natalePrices([{ id: "b", natalePriceCents: 5500 }, { id: "a", natalePriceCents: null }]);
    expect([...own]).toEqual([["b", 5500]]);
    const wine = (id: string, priceCents: number, listPriceCents: number | null) => ({ id, priceCents, listPriceCents, promoTitle: listPriceCents ? "Promo" : null }) as PublicWine;
    const base: PublicListino = {
      mode: "LATE",
      nextChangeAt: null,
      sections: [{ key: "rossi", title: "Rossi", subtitle: null, wines: [wine("a", 8000, null), wine("b", 3000, 5000)] }],
      highlights: [],
    };
    const [a, b] = withExtra(base, 1000, new Set(["b"]), own).sections[0].wines;
    expect(a.priceCents).toBe(9000);
    expect(b).toMatchObject({ priceCents: 5500, listPriceCents: null, promoTitle: null });
  });

  it("magnumsAtDouble: solo le magnum al doppio esatto della bottiglia dello stesso produttore", () => {
    const w = (id: string, producer: string, sizeMl: number, priceCents: number, latePriceCents: number | null = null) => ({ id, sectionId: "s", producer, sizeMl, priceCents, latePriceCents });
    const wines = [
      w("lugana", "Frati", 750, 3500), w("lugana-mg", "Frati", 1500, 7000, 10000), // dopocena 50 → 100
      w("solo-mg", "Sui Nui", 1500, 7000), // nessuna bottiglia
      w("b", "Altro", 750, 6000), w("b-mg", "Altro", 1500, 12000), // dopocena 80 → 140, non è il doppio
    ];
    expect([...magnumsAtDouble(wines, PRICES, "LATE")]).toEqual(["lugana-mg"]);
    expect([...magnumsAtDouble(wines, PRICES, "DINNER")]).toEqual(["lugana-mg", "b-mg"]);
  });
});
