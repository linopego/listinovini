// Controllo prima della build su Vercel: elenca in chiaro le variabili mancanti.
const required = {
  DATABASE_URL: "collega il database Neon dal tab Storage del progetto (la crea Vercel)",
  AUTH_SECRET: "aggiungila in Settings → Environment Variables",
  SITE_URL: "aggiungila in Settings → Environment Variables (es. https://listinovini.vercel.app)",
};
const optional = {
  SEED_ADMIN_EMAIL: "senza, il seed non crea l'utente ADMIN",
  SEED_ADMIN_PASSWORD: "senza, il seed non crea l'utente ADMIN",
};

const env = process.env.VERCEL_ENV ?? "locale";
const missing = Object.entries(required).filter(([k]) => !process.env[k]?.trim());
for (const [k, why] of Object.entries(optional)) {
  if (!process.env[k]?.trim()) console.warn(`⚠ Manca ${k}: ${why}.`);
}
if (missing.length > 0) {
  console.error(`\n✗ Variabili d'ambiente mancanti (ambiente: ${env}):`);
  for (const [k, why] of missing) console.error(`  - ${k}: ${why}`);
  // Se il database è collegato con un altro prefisso, mostriamo i nomi trovati (mai i valori).
  const dbLike = Object.keys(process.env).filter((k) => /(DATABASE|POSTGRES|PG).*URL/.test(k) && k !== "DATABASE_URL");
  if (!process.env.DATABASE_URL && dbLike.length > 0) {
    console.error(`\n  Trovate altre variabili del database: ${dbLike.join(", ")}.`);
    console.error("  Probabilmente Neon è collegato con un prefisso diverso da DATABASE: ricollegalo senza prefisso personalizzato.");
  }
  console.error("\nDopo averle inserite, rifai il deploy (Deployments → ultimo deploy → Redeploy).\n");
  process.exit(1);
}
console.log(`✓ Variabili d'ambiente presenti (ambiente: ${env}).`);
