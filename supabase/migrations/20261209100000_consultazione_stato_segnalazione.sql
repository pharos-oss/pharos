-- ============================================================================
-- Pharos MVP — RF_GU_06 Consultazione stato segnalazione (lato UTENTE)
-- Riferimenti: RF_GU_06, UC_04, SC_U_05, MU_06, RNF_A_01, RNF_A_02, ADR-002 (§4.2, §4.4, §4.5)
--
-- Dipendenze di schema:
--   * 20261207101500_invio_segnalazione.sql definisce segnalazione, pratica e
--     storico_transizione (la RPC di invio scrive la prima transizione «INVIATA»).
--   * `nota_cdf` viene definita qui con IF NOT EXISTS perché è la tabella da cui
--     l'utente legge le note visibili; la scrittura delle note (RF_GCDF_04) resta
--     di competenza delle RPC del CDF e potrà estendere la tabella senza conflitti.
--
-- Cifratura: le note con `visibile_utente = true` sono cifrate (AES-256-GCM) con la
-- stessa DEK_Pratica della segnalazione, che l'utente possiede wrappata con la
-- propria DEK_Diario (`segnalazione.dek_cifrata_utente`). Le note riservate
-- (`visibile_utente = false`) non vengono mai restituite al ruolo UTENTE.
-- ============================================================================

-- 1. Tabella NotaCDF -----------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.nota_cdf (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pratica_id UUID NOT NULL REFERENCES public.pratica(id) ON DELETE CASCADE,
  payload_cifrato TEXT NOT NULL,
  iv TEXT NOT NULL,
  versione_algoritmo TEXT NOT NULL DEFAULT 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
  visibile_utente BOOLEAN NOT NULL DEFAULT false,
  -- Stato della pratica al momento dell'inserimento: consente di mostrare la nota
  -- sotto la voce corrispondente della cronologia (MU_06).
  stato_associato TEXT,
  data_inserimento TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT nota_cdf_payload_non_vuoto CHECK (length(trim(payload_cifrato)) > 0),
  CONSTRAINT nota_cdf_iv_96bit_b64 CHECK (length(iv) = 16),
  CONSTRAINT nota_cdf_algoritmo_valido CHECK (
    versione_algoritmo = 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'
  ),
  CONSTRAINT nota_cdf_stato_valido CHECK (
    stato_associato IS NULL OR stato_associato IN (
      'INVIATA', 'PRESA_IN_CARICO', 'IN_LAVORAZIONE',
      'IN_ATTESA_INTEGRAZIONI', 'CHIUSA', 'ARCHIVIATA'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_nota_cdf_pratica
  ON public.nota_cdf (pratica_id, data_inserimento ASC);

-- Le note sono append-only: il CDF aggiunge note, non le riscrive (traccia delle comunicazioni).
CREATE OR REPLACE FUNCTION public.trg_nota_cdf_append_only()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'Operazione negata: nota_cdf è append-only (ADR-002).';
END;
$$;

DROP TRIGGER IF EXISTS trg_nota_cdf_immodificabile ON public.nota_cdf;
CREATE TRIGGER trg_nota_cdf_immodificabile
  BEFORE UPDATE OR DELETE ON public.nota_cdf
  FOR EACH ROW EXECUTE FUNCTION public.trg_nota_cdf_append_only();

ALTER TABLE public.nota_cdf ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nota_cdf FORCE ROW LEVEL SECURITY;

-- UTENTE: solo note visibili delle proprie pratiche. Nessuna scrittura dal client.
-- Il CDF non legge direttamente la tabella (le sue letture passano da RPC auditate).
DROP POLICY IF EXISTS nota_cdf_select_utente_visibili ON public.nota_cdf;
CREATE POLICY nota_cdf_select_utente_visibili ON public.nota_cdf
  FOR SELECT
  TO authenticated
  USING (
    visibile_utente = true
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
    AND EXISTS (
      SELECT 1 FROM public.pratica p
      WHERE p.id = pratica_id AND p.owner_id = auth.uid()
    )
  );

-- 2. RPC elenco pratiche dell'utente (RF_GU_06 — elenco segnalazioni) ----------------
-- Solo metadati non riservati. Le bozze non compaiono: restano cifrate sul dispositivo.

CREATE OR REPLACE FUNCTION public.rpc_utente_elenco_pratiche(
  p_utente_id UUID
)
RETURNS TABLE (
  id UUID,
  codice_pratica TEXT,
  tipologia TEXT,
  stato_corrente TEXT,
  sola_lettura BOOLEAN,
  data_invio TIMESTAMPTZ,
  ultimo_aggiornamento TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF p_utente_id IS NULL THEN
    RAISE EXCEPTION 'Utente non specificato' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.codice_pratica,
    p.tipologia,
    p.stato_corrente,
    p.sola_lettura,
    p.data_ricezione AS data_invio,
    p.updated_at AS ultimo_aggiornamento
  FROM public.pratica p
  WHERE p.owner_id = p_utente_id
  ORDER BY p.data_ricezione DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_utente_elenco_pratiche(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_utente_elenco_pratiche(UUID) TO service_role;

-- 3. RPC dettaglio pratica dell'utente (cronologia stati + note visibili) -------------
-- Restituisce, oltre ai metadati e alla cronologia, le note visibili ancora cifrate e la
-- DEK_Pratica wrappata per l'utente: la decifratura avviene solo sul client.
-- Una pratica non propria è indistinguibile da una inesistente (P0002).

CREATE OR REPLACE FUNCTION public.rpc_utente_dettaglio_pratica(
  p_utente_id UUID,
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
  v_note JSONB;
BEGIN
  IF p_utente_id IS NULL OR p_pratica_id IS NULL THEN
    RAISE EXCEPTION 'Parametri obbligatori mancanti' USING ERRCODE = '22023';
  END IF;

  SELECT
    p.id,
    p.codice_pratica,
    p.tipologia,
    p.stato_corrente,
    p.sola_lettura,
    p.data_ricezione,
    s.numero_allegati,
    s.dek_cifrata_utente,
    s.iv_dek_utente
  INTO v_pratica
  FROM public.pratica p
  JOIN public.segnalazione s ON s.id = p.segnalazione_id
  WHERE p.id = p_pratica_id
    AND p.owner_id = p_utente_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Segnalazione non trovata' USING ERRCODE = 'P0002';
  END IF;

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

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', n.id,
        'payload_cifrato', n.payload_cifrato,
        'iv', n.iv,
        'versione_algoritmo', n.versione_algoritmo,
        'stato_associato', n.stato_associato,
        'data_inserimento', n.data_inserimento
      )
      ORDER BY n.data_inserimento ASC
    ),
    '[]'::jsonb
  )
  INTO v_note
  FROM public.nota_cdf n
  WHERE n.pratica_id = p_pratica_id
    AND n.visibile_utente = true;

  RETURN jsonb_build_object(
    'id', v_pratica.id,
    'codice_pratica', v_pratica.codice_pratica,
    'tipologia', v_pratica.tipologia,
    'stato_corrente', v_pratica.stato_corrente,
    'sola_lettura', v_pratica.sola_lettura,
    'data_invio', v_pratica.data_ricezione,
    'numero_allegati', v_pratica.numero_allegati,
    'dek_cifrata_utente', v_pratica.dek_cifrata_utente,
    'iv_dek_utente', v_pratica.iv_dek_utente,
    'cronologia_stati', v_storico,
    'note_visibili', v_note
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_utente_dettaglio_pratica(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_utente_dettaglio_pratica(UUID, UUID) TO service_role;
