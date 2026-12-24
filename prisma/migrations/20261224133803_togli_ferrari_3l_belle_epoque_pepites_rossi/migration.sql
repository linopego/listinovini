-- Vini tolti da tutti i listini su richiesta del locale (dicembre 2026): Ferrari Perlé 3 litri,
-- Perrier-Jouët Belle Époque e tutti i rossi delle «Pépites de France».
-- Archiviati, non eliminati: si rimettono in carta dal retro con «Visibile in carta».
UPDATE "Wine" w
SET "isActive" = false, "updatedAt" = now()
FROM "Section" s, "Venue" v
WHERE s."id" = w."sectionId" AND v."id" = w."venueId" AND v."slug" = 'gelsi'
  AND w."isActive"
  AND (
    (w."producer" = 'Ferrari' AND w."sizeMl" = 3000)
    OR (w."producer" ILIKE 'Perrier%' AND w."name" ILIKE '%Belle %poque%')
    OR s."key" = 'rossi-pepites'
  );
