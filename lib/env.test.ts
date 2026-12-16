import { describe, expect, it } from "vitest";
import { bareHost, siteAddress } from "./env";

describe("siteAddress: indirizzo del QR", () => {
  it("senza SITE_URL usa da solo il dominio del progetto su Vercel", () => {
    expect(siteAddress({ VERCEL_PROJECT_PRODUCTION_URL: "cartavini-esempio.com", VERCEL_URL: "listinovini-abc123.vercel.app" })).toEqual({
      url: "https://cartavini-esempio.com",
      source: "dominio",
      projectDomain: "cartavini-esempio.com",
      mismatch: false,
    });
  });

  it("senza dominio vero resta l'indirizzo provvisorio *.vercel.app", () => {
    const a = siteAddress({ VERCEL_PROJECT_PRODUCTION_URL: "listinovini.vercel.app" });
    expect(a).toMatchObject({ url: "https://listinovini.vercel.app", source: "provvisorio", projectDomain: null });
  });

  it("SITE_URL vince, anche senza https:// e con la barra finale", () => {
    const a = siteAddress({ SITE_URL: " vini.esempio.com/ ", VERCEL_PROJECT_PRODUCTION_URL: "vini.esempio.com" });
    expect(a).toEqual({ url: "https://vini.esempio.com", source: "variabile", projectDomain: "vini.esempio.com", mismatch: false });
  });

  it("SITE_URL su un dominio diverso da quello del progetto (.it contro .com) viene segnalata", () => {
    const a = siteAddress({ SITE_URL: "https://vini.esempio.it", VERCEL_PROJECT_PRODUCTION_URL: "esempio.com" });
    expect(a).toMatchObject({ url: "https://vini.esempio.it", source: "variabile", projectDomain: "esempio.com", mismatch: true });
  });

  it("www. non conta nel confronto", () => {
    const a = siteAddress({ SITE_URL: "https://www.esempio.com", VERCEL_PROJECT_PRODUCTION_URL: "esempio.com" });
    expect(a.mismatch).toBe(false);
  });

  it("SITE_URL con un dominio mentre il progetto non ne ha: segnalata", () => {
    expect(siteAddress({ SITE_URL: "https://vini.esempio.it", VERCEL_PROJECT_PRODUCTION_URL: "listinovini.vercel.app" }).mismatch).toBe(true);
    expect(siteAddress({ SITE_URL: "https://listinovini.vercel.app", VERCEL_PROJECT_PRODUCTION_URL: "listinovini.vercel.app" }).mismatch).toBe(false);
  });

  it("in locale, senza Vercel", () => {
    expect(siteAddress({})).toMatchObject({ url: "http://localhost:3000", source: "locale" });
  });

  it("bareHost", () => {
    expect(bareHost("HTTPS://WWW.Esempio.com/gelsi")).toBe("esempio.com");
    expect(bareHost("vini.esempio.it")).toBe("vini.esempio.it");
  });
});
