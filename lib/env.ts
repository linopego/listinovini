/**
 * Configurazione ricavata dall'ambiente, con valori di ripiego sensati:
 * per pubblicare basta collegare il database, tutto il resto è facoltativo.
 *
 * Solo codice server (usa node:crypto). Niente "server-only" qui dentro:
 * il modulo è usato anche dal seed e dagli script di build.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Segreto con cui si firmano le sessioni.
 * - AUTH_SECRET, se impostata;
 * - altrimenti una chiave derivata dalla stringa di connessione al database, che
 *   contiene già una password casuale e non è mai esposta al browser. Chi conosce
 *   DATABASE_URL ha comunque accesso completo ai dati, quindi non si apre nessuna
 *   porta in più. Cambiando la password del database le sessioni scadono.
 */
export function authSecret(): string {
  const explicit = process.env.AUTH_SECRET?.trim();
  if (explicit) return explicit;
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("Manca DATABASE_URL: senza non si può ricavare il segreto delle sessioni (oppure imposta AUTH_SECRET).");
  }
  return createHmac("sha256", databaseUrl).update("listinovini:auth-secret:v1").digest("base64url");
}

/** Da dove arriva l'indirizzo pubblico (lo mostra la scheda del QR nelle Impostazioni). */
export type SiteSource =
  | "variabile" // SITE_URL impostata a mano su Vercel
  | "dominio" // dominio del progetto su Vercel, preso in automatico
  | "provvisorio" // nessun dominio: indirizzo *.vercel.app
  | "locale"; // sviluppo sul computer

export type SiteAddress = {
  /** Indirizzo pubblico, con https:// e senza barra finale. */
  url: string;
  source: SiteSource;
  /** Dominio del progetto su Vercel (il più corto tra quelli di produzione), se ce n'è uno vero. */
  projectDomain: string | null;
  /** SITE_URL punta a un dominio che non è quello del progetto: probabilmente il QR non si apre. */
  mismatch: boolean;
};

/** "vini.esempio.com/" → "https://vini.esempio.com": il protocollo può mancare, la barra finale no. */
function withProtocol(value: string): string {
  const v = value.trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

/** Nome del dominio senza protocollo né "www.", per confrontare due indirizzi. */
export function bareHost(url: string): string {
  return withProtocol(url).replace(/^https?:\/\//i, "").split("/")[0].toLowerCase().replace(/^www\./, "");
}

/**
 * Indirizzo pubblico del sito:
 * 1. SITE_URL, se impostata (per scegliere un dominio diverso da quello che sceglie Vercel);
 * 2. altrimenti il dominio di produzione del progetto, che Vercel passa da solo
 *    (VERCEL_PROJECT_PRODUCTION_URL: il dominio personalizzato più corto, o *.vercel.app se non ce n'è);
 * 3. in locale, localhost.
 */
export function siteAddress(env: Record<string, string | undefined> = process.env): SiteAddress {
  const production = env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || "";
  const projectDomain = production && !/\.vercel\.app$/i.test(production) ? production.toLowerCase() : null;
  const explicit = env.SITE_URL?.trim();
  if (explicit) {
    const url = withProtocol(explicit);
    const host = bareHost(url);
    const mismatch = projectDomain ? host !== bareHost(projectDomain) : !host.endsWith(".vercel.app") && !!production;
    return { url, source: "variabile", projectDomain, mismatch };
  }
  if (projectDomain) return { url: `https://${projectDomain}`, source: "dominio", projectDomain, mismatch: false };
  const vercel = production || env.VERCEL_URL?.trim();
  if (vercel) return { url: `https://${vercel}`, source: "provvisorio", projectDomain, mismatch: false };
  return { url: "http://localhost:3000", source: "locale", projectDomain, mismatch: false };
}

/** Indirizzo pubblico del sito, senza barra finale (vedi siteAddress). */
export function siteUrl(): string {
  return siteAddress().url;
}

/**
 * NextAuth 4 su Vercel riconosce da solo l'indirizzo dalla richiesta;
 * altrove ha bisogno di NEXTAUTH_URL, che ricaviamo qui.
 */
export function ensureAuthUrl() {
  if (!process.env.VERCEL && !process.env.NEXTAUTH_URL) {
    process.env.NEXTAUTH_URL = siteUrl();
  }
}

// Senza 0/O, 1/I/L: si legge e si ricopia senza errori.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/**
 * Codice di primo accesso: serve una volta sola, per creare il primo amministratore
 * quando il database non ha ancora utenti. Viene stampato nel log della build,
 * che vede solo chi gestisce il progetto.
 */
export function setupCode(): string {
  const bytes = createHmac("sha256", authSecret()).update("listinovini:primo-accesso:v1").digest();
  let code = "";
  for (let i = 0; i < 8; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

export function isSetupCode(input: string): boolean {
  const normalize = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const given = Buffer.from(normalize(input));
  const expected = Buffer.from(normalize(setupCode()));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
