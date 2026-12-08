-- ============================================================================
-- Pharos MVP — RF_GCDF_04 Avanzamento iter e note (lato CDF)
-- Riferimenti: RF_GCDF_04, UC_CDF_01, SC_CDF_02, STD_01, RF_GU_06, RF_GU_07,
--              RNF_A_02, RNF_L_02, ADR-002 (§4.2, §4.3, §4.5)
--
-- Note progettuali:
--   * `rpc_cdf_aggiorna_pratica` cambia lo stato della pratica (solo transizioni scelte dal CDF)
--     e/o aggiunge una nota cifrata E2EE (AES-256-GCM con la DEK_Pratica, cifrata sul client CDF):
--     il server non vede mai il testo. Almeno una delle due operazioni è obbligatoria.
--   * Stati che il CDF può selezionare: PRESA_IN_CARICO -> IN_LAVORAZIONE | IN_ATTESA_INTEGRAZIONI,
--     IN_LAVORAZIONE -> IN_ATTESA_INTEGRAZIONI. Il ritorno a IN_LAVORAZIONE da IN_ATTESA_INTEGRAZIONI
--     avviene con le integrazioni dell'utente; CHIUSA e ARCHIVIATA hanno requisiti propri.
--   * Pratica chiusa/archiviata (sola lettura, anche per rinuncia dell'utente), assegnata ad altro
--     CDF o non ancora presa in carico: nessuna modifica; il tentativo è tracciato nell'Audit Log
--     con esito NEGATO e restituito come JSONB (l'Edge Function risponde 409).
--   * Esito SUCCESSO: aggiornamento, storico, nota e audit nella stessa transazione. Se uno
--     fallisce, rollback completo: stato invariato.
--   * L'audit contiene solo metadati (mai il contenuto delle note).
--   * `rpc_cdf_consulta_pratica` viene estesa con le note (ancora cifrate) per il CDF.
-- ============================================================================

-- 1. Autore della nota (account CDF) ----------------------------------------------------
ALTER TABLE public.nota_cdf
  ADD COLUMN IF NOT EXISTS cdf_id UUID REFERENCES auth.users(id);

-- 2. Transizioni che il CDF può scegliere (STD_01) --------------------------------------
CREATE OR REPLACE FUNCTION public.transizione_cdf_ammessa(p_da TEXT, p_a TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, public
AS $$
  SELECT (p_da, p_a) IN (
    ('PRESA_IN_CARICO', 'IN_LAVORAZIONE'),
    ('PRESA_IN_CARICO', 'IN_ATTESA_INTEGRAZIONI'),
    ('IN_LAVORAZIONE', 'IN_ATTESA_INTEGRAZIONI')
  );
$$;

REVOKE ALL ON FUNCTION public.transizione_cdf_ammessa(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transizione_cdf_ammessa(TEXT, TEXT) TO service_role;

-- 3. Traccia dei tentativi negati ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.registra_conflitto_avanzamento(
  p_cdf_id UUID,
  p_pratica_id UUID,
  p_codice_pratica TEXT,
  p_stato_corrente TEXT,
  p_codice_conflitto TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_audit_id BIGINT;
BEGIN
  v_audit_id := public.rpc_registra_voce_audit(
    p_attore_id := p_cdf_id,
    p_azione := 'AGGIORNAMENTO_PRATICA',
    p_pratica_id := p_pratica_id,
    p_esito := 'NEGATO',
    p_metadati := jsonb_build_object(
      'codice_pratica', p_codice_pratica,
      'stato_corrente', p_stato_corrente,
      'motivo', p_codice_conflitto
    )
  );

  RETURN jsonb_build_object(
    'esito', 'CONFLITTO',
    'codice_conflitto', p_codice_conflitto,
    'audit_id', v_audit_id,
    'id_pratica', p_pratica_id,
    'codice_pratica', p_codice_pratica,
    'stato_corrente', p_stato_corrente
  );
END;
$$;

REVOKE ALL ON FUNCTION public.registra_conflitto_avanzamento(UUID, UUID, TEXT, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registra_conflitto_avanzamento(UUID, UUID, TEXT, TEXT, TEXT)
  TO service_role;

-- 4. RPC aggiornamento stato e/o nota ------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_cdf_aggiorna_pratica(
  p_cdf_id UUID,
  p_pratica_id UUID,
  p_nuovo_stato TEXT DEFAULT NULL,
  p_nota_payload TEXT DEFAULT NULL,
  p_nota_iv TEXT DEFAULT NULL,
  p_nota_visibile BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_pratica RECORD;
  v_conflitto TEXT;
  v_transizione_id UUID;
  v_nota_id UUID;
  v_audit_id BIGINT;
  v_now TIMESTAMPTZ := now();
BEGIN
  PERFORM public.verifica_cdf_attivo(p_cdf_id);

  IF p_nuovo_stato IS NULL AND p_nota_payload IS NULL THEN
    RAISE EXCEPTION 'Nessuna modifica richiesta' USING ERRCODE = '22023';
  END IF;

  IF (p_nota_payload IS NULL) <> (p_nota_iv IS NULL)
     OR (p_nota_payload IS NOT NULL AND (length(trim(p_nota_payload)) = 0 OR length(p_nota_iv) <> 16)) THEN
    RAISE EXCEPTION 'Nota cifrata non valida' USING ERRCODE = '22023';
  END IF;

  IF p_nuovo_stato IS NOT NULL
     AND p_nuovo_stato NOT IN ('IN_LAVORAZIONE', 'IN_ATTESA_INTEGRAZIONI') THEN
    RAISE EXCEPTION 'Stato richiesto non selezionabile dal CDF' USING ERRCODE = '22023';
  END IF;

  -- Lock sulla pratica: due CDF o due richieste ravvicinate non si sovrappongono
  SELECT p.id, p.codice_pratica, p.owner_id, p.cdf_id, p.stato_corrente, p.sola_lettura
    INTO v_pratica
    FROM public.pratica p
   WHERE p.id = p_pratica_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pratica non trovata' USING ERRCODE = 'P0002';
  END IF;

  v_conflitto := CASE
    WHEN v_pratica.stato_corrente IN ('CHIUSA', 'ARCHIVIATA') OR v_pratica.sola_lettura = true
      THEN 'PRATICA_SOLA_LETTURA'
    WHEN v_pratica.cdf_id IS NULL
      THEN 'PRATICA_NON_PRESA_IN_CARICO'
    WHEN v_pratica.cdf_id <> p_cdf_id
      THEN 'PRATICA_ASSEGNATA_AD_ALTRO_CDF'
    WHEN p_nuovo_stato IS NOT NULL
         AND NOT public.transizione_cdf_ammessa(v_pratica.stato_corrente, p_nuovo_stato)
      THEN 'TRANSIZIONE_NON_AMMESSA'
    ELSE NULL
  END;

  IF v_conflitto IS NOT NULL THEN
    RETURN public.registra_conflitto_avanzamento(
      p_cdf_id, p_pratica_id, v_pratica.codice_pratica, v_pratica.stato_corrente, v_conflitto
    );
  END IF;

  IF p_nuovo_stato IS NOT NULL THEN
    UPDATE public.pratica
       SET stato_corrente = p_nuovo_stato, updated_at = v_now
     WHERE id = p_pratica_id;

    INSERT INTO public.storico_transizione (pratica_id, stato_precedente, stato_nuovo, data_transizione)
    VALUES (p_pratica_id, v_pratica.stato_corrente, p_nuovo_stato, v_now)
    RETURNING id INTO v_transizione_id;
  END IF;

  IF p_nota_payload IS NOT NULL THEN
    INSERT INTO public.nota_cdf (pratica_id, payload_cifrato, iv, visibile_utente, data_inserimento, cdf_id)
    VALUES (p_pratica_id, p_nota_payload, p_nota_iv, COALESCE(p_nota_visibile, true), v_now, p_cdf_id)
    RETURNING id INTO v_nota_id;

    IF p_nuovo_stato IS NULL THEN
      UPDATE public.pratica SET updated_at = v_now WHERE id = p_pratica_id;
    END IF;
  END IF;

  -- Audit sincrono e vincolante, solo metadati (mai il contenuto della nota)
  v_audit_id := public.rpc_registra_voce_audit(
    p_attore_id := p_cdf_id,
    p_azione := CASE WHEN p_nuovo_stato IS NOT NULL THEN 'AGGIORNAMENTO_STATO' ELSE 'INSERIMENTO_NOTA' END,
    p_pratica_id := p_pratica_id,
    p_esito := 'SUCCESSO',
    p_metadati := jsonb_build_object(
      'codice_pratica', v_pratica.codice_pratica,
      'stato_precedente', v_pratica.stato_corrente,
      'stato_nuovo', COALESCE(p_nuovo_stato, v_pratica.stato_corrente),
      'id_transizione', v_transizione_id,
      'nota_inserita', v_nota_id IS NOT NULL,
      'nota_visibile_utente', CASE WHEN v_nota_id IS NOT NULL THEN COALESCE(p_nota_visibile, true) END,
      'id_nota', v_nota_id
    )
  );

  RETURN jsonb_build_object(
    'esito', 'SUCCESSO',
    'id_pratica', v_pratica.id,
    'codice_pratica', v_pratica.codice_pratica,
    'owner_id', v_pratica.owner_id,
    'stato_precedente', v_pratica.stato_corrente,
    'stato_corrente', COALESCE(p_nuovo_stato, v_pratica.stato_corrente),
    'id_transizione', v_transizione_id,
    'id_nota', v_nota_id,
    'nota_visibile_utente', CASE WHEN v_nota_id IS NOT NULL THEN COALESCE(p_nota_visibile, true) END,
    'audit_id', v_audit_id,
    'data_aggiornamento', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cdf_aggiorna_pratica(UUID, UUID, TEXT, TEXT, TEXT, BOOLEAN)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cdf_aggiorna_pratica(UUID, UUID, TEXT, TEXT, TEXT, BOOLEAN)
  TO service_role;

-- 5. Consultazione pratica: aggiunge le note (cifrate) per il CDF ---------------------------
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
  v_storico JSONB;
  v_audit_id BIGINT;
  v_note JSONB;
BEGIN
  PERFORM public.verifica_cdf_attivo(p_cdf_id);

  SELECT
    p.id,
    p.codice_pratica,
    p.tipologia,
    p.data_ricezione,
    p.stato_corrente,
    s.id AS segnalazione_id,
    s.payload_cifrato,
    s.iv,
    s.versione_algoritmo,
    s.dek_cifrata_cdf,
    s.key_version_id,
    s.data_invio
  INTO v_pratica
  FROM public.pratica p
  JOIN public.segnalazione s ON s.id = p.segnalazione_id
  WHERE p.id = p_pratica_id
    AND (p.cdf_id = p_cdf_id OR (p.cdf_id IS NULL AND p.stato_corrente = 'INVIATA'));

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pratica non trovata o non assegnata al CDF' USING ERRCODE = 'P0002';
  END IF;

  -- Registrazione sincrona e vincolante: se l'audit fallisce l'intera transazione va in rollback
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

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', st.id,
        'stato', st.stato_nuovo,
        'data_transizione', st.data_transizione
      )
      ORDER BY st.data_transizione ASC
    ),
    '[]'::jsonb
  )
  INTO v_storico
  FROM public.storico_transizione st
  WHERE st.pratica_id = p_pratica_id;

  -- Note del CDF (visibili e riservate) ancora cifrate: la decifratura avviene solo sul client CDF.
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', n.id,
        'payload_cifrato', n.payload_cifrato,
        'iv', n.iv,
        'visibile_utente', n.visibile_utente,
        'data_inserimento', n.data_inserimento
      )
      ORDER BY n.data_inserimento ASC
    ),
    '[]'::jsonb
  )
  INTO v_note
  FROM public.nota_cdf n
  WHERE n.pratica_id = p_pratica_id;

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
      'payload_cifrato', v_pratica.payload_cifrato,
      'iv', v_pratica.iv,
      'versione_algoritmo', v_pratica.versione_algoritmo,
      'data_invio', v_pratica.data_invio
    ),
    'cronologia_stati', v_storico,
    'note_cdf', v_note
  );
END;
$$;
