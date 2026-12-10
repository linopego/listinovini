/**
 * Ultimo passo della build: se il database non ha ancora utenti, stampa come creare
 * il primo amministratore. Non fa mai fallire la build.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { setupCode, siteUrl } from "../lib/env";

async function main() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL }),
  });
  try {
    if ((await prisma.user.count()) > 0) return;
    const base =
      process.env.VERCEL_ENV === "preview" && process.env.VERCEL_BRANCH_URL
        ? `https://${process.env.VERCEL_BRANCH_URL}`
        : siteUrl();
    const line = "═".repeat(64);
    console.log(`\n${line}`);
    console.log("  PRIMO ACCESSO");
    console.log("  Non esiste ancora nessun utente. Per creare l'amministratore:");
    console.log(`    1. apri   ${base}/admin`);
    console.log(`    2. codice ${setupCode()}`);
    console.log("  Il codice smette di funzionare appena l'amministratore è creato.");
    console.log(`${line}\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.warn("Non sono riuscito a controllare il primo accesso:", err instanceof Error ? err.message : err);
});
