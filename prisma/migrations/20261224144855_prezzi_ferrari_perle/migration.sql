-- Ferrari Perlé Brut, prezzi scelti dal locale (dicembre 2026) partendo dall'aperitivo di Natale:
-- bottiglia 95 € → dopocena 85 €, cena 65 €; magnum il doppio esatto: 190 €, 170 €, 130 €.
-- La bottiglia segue la regola del dopocena (+20 €); la magnum ha il suo prezzo dopocena scritto.
UPDATE "Wine"
SET "priceCents" = CASE "sizeMl" WHEN 750 THEN 6500 ELSE 13000 END,
    "latePriceCents" = CASE "sizeMl" WHEN 750 THEN NULL ELSE 17000 END,
    "updatedAt" = now()
WHERE "producer" = 'Ferrari' AND "name" ILIKE '%Perl_ Brut%' AND "sizeMl" IN (750, 1500)
  AND "venueId" IN (SELECT "id" FROM "Venue" WHERE "slug" = 'gelsi');
