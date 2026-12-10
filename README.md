# Carta Vini · La Casa dei Gelsi

Listino vini digitale: vetrina pubblica da QR, retro privato per prezzi, promo e magazzino.

Stack: Next.js 16 (App Router, Cache Components) · TypeScript · Prisma 7 + PostgreSQL (Neon) · NextAuth 4 (credentials, JWT) · Tailwind 4 · Vitest.

## Pubblicazione su Vercel (solo browser)

1. Su Vercel importa il repository GitHub.
2. Progetto → **Storage** → collega un database **Neon**: crea da solo `DATABASE_URL` e `DATABASE_URL_UNPOOLED`.
3. Progetto → **Settings → Environment Variables**: aggiungi `AUTH_SECRET`, `SITE_URL`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`.
4. Lancia (o rilancia) il deploy. A ogni build `vercel.json` esegue `npm run vercel-build`:
   migrazioni → seed (non tocca nulla se i vini ci sono già) → build.

## Avvio in locale

```bash
cp .env.example .env        # compila DATABASE_URL, AUTH_SECRET, SEED_ADMIN_*
npm install                 # genera anche il client Prisma
npm run db:migrate          # applica le migrazioni
npm run db:seed             # locale, sezioni, 61 vini e utente ADMIN
npm run dev                 # http://localhost:3000/admin
```

Il seed è sicuro da rilanciare: se il locale ha già dei vini non modifica nulla.
Alla fine stampa sempre il controllo (61 vini, 8.040 € cena, 9.140 € dopocena con i dati iniziali).

## Variabili d'ambiente

| Nome | A cosa serve |
|---|---|
| `DATABASE_URL` | connessione PostgreSQL usata dall'app (pooled) |
| `DATABASE_URL_UNPOOLED` | facoltativa: connessione diretta per migrazioni e seed |
| `AUTH_SECRET` | firma delle sessioni (`openssl rand -base64 32`) |
| `SITE_URL` | indirizzo pubblico, per il QR e per il login fuori da Vercel |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | primo utente ADMIN creato dal seed |

## Script

| Comando | |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` · `lint` · `test` | controlli |
| `npm run db:migrate` | nuova migrazione in sviluppo |
| `npm run db:deploy` | applica le migrazioni in produzione |
| `npm run db:seed` | dati iniziali |

## Struttura

- `prisma/` — schema, migrazioni, `wines.json`, `seed.ts`
- `lib/db.ts` — client Prisma (adapter `pg`)
- `lib/auth.ts` — NextAuth: login, limite ai tentativi
- `lib/session.ts` — utente corrente e `authorize()` da chiamare in ogni Server Action
- `proxy.ts` — rimanda al login chi apre `/admin` senza sessione, `noindex` sul retro
