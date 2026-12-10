import { describe, expect, test } from "vitest";
import {
  formatPromoDate,
  formatPromoWhen,
  parsePromoValue,
  previewPromo,
  promoStatus,
  promoValueLabel,
  weekPreset,
} from "@/lib/promo";
import { addLocalDays, fromLocalInput, toLocalInput } from "@/lib/ora-locale";

const TZ = "Europe/Rome";
const RULES = { lateThresholdCents: 5000, lateMarkupLowCents: 1500, lateMarkupHighCents: 2000 };
const now = new Date("2026-12-10T14:05:30Z"); // giovedì 10 dicembre, 15:05 a Roma

describe("stato", () => {
  const base = { isActive: true, startsAt: null, endsAt: null };
  test("in corso, programmata, scaduta, disattivata", () => {
    expect(promoStatus(base, now)).toBe("RUNNING");
    expect(promoStatus({ ...base, startsAt: new Date("2026-12-10T15:00:00Z") }, now)).toBe("SCHEDULED");
    expect(promoStatus({ ...base, endsAt: new Date("2026-12-10T14:00:00Z") }, now)).toBe("EXPIRED");
    expect(promoStatus({ ...base, isActive: false }, now)).toBe("OFF");
  });
  test("estremi: inizio compreso, fine esclusa", () => {
    expect(promoStatus({ ...base, startsAt: now }, now)).toBe("RUNNING");
    expect(promoStatus({ ...base, endsAt: now }, now)).toBe("EXPIRED");
  });
  test("una promo spenta e già finita risulta scaduta", () => {
    expect(promoStatus({ isActive: false, startsAt: null, endsAt: new Date("2026-12-01T00:00:00Z") }, now)).toBe("EXPIRED");
  });
});

describe("valore", () => {
  test("prezzo fisso in euro, sconto da 1 a 90", () => {
    expect(parsePromoValue("FIXED_PRICE", "30")).toBe(3000);
    expect(parsePromoValue("FIXED_PRICE", "29,50")).toBe(2950);
    expect(parsePromoValue("FIXED_PRICE", "0,50")).toBeNull();
    expect(parsePromoValue("FIXED_PRICE", "abc")).toBeNull();
    expect(parsePromoValue("PERCENT_OFF", "15")).toBe(15);
    expect(parsePromoValue("PERCENT_OFF", "15 %")).toBe(15);
    expect(parsePromoValue("PERCENT_OFF", "0")).toBeNull();
    expect(parsePromoValue("PERCENT_OFF", "95")).toBeNull();
    expect(parsePromoValue("PERCENT_OFF", "12,5")).toBeNull();
  });
  test("etichetta", () => {
    expect(promoValueLabel({ type: "FIXED_PRICE", value: 3000 })).toBe("€ 30");
    expect(promoValueLabel({ type: "PERCENT_OFF", value: 15 })).toBe("−15%");
  });
});

describe("date nel fuso del locale", () => {
  test("ora solare e ora legale", () => {
    expect(fromLocalInput("2026-12-10T15:00", TZ)?.toISOString()).toBe("2026-12-10T14:00:00.000Z");
    expect(fromLocalInput("2026-07-10T15:00", TZ)?.toISOString()).toBe("2026-07-10T13:00:00.000Z");
    expect(fromLocalInput("2026-07-10T15:00:00", TZ)?.toISOString()).toBe("2026-07-10T13:00:00.000Z");
    expect(toLocalInput(now, TZ)).toBe("2026-12-10T15:05");
    expect(toLocalInput(new Date("2026-07-10T22:30:00Z"), TZ)).toBe("2026-07-11T00:30");
  });
  test("orario che non esiste (29 marzo 2026, 02:30) slitta alle 03:30", () => {
    expect(fromLocalInput("2026-03-29T02:30", TZ)?.toISOString()).toBe("2026-03-29T01:30:00.000Z");
  });
  test("orario doppio (25 ottobre 2026, 02:30) vale la prima volta", () => {
    expect(fromLocalInput("2026-10-25T02:30", TZ)?.toISOString()).toBe("2026-10-25T00:30:00.000Z");
  });
  test("valori non validi", () => {
    expect(fromLocalInput("2026-02-30T10:00", TZ)).toBeNull();
    expect(fromLocalInput("2026-12-10T24:00", TZ)).toBeNull();
    expect(fromLocalInput("10/12/2026 15:00", TZ)).toBeNull();
    expect(fromLocalInput("", TZ)).toBeNull();
  });
  test("andata e ritorno (fuori dall'ora doppia)", () => {
    for (const iso of ["2026-01-01T00:00:00Z", "2026-03-29T00:59:00Z", "2026-03-29T01:00:00Z", "2026-10-25T02:00:00Z", "2026-10-25T00:59:00Z"]) {
      const d = new Date(iso);
      const back = fromLocalInput(toLocalInput(d, TZ), TZ);
      expect(back?.toISOString().slice(0, 16), iso).toBe(d.toISOString().slice(0, 16));
    }
  });
});

describe("vino della settimana", () => {
  test("da adesso a fra 7 giorni, alla stessa ora", () => {
    expect(weekPreset(now, TZ)).toEqual({ startsAt: "2026-12-10T15:05", endsAt: "2026-12-17T15:05" });
  });
  test("a cavallo del cambio d'ora resta alla stessa ora locale", () => {
    const p = weekPreset(new Date("2026-03-25T10:00:00Z"), TZ); // 11:00 ora solare
    expect(p).toEqual({ startsAt: "2026-03-25T11:00", endsAt: "2026-04-01T11:00" });
    expect(fromLocalInput(p.endsAt, TZ)?.toISOString()).toBe("2026-04-01T09:00:00.000Z");
  });
  test("fine mese e fine anno", () => {
    expect(addLocalDays("2026-12-28T23:30", 7, TZ)).toBe("2027-01-04T23:30");
  });
});

describe("periodo leggibile", () => {
  test("date con giorno della settimana; l'anno solo se diverso", () => {
    expect(formatPromoDate(new Date("2026-12-10T14:00:00Z"), TZ, now)).toBe("gio 10 dic, 15:00");
    expect(formatPromoDate(new Date("2027-01-03T08:00:00Z"), TZ, now)).toBe("dom 3 gen 2027, 09:00");
  });
  test("tutte le combinazioni di estremi", () => {
    const a = new Date("2026-12-10T14:00:00Z");
    const b = new Date("2026-12-17T14:00:00Z");
    expect(formatPromoWhen({ startsAt: a, endsAt: b }, TZ, now)).toBe("dal gio 10 dic, 15:00 al gio 17 dic, 15:00");
    expect(formatPromoWhen({ startsAt: a, endsAt: null }, TZ, now)).toBe("dal gio 10 dic, 15:00, senza fine");
    expect(formatPromoWhen({ startsAt: null, endsAt: b }, TZ, now)).toBe("fino al gio 17 dic, 15:00");
    expect(formatPromoWhen({ startsAt: null, endsAt: null }, TZ, now)).toBe("Sempre, finché è attiva");
  });
});

describe("anteprima del prezzo", () => {
  const wine = { priceCents: 3500, latePriceCents: null };
  test("sconto su entrambi i listini, arrotondato all'euro", () => {
    expect(previewPromo(wine, RULES, { type: "PERCENT_OFF", value: 15, scope: "BOTH" })).toEqual([
      { mode: "DINNER", listCents: 3500, promoCents: 3000, lowers: true },
      { mode: "LATE", listCents: 5000, promoCents: 4300, lowers: true },
    ]);
  });
  test("solo una modalità; prezzo fisso che non abbassa viene segnalato", () => {
    expect(previewPromo(wine, RULES, { type: "FIXED_PRICE", value: 4000, scope: "LATE" })).toEqual([
      { mode: "LATE", listCents: 5000, promoCents: 4000, lowers: true },
    ]);
    expect(previewPromo(wine, RULES, { type: "FIXED_PRICE", value: 4000, scope: "DINNER" })).toEqual([
      { mode: "DINNER", listCents: 3500, promoCents: 4000, lowers: false },
    ]);
  });
  test("prezzo dopocena forzato e valore non ancora scritto", () => {
    expect(previewPromo({ priceCents: 3500, latePriceCents: 6000 }, RULES, { type: "PERCENT_OFF", value: null, scope: "LATE" })).toEqual([
      { mode: "LATE", listCents: 6000, promoCents: null, lowers: false },
    ]);
  });
});
