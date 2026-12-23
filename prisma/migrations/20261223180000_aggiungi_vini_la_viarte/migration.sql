-- Sei vini di La Viarte aggiunti alla carta su richiesta del locale (dicembre 2026).
-- Dati dalle etichette, prezzi cena scelti dal locale; il dopocena segue la regola del locale.
-- Vanno in fondo alla loro sezione, come i vini creati dal retro; il rosé sta in coda ai Bianchi.
-- Un vino già inserito a mano (stesso produttore, vitigno e annata) non viene duplicato.
-- Si applica una volta sola; su un database vuoto non fa nulla.
WITH nuovi ("section", "pos", "name", "match", "vintage", "grapes", "priceCents") AS (
  VALUES
    ('bianchi', 1, 'Friulano DOC Friuli Colli Orientali',            '%Friulano%',      2025, ARRAY['Friulano'],        2500),
    ('bianchi', 2, 'Ribolla Gialla DOC Friuli Colli Orientali',      '%Ribolla%',       2025, ARRAY['Ribolla Gialla'],  2500),
    ('bianchi', 3, 'Sauvignon DOC Friuli Colli Orientali',           '%Sauvignon%',     2025, ARRAY['Sauvignon Blanc'], 2500),
    ('bianchi', 4, 'Rosé Trevenezie IGT “Liende”',                   '%Liende%',        2025, ARRAY['Schioppettino'],   3000),
    ('rossi',   1, 'Schioppettino Venezia Giulia IGT “Oparis”',      '%Schioppettino%', 2024, ARRAY['Schioppettino'],   2500),
    ('rossi',   2, 'Tazzelenghe Riserva DOC Friuli Colli Orientali', '%Tazzelenghe%',   2016, ARRAY['Tazzelenghe'],     4500)
)
INSERT INTO "Wine" (
  "id", "venueId", "sectionId", "sortOrder", "producer", "origin", "region", "country",
  "name", "vintage", "sizeMl", "grapes", "priceCents", "updatedAt"
)
SELECT
  gen_random_uuid()::text,
  s."venueId",
  s."id",
  COALESCE((SELECT MAX(w."sortOrder") FROM "Wine" w WHERE w."sectionId" = s."id"), 0) + n."pos" * 10,
  'La Viarte', 'Prepotto, Friuli', 'Friuli', 'IT',
  n."name", n."vintage", 750, n."grapes", n."priceCents", now()
FROM nuovi n
JOIN "Venue" v ON v."slug" = 'gelsi'
JOIN "Section" s ON s."venueId" = v."id" AND s."key" = n."section"
WHERE NOT EXISTS (
  SELECT 1 FROM "Wine" w
  WHERE w."venueId" = v."id"
    AND w."producer" ILIKE '%Viarte%'
    AND w."name" ILIKE n."match"
    AND w."vintage" IS NOT DISTINCT FROM n."vintage"
    AND w."sizeMl" = 750
);
