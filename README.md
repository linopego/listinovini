# Carta Vini · La Casa dei Gelsi

Listino vini digitale: vetrina pubblica da QR, retro privato per prezzi, promo e magazzino.

Stack: Next.js 16 (App Router, Cache Components) · TypeScript · Prisma 7 + PostgreSQL (Neon) · NextAuth 4 (credentials, JWT) · Tailwind 4 · Vitest.

## Pubblicazione su Vercel (solo browser)

1. Su Vercel importa il repository GitHub.
2. Progetto → **Storage** → collega un database **Neon**: crea da solo `DATABASE_URL` e `DATABASE_URL_UNPOOLED`.
3. Lancia (o rilancia) il deploy. Non servono altre variabili.

A ogni build `vercel.json` esegue `npm run vercel-build`:
controllo dell'ambiente → test → migrazioni → seed (non tocca nulla se i vini ci sono già) → build.

Le funzioni girano a Francoforte (`"regions": ["fra1"]` in `vercel.json`), accanto al database
Neon (`eu-central-1`): ogni lettura dal database resta in Europa.

### Dominio della carta

1. Vercel → progetto → **Settings → Domains**: aggiungi il dominio (o compralo lì).
   Se il dominio è gestito altrove, copia nel suo pannello DNS il record che Vercel mostra.
2. **Deployments** → ultima pubblicazione → **Redeploy**: da lì i QR usano da soli il dominio
   del progetto (Vercel lo passa all'app in `VERCEL_PROJECT_PRODUCTION_URL`). `SITE_URL` non serve:
   impostala solo per scegliere un dominio diverso da quello che sceglie Vercel (il più corto).
3. Retro → **Impostazioni → QR della carta**: tocca gli indirizzi per provarli, poi stampa.
   Se `SITE_URL` punta a un dominio che non è del progetto, la scheda lo segnala.

### I QR: cena e dopocena

- `/gelsi/cena` e `/gelsi/dopocena` aprono sempre il loro listino, a qualunque ora e qualunque cosa
  sia scelta nel retro: si stampano entrambi e al tavolo si porta quello giusto.
- `/gelsi/natale` è l'«Aperitivo di Natale»: la carta del dopocena con 10 € in più su ogni vino, 20 € sulle magnum
  che costano il doppio della loro bottiglia (`FIXED_LISTS`
  in `lib/listino.ts`), salvo i vini con un «Prezzo Natale» nella scheda; in verde e oro, con QR e cartoncini propri in Impostazioni.
- `/gelsi` (senza listino) segue l'orario o il listino scelto nel retro: per sito e social.
- Le vendite registrano il prezzo del listino scelto nel retro.
- **Impostazioni → Cartoncini da tavolo**: i due QR impaginati nello stile della carta (Cena chiaro,
  Dopocena scuro e oro), in PDF vettoriale con le scritte in tracciati. «Per la tipografia»: una pagina
  A6 per cartoncino con 3 mm di abbondanza; «da stampare a casa»: A4 con i segni di taglio.

**Primo accesso.** Finché il database non ha utenti, le ultime righe del log della build
mostrano un riquadro «PRIMO ACCESSO» con l'indirizzo del retro e un codice. Aprendo `/admin`
si crea l'amministratore (nome, email, password, codice). Appena esiste un utente il codice
non serve più e la pagina torna a essere il normale login.

## Avvio in locale

```bash
cp .env.example .env        # compila almeno DATABASE_URL
npm install                 # genera anche il client Prisma
npm run db:migrate          # applica le migrazioni
npm run db:seed             # locale, sezioni, 61 vini e utente ADMIN
npm run dev                 # http://localhost:3000/admin
```

Il seed è sicuro da rilanciare: se il locale ha già dei vini non modifica nulla.
Alla fine stampa sempre il controllo (61 vini, 8.040 € cena, 9.140 € dopocena con i dati iniziali).

## Variabili d'ambiente

Obbligatoria è solo `DATABASE_URL`. Le altre hanno un valore di ripiego (`lib/env.ts`).

| Nome | A cosa serve | Se manca |
|---|---|---|
| `DATABASE_URL` | connessione PostgreSQL usata dall'app (pooled) | la build si ferma |
| `DATABASE_URL_UNPOOLED` | connessione diretta per migrazioni e seed | si usa `DATABASE_URL` |
| `AUTH_SECRET` | firma delle sessioni | derivata da `DATABASE_URL` |
| `SITE_URL` | indirizzo pubblico per i QR: di solito non serve | dominio del progetto su Vercel, preso in automatico |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | primo utente ADMIN creato dal seed | si crea al primo accesso da `/admin` |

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
- `public/logo-gelsi.svg` — logo vettoriale, colore ereditato dal testo (`currentColor`)
- `lib/db.ts` — client Prisma (adapter `pg`)
- `lib/listino.ts` — regole del listino (modalità, prezzi, promo, visibilità, prossimo cambiamento) come funzioni pure, con i test in `lib/listino.test.ts`
- `lib/venue-data.ts` — lettura dei dati del locale in cache condivisa (`use cache: remote`, tag `venue:<slug>`)
- `lib/search.ts` — ricerca della vetrina senza accenti né maiuscole
- `app/[slug]/` — vetrina pubblica (`/gelsi`): pagina, font, stili dei due temi
- `components/vetrina/` — riga del vino, filtri, aggiornamento automatico
- `lib/env.ts` — segreto delle sessioni, indirizzo del sito, codice di primo accesso
- `lib/auth.ts` — NextAuth: login, limite ai tentativi
- `lib/session.ts` — utente corrente e `authorize()` da chiamare in ogni Server Action
- `proxy.ts` — rimanda al login chi apre `/admin` senza sessione, `noindex` sul retro
- `lib/stock.ts` — unica funzione per ogni movimento di magazzino (transazione, incremento atomico, mai sotto zero, annullamento, conta), con i test in `lib/stock.test.ts`
- `lib/retro.ts` — locale dell'utente, listino attivo, elenco giacenze del retro
- `app/admin/(retro)/` — Magazzino (`/admin`), Conta (`/admin/conta`) e le Server Actions (`actions.ts`)
- `app/admin/(retro)/listino/` — Listino (solo admin): prezzi in riga, scheda del vino, duplica, archivia, sezioni, prezzi in blocco
- `app/admin/(retro)/promo/` — Promo (solo admin): elenco con stato, scheda con anteprima dei prezzi, «Vino della settimana»
- `app/admin/(retro)/movimenti/` — Movimenti e riordino (solo admin): registro filtrabile, venduto per etichetta, da riordinare con «Copia elenco»
- `app/admin/(retro)/impostazioni/` — Impostazioni (solo admin): nome, indirizzo e sito del locale, orari e maggiorazione, magazzino, nota, QR (`qr/route.ts`, SVG e PNG), utenti
- `lib/prezzi.ts` — importi scritti a mano, modifica in blocco arrotondata ai 5 €, margine (test in `lib/prezzi.test.ts`)
- `lib/movimenti.ts` — periodi e giornata di servizio (dalla fine del dopocena), testo «Da riordinare» (test in `lib/movimenti.test.ts`); le letture in `lib/movimenti-data.ts`
- `lib/ora-locale.ts` — date e ore nel fuso del locale, ora legale compresa
- `lib/promo.ts` — stato delle promo, date nel fuso del locale (ora legale compresa), anteprima del prezzo (test in `lib/promo.test.ts`)
- `lib/cartoncini.ts` — PDF dei cartoncini da tavolo (pdf-lib, scritte convertite in tracciati con fontkit); font in `assets/fonts/` con le loro licenze OFL
- `lib/qr.ts` — indirizzi pubblici della carta (`/gelsi`, `/gelsi/cena`, `/gelsi/dopocena`) e generazione dei QR; da dove arriva il dominio in `lib/env.ts` (`siteAddress`, test in `lib/env.test.ts`)
- `app/[slug]/[listino]/` — `/gelsi/cena` e `/gelsi/dopocena`, listino fisso; pagina condivisa con `/gelsi` in `components/vetrina/vetrina-page.tsx`
- `components/admin/` — schermate del retro; `components/ui/` — pulsanti, campi, pannelli e avvisi nello stile di shadcn/ui, scritti a mano
- `app/icon.svg`, `app/apple-icon.png`, `app/favicon.ico` — icona («gelsi» dal logo) per la scheda del browser e la schermata Home
- `app/not-found.tsx`, `app/global-error.tsx`, `app/[slug]/error.tsx`, `app/admin/(retro)/error.tsx` e `not-found.tsx` — pagine di errore in italiano, con «Riprova»
- `next.config.ts` — intestazioni di sicurezza; il retro non si può incorniciare in altri siti
