-- Magnum esattamente al doppio della loro bottiglia, a cena e dopocena, su richiesta del locale
-- (dicembre 2026). Il dopocena della regola aggiunge la stessa cifra a ogni formato: per avere il
-- doppio giusto alle magnum si scrive il prezzo dopocena nella scheda (latePriceCents).
-- La bottiglia è quella con stesso produttore, nome e annata nella stessa sezione; per Lallier
-- (R.019 / R.21) e Trichet (Brut / Extra Brut) il nome cambia, quindi sono indicate a mano.
-- Chi non ha la bottiglia in carta (Sui Nui) non cambia. Si applica una volta sola.
WITH coppie AS (
  SELECT m."id",
         b."priceCents" AS cena,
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
  WHERE m."sizeMl" = 1500
)
UPDATE "Wine" w
SET "priceCents" = c.cena * 2, "latePriceCents" = c.dopocena * 2, "updatedAt" = now()
FROM coppie c
WHERE c."id" = w."id";
