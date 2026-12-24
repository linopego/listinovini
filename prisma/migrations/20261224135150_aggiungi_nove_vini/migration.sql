-- Nove vini aggiunti alla carta su richiesta del locale (dicembre 2026).
-- Dati dalle etichette, prezzi cena scelti dal locale; dopocena e Natale seguono le loro regole.
-- Se il produttore è già in quella sezione il vino va subito dopo i suoi, altrimenti in fondo.
-- Un vino già inserito a mano (stesso produttore, nome, annata e formato) non viene duplicato.
-- Si applica una volta sola; su un database vuoto non fa nulla.
WITH nuovi ("section", "pos", "producer", "origin", "region", "country", "name", "match", "vintage", "sizeMl", "grapes", "priceCents") AS (
  VALUES
    -- Bianchi
    ('bianchi', 1, 'Henri Bourgeois', 'Chavignol, Loira', 'Loira', 'FR', 'Pouilly-Fumé', '%Pouilly%', 2024, 750, ARRAY['Sauvignon Blanc'], 4500),
    ('bianchi', 2, 'Domaine Sorin Coquard', 'Saint-Bris-le-Vineux, Borgogna', 'Borgogna', 'FR', 'Bourgogne Côtes d''Auxerre Blanc', '%Auxerre%', 2025, 750, ARRAY['Chardonnay'], 4000),
    ('bianchi', 3, 'Zanotelli', 'Val di Cembra, Trentino', 'Trentino', 'IT', 'Riesling Trentino DOC', '%Riesling%', 2023, 750, ARRAY['Riesling'], 4000),
    ('bianchi', 4, 'Zanotelli', 'Val di Cembra, Trentino', 'Trentino', 'IT', 'Kerner Trentino DOC “Le Stròpe”', '%Kerner%', 2025, 750, ARRAY['Kerner'], 4000),
    -- Bollicine · Metodi Classici Italiani
    ('bollicine-metodi-classici', 1, 'Tenuta Il Falchetto', 'Santo Stefano Belbo, Piemonte', 'Piemonte', 'IT', 'Alta Langa DOCG Blanc de Blanc Extra Brut', '%Alta Langa%', 2022, 750, ARRAY['Chardonnay'], 5500),
    -- Bollicine · Selezione Casa dei Gelsi (accanto alla bottiglia di Lallier)
    ('bollicine-selezione', 1, 'Maison Lallier', 'Aÿ, Champagne', 'Champagne', 'FR', 'Champagne R.019 Brut', '%R%19%', NULL::int, 1500, ARRAY['Pinot Nero', 'Chardonnay'], 11000),
    -- Bollicine · I Classici
    ('bollicine-classici', 1, 'Ruinart', 'Reims, Champagne', 'Champagne', 'FR', 'Champagne Blanc de Blancs Brut', '%Blanc de Blancs%', NULL, 1500, ARRAY['Chardonnay'], 28000),
    ('bollicine-classici', 2, 'Ruinart', 'Reims, Champagne', 'Champagne', 'FR', 'Champagne Millésimé Brut', '%Mill%sim%', 2016, 750, ARRAY['Chardonnay', 'Pinot Nero'], 16000),
    ('bollicine-classici', 3, 'Bollinger', 'Aÿ, Champagne', 'Champagne', 'FR', 'Champagne “Special Cuvée” Brut', '%Special Cuv%', NULL, 750, ARRAY['Pinot Nero', 'Chardonnay', 'Pinot Meunier'], 11000)
)
INSERT INTO "Wine" (
  "id", "venueId", "sectionId", "sortOrder", "producer", "origin", "region", "country",
  "name", "vintage", "sizeMl", "grapes", "priceCents", "updatedAt"
)
SELECT
  gen_random_uuid()::text,
  s."venueId",
  s."id",
  COALESCE(
    (SELECT MAX(w."sortOrder") FROM "Wine" w WHERE w."sectionId" = s."id" AND w."producer" = n."producer") + n."pos",
    COALESCE((SELECT MAX(w."sortOrder") FROM "Wine" w WHERE w."sectionId" = s."id"), 0) + n."pos" * 10
  ),
  n."producer", n."origin", n."region", n."country",
  n."name", n."vintage", n."sizeMl", n."grapes", n."priceCents", now()
FROM nuovi n
JOIN "Venue" v ON v."slug" = 'gelsi'
JOIN "Section" s ON s."venueId" = v."id" AND s."key" = n."section"
WHERE NOT EXISTS (
  SELECT 1 FROM "Wine" w
  WHERE w."venueId" = v."id"
    AND w."producer" ILIKE '%' || replace(replace(replace(n."producer", 'Maison ', ''), 'Tenuta ', ''), 'Domaine ', '') || '%'
    AND w."name" ILIKE n."match"
    AND w."vintage" IS NOT DISTINCT FROM n."vintage"
    AND w."sizeMl" = n."sizeMl"
);

-- Il Rosé “Liende” resta in coda ai Bianchi, dopo i nuovi arrivati.
UPDATE "Wine" r
SET "sortOrder" = (SELECT MAX(w."sortOrder") FROM "Wine" w WHERE w."sectionId" = r."sectionId") + 10, "updatedAt" = now()
FROM "Section" s, "Venue" v
WHERE s."id" = r."sectionId" AND s."key" = 'bianchi'
  AND v."id" = r."venueId" AND v."slug" = 'gelsi'
  AND r."producer" = 'La Viarte' AND r."name" ILIKE '%Liende%';
