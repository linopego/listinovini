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

/** Indirizzo pubblico del sito, senza barra finale: SITE_URL, altrimenti quello di Vercel. */
export function siteUrl(): string {
  const explicit = process.env.SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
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
