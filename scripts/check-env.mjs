// Controllo prima della build su Vercel. Obbligatorio è solo il database:
// tutte le altre variabili hanno un valore di ripiego (vedi lib/env.ts).
const env = process.env.VERCEL_ENV ?? "locale";
const has = (k) => !!process.env[k]?.trim();

if (!has("DATABASE_URL")) {
  console.error(`\n✗ Manca DATABASE_URL (ambiente: ${env}).`);
  console.error("  Collega il database Neon dal tab Storage del progetto: la variabile la crea Vercel.");
  // Se il database è collegato con un altro prefisso, mostriamo i nomi trovati (mai i valori).
  const dbLike = Object.keys(process.env).filter((k) => /(DATABASE|POSTGRES|PG).*URL/.test(k));
  if (dbLike.length > 0) {
    console.error(`  Trovate altre variabili del database: ${dbLike.join(", ")}.`);
    console.error("  Neon è collegato con un prefisso diverso da DATABASE: ricollegalo senza prefisso personalizzato.");
  }
  console.error("  Poi rifai il deploy (Deployments → ultimo deploy → Redeploy).\n");
  process.exit(1);
}

console.log(`✓ Database collegato (ambiente: ${env}).`);
try {
  // Solo la regione, utile per tenere sito e database vicini. Mai credenziali nel log.
  const region = new URL(process.env.DATABASE_URL).hostname.match(/\.([a-z]+-[a-z]+-\d)\./)?.[1];
  if (region) console.log(`  Regione del database: ${region}`);
} catch {}
if (!has("AUTH_SECRET")) console.log("  AUTH_SECRET non impostata: la chiave delle sessioni viene derivata dal database.");
if (!has("SITE_URL")) console.log("  SITE_URL non impostata: si usa l'indirizzo assegnato da Vercel.");
if (!has("SEED_ADMIN_EMAIL") || !has("SEED_ADMIN_PASSWORD")) {
  console.log("  SEED_ADMIN_* non impostate: l'amministratore si crea al primo accesso da /admin.");
}
