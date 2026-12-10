/**
 * Seed del listino.
 *
 * - Crea il locale, le sezioni e i vini da wines.json.
 * - Crea l'utente ADMIN da SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD, se impostate e se non esiste già.
 *   Senza quelle variabili l'amministratore si crea al primo accesso da /admin.
 * - Se il locale ha già dei vini NON tocca nulla: prezzi, giacenze e impostazioni
 *   modificati dal retro non vengono mai sovrascritti.
 *
 * Alla fine stampa sempre il controllo: numero di vini e somme dei prezzi cena e dopocena.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const SeedSchema = z.object({
  venue: z.object({
    slug: z.string().min(1),
    name: z.string().min(1),
    address: z.string().nullable().optional(),
    website: z.string().nullable().optional(),
    timezone: z.string().default("Europe/Rome"),
    lateThresholdCents: z.number().int().nonnegative(),
    lateMarkupLowCents: z.number().int().nonnegative(),
    lateMarkupHighCents: z.number().int().nonnegative(),
  }),
  sections: z.array(
    z.object({
      key: z.string().min(1),
      title: z.string().min(1),
      subtitle: z.string().nullable(),
      sortOrder: z.number().int(),
    }),
  ),
  wines: z.array(
    z.object({
      section: z.string().min(1),
      sortOrder: z.number().int(),
      producer: z.string().min(1),
      origin: z.string().min(1),
      region: z.string().min(1),
      country: z.string().length(2),
      name: z.string().min(1),
      vintage: z.number().int().nullable(),
      sizeMl: z.number().int().positive(),
      grapes: z.array(z.string().min(1)),
      priceCents: z.number().int().positive(),
    }),
  ),
});

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

function euro(cents: number) {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(cents / 100);
}

async function seedAdmin() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.log("• SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD non impostate: l'amministratore si crea al primo accesso da /admin.");
    return;
  }
  if (password.length < 10) {
    throw new Error("SEED_ADMIN_PASSWORD deve avere almeno 10 caratteri.");
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`• Utente ADMIN ${email} già presente: non modificato.`);
    return;
  }
  await prisma.user.create({
    data: {
      name: "Amministratore",
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: "ADMIN",
      venueId: null, // vede tutti i locali
    },
  });
  console.log(`✓ Creato utente ADMIN ${email}`);
}

async function seedListino(data: z.infer<typeof SeedSchema>) {
  const { venue: v } = data;

  const existing = await prisma.venue.findUnique({
    where: { slug: v.slug },
    include: { _count: { select: { wines: true } } },
  });

  if (existing && existing._count.wines > 0) {
    console.log(`• Il locale "${existing.name}" ha già ${existing._count.wines} vini: listino non modificato.`);
    return existing.id;
  }

  return prisma.$transaction(async (tx) => {
    const venue =
      existing ??
      (await tx.venue.create({
        data: {
          slug: v.slug,
          name: v.name,
          address: v.address ?? null,
          website: v.website ?? null,
          timezone: v.timezone,
          // Il listino si cambia a mano dal retro: si parte forzati su "Cena".
          listMode: "DINNER",
          lateThresholdCents: v.lateThresholdCents,
          lateMarkupLowCents: v.lateMarkupLowCents,
          lateMarkupHighCents: v.lateMarkupHighCents,
        },
      }));

    const sectionIds = new Map<string, string>();
    for (const s of data.sections) {
      const section = await tx.section.upsert({
        where: { venueId_key: { venueId: venue.id, key: s.key } },
        update: {},
        create: { venueId: venue.id, key: s.key, title: s.title, subtitle: s.subtitle, sortOrder: s.sortOrder },
      });
      sectionIds.set(s.key, section.id);
    }

    await tx.wine.createMany({
      data: data.wines.map((w) => {
        const sectionId = sectionIds.get(w.section);
        if (!sectionId) throw new Error(`Sezione sconosciuta "${w.section}" per ${w.producer} ${w.name}`);
        return {
          venueId: venue.id,
          sectionId,
          sortOrder: w.sortOrder,
          producer: w.producer,
          origin: w.origin,
          region: w.region,
          country: w.country,
          name: w.name,
          vintage: w.vintage,
          sizeMl: w.sizeMl,
          grapes: w.grapes,
          priceCents: w.priceCents,
          // trackStock resta false (default): la vetrina mostra tutto finché non si fa la prima conta.
        };
      }),
    });

    console.log(`✓ Creato il locale "${venue.name}" con ${data.sections.length} sezioni e ${data.wines.length} vini.`);
    return venue.id;
  });
}

/** Controllo finale, sempre stampato. La regola dopocena qui è volutamente indipendente da lib/listino.ts. */
async function printCheck(venueId: string) {
  const venue = await prisma.venue.findUniqueOrThrow({ where: { id: venueId } });
  const wines = await prisma.wine.findMany({ where: { venueId } });
  const dinner = wines.reduce((sum, w) => sum + w.priceCents, 0);
  const late = wines.reduce((sum, w) => {
    if (w.latePriceCents != null) return sum + w.latePriceCents;
    const markup = w.priceCents < venue.lateThresholdCents ? venue.lateMarkupLowCents : venue.lateMarkupHighCents;
    return sum + w.priceCents + markup;
  }, 0);
  console.log("\nControllo:");
  console.log(`  vini:                    ${wines.length}`);
  console.log(`  somma prezzi cena:       ${euro(dinner)}`);
  console.log(`  somma prezzi dopocena:   ${euro(late)}`);
}

async function main() {
  const file = join(__dirname, "wines.json");
  const data = SeedSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  const venueId = await seedListino(data);
  await seedAdmin();
  await printCheck(venueId);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
