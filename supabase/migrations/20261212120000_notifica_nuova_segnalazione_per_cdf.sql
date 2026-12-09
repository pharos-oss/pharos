-- Campanella del CDF (feat/integrazione-mvp): l'avviso «nuova segnalazione» non è più un unico record
-- broadcast (destinatario_id nullo, che nessun client legge e senza stato di lettura per singolo CDF)
-- ma una notifica personale per ogni CDF attivo, con id_pratica per aprire subito il dettaglio.
-- Dipende da: public.cdf (20261208100000) e da id_pratica / chiave_deduplica (20261207130000).

-- `rpc_invia_segnalazione`: invariata rispetto a 20261207101500, tranne l'avviso al CDF (vedi sotto).
CREATE OR REPLACE FUNCTION public.rpc_invia_segnalazione(
  p_owner_id UUID,
  p_tipologia TEXT,
  p_componente_accademica TEXT,
  p_anno SMALLINT,
  p_mese SMALLINT,
  p_payload_cifrato TEXT,
  p_iv TEXT,
  p_versione_algoritmo TEXT,
  p_dek_cifrata_cdf TEXT,
  p_dek_cifrata_utente TEXT,
  p_iv_dek_utente TEXT,
  p_key_version_id TEXT,
  p_eventi_diario_ids UUID[] DEFAULT '{}',
  p_numero_allegati INTEGER DEFAULT 0,
  p_id_bozza UUID DEFAULT NULL,
  p_allegati JSONB DEFAULT '[]'::jsonb
)
RETURNS TABLE (
  id_segnalazione UUID,
  id_pratica UUID,
  codice_pratica TEXT,
  stato TEXT,
  data_invio TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_segnalazione_id UUID;
  v_pratica_id UUID;
  v_codice TEXT;
  v_now TIMESTAMPTZ := now();
  v_eventi_richiesti INTEGER := 0;
  v_eventi_posseduti INTEGER := 0;
  v_allegato JSONB;
  v_storage_path TEXT;
BEGIN
  -- Controllo ownership sugli eventi del diario referenziati (previene IDOR su UUID altrui)
  IF COALESCE(array_length(p_eventi_diario_ids, 1), 0) > 0
     AND to_regclass('public.evento_diario') IS NOT NULL THEN
    SELECT count(DISTINCT req_id) INTO v_eventi_richiesti
    FROM unnest(p_eventi_diario_ids) AS req_id;

    SELECT count(DISTINCT e.id) INTO v_eventi_posseduti
    FROM public.evento_diario e
    WHERE e.id = ANY(p_eventi_diario_ids)
      AND e.owner_id = p_owner_id;

    IF v_eventi_posseduti <> v_eventi_richiesti THEN
      RAISE EXCEPTION 'Operazione negata: uno o più eventi del diario non esistono o non appartengono al segnalante.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF p_allegati IS NOT NULL AND jsonb_typeof(p_allegati) <> 'array' THEN
    RAISE EXCEPTION 'Parametro p_allegati deve essere un array JSON.'
      USING ERRCODE = '22023';
  END IF;

  v_codice := 'PH-' || to_char(v_now AT TIME ZONE 'UTC', 'YYYY') || '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.segnalazione (
    owner_id,
    tipologia,
    payload_cifrato,
    iv,
    versione_algoritmo,
    dek_cifrata_cdf,
    dek_cifrata_utente,
    iv_dek_utente,
    key_version_id,
    stato,
    eventi_diario_ids,
    numero_allegati,
    data_creazione,
    data_invio
  )
  VALUES (
    p_owner_id,
    p_tipologia,
    p_payload_cifrato,
    p_iv,
    p_versione_algoritmo,
    p_dek_cifrata_cdf,
    p_dek_cifrata_utente,
    p_iv_dek_utente,
    p_key_version_id,
    'INVIATA',
    COALESCE(p_eventi_diario_ids, '{}'),
    COALESCE(p_numero_allegati, 0),
    v_now,
    v_now
  )
  RETURNING id INTO v_segnalazione_id;

  FOR v_allegato IN
    SELECT value FROM jsonb_array_elements(COALESCE(p_allegati, '[]'::jsonb))
  LOOP
    v_storage_path := v_allegato ->> 'storagePath';
    IF v_storage_path IS NULL OR v_storage_path NOT LIKE (p_owner_id::text || '/%') THEN
      RAISE EXCEPTION 'Operazione negata: storage_path allegato non appartenente al segnalante.'
        USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.allegato_segnalazione (
      id,
      segnalazione_id,
      owner_id,
      bucket,
      storage_path,
      iv,
      versione_algoritmo,
      dek_cifrata_cdf,
      dek_cifrata_utente,
      iv_dek_utente,
      key_version_id,
      dimensione_bytes,
      created_at
    )
    VALUES (
      (v_allegato ->> 'id')::uuid,
      v_segnalazione_id,
      p_owner_id,
      COALESCE(v_allegato ->> 'bucket', 'allegati-segnalazioni'),
      v_storage_path,
      v_allegato ->> 'iv',
      COALESCE(v_allegato ->> 'versioneAlgoritmo', 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'),
      v_allegato ->> 'dekCifrataCdf',
      v_allegato ->> 'dekCifrataUtente',
      v_allegato ->> 'ivDekUtente',
      v_allegato ->> 'keyVersionId',
      (v_allegato ->> 'dimensioneBytes')::bigint,
      v_now
    );
  END LOOP;

  INSERT INTO public.pratica (
    codice_pratica,
    segnalazione_id,
    owner_id,
    tipologia,
    stato_corrente,
    sola_lettura,
    data_ricezione,
    updated_at
  )
  VALUES (
    v_codice,
    v_segnalazione_id,
    p_owner_id,
    p_tipologia,
    'INVIATA',
    false,
    v_now,
    v_now
  )
  RETURNING id INTO v_pratica_id;

  INSERT INTO public.storico_transizione (
    pratica_id,
    stato_precedente,
    stato_nuovo,
    data_transizione
  )
  VALUES (v_pratica_id, NULL, 'INVIATA', v_now);

  -- Metadato statistico completamente disaccoppiato da identità, segnalazione e pratica
  INSERT INTO public.metadato_statistico (
    tipologia,
    componente_accademica,
    anno,
    mese,
    created_at
  )
  VALUES (p_tipologia, p_componente_accademica, p_anno, p_mese, v_now);

  -- Avviso cieco «nuova segnalazione»: una notifica personale per ogni CDF attivo, con riferimento alla
  -- pratica (nessun dettaglio riservato, ADR-002 §4.7). Ogni CDF ha così il proprio stato di lettura
  -- e la riceve in tempo reale sulla campanella; la chiave di deduplica evita doppioni.
  INSERT INTO public.notifica (
    destinatario_ruolo,
    destinatario_id,
    tipo,
    id_pratica,
    messaggio_generico,
    chiave_deduplica,
    letta,
    data_invio
  )
  SELECT
    'CDF',
    c.account_id,
    'NUOVA_SEGNALAZIONE',
    v_pratica_id,
    'Avviso di servizio: è presente una nuova segnalazione in area riservata.',
    v_pratica_id::text || ':' || c.account_id::text || ':NUOVA_SEGNALAZIONE',
    false,
    v_now
  FROM public.cdf c
  WHERE c.attivo = true
  ON CONFLICT (chiave_deduplica) DO NOTHING;

  -- Elimina eventuale bozza remota se presente nello schema (compatibile con feat/cifratura-diario)
  IF p_id_bozza IS NOT NULL AND to_regclass('public.bozza_segnalazione') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.bozza_segnalazione WHERE id = $1 AND owner_id = $2'
      USING p_id_bozza, p_owner_id;
  END IF;

  RETURN QUERY
  SELECT v_segnalazione_id, v_pratica_id, v_codice, 'INVIATA'::TEXT, v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_invia_segnalazione(
  UUID, TEXT, TEXT, SMALLINT, SMALLINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID[], INTEGER, UUID, JSONB
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.rpc_invia_segnalazione(
  UUID, TEXT, TEXT, SMALLINT, SMALLINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID[], INTEGER, UUID, JSONB
) TO service_role;
