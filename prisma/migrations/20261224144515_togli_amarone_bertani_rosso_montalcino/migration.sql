-- Vini tolti da tutti i listini su richiesta del locale (dicembre 2026): Amarone di Bertani e
-- Rosso di Montalcino di Angelini (il Brunello di Angelini resta).
-- Archiviati, non eliminati: si rimettono in carta dal retro con «Visibile in carta».
UPDATE "Wine"
SET "isActive" = false, "updatedAt" = now()
WHERE "isActive"
  AND "venueId" IN (SELECT "id" FROM "Venue" WHERE "slug" = 'gelsi')
  AND (
    ("producer" ILIKE '%Bertani%' AND "name" ILIKE '%Amarone%')
    OR ("producer" ILIKE '%Angelini%' AND "name" ILIKE 'Rosso di Montalcino%')
  );
