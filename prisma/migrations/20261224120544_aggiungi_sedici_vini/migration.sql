-- Sedici vini aggiunti alla carta su richiesta del locale (dicembre 2026).
-- Dati dalle etichette, prezzi cena scelti dal locale; il dopocena segue la regola del locale.
-- Vanno in fondo alla loro sezione, come i vini creati dal retro.
-- Un vino già inserito a mano (stesso produttore, nome, annata e formato) non viene duplicato.
-- Si applica una volta sola; su un database vuoto non fa nulla.
WITH nuovi ("section", "pos", "producer", "origin", "region", "country", "name", "match", "vintage", "sizeMl", "grapes", "priceCents") AS (
  VALUES
    -- Bianchi
    ('bianchi', 1, 'Cantina Colterenzio', 'Appiano, Alto Adige', 'Alto Adige', 'IT', 'Gewürztraminer Alto Adige DOC', '%Gew%rztraminer%', 2025, 750, ARRAY['Gewürztraminer'], 3000),
    ('bianchi', 2, 'Torre Rosazza', 'Manzano, Friuli', 'Friuli', 'IT', 'Friulano DOC Friuli Colli Orientali', '%Friulano%', 2024, 750, ARRAY['Friulano'], 3000),
    ('bianchi', 3, 'Ceretto', 'Alba, Piemonte', 'Piemonte', 'IT', 'Langhe Arneis DOC “Blangé”', '%Blang%', 2022, 750, ARRAY['Arneis'], 4000),
    -- Rossi
    ('rossi', 1, 'Cantina Colterenzio', 'Appiano, Alto Adige', 'Alto Adige', 'IT', 'Lagrein Alto Adige DOC', '%Lagrein%', 2025, 750, ARRAY['Lagrein'], 3000),
    -- Bollicine · Selezione Casa dei Gelsi (dove c'è già il Prosecco)
    ('bollicine-selezione', 1, 'Mongarda', 'Col San Martino, Veneto', 'Veneto', 'IT', 'Valdobbiadene Prosecco Superiore DOCG Brut', '%Valdobbiadene%', 2025, 750, ARRAY['Glera'], 3500),
    ('bollicine-selezione', 2, 'Col Vetoraz', 'Valdobbiadene, Veneto', 'Veneto', 'IT', 'Valdobbiadene DOCG “Coste di Levante” Brut', '%Levante%', 2025, 750, ARRAY['Glera'], 3500),
    ('bollicine-selezione', 3, 'Torre Rosazza', 'Manzano, Friuli', 'Friuli', 'IT', 'Ribolla Gialla Spumante Brut', '%Ribolla%', 2025, 750, ARRAY['Ribolla Gialla'], 3500),
    -- Bollicine · Pépites de France
    ('bollicine-pepites', 1, 'Vignerons des Terres Secrètes', 'Borgogna, Francia', 'Borgogna', 'FR', 'Crémant de Bourgogne Brut', '%Cr%mant%', NULL::int, 750, ARRAY['Chardonnay', 'Pinot Nero', 'Aligoté', 'Gamay'], 4000),
    -- Bollicine · Metodi Classici Italiani
    ('bollicine-metodi-classici', 1, 'Tenuta Musone', 'Cingoli, Marche', 'Marche', 'IT', 'Verdicchio dei Castelli di Jesi DOC “Musa” Metodo Classico Brut', '%Musa%', 2022, 750, ARRAY['Verdicchio'], 4000),
    ('bollicine-metodi-classici', 2, 'Camporè', 'Randazzo, Sicilia', 'Sicilia', 'IT', 'Nerello Mascalese Terre Siciliane IGT Metodo Classico', '%Nerello%', 2022, 750, ARRAY['Nerello Mascalese'], 5000),
    ('bollicine-metodi-classici', 3, 'Fongaro', 'Roncà, Veneto', 'Veneto', 'IT', 'Monti Lessini DOC Metodo Classico Riserva Brut', '%Riserva%Brut%', 2016, 750, ARRAY['Durella'], 7500),
    -- Bollicine · Franciacorta
    ('bollicine-franciacorta', 1, 'Contadi Castaldi', 'Adro, Lombardia', 'Lombardia', 'IT', 'Franciacorta DOCG Brut', '%Franciacorta%Brut', NULL, 750, ARRAY['Chardonnay', 'Pinot Bianco', 'Pinot Nero'], 4500),
    ('bollicine-franciacorta', 2, 'Contadi Castaldi', 'Adro, Lombardia', 'Lombardia', 'IT', 'Franciacorta DOCG Satèn Brut', '%Sat%n%', 2022, 750, ARRAY['Chardonnay'], 5500),
    ('bollicine-franciacorta', 3, 'Bellavista', 'Erbusco, Lombardia', 'Lombardia', 'IT', 'Franciacorta DOCG “Alma Assemblage 3” Extra Brut', '%Alma%Brut', NULL, 750, ARRAY['Chardonnay', 'Pinot Nero', 'Pinot Bianco'], 6000),
    ('bollicine-franciacorta', 4, 'Bellavista', 'Erbusco, Lombardia', 'Lombardia', 'IT', 'Franciacorta DOCG “Alma Assemblage 3” Extra Brut', '%Alma%Brut', NULL, 1500, ARRAY['Chardonnay', 'Pinot Nero', 'Pinot Bianco'], 12000),
    ('bollicine-franciacorta', 5, 'Bellavista', 'Erbusco, Lombardia', 'Lombardia', 'IT', 'Franciacorta DOCG “Alma Assemblage 3” Extra Brut Rosé', '%Alma%Ros%', NULL, 750, ARRAY['Chardonnay', 'Pinot Nero'], 7500)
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
  n."producer", n."origin", n."region", n."country",
  n."name", n."vintage", n."sizeMl", n."grapes", n."priceCents", now()
FROM nuovi n
JOIN "Venue" v ON v."slug" = 'gelsi'
JOIN "Section" s ON s."venueId" = v."id" AND s."key" = n."section"
WHERE NOT EXISTS (
  SELECT 1 FROM "Wine" w
  WHERE w."venueId" = v."id"
    AND w."producer" ILIKE '%' || replace(n."producer", 'Cantina ', '') || '%'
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
