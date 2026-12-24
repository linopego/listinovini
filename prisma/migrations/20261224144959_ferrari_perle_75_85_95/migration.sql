-- Ferrari Perlé Brut, prezzi definitivi scelti dal locale (dicembre 2026), solo per questo vino:
-- bottiglia 75 € cena, 85 € dopocena, 95 € Natale; magnum il doppio esatto: 150, 170 e 190 €.
-- Il dopocena è scritto nella scheda perché qui aumenta di 10 € e non di 20 come da regola.
UPDATE "Wine"
SET "priceCents" = CASE "sizeMl" WHEN 750 THEN 7500 ELSE 15000 END,
    "latePriceCents" = CASE "sizeMl" WHEN 750 THEN 8500 ELSE 17000 END,
    "updatedAt" = now()
WHERE "producer" = 'Ferrari' AND "name" ILIKE '%Perl_ Brut%' AND "sizeMl" IN (750, 1500)
  AND "venueId" IN (SELECT "id" FROM "Venue" WHERE "slug" = 'gelsi');
