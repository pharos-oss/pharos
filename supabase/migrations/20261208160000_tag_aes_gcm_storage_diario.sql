-- Un blob AES-GCM include 16 byte di tag oltre al file originale.
-- Conserva il limite di 50 MiB sul file in chiaro e consente il tag cifrato.
UPDATE public.evento_diario
SET data_evento = NULL, ora_evento = NULL
WHERE data_evento IS NOT NULL OR ora_evento IS NOT NULL;

DROP INDEX IF EXISTS public.idx_evento_diario_diario;

UPDATE storage.buckets
SET file_size_limit = 52428816
WHERE id = 'allegati-diario';
