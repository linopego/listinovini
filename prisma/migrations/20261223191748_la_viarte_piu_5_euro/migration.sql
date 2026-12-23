-- Vini di La Viarte: +5 € sul prezzo cena, su richiesta del locale (dicembre 2026).
-- Il dopocena segue da solo la regola del locale. Si applica una volta sola.
UPDATE "Wine"
SET "priceCents" = "priceCents" + 500, "updatedAt" = now()
WHERE "producer" = 'La Viarte'
  AND "venueId" IN (SELECT "id" FROM "Venue" WHERE "slug" = 'gelsi');
