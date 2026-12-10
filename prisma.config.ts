import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migrazioni e seed usano la connessione diretta (DATABASE_URL_UNPOOLED, creata
// dall'integrazione Neon di Vercel) se c'è; l'app usa sempre DATABASE_URL (pooled).
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "",
  },
});
