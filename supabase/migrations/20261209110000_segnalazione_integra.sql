-- RF_GU_08 / UC_01: payload e metadati degli allegati restano cifrati/opachi.
-- L'invio è atomico (integrazione, allegati, stato, storico e Audit Log nella stessa transazione);
-- un tentativo su pratica non più in attesa viene tracciato con esito NEGATO e restituito come
-- JSONB (`esito = CONFLITTO`), così la voce di audit non viene annullata da un rollback.
CREATE TABLE public.integrazione_pratica (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pratica_id UUID NOT NULL REFERENCES public.pratica(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payload_cifrato TEXT NOT NULL CHECK (length(trim(payload_cifrato)) > 0),
  iv TEXT NOT NULL CHECK (length(iv) = 16),
  versione_algoritmo TEXT NOT NULL
    CHECK (versione_algoritmo = 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'),
  dek_cifrata_cdf TEXT NOT NULL CHECK (length(trim(dek_cifrata_cdf)) > 0),
  key_version_id TEXT NOT NULL CHECK (length(trim(key_version_id)) > 0),
  data_invio TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_integrazione_pratica_pratica
  ON public.integrazione_pratica (pratica_id, data_invio);

CREATE TABLE public.allegato_integrazione (
  id UUID PRIMARY KEY,
  integrazione_id UUID NOT NULL REFERENCES public.integrazione_pratica(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bucket TEXT NOT NULL CHECK (bucket = 'allegati-segnalazioni'),
  storage_path TEXT NOT NULL UNIQUE,
  iv TEXT NOT NULL CHECK (length(iv) = 16),
  versione_algoritmo TEXT NOT NULL
    CHECK (versione_algoritmo = 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'),
  dek_cifrata_cdf TEXT NOT NULL CHECK (length(trim(dek_cifrata_cdf)) > 0),
  key_version_id TEXT NOT NULL CHECK (length(trim(key_version_id)) > 0),
  dimensione_bytes BIGINT NOT NULL CHECK (dimensione_bytes > 0 AND dimensione_bytes <= 52428800),
  CONSTRAINT allegato_integrazione_path_opaco CHECK (
    storage_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.enc$'
  ),
  CONSTRAINT allegato_integrazione_path_owner CHECK (
    split_part(storage_path, '/', 1) = owner_id::text
  ),
  CONSTRAINT allegato_integrazione_path_id CHECK (
    split_part(split_part(storage_path, '/', 2), '.', 1) = id::text
  )
);

-- Le tabelle delle integrazioni non sono leggibili dal ruolo `authenticated`: le policy dello
-- storage non possono interrogarle direttamente (errore di permessi). Si usano quindi funzioni
-- SECURITY DEFINER, che restituiscono solo un booleano.
CREATE OR REPLACE FUNCTION public.cdf_puo_leggere_allegato_integrazione(p_path TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.allegato_integrazione a
    JOIN public.integrazione_pratica i ON i.id = a.integrazione_id
    JOIN public.pratica p ON p.id = i.pratica_id
    WHERE a.storage_path = p_path
      AND p.cdf_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.allegato_gia_consegnato(p_path TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.allegato_integrazione WHERE storage_path = p_path)
      OR EXISTS (SELECT 1 FROM public.allegato_segnalazione WHERE storage_path = p_path);
$$;

REVOKE ALL ON FUNCTION public.cdf_puo_leggere_allegato_integrazione(TEXT)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cdf_puo_leggere_allegato_integrazione(TEXT)
  TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.allegato_gia_consegnato(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.allegato_gia_consegnato(TEXT) TO authenticated, service_role;

DROP POLICY IF EXISTS allegati_segnalazioni_storage_select ON storage.objects;
CREATE POLICY allegati_segnalazioni_storage_select ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'allegati-segnalazioni'
    AND (
      (
        COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
      OR (
        COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'CDF'
        AND EXISTS (
          SELECT 1
          FROM public.allegato_segnalazione a
          JOIN public.segnalazione s ON s.id = a.segnalazione_id
          WHERE a.storage_path = name
            AND s.stato = 'INVIATA'
        )
      )
      OR (
        COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'CDF'
        AND public.cdf_puo_leggere_allegato_integrazione(name)
      )
    )
  );

ALTER TABLE public.integrazione_pratica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integrazione_pratica FORCE ROW LEVEL SECURITY;
ALTER TABLE public.allegato_integrazione ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allegato_integrazione FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.integrazione_pratica, public.allegato_integrazione
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.integrazione_pratica, public.allegato_integrazione
  TO service_role;

-- Il tag AES-GCM aggiunge 16 byte oltre al limite applicativo di 50 MiB.
UPDATE storage.buckets
SET file_size_limit = 52428816
WHERE id = 'allegati-segnalazioni';

DROP POLICY IF EXISTS allegati_segnalazioni_storage_utente_delete ON storage.objects;
CREATE POLICY allegati_segnalazioni_storage_utente_delete ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'allegati-segnalazioni'
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
    AND (storage.foldername(name))[1] = auth.uid()::text
    -- Solo file non ancora consegnati: le prove già inviate al CDF non si possono cancellare.
    AND NOT public.allegato_gia_consegnato(name)
  );

CREATE OR REPLACE FUNCTION public.rpc_utente_invia_integrazione(
  p_utente_id UUID,
  p_pratica_id UUID,
  p_payload_cifrato TEXT,
  p_iv TEXT,
  p_versione_algoritmo TEXT,
  p_dek_cifrata_cdf TEXT,
  p_key_version_id TEXT,
  p_allegati_riferimenti JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_pratica RECORD;
  v_audit_id BIGINT;
  v_integrazione_id UUID := gen_random_uuid();
  v_transizione_id UUID;
  v_now TIMESTAMPTZ := now();
  v_allegato JSONB;
BEGIN
  IF p_payload_cifrato IS NULL OR length(trim(p_payload_cifrato)) = 0
     OR p_iv IS NULL OR length(p_iv) <> 16
     OR p_versione_algoritmo <> 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'
     OR p_dek_cifrata_cdf IS NULL OR length(trim(p_dek_cifrata_cdf)) = 0
     OR p_key_version_id IS NULL OR length(trim(p_key_version_id)) = 0
     OR p_allegati_riferimenti IS NULL OR jsonb_typeof(p_allegati_riferimenti) <> 'array' THEN
    RAISE EXCEPTION 'Payload integrazione non valido' USING ERRCODE = '22023';
  END IF;

  SELECT p.id, p.codice_pratica, p.owner_id, p.cdf_id, p.stato_corrente, p.sola_lettura
  INTO v_pratica
  FROM public.pratica p
  WHERE p.id = p_pratica_id
    AND p.owner_id = p_utente_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pratica non trovata o non accessibile' USING ERRCODE = 'P0002';
  END IF;
  IF v_pratica.stato_corrente <> 'IN_ATTESA_INTEGRAZIONI'
     OR v_pratica.sola_lettura
     OR v_pratica.cdf_id IS NULL THEN
    v_audit_id := public.rpc_registra_voce_audit(
      p_attore_id := p_utente_id,
      p_azione := 'INVIO_INTEGRAZIONI',
      p_pratica_id := p_pratica_id,
      p_esito := 'NEGATO',
      p_metadati := jsonb_build_object(
        'codice_pratica', v_pratica.codice_pratica,
        'stato_corrente', v_pratica.stato_corrente,
        'motivo', CASE WHEN v_pratica.sola_lettura THEN 'PRATICA_SOLA_LETTURA'
                       ELSE 'PRATICA_NON_IN_ATTESA' END
      )
    );
    RETURN jsonb_build_object(
      'esito', 'CONFLITTO',
      'id_pratica', p_pratica_id,
      'stato_corrente', v_pratica.stato_corrente,
      'audit_id', v_audit_id
    );
  END IF;

  INSERT INTO public.integrazione_pratica (
    id, pratica_id, owner_id, payload_cifrato, iv, versione_algoritmo,
    dek_cifrata_cdf, key_version_id, data_invio
  )
  VALUES (
    v_integrazione_id, p_pratica_id, p_utente_id, p_payload_cifrato, p_iv,
    p_versione_algoritmo, p_dek_cifrata_cdf, p_key_version_id, v_now
  );

  FOR v_allegato IN SELECT value FROM jsonb_array_elements(p_allegati_riferimenti)
  LOOP
    IF v_allegato ? 'nomeFile' OR v_allegato ? 'mimeType'
       OR v_allegato ->> 'bucket' <> 'allegati-segnalazioni'
       OR split_part(v_allegato ->> 'storagePath', '/', 1) <> p_utente_id::text
       OR split_part(v_allegato ->> 'storagePath', '/', 2) <>
          ((v_allegato ->> 'id') || '.enc')
       OR v_allegato ->> 'versioneAlgoritmo' <>
          'E2EE-AES256GCM-RSAOAEP-SHA256-v1'
       OR v_allegato ->> 'keyVersionId' <> p_key_version_id
       OR (v_allegato ->> 'dimensioneBytes')::BIGINT <= 0
       OR (v_allegato ->> 'dimensioneBytes')::BIGINT > 52428800 THEN
      RAISE EXCEPTION 'Riferimento allegato non valido' USING ERRCODE = '22023';
    END IF;

    -- L'oggetto cifrato deve essere già stato caricato dall'utente nel bucket.
    IF NOT EXISTS (
      SELECT 1 FROM storage.objects o
      WHERE o.bucket_id = 'allegati-segnalazioni'
        AND o.name = v_allegato ->> 'storagePath'
    ) THEN
      RAISE EXCEPTION 'Allegato cifrato non presente nello storage' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.allegato_integrazione (
      id, integrazione_id, owner_id, bucket, storage_path, iv,
      versione_algoritmo, dek_cifrata_cdf, key_version_id, dimensione_bytes
    )
    VALUES (
      (v_allegato ->> 'id')::UUID, v_integrazione_id, p_utente_id,
      v_allegato ->> 'bucket', v_allegato ->> 'storagePath',
      v_allegato ->> 'iv', v_allegato ->> 'versioneAlgoritmo',
      v_allegato ->> 'dekCifrataCdf', v_allegato ->> 'keyVersionId',
      (v_allegato ->> 'dimensioneBytes')::BIGINT
    );
  END LOOP;

  UPDATE public.pratica
  SET stato_corrente = 'IN_LAVORAZIONE', updated_at = v_now
  WHERE id = p_pratica_id;

  INSERT INTO public.storico_transizione (
    pratica_id, stato_precedente, stato_nuovo, data_transizione
  )
  VALUES (
    p_pratica_id, 'IN_ATTESA_INTEGRAZIONI', 'IN_LAVORAZIONE', v_now
  )
  RETURNING id INTO v_transizione_id;

  -- Audit di soli metadati: mai il contenuto cifrato dell'integrazione.
  v_audit_id := public.rpc_registra_voce_audit(
    p_attore_id := p_utente_id,
    p_azione := 'INVIO_INTEGRAZIONI',
    p_pratica_id := p_pratica_id,
    p_esito := 'SUCCESSO',
    p_metadati := jsonb_build_object(
      'codice_pratica', v_pratica.codice_pratica,
      'stato_precedente', 'IN_ATTESA_INTEGRAZIONI',
      'stato_corrente', 'IN_LAVORAZIONE',
      'id_integrazione', v_integrazione_id,
      'numero_allegati', jsonb_array_length(p_allegati_riferimenti)
    )
  );

  RETURN jsonb_build_object(
    'esito', 'SUCCESSO',
    'id_pratica', p_pratica_id,
    'owner_id', p_utente_id,
    'cdf_id', v_pratica.cdf_id,
    'stato_corrente', 'IN_LAVORAZIONE',
    'data_transizione', v_now,
    'id_transizione', v_transizione_id,
    'audit_id', v_audit_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_utente_invia_integrazione(
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_utente_invia_integrazione(
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB
) TO service_role;

CREATE OR REPLACE FUNCTION public.rpc_cdf_consulta_integrazioni(
  p_cdf_id UUID,
  p_pratica_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  PERFORM public.verifica_cdf_attivo(p_cdf_id);
  IF NOT EXISTS (
    SELECT 1 FROM public.pratica
    WHERE id = p_pratica_id AND cdf_id = p_cdf_id
  ) THEN
    RAISE EXCEPTION 'Pratica non trovata o non assegnata al CDF' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', i.id,
        'payload_cifrato', i.payload_cifrato,
        'iv', i.iv,
        'versione_algoritmo', i.versione_algoritmo,
        'dek_cifrata_cdf', i.dek_cifrata_cdf,
        'key_version_id', i.key_version_id,
        'data_invio', i.data_invio,
        'allegati', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', a.id,
            'bucket', a.bucket,
            'storage_path', a.storage_path,
            'iv', a.iv,
            'versione_algoritmo', a.versione_algoritmo,
            'dek_cifrata_cdf', a.dek_cifrata_cdf,
            'key_version_id', a.key_version_id,
            'dimensione_bytes', a.dimensione_bytes
          ))
          FROM public.allegato_integrazione a
          WHERE a.integrazione_id = i.id
        ), '[]'::jsonb)
      )
      ORDER BY i.data_invio
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.integrazione_pratica i
  WHERE i.pratica_id = p_pratica_id;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cdf_consulta_integrazioni(UUID, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cdf_consulta_integrazioni(UUID, UUID)
  TO service_role;
