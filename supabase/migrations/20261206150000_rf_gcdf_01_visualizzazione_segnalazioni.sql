-- Migration: RF_GCDF_01 Visualizzazione segnalazioni e consultazione auditata (RNF_A_01, RNF_A_02, RNF_L_02)
-- Creata secondo ADR-003 §4.3 senza modificare le migration baseline (001..008).

-- 1. Isolamento assoluto Audit Log verso il ruolo CDF (RNF_L_02)
ALTER TABLE public.voci_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cdf_nessun_accesso_audit" ON public.voci_audit;
CREATE POLICY "cdf_nessun_accesso_audit"
  ON public.voci_audit
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'ruolo') = 'AUDIT_AUTORIZZATO'
  )
  WITH CHECK (false);

-- Blocco SELECT diretto sulle tabelle cifrate per il CDF: la lettura deve passare
-- esclusivamente dalla RPC auditata `rpc_cdf_consulta_pratica`
DROP POLICY IF EXISTS "cdf_no_select_diretto_segnalazioni" ON public.segnalazioni;
CREATE POLICY "cdf_no_select_diretto_segnalazioni"
  ON public.segnalazioni
  FOR SELECT
  TO authenticated
  USING (utente_id = auth.uid());

DROP POLICY IF EXISTS "cdf_no_select_diretto_eventi" ON public.eventi_diario;
CREATE POLICY "cdf_no_select_diretto_eventi"
  ON public.eventi_diario
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.diari d
      WHERE d.id = eventi_diario.diario_id
        AND d.utente_id = auth.uid()
    )
  );

-- 2. Funzione interna di registrazione sincrona Audit Log con hash-chaining (ADR-002 §4.3)
CREATE OR REPLACE FUNCTION public.rpc_registra_voce_audit(
  p_attore_id UUID,
  p_azione TEXT,
  p_pratica_id UUID,
  p_esito TEXT DEFAULT 'SUCCESSO',
  p_metadati JSONB DEFAULT '{}'::jsonb
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_hash_precedente TEXT;
  v_hash_corrente TEXT;
  v_timestamp TIMESTAMPTZ := clock_timestamp();
  v_nuovo_id BIGINT;
BEGIN
  IF p_attore_id IS NULL OR p_azione IS NULL OR length(trim(p_azione)) = 0 THEN
    RAISE EXCEPTION 'Parametri audit obbligatori mancanti' USING ERRCODE = '22023';
  END IF;

  -- Serializzazione transazionale per prevenire biforcazioni della catena di hash
  PERFORM pg_advisory_xact_lock(hashtext('pharos_voci_audit_chain'));

  SELECT COALESCE(va.hash_corrente, repeat('0', 64))
    INTO v_hash_precedente
    FROM public.voci_audit va
   ORDER BY va.id DESC
   LIMIT 1;

  v_hash_precedente := COALESCE(v_hash_precedente, repeat('0', 64));

  v_hash_corrente := encode(
    extensions.digest(
      convert_to(
        v_hash_precedente || '|' ||
        p_attore_id::text || '|' ||
        p_azione || '|' ||
        COALESCE(p_pratica_id::text, 'NONE') || '|' ||
        p_esito || '|' ||
        v_timestamp::text || '|' ||
        p_metadati::text,
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  );

  INSERT INTO public.voci_audit (
    attore_id,
    azione,
    pratica_id,
    esito,
    metadati,
    hash_precedente,
    hash_corrente,
    creato_il
  )
  VALUES (
    p_attore_id,
    p_azione,
    p_pratica_id,
    p_esito,
    p_metadati,
    v_hash_precedente,
    v_hash_corrente,
    v_timestamp
  )
  RETURNING id INTO v_nuovo_id;

  RETURN v_nuovo_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_registra_voce_audit(UUID, TEXT, UUID, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_registra_voce_audit(UUID, TEXT, UUID, TEXT, JSONB) TO service_role;

-- Helper interno per validazione profilo CDF attivo
CREATE OR REPLACE FUNCTION public.verifica_cdf_attivo(p_cdf_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.cdf c
    WHERE c.id = p_cdf_id AND c.attivo = true
  ) THEN
    RAISE EXCEPTION 'Accesso non autorizzato: profilo CDF non valido' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.verifica_cdf_attivo(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verifica_cdf_attivo(UUID) TO service_role;

-- 3. RPC Elenco segnalazioni CDF: restituisce SOLI metadati non riservati (RF_GCDF_01)
CREATE OR REPLACE FUNCTION public.rpc_cdf_elenco_pratiche(
  p_cdf_id UUID
)
RETURNS TABLE (
  id UUID,
  codice_pratica TEXT,
  tipologia TEXT,
  data_ricezione TIMESTAMPTZ,
  stato_corrente public.stato_pratica_enum,
  key_version_id TEXT,
  numero_eventi_allegati INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM public.verifica_cdf_attivo(p_cdf_id);

  RETURN QUERY
  SELECT
    p.id,
    p.codice_pratica,
    p.tipologia,
    p.data_ricezione,
    p.stato_corrente,
    p.key_version_id,
    COALESCE((
      SELECT count(*)::integer
      FROM public.segnalazione_eventi se
      WHERE se.segnalazione_id = p.segnalazione_id
    ), 0) AS numero_eventi_allegati
  FROM public.pratiche p
  WHERE p.cdf_id = p_cdf_id
     OR (p.cdf_id IS NULL AND p.stato_corrente = 'INVIATA')
  ORDER BY
    CASE WHEN p.stato_corrente = 'INVIATA' THEN 0 ELSE 1 END ASC,
    p.data_ricezione DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cdf_elenco_pratiche(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cdf_elenco_pratiche(UUID) TO service_role;

-- 4. RPC Apertura e consultazione pratica CDF con audit sincrono e vincolante (RF_GCDF_01, RF_GCDF_03, RNF_L_02)
CREATE OR REPLACE FUNCTION public.rpc_cdf_consulta_pratica(
  p_cdf_id UUID,
  p_pratica_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_pratica RECORD;
  v_eventi JSONB;
  v_allegati JSONB;
  v_storico JSONB;
  v_audit_id BIGINT;
BEGIN
  PERFORM public.verifica_cdf_attivo(p_cdf_id);

  SELECT
    p.id,
    p.codice_pratica,
    p.tipologia,
    p.data_ricezione,
    p.stato_corrente,
    p.dek_cifrata_cdf,
    p.key_version_id,
    s.id AS segnalazione_id,
    s.payload_cifrato AS segnalazione_payload_cifrato,
    s.iv AS segnalazione_iv,
    s.versione_algoritmo AS segnalazione_versione_algoritmo,
    s.data_invio
  INTO v_pratica
  FROM public.pratiche p
  JOIN public.segnalazioni s ON s.id = p.segnalazione_id
  WHERE p.id = p_pratica_id
    AND (p.cdf_id = p_cdf_id OR (p.cdf_id IS NULL AND p.stato_corrente = 'INVIATA'));

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pratica non trovata o non assegnata al CDF' USING ERRCODE = 'P0002';
  END IF;

  -- Registrazione sincrona e vincolante sull'Audit Log (RNF_L_02):
  -- in caso di fallimento l'intera transazione esegue rollback
  v_audit_id := public.rpc_registra_voce_audit(
    p_attore_id := p_cdf_id,
    p_azione := 'CONSULTAZIONE_PRATICA',
    p_pratica_id := p_pratica_id,
    p_esito := 'SUCCESSO',
    p_metadati := jsonb_build_object(
      'codice_pratica', v_pratica.codice_pratica,
      'stato_corrente', v_pratica.stato_corrente
    )
  );

  -- Eventi del diario allegati ordinati cronologicamente (RF_GCDF_03)
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', ed.id,
        'data_evento', ed.data_evento,
        'ora_evento', ed.ora_evento,
        'data_inserimento', ed.creato_il,
        'payload_cifrato', ed.payload_cifrato,
        'iv', ed.iv,
        'versione_algoritmo', ed.versione_algoritmo
      )
      ORDER BY ed.data_evento ASC, ed.ora_evento ASC NULLS LAST, ed.creato_il ASC
    ),
    '[]'::jsonb
  )
  INTO v_eventi
  FROM public.segnalazione_eventi se
  JOIN public.eventi_diario ed ON ed.id = se.evento_diario_id
  WHERE se.segnalazione_id = v_pratica.segnalazione_id;

  -- Allegati cifrati associati alla segnalazione o agli eventi allegati
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'evento_diario_id', a.evento_diario_id,
        'storage_object_key', a.storage_object_key,
        'dimensione_byte', a.dimensione_byte,
        'metadati_cifrati', a.metadati_cifrati,
        'iv', a.iv,
        'creato_il', a.creato_il
      )
      ORDER BY a.creato_il ASC
    ),
    '[]'::jsonb
  )
  INTO v_allegati
  FROM public.allegati a
  WHERE a.segnalazione_id = v_pratica.segnalazione_id
     OR a.evento_diario_id IN (
       SELECT se.evento_diario_id
       FROM public.segnalazione_eventi se
       WHERE se.segnalazione_id = v_pratica.segnalazione_id
     );

  -- Cronologia stati della pratica
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', st.id,
        'stato', st.stato_nuovo,
        'data_transizione', st.creato_il
      )
      ORDER BY st.creato_il ASC
    ),
    '[]'::jsonb
  )
  INTO v_storico
  FROM public.storico_transizioni st
  WHERE st.pratica_id = p_pratica_id;

  RETURN jsonb_build_object(
    'audit_id', v_audit_id,
    'id', v_pratica.id,
    'codice_pratica', v_pratica.codice_pratica,
    'tipologia', v_pratica.tipologia,
    'data_ricezione', v_pratica.data_ricezione,
    'stato_corrente', v_pratica.stato_corrente,
    'dek_cifrata_cdf', v_pratica.dek_cifrata_cdf,
    'key_version_id', v_pratica.key_version_id,
    'segnalazione', jsonb_build_object(
      'id', v_pratica.segnalazione_id,
      'payload_cifrato', v_pratica.segnalazione_payload_cifrato,
      'iv', v_pratica.segnalazione_iv,
      'versione_algoritmo', v_pratica.segnalazione_versione_algoritmo,
      'data_invio', v_pratica.data_invio
    ),
    'eventi_allegati', v_eventi,
    'allegati', v_allegati,
    'cronologia_stati', v_storico
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cdf_consulta_pratica(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cdf_consulta_pratica(UUID, UUID) TO service_role;
