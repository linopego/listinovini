-- Dopocena abbassato di 5 € su richiesta del locale (dicembre 2026). La cena non cambia;
-- l'aperitivo di Natale si calcola dal dopocena (+10 €), quindi scende da solo di 5 €.
-- Si applica una volta sola.

-- 1. La regola: +10 € sotto soglia e +15 € da soglia in su (erano 15 e 20).
UPDATE "Venue"
SET "lateMarkupLowCents" = GREATEST(0, "lateMarkupLowCents" - 500),
    "lateMarkupHighCents" = GREATEST(0, "lateMarkupHighCents" - 500)
WHERE "slug" = 'gelsi';

-- 2. I prezzi dopocena scritti nella scheda del vino, tranne il Ferrari Perlé Brut: il locale
--    ha scelto apposta 85 € (e 170 € la magnum).
UPDATE "Wine"
SET "latePriceCents" = GREATEST("priceCents", "latePriceCents" - 500), "updatedAt" = now()
WHERE "latePriceCents" IS NOT NULL
  AND NOT ("producer" = 'Ferrari' AND "name" ILIKE '%Perl_ Brut%')
  AND "venueId" IN (SELECT "id" FROM "Venue" WHERE "slug" = 'gelsi');

-- 3. Le magnum restano il doppio esatto della loro bottiglia (stesse coppie di _magnum_al_doppio).
WITH coppie AS (
  SELECT m."id",
         COALESCE(
           b."latePriceCents",
           b."priceCents" + CASE WHEN b."priceCents" < v."lateThresholdCents" THEN v."lateMarkupLowCents" ELSE v."lateMarkupHighCents" END
         ) AS dopocena
  FROM "Wine" m
  JOIN "Venue" v ON v."id" = m."venueId" AND v."slug" = 'gelsi'
  JOIN "Wine" b ON b."sectionId" = m."sectionId" AND b."producer" = m."producer" AND b."sizeMl" = 750
    AND (
      (b."name" = m."name" AND b."vintage" IS NOT DISTINCT FROM m."vintage")
      OR (m."producer" ILIKE '%Lallier%' AND m."name" ILIKE '%R.019%' AND b."name" ILIKE '%R.21%')
      OR (m."producer" ILIKE '%Trichet%' AND m."name" ILIKE '%Authentique%' AND b."name" ILIKE '%Authentique%')
    )
  WHERE m."sizeMl" = 1500 AND m."priceCents" = b."priceCents" * 2
)
UPDATE "Wine" w
SET "latePriceCents" = c.dopocena * 2, "updatedAt" = now()
FROM coppie c
WHERE c."id" = w."id";
