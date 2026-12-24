-- Fongaro Cuvée Extra Brut 2023 aggiunto alla carta su richiesta del locale (dicembre 2026).
-- 35 € a cena: con le regole del locale fa 50 € dopocena e 60 € all'aperitivo di Natale.
-- Va subito prima del Fongaro Riserva, se c'è; altrimenti in fondo ai Metodi Classici Italiani.
-- Non duplica un vino già inserito a mano. Si applica una volta sola; su un database vuoto non fa nulla.
INSERT INTO "Wine" (
  "id", "venueId", "sectionId", "sortOrder", "producer", "origin", "region", "country",
  "name", "vintage", "sizeMl", "grapes", "priceCents", "updatedAt"
)
SELECT
  gen_random_uuid()::text, v."id", s."id",
  COALESCE(
    (SELECT MIN(w."sortOrder") - 1 FROM "Wine" w WHERE w."sectionId" = s."id" AND w."producer" = 'Fongaro'),
    (SELECT MAX(w."sortOrder") + 10 FROM "Wine" w WHERE w."sectionId" = s."id"),
    10
  ),
  'Fongaro', 'Roncà, Veneto', 'Veneto', 'IT',
  'Cuvée Extra Brut Metodo Classico', 2023, 750, ARRAY['Durella', 'Incrocio Manzoni', 'Chardonnay'], 3500, now()
FROM "Venue" v
JOIN "Section" s ON s."venueId" = v."id" AND s."key" = 'bollicine-metodi-classici'
WHERE v."slug" = 'gelsi'
  AND NOT EXISTS (
    SELECT 1 FROM "Wine" w
    WHERE w."venueId" = v."id" AND w."producer" ILIKE '%Fongaro%' AND w."name" ILIKE '%Cuv%e%' AND w."sizeMl" = 750
  );
