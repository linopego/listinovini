# Carta Vini · La Casa dei Gelsi

Listino vini digitale: vetrina pubblica da QR, retro privato per prezzi, promo e magazzino.

Stack: Next.js 16 (App Router, Cache Components) · TypeScript · Prisma 7 + PostgreSQL (Neon) · NextAuth 4 (credentials, JWT) · Tailwind 4 · Vitest.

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
| `DATABASE_URL` | connessione PostgreSQL |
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
