-- Vini tolti dalla carta su richiesta del locale (dicembre 2026).
-- Archiviati, non eliminati: come «Archivia» nel retro. Restano in Listino, con il loro
-- storico di magazzino, e si rimettono in carta con l'interruttore «Visibile in carta».
-- Si applica una volta sola, al primo deploy che contiene questa migrazione.
UPDATE "Wine"
SET "isActive" = false, "updatedAt" = now()
WHERE "isActive"
  AND "venueId" IN (SELECT "id" FROM "Venue" WHERE "slug" = 'gelsi')
  AND (
    -- Jeu de Bulles
    ("producer" = 'Vins des Broyers' AND "name" ILIKE 'Jeu de Bulles%')
    -- Taittinger Brut Prestige (bottiglia e Jeroboam; il Magnum resta) e Rosé
    OR ("producer" = 'Taittinger' AND "name" = 'Champagne Brut Prestige' AND "sizeMl" IN (750, 3000))
    OR ("producer" = 'Taittinger' AND "name" ILIKE '%Rosé%' AND "sizeMl" = 750)
    -- Cà dei Frati, Cuvée dei Frati Extra Brut e Dosaggio Zero
    OR ("producer" = 'Cà dei Frati' AND "name" ILIKE 'Cuvée dei Frati%' AND ("name" ILIKE '%Extra Brut%' OR "name" ILIKE '%Dosaggio Zero%'))
    -- Ca' del Bosco Cuvée Prestige, bottiglia e Magnum (l'Anna Maria Clementi resta)
    OR ("producer" = 'Ca'' del Bosco' AND "name" ILIKE '%Cuvée Prestige%' AND "sizeMl" IN (750, 1500))
    -- Crémant di Sandro Salis
    OR ("producer" = 'Sandro Salis' AND "name" ILIKE '%Crémant%')
    -- Perle Blanche di Christine Nadalie
    OR ("producer" = 'Christine Nadalie' AND "name" ILIKE 'Perle Blanche%')
  );
