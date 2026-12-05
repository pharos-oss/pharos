-- ============================================================================
-- Migration 008: Bucket Privato Storage per Allegati Cifrati (RNF_A_01, RNF_U_02)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'allegati-cifrati',
  'allegati-cifrati',
  false,
  52428800, -- 50 MiB (RNF_U_02)
  ARRAY[
    'application/octet-stream',
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'audio/mpeg',
    'audio/mp4',
    'audio/wav',
    'audio/ogg',
    'video/mp4',
    'video/webm'
  ]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Caricamento consentito solo nel prefisso dell'account utente con nome oggetto UUIDv4 opaco
CREATE POLICY "storage_allegati_cifrati_insert_own_uuid"
  ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'allegati-cifrati'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.filename(name)) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.enc$'
  );

-- Lettura consentita al proprietario dell'upload oppure al CDF
CREATE POLICY "storage_allegati_cifrati_select_owner_o_cdf"
  ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'allegati-cifrati'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.current_app_role() = 'CDF'
    )
  );