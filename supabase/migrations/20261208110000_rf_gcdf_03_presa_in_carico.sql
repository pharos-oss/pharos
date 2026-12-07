-- ============================================================================
-- Pharos MVP — RF_GCDF_03 Presa in carico della segnalazione (CDF)
-- Riferimenti: RF_GCDF_03, UC_CDF_01, SC_CDF_01, STD_01, SD_02,
--              RNF_A_02, RNF_L_02, ADR-002 (§4.2, §4.3, §4.4, §4.5)
--
-- Note progettuali:
--   * Aggiorna esclusivamente `public.pratica` (`stato_corrente`, `cdf_id`, `updated_at`)
--     e `public.storico_transizione` (`INVIATA` -> `PRESA_IN_CARICO`), lasciando
--     `public.segnalazione.stato = 'INVIATA'` in conformità al vincolo CHECK di schema.
--   * Registra sempre sull'Audit Log immodificabile (`public.voce_audit`) in modo
--     sincrono e vincolante:
--       - esito 'SUCCESSO' nella stessa transazione dell'UPDATE (rollback su guasto);
--       - esito 'NEGATO' per i conflitti (pratica in sola lettura CHIUSA/ARCHIVIATA o
--         già presa in carico), restituendo un JSONB strutturato così che la traccia
--         WORM venga committata e l'Edge Function risponda HTTP 409 Conflict.
--   * La notifica cieca all'utente (`notifica-invia-cieca`) viene invocata a valle
--     dall'Edge Function `pratica-prendi-in-carico` in modalità disaccoppiata
--     (DPD Observer / ADR-002 §4.5), usando `owner_id` e `id_transizione` restituiti
--     dalla RPC senza mai esporre `owner_id` al client CDF.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rpc_cdf_prendi_in_carico(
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
  v_transizione_id UUID;
  v_audit_id BIGINT;
  v_now TIMESTAMPTZ := now();
BEGIN
  -- 1. Verifica che l'account autenticato corrisponda a un profilo CDF attivo
  PERFORM public.verifica_cdf_attivo(p_cdf_id);

  -- 2. Lock pessimistico sulla pratica per prevenire race condition tra CDF concorrenti
  SELECT
    p.id,
    p.codice_pratica,
    p.owner_id,
    p.cdf_id,
    p.stato_corrente,
    p.sola_lettura
  INTO v_pratica
  FROM public.pratica p
  WHERE p.id = p_pratica_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pratica non trovata' USING ERRCODE = 'P0002';
  END IF;

  -- 3. Edge case: pratica terminale CHIUSA/ARCHIVIATA o in sola lettura (RNF_A_02)
  IF v_pratica.stato_corrente IN ('CHIUSA', 'ARCHIVIATA') OR v_pratica.sola_lettura = true THEN
    v_audit_id := public.rpc_registra_voce_audit(
      p_attore_id := p_cdf_id,
      p_azione := 'PRESA_IN_CARICO',
      p_pratica_id := p_pratica_id,
      p_esito := 'NEGATO',
      p_metadati := jsonb_build_object(
        'codice_pratica', v_pratica.codice_pratica,
        'stato_corrente', v_pratica.stato_corrente,
        'motivo', 'PRATICA_SOLA_LETTURA'
      )
    );

    RETURN jsonb_build_object(
      'esito', 'CONFLITTO',
      'codice_conflitto', 'PRATICA_SOLA_LETTURA',
      'audit_id', v_audit_id,
      'id_pratica', v_pratica.id,
      'codice_pratica', v_pratica.codice_pratica,
      'stato_corrente', v_pratica.stato_corrente
    );
  END IF;

  -- 4. Edge case: pratica già presa in carico / in lavorazione / assegnata ad altro CDF
  IF v_pratica.stato_corrente <> 'INVIATA' OR v_pratica.cdf_id IS NOT NULL THEN
    v_audit_id := public.rpc_registra_voce_audit(
      p_attore_id := p_cdf_id,
      p_azione := 'PRESA_IN_CARICO',
      p_pratica_id := p_pratica_id,
      p_esito := 'NEGATO',
      p_metadati := jsonb_build_object(
        'codice_pratica', v_pratica.codice_pratica,
        'stato_corrente', v_pratica.stato_corrente,
        'motivo', 'PRATICA_GIA_PRESA_IN_CARICO'
      )
    );

    RETURN jsonb_build_object(
      'esito', 'CONFLITTO',
      'codice_conflitto', 'PRATICA_GIA_PRESA_IN_CARICO',
      'audit_id', v_audit_id,
      'id_pratica', v_pratica.id,
      'codice_pratica', v_pratica.codice_pratica,
      'stato_corrente', v_pratica.stato_corrente
    );
  END IF;

  -- 5. Transizione valida STD_01: INVIATA -> PRESA_IN_CARICO
  UPDATE public.pratica
  SET
    stato_corrente = 'PRESA_IN_CARICO',
    cdf_id = p_cdf_id,
    updated_at = v_now
  WHERE id = p_pratica_id;

  INSERT INTO public.storico_transizione (
    pratica_id,
    stato_precedente,
    stato_nuovo,
    data_transizione
  )
  VALUES (
    p_pratica_id,
    'INVIATA',
    'PRESA_IN_CARICO',
    v_now
  )
  RETURNING id INTO v_transizione_id;

  -- 6. Registrazione sincrona e vincolante nell'Audit Log (rollback automatico se fallisce)
  v_audit_id := public.rpc_registra_voce_audit(
    p_attore_id := p_cdf_id,
    p_azione := 'PRESA_IN_CARICO',
    p_pratica_id := p_pratica_id,
    p_esito := 'SUCCESSO',
    p_metadati := jsonb_build_object(
      'codice_pratica', v_pratica.codice_pratica,
      'stato_precedente', 'INVIATA',
      'stato_nuovo', 'PRESA_IN_CARICO',
      'id_transizione', v_transizione_id
    )
  );

  RETURN jsonb_build_object(
    'esito', 'SUCCESSO',
    'id_pratica', v_pratica.id,
    'codice_pratica', v_pratica.codice_pratica,
    'owner_id', v_pratica.owner_id,
    'stato_precedente', 'INVIATA',
    'stato_corrente', 'PRESA_IN_CARICO',
    'id_transizione', v_transizione_id,
    'audit_id', v_audit_id,
    'data_transizione', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cdf_prendi_in_carico(UUID, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cdf_prendi_in_carico(UUID, UUID)
  TO service_role;
