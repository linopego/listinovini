import { describe, expect, test } from "vitest";
import {
  addDays,
  dayBoundary,
  dayRange,
  formatDay,
  formatDayLong,
  formatDelta,
  formatNumericDate,
  isValidDay,
  parseReason,
  reorderText,
  resolvePeriod,
  serviceDay,
} from "@/lib/movimenti";

const TZ = "Europe/Rome";
const B = "06:00";
// venerdì 11 dicembre 2026, 01:30 a Roma: è ancora la sera di giovedì 10
const night = new Date("2026-12-11T00:30:00Z");

describe("giornata di servizio", () => {
  test("confine: fine del dopocena se prima di mezzogiorno, altrimenti mezzanotte", () => {
    expect(dayBoundary("06:00")).toBe("06:00");
    expect(dayBoundary("02:30")).toBe("02:30");
    expect(dayBoundary("23:00")).toBe("00:00");
    expect(dayBoundary("12:00")).toBe("00:00");
    expect(dayBoundary("rotto")).toBe("00:00");
  });
  test("dopo mezzanotte vale ancora la sera prima", () => {
    expect(serviceDay(night, TZ, B)).toBe("2026-12-10");
    expect(serviceDay(new Date("2026-12-11T04:59:00Z"), TZ, B)).toBe("2026-12-10"); // 05:59
    expect(serviceDay(new Date("2026-12-11T05:00:00Z"), TZ, B)).toBe("2026-12-11"); // 06:00
    expect(serviceDay(night, TZ, "00:00")).toBe("2026-12-11");
  });
  test("intervallo di una giornata: dalle 06:00 alle 06:00 del giorno dopo", () => {
    const r = dayRange("2026-12-10", "2026-12-10", TZ, B);
    expect(r.from.toISOString()).toBe("2026-12-10T05:00:00.000Z");
    expect(r.to.toISOString()).toBe("2026-12-11T05:00:00.000Z");
  });
  test("a cavallo del cambio d'ora resta alle 06:00 locali", () => {
    const r = dayRange("2026-03-28", "2026-03-29", TZ, B);
    expect(r.from.toISOString()).toBe("2026-03-28T05:00:00.000Z");
    expect(r.to.toISOString()).toBe("2026-03-30T04:00:00.000Z");
  });
});

describe("giorni", () => {
  test("validità e somma", () => {
    expect(isValidDay("2026-02-28")).toBe(true);
    expect(isValidDay("2026-02-29")).toBe(false);
    expect(isValidDay("2026-2-1")).toBe(false);
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  test("etichette", () => {
    expect(formatDay("2026-12-10", "2026-12-10")).toBe("gio 10 dic");
    expect(formatDay("2025-12-31", "2026-01-02")).toBe("mer 31 dic 2025");
    expect(formatDayLong("2026-12-10", "2026-12-10")).toBe("Giovedì 10 dicembre");
    expect(formatNumericDate(night, TZ)).toBe("11/12/2026");
  });
});

describe("periodi", () => {
  const iso = (p: { from: Date; to: Date }) => [p.from.toISOString(), p.to.toISOString()];
  test("oggi e ieri seguono la giornata di servizio", () => {
    const oggi = resolvePeriod({ periodo: "oggi" }, night, TZ, B);
    expect([oggi.fromDay, oggi.toDay]).toEqual(["2026-12-10", "2026-12-10"]);
    expect(oggi.label).toBe("Oggi · gio 10 dic");
    expect(iso(oggi)).toEqual(["2026-12-10T05:00:00.000Z", "2026-12-11T05:00:00.000Z"]);
    const ieri = resolvePeriod({ periodo: "ieri" }, night, TZ, B);
    expect([ieri.fromDay, ieri.toDay, ieri.label]).toEqual(["2026-12-09", "2026-12-09", "Ieri · mer 9 dic"]);
  });
  test("7 e 30 giorni, mese, mese scorso", () => {
    const sette = resolvePeriod({ periodo: "7g" }, night, TZ, B);
    expect([sette.fromDay, sette.toDay, sette.label]).toEqual(["2026-12-04", "2026-12-10", "Ultimi 7 giorni · dal ven 4 dic al gio 10 dic"]);
    expect(resolvePeriod({ periodo: "30g" }, night, TZ, B).fromDay).toBe("2026-11-11");
    const mese = resolvePeriod({ periodo: "mese" }, night, TZ, B);
    expect([mese.fromDay, mese.toDay]).toEqual(["2026-12-01", "2026-12-10"]);
    const scorso = resolvePeriod({ periodo: "mese-scorso" }, night, TZ, B);
    expect([scorso.fromDay, scorso.toDay, scorso.label]).toEqual(["2026-11-01", "2026-11-30", "Novembre 2026 · dal dom 1 nov al lun 30 nov"]);
    const gennaio = resolvePeriod({ periodo: "mese-scorso" }, new Date("2027-01-15T12:00:00Z"), TZ, B);
    expect([gennaio.fromDay, gennaio.toDay]).toEqual(["2026-12-01", "2026-12-31"]);
  });
  test("date scelte: un giorno, un intervallo al contrario, un intervallo troppo lungo", () => {
    const uno = resolvePeriod({ periodo: "date", dal: "2026-12-03" }, night, TZ, B);
    expect([uno.fromDay, uno.toDay, uno.label]).toEqual(["2026-12-03", "2026-12-03", "gio 3 dic"]);
    const rov = resolvePeriod({ periodo: "date", dal: "2026-12-07", al: "2026-12-01" }, night, TZ, B);
    expect([rov.fromDay, rov.toDay, rov.label]).toEqual(["2026-12-01", "2026-12-07", "Date scelte · dal mar 1 dic al lun 7 dic"]);
    const lungo = resolvePeriod({ periodo: "date", dal: "2020-01-01", al: "2026-12-10" }, night, TZ, B);
    expect([lungo.fromDay, lungo.toDay]).toEqual(["2025-12-10", "2026-12-10"]);
  });
  test("valori non validi → ultimi 7 giorni", () => {
    expect(resolvePeriod({ periodo: "boh" }, night, TZ, B).key).toBe("7g");
    expect(resolvePeriod({}, night, TZ, B).key).toBe("7g");
    expect(resolvePeriod({ periodo: "date", dal: "2026-02-30" }, night, TZ, B).key).toBe("7g");
  });
});

describe("motivi", () => {
  test("lettura e segno", () => {
    expect(parseReason("SALE")).toBe("SALE");
    expect(parseReason("sale")).toBeNull();
    expect(parseReason(undefined)).toBeNull();
    expect(formatDelta(6)).toBe("+6");
    expect(formatDelta(-1)).toBe("−1");
    expect(formatDelta(0)).toBe("0");
  });
});

describe("testo da riordinare", () => {
  const groups = [
    { producer: "Bertani", wines: [{ id: "a", label: "Amarone della Valpolicella Classico DOC 2015" }] },
    { producer: "Maison Lallier", wines: [{ id: "b", label: "Champagne R.21 “Réflexion” Brut" }, { id: "c", label: "Champagne Grand Cru Magnum" }] },
    { producer: "Vuoto", wines: [] },
  ];
  test("con e senza quantità", () => {
    expect(reorderText(groups, { venueName: "La Casa dei Gelsi", date: "10/12/2026", quantities: { b: 6, c: 1, a: 0 } })).toBe(
      [
        "Da riordinare · La Casa dei Gelsi · 10/12/2026",
        "",
        "Bertani",
        "- Amarone della Valpolicella Classico DOC 2015",
        "",
        "Maison Lallier",
        "- Champagne R.21 “Réflexion” Brut — 6 bottiglie",
        "- Champagne Grand Cru Magnum — 1 bottiglia",
      ].join("\n"),
    );
  });
});
