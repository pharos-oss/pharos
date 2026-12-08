-- RF_GCDF_05 / RF_GU_08: ogni accesso del CDF al materiale ricevuto con le integrazioni
-- finisce nell'Audit Log (solo metadati, mai il contenuto cifrato).
-- La lettura `rpc_cdf_consulta_integrazioni` resta senza effetti collaterali: l'Edge Function
-- chiama questa RPC solo dopo aver completato la consultazione auditata della pratica.
CREATE OR REPLACE FUNCTION public.rpc_cdf_registra_consultazione_integrazioni(
  p_cdf_id UUID,
  p_pratica_id UUID,
  p_numero_integrazioni INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_pratica RECORD;
  v_audit_id BIGINT;
BEGIN
  PERFORM public.verifica_cdf_attivo(p_cdf_id);

  IF p_numero_integrazioni IS NULL OR p_numero_integrazioni < 1 THEN
    RAISE EXCEPTION 'Numero di integrazioni non valido' USING ERRCODE = '22023';
  END IF;

  SELECT p.id, p.codice_pratica, p.cdf_id
    INTO v_pratica
    FROM public.pratica p
   WHERE p.id = p_pratica_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pratica non trovata' USING ERRCODE = 'P0002';
  END IF;

  -- Pratica di un altro CDF (o non assegnata): il tentativo è tracciato e non si legge nulla.
  IF v_pratica.cdf_id IS DISTINCT FROM p_cdf_id THEN
    v_audit_id := public.rpc_registra_voce_audit(
      p_attore_id := p_cdf_id,
      p_azione := 'CONSULTAZIONE_INTEGRAZIONI',
      p_pratica_id := p_pratica_id,
      p_esito := 'NEGATO',
      p_metadati := jsonb_build_object(
        'codice_pratica', v_pratica.codice_pratica,
        'motivo', 'PRATICA_NON_ASSEGNATA_AL_CDF'
      )
    );
    RETURN jsonb_build_object('esito', 'NEGATO', 'audit_id', v_audit_id);
  END IF;

  v_audit_id := public.rpc_registra_voce_audit(
    p_attore_id := p_cdf_id,
    p_azione := 'CONSULTAZIONE_INTEGRAZIONI',
    p_pratica_id := p_pratica_id,
    p_esito := 'SUCCESSO',
    p_metadati := jsonb_build_object(
      'codice_pratica', v_pratica.codice_pratica,
      'numero_integrazioni', p_numero_integrazioni
    )
  );

  RETURN jsonb_build_object('esito', 'SUCCESSO', 'audit_id', v_audit_id);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cdf_registra_consultazione_integrazioni(UUID, UUID, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cdf_registra_consultazione_integrazioni(UUID, UUID, INTEGER)
  TO service_role;
