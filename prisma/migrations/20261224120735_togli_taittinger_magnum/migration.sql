-- Taittinger Brut Prestige Magnum tolto dalla carta su richiesta del locale (dicembre 2026).
-- Archiviato, non eliminato: si rimette in carta dal retro con «Visibile in carta».
UPDATE "Wine"
SET "isActive" = false, "updatedAt" = now()
WHERE "isActive"
  AND "producer" = 'Taittinger' AND "sizeMl" = 1500
  AND "venueId" IN (SELECT "id" FROM "Venue" WHERE "slug" = 'gelsi');
