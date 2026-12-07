-- Migration: RF_GCDF_01 audit della consultazione elenco e rilascio controllato del keystore CDF
-- Integra la migration 20261206150000 senza riscriverla: la consultazione della dashboard
-- e il recupero del keystore sono operazioni tracciate sull'Audit Log immodificabile (RNF_L_02).

-- 1. Ogni caricamento della dashboard CDF produce una voce di audit dedicata.
--    La RPC resta accessibile esclusivamente a service_role (Edge Function autenticata con MFA).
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
DECLARE
  v_audit_id BIGINT;
BEGIN
  PERFORM public.verifica_cdf_attivo(p_cdf_id);

  v_audit_id := public.rpc_registra_voce_audit(
    p_attore_id := p_cdf_id,
    p_azione := 'CONSULTAZIONE_ELENCO',
    p_pratica_id := NULL,
    p_esito := 'SUCCESSO',
    p_metadati := jsonb_build_object('vista', 'DASHBOARD_CDF')
  );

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

-- 2. Rilascio del keystore CDF cifrato, con audit sincrono dell'accesso.
--    Il payload restituito contiene solo materiale cifrato: la passphrase non lascia mai il client.
CREATE OR REPLACE FUNCTION public.rpc_cdf_recupera_keystore(
  p_cdf_id UUID
)
RETURNS TABLE (
  key_version_id TEXT,
  keystore_cifrato TEXT,
  iv TEXT,
  salt_kdf TEXT,
  versione_algoritmo TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_keystore RECORD;
  v_audit_id BIGINT;
BEGIN
  PERFORM public.verifica_cdf_attivo(p_cdf_id);

  SELECT
    k.key_version_id,
    k.keystore_cifrato,
    k.iv,
    k.salt_kdf,
    k.versione_algoritmo
  INTO v_keystore
  FROM public.keystore_cdf k
  WHERE k.cdf_id = p_cdf_id
  ORDER BY k.key_version_id DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Keystore CDF non trovato' USING ERRCODE = 'P0002';
  END IF;

  v_audit_id := public.rpc_registra_voce_audit(
    p_attore_id := p_cdf_id,
    p_azione := 'ACCESSO_KEYSTORE',
    p_pratica_id := NULL,
    p_esito := 'SUCCESSO',
    p_metadati := jsonb_build_object('key_version_id', v_keystore.key_version_id)
  );

  RETURN QUERY
  SELECT
    v_keystore.key_version_id,
    v_keystore.keystore_cifrato,
    v_keystore.iv,
    v_keystore.salt_kdf,
    v_keystore.versione_algoritmo;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cdf_recupera_keystore(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cdf_recupera_keystore(UUID) TO service_role;
