-- Prezzo dell'aperitivo di Natale scritto vino per vino; vuoto = dopocena + 10 € (come prima).
ALTER TABLE "Wine" ADD COLUMN "natalePriceCents" INTEGER;

-- Prezzi di Natale scelti dal locale (25 dicembre 2026). Cena e dopocena non cambiano.
-- I vini non elencati restano a dopocena + 10 €.
WITH prezzi ("producer", "name", "sizeMl", "euro") AS (
  VALUES
    ('%Revi', 'Trento DOC Brut Mill%', 750, 60),
    ('%Revi', 'Trento DOC Brut Ros%', 750, 70),
    ('%Revi', 'Trento DOC Brut Mill%', 1500, 120),
    ('%Vitteaut%', '%Cr_mant%', 750, 65),
    ('Sui Nui', '%Prosecco%', 1500, 110),
    ('Mongarda', '%Valdobbiadene%', 750, 60),
    ('Col Vetoraz', '%Levante%', 750, 60),
    ('Torre Rosazza', '%Ribolla%', 750, 60),
    ('%Terres Secr%', '%Cr_mant%', 750, 65),
    ('Ruinart', 'Champagne Brut', 750, 140),
    ('Ruinart', '%Ros_ Brut', 750, 160),
    ('Ruinart', '%Blanc de Blancs%', 750, 160),
    ('Ruinart', '%Blanc de Blancs%', 1500, 320),
    ('Ruinart', '%Mill%sim%', 750, 170),
    ('Dom P_rignon', 'Champagne Vintage%', 750, 430),
    ('Dom P_rignon', '%Luminous%', 750, 530),
    ('Bollinger', '%Special Cuv%', 750, 130),
    ('Tenuta Musone', '%Musa%', 750, 60),
    ('Campor_', '%Nerello%', 750, 75),
    ('Fongaro', '%Monti Lessini%', 750, 105),
    ('Fongaro', 'Cuv_e%', 750, 60),
    ('%Falchetto', '%Alta Langa%', 750, 80),
    ('Ca'' del Bosco', '%Anna Maria Clementi%', 750, 180),
    ('Contadi Castaldi', '%Sat_n%', 750, 80),
    ('Contadi Castaldi', 'Franciacorta DOCG Brut', 750, 65),
    ('Bellavista', '%Alma%Extra Brut', 750, 85),
    ('Bellavista', '%Alma%Extra Brut', 1500, 170),
    ('Bellavista', '%Alma%Ros_', 750, 100),
    ('Ferrari', '%Perl_ Brut%', 750, 95),
    ('Ferrari', '%Perl_ Brut%', 1500, 190),
    ('Ferrari', '%Perl_ Ros_%', 750, 105),
    ('Ferrari', '%Perl_ Bianco%', 750, 100),
    ('Ferrari', 'Giulio Ferrari%', 750, 310),
    ('C_ dei Frati', 'Lugana%I Frati%', 750, 60),
    ('C_ dei Frati', 'Lugana%I Frati%', 1500, 120),
    ('Marco Sara', '%Ribolla%', 750, 50),
    ('%Edom_', '%Aitna%', 750, 65),
    ('Henri Bourgeois', '%Pouilly%', 750, 70),
    ('%Sorin Coquard', '%Auxerre%', 750, 55),
    ('Zanotelli', '%Riesling%', 750, 50),
    ('Zanotelli', '%Kerner%', 750, 50),
    ('%Fenocchio', '%Nebbiolo%', 750, 55),
    ('Zanotelli', '%Pinot Nero%', 750, 55),
    ('Bertani', 'Valpolicella DOC%Valpantena%', 750, 50),
    ('Bertani', '%Ripasso%', 750, 60),
    ('Tenuta Lunelli', '%Aliotto%', 750, 50),
    ('Tenuta Lunelli', '%Ziggurat%', 750, 55)
)
UPDATE "Wine" w
SET "natalePriceCents" = p."euro" * 100, "updatedAt" = now()
FROM prezzi p
WHERE w."producer" ILIKE p."producer" AND w."name" ILIKE p."name" AND w."sizeMl" = p."sizeMl"
  AND w."venueId" IN (SELECT "id" FROM "Venue" WHERE "slug" = 'gelsi');
