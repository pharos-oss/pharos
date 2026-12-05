-- ============================================================================
-- Migration 009: RPC SECURITY DEFINER per UC_03 / RF_GU_05 (rpc_invia_segnalazione)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rpc_invia_segnalazione(
  p_account_id UUID,
  p_tipologia public.tipologia_segnalazione,
  p_componente_accademica public.componente_accademica,
  p_anno_mese TEXT,
  p_payload_cifrato TEXT,
  p_iv TEXT,
  p_dek_cifrata_cdf TEXT,
  p_dek_cifrata_utente TEXT,
  p_key_version_id TEXT,
  p_eventi_ids UUID[] DEFAULT ARRAY[]::UUID[],
  p_allegati JSONB DEFAULT '[]'::jsonb,
  p_bozza_id UUID DEFAULT NULL
)
RETURNS TABLE (
  segnalazione_id UUID,
  pratica_id UUID,
  codice_pratica TEXT,
  stato public.stato_pratica,
  data_invio TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
  v_utente_id UUID;
  v_segnalazione_id UUID;
  v_pratica_id UUID;
  v_codice_pratica TEXT;
  v_now TIMESTAMPTZ := pg_catalog.timezone('UTC', pg_catalog.now());
  v_evento_id UUID;
  v_allegato JSONB;
BEGIN
  SELECT u.id
  INTO v_utente_id
  FROM public.utente u
  JOIN public.account_istituzionale a ON a.id = u.account_id
  WHERE u.account_id = p_account_id
    AND a.ruolo = 'UTENTE';

  IF v_utente_id IS NULL THEN
    RAISE EXCEPTION 'Utente mittente non valido o non autorizzato.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Verifica che nessun evento selezionato sia già collegato a una segnalazione
  IF p_eventi_ids IS NOT NULL AND pg_catalog.array_length(p_eventi_ids, 1) > 0 THEN
    FOREACH v_evento_id IN ARRAY p_eventi_ids
    LOOP
      IF EXISTS (
        SELECT 1 FROM public.segnalazione_evento_collegato sec
        WHERE sec.evento_id = v_evento_id
      ) THEN
        RAISE EXCEPTION 'EVENTO_GIA_ASSOCIATO: L''evento % risulta già collegato a una segnalazione.', v_evento_id
          USING ERRCODE = 'unique_violation';
      END IF;
    END LOOP;
  END IF;

  INSERT INTO public.segnalazione (
    utente_id,
    stato,
    payload_cifrato,
    iv,
    dek_cifrata_cdf,
    dek_cifrata_utente,
    key_version_id,
    inviata_il
  )
  VALUES (
    v_utente_id,
    'INVIATA',
    p_payload_cifrato,
    p_iv,
    p_dek_cifrata_cdf,
    p_dek_cifrata_utente,
    p_key_version_id,
    v_now
  )
  RETURNING id INTO v_segnalazione_id;

  v_codice_pratica := 'PHR-' ||
    pg_catalog.to_char(v_now, 'YYYY') || '-' ||
    pg_catalog.lpad(pg_catalog.nextval('public.seq_codice_pratica')::text, 5, '0');

  INSERT INTO public.pratica (
    codice_pratica,
    segnalazione_id,
    tipologia,
    stato,
    sola_lettura_db,
    data_ricezione,
    aggiornata_il
  )
  VALUES (
    v_codice_pratica,
    v_segnalazione_id,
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
    autore_ruolo,
    nota_tecnica,
    data_transizione
  )
  VALUES (
    v_pratica_id,
    NULL,
    'INVIATA',
    'UTENTE',
    'Segnalazione cifrata inviata dall''utente',
    v_now
  );

  IF p_eventi_ids IS NOT NULL AND pg_catalog.array_length(p_eventi_ids, 1) > 0 THEN
    FOREACH v_evento_id IN ARRAY p_eventi_ids
    LOOP
      INSERT INTO public.segnalazione_evento_collegato (segnalazione_id, evento_id, creato_il)
      VALUES (v_segnalazione_id, v_evento_id, v_now);

      UPDATE public.evento_diario
      SET gia_segnalato = true,
          aggiornato_il = v_now
      WHERE id = v_evento_id
        AND utente_id = v_utente_id;
    END LOOP;
  END IF;

  FOR v_allegato IN SELECT * FROM pg_catalog.jsonb_array_elements(pg_catalog.coalesce(p_allegati, '[]'::jsonb))
  LOOP
    INSERT INTO public.allegato (
      segnalazione_id,
      evento_id,
      storage_object_id,
      iv,
      metadati_cifrati,
      metadati_iv,
      dimensione_cifrata_bytes,
      creato_il
    )
    VALUES (
      v_segnalazione_id,
      NULLIF(v_allegato ->> 'eventoId', '')::UUID,
      (v_allegato ->> 'storageObjectId')::UUID,
      v_allegato ->> 'ivB64',
      v_allegato #>> '{metadatiCifrati,ciphertextB64}',
      v_allegato #>> '{metadatiCifrati,ivB64}',
      (v_allegato ->> 'dimensioneCifrataBytes')::BIGINT,
      v_now
    );
  END LOOP;

  -- Metadato statistico anonimo privo di FK verso utente o pratica
  INSERT INTO public.metadato_statistico (
    tipologia,
    componente_accademica,
    anno_mese,
    creato_il
  )
  VALUES (
    p_tipologia,
    p_componente_accademica,
    p_anno_mese,
    v_now
  );

  -- Elimina eventuale bozza salvata (SC_U_06)
  IF p_bozza_id IS NOT NULL THEN
    DELETE FROM public.bozza_segnalazione
    WHERE id = p_bozza_id
      AND utente_id = v_utente_id;
  END IF;

  RETURN QUERY SELECT v_segnalazione_id, v_pratica_id, v_codice_pratica, 'INVIATA'::public.stato_pratica, v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_invia_segnalazione(UUID, public.tipologia_segnalazione, public.componente_accademica, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID[], JSONB, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_invia_segnalazione(UUID, public.tipologia_segnalazione, public.componente_accademica, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID[], JSONB, UUID) TO service_role;