-- ============================================================================
-- Pharos MVP — RF_GCDF_06 Chiusura formale della pratica (CDF)
-- Riferimenti: RF_GCDF_06, UC_CDF_02, SC_CDF_03, STD_01, CD_02_02,
--              RNF_A_01, RNF_A_02, RNF_L_02, ADR-002 (§4.2, §4.3, §4.4, §4.5)
--
-- Note progettuali:
--   * Introduce `public.esito_pratica` (relazione 1:0..1 con `public.pratica`),
--     con esito enumerativo chiuso e nota conclusiva cifrata E2EE (AES-256-GCM
--     con DEK_Pratica). Per `NON_PROCEDIBILE` la nota motivata cifrata è
--     obbligatoria anche a livello di vincolo SQL.
--   * Immutabilità a livello di engine (`RNF_A_02`):
--       - `esito_pratica` è append-only/immutabile (UPDATE/DELETE negati);
--       - `nota_cdf` blocca INSERT su pratiche CHIUSA/ARCHIVIATA;
--       - `pratica` ha già il trigger `trg_pratica_sola_lettura`.
--   * `rpc_cdf_chiudi_pratica` esegue lock `FOR UPDATE`, verifica stato attivo
--     post-presa in carico (`PRESA_IN_CARICO`, `IN_LAVORAZIONE`,
--     `IN_ATTESA_INTEGRAZIONI`) e titolarità CDF, imposta `CHIUSA` +
--     `sola_lettura = true`, inserisce `esito_pratica` e `storico_transizione`,
--     e registra l'Audit Log (`CHIUSURA_PRATICA`) in modo sincrono e vincolante.
--   * Aggiorna `rpc_cdf_consulta_pratica` e `rpc_utente_dettaglio_pratica` per
--     restituire `esito_pratica` (e `sola_lettura` lato CDF).
-- ============================================================================

-- 1. Tabella EsitoPratica (1:0..1 con Pratica, immutabile, E2EE per la nota) ---------

CREATE TABLE IF NOT EXISTS public.esito_pratica (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pratica_id UUID NOT NULL UNIQUE REFERENCES public.pratica(id) ON DELETE CASCADE,
  esito TEXT NOT NULL,
  nota_conclusiva_cifrata TEXT,
  iv TEXT,
  versione_algoritmo TEXT NOT NULL DEFAULT 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
  data_chiusura TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT esito_pratica_esito_valido CHECK (
    esito IN (
      'RISOLTA_PROCEDURA_INFORMALE',
      'AVVIATA_PROCEDURA_FORMALE',
      'NON_PROCEDIBILE'
    )
  ),
  CONSTRAINT esito_pratica_nota_coerente CHECK (
    (nota_conclusiva_cifrata IS NULL AND iv IS NULL)
    OR (
      nota_conclusiva_cifrata IS NOT NULL
      AND length(trim(nota_conclusiva_cifrata)) > 0
      AND iv IS NOT NULL
      AND length(iv) = 16
    )
  ),
  CONSTRAINT esito_pratica_nota_obbligatoria_non_procedibile CHECK (
    esito <> 'NON_PROCEDIBILE'
    OR (
      nota_conclusiva_cifrata IS NOT NULL
      AND length(trim(nota_conclusiva_cifrata)) > 0
      AND iv IS NOT NULL
      AND length(iv) = 16
    )
  ),
  CONSTRAINT esito_pratica_algoritmo_valido CHECK (
    versione_algoritmo = 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'
  )
);

CREATE INDEX IF NOT EXISTS idx_esito_pratica_data
  ON public.esito_pratica (data_chiusura DESC);

-- 2. Trigger di immutabilità (RNF_A_02) ---------------------------------------------

CREATE OR REPLACE FUNCTION public.trg_esito_pratica_immutabile()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'Operazione negata: esito_pratica è immodificabile (RNF_A_02).';
END;
$$;

DROP TRIGGER IF EXISTS trg_esito_pratica_append_only ON public.esito_pratica;
CREATE TRIGGER trg_esito_pratica_append_only
  BEFORE UPDATE OR DELETE ON public.esito_pratica
  FOR EACH ROW EXECUTE FUNCTION public.trg_esito_pratica_immutabile();

-- Impedisce di inserire nuove note CDF su una pratica già CHIUSA o ARCHIVIATA (RNF_A_02)
CREATE OR REPLACE FUNCTION public.trg_nota_cdf_blocca_se_pratica_terminale()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_stato TEXT;
  v_sola_lettura BOOLEAN;
BEGIN
  SELECT p.stato_corrente, p.sola_lettura
  INTO v_stato, v_sola_lettura
  FROM public.pratica p
  WHERE p.id = NEW.pratica_id;

  IF v_stato IN ('CHIUSA', 'ARCHIVIATA') OR v_sola_lettura = true THEN
    RAISE EXCEPTION 'Operazione negata: impossibile aggiungere note a una pratica CHIUSA o ARCHIVIATA (RNF_A_02).';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_nota_cdf_pratica_sola_lettura ON public.nota_cdf;
CREATE TRIGGER trg_nota_cdf_pratica_sola_lettura
  BEFORE INSERT ON public.nota_cdf
  FOR EACH ROW EXECUTE FUNCTION public.trg_nota_cdf_blocca_se_pratica_terminale();

-- 3. RLS Default-Deny su esito_pratica ----------------------------------------------

ALTER TABLE public.esito_pratica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.esito_pratica FORCE ROW LEVEL SECURITY;

-- UTENTE: sola lettura dell'esito delle proprie pratiche; CDF accede via RPC auditata;
-- nessuna scrittura diretta dal client.
DROP POLICY IF EXISTS esito_pratica_select_utente ON public.esito_pratica;
CREATE POLICY esito_pratica_select_utente ON public.esito_pratica
  FOR SELECT
  TO authenticated
  USING (
    COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
    AND EXISTS (
      SELECT 1 FROM public.pratica p
      WHERE p.id = pratica_id AND p.owner_id = auth.uid()
    )
  );

-- 4. RPC chiusura formale della pratica (RF_GCDF_06 / UC_CDF_02 / SC_CDF_03) ---------

CREATE OR REPLACE FUNCTION public.rpc_cdf_chiudi_pratica(
  p_cdf_id UUID,
  p_pratica_id UUID,
  p_esito TEXT,
  p_nota_conclusiva_cifrata TEXT DEFAULT NULL,
  p_iv TEXT DEFAULT NULL,
  p_versione_algoritmo TEXT DEFAULT 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_pratica RECORD;
  v_nota TEXT := NULLIF(trim(COALESCE(p_nota_conclusiva_cifrata, '')), '');
  v_iv TEXT := NULLIF(trim(COALESCE(p_iv, '')), '');
  v_algoritmo TEXT := COALESCE(NULLIF(trim(COALESCE(p_versione_algoritmo, '')), ''), 'E2EE-AES256GCM-RSAOAEP-SHA256-v1');
  v_esito_id UUID;
  v_transizione_id UUID;
  v_audit_id BIGINT;
  v_now TIMESTAMPTZ := now();
BEGIN
  -- 1. Verifica che l'account autenticato corrisponda a un profilo CDF attivo
  PERFORM public.verifica_cdf_attivo(p_cdf_id);

  -- 2. Validazione parametri di chiusura (esito + nota conclusiva cifrata)
  IF p_esito IS NULL OR p_esito NOT IN (
    'RISOLTA_PROCEDURA_INFORMALE',
    'AVVIATA_PROCEDURA_FORMALE',
    'NON_PROCEDIBILE'
  ) THEN
    RAISE EXCEPTION 'Esito pratica non valido' USING ERRCODE = '22023';
  END IF;

  IF v_algoritmo <> 'E2EE-AES256GCM-RSAOAEP-SHA256-v1' THEN
    RAISE EXCEPTION 'Versione algoritmo non supportata' USING ERRCODE = '22023';
  END IF;

  IF p_esito = 'NON_PROCEDIBILE' AND (v_nota IS NULL OR v_iv IS NULL) THEN
    RAISE EXCEPTION 'Nota conclusiva motivata obbligatoria per esito NON_PROCEDIBILE'
      USING ERRCODE = '22023';
  END IF;

  IF (v_nota IS NULL) <> (v_iv IS NULL) OR (v_iv IS NOT NULL AND length(v_iv) <> 16) THEN
    RAISE EXCEPTION 'Coppia payload/IV nota conclusiva non valida' USING ERRCODE = '22023';
  END IF;

  -- 3. Lock pessimistico sulla pratica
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

  -- 4. Edge case: pratica già CHIUSA, ARCHIVIATA o in sola lettura (RNF_A_02)
  IF v_pratica.stato_corrente IN ('CHIUSA', 'ARCHIVIATA') OR v_pratica.sola_lettura = true THEN
    v_audit_id := public.rpc_registra_voce_audit(
      p_attore_id := p_cdf_id,
      p_azione := 'CHIUSURA_PRATICA',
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

  -- 5. Edge case: pratica non ancora presa in carico (INVIATA / senza CDF)
  IF v_pratica.stato_corrente = 'INVIATA' OR v_pratica.cdf_id IS NULL THEN
    v_audit_id := public.rpc_registra_voce_audit(
      p_attore_id := p_cdf_id,
      p_azione := 'CHIUSURA_PRATICA',
      p_pratica_id := p_pratica_id,
      p_esito := 'NEGATO',
      p_metadati := jsonb_build_object(
        'codice_pratica', v_pratica.codice_pratica,
        'stato_corrente', v_pratica.stato_corrente,
        'motivo', 'PRATICA_NON_PRESA_IN_CARICO'
      )
    );

    RETURN jsonb_build_object(
      'esito', 'CONFLITTO',
      'codice_conflitto', 'PRATICA_NON_PRESA_IN_CARICO',
      'audit_id', v_audit_id,
      'id_pratica', v_pratica.id,
      'codice_pratica', v_pratica.codice_pratica,
      'stato_corrente', v_pratica.stato_corrente
    );
  END IF;

  -- 6. Edge case: pratica assegnata a un altro CDF
  IF v_pratica.cdf_id <> p_cdf_id THEN
    v_audit_id := public.rpc_registra_voce_audit(
      p_attore_id := p_cdf_id,
      p_azione := 'CHIUSURA_PRATICA',
      p_pratica_id := p_pratica_id,
      p_esito := 'NEGATO',
      p_metadati := jsonb_build_object(
        'codice_pratica', v_pratica.codice_pratica,
        'stato_corrente', v_pratica.stato_corrente,
        'motivo', 'PRATICA_ASSEGNATA_ALTRO_CDF'
      )
    );

    RETURN jsonb_build_object(
      'esito', 'CONFLITTO',
      'codice_conflitto', 'PRATICA_ASSEGNATA_ALTRO_CDF',
      'audit_id', v_audit_id,
      'id_pratica', v_pratica.id,
      'codice_pratica', v_pratica.codice_pratica,
      'stato_corrente', v_pratica.stato_corrente
    );
  END IF;

  -- 7. Transizione valida STD_01: PRESA_IN_CARICO | IN_LAVORAZIONE | IN_ATTESA_INTEGRAZIONI -> CHIUSA
  UPDATE public.pratica
  SET
    stato_corrente = 'CHIUSA',
    sola_lettura = true,
    updated_at = v_now
  WHERE id = p_pratica_id;

  INSERT INTO public.esito_pratica (
    pratica_id,
    esito,
    nota_conclusiva_cifrata,
    iv,
    versione_algoritmo,
    data_chiusura
  )
  VALUES (
    p_pratica_id,
    p_esito,
    v_nota,
    v_iv,
    v_algoritmo,
    v_now
  )
  RETURNING id INTO v_esito_id;

  INSERT INTO public.storico_transizione (
    pratica_id,
    stato_precedente,
    stato_nuovo,
    data_transizione
  )
  VALUES (
    p_pratica_id,
    v_pratica.stato_corrente,
    'CHIUSA',
    v_now
  )
  RETURNING id INTO v_transizione_id;

  -- 8. Registrazione sincrona e vincolante nell'Audit Log (rollback automatico se fallisce)
  v_audit_id := public.rpc_registra_voce_audit(
    p_attore_id := p_cdf_id,
    p_azione := 'CHIUSURA_PRATICA',
    p_pratica_id := p_pratica_id,
    p_esito := 'SUCCESSO',
    p_metadati := jsonb_build_object(
      'codice_pratica', v_pratica.codice_pratica,
      'stato_precedente', v_pratica.stato_corrente,
      'stato_nuovo', 'CHIUSA',
      'esito_pratica', p_esito,
      'con_nota_conclusiva', v_nota IS NOT NULL,
      'id_esito', v_esito_id,
      'id_transizione', v_transizione_id
    )
  );

  RETURN jsonb_build_object(
    'esito', 'SUCCESSO',
    'id_pratica', v_pratica.id,
    'codice_pratica', v_pratica.codice_pratica,
    'owner_id', v_pratica.owner_id,
    'stato_precedente', v_pratica.stato_corrente,
    'stato_corrente', 'CHIUSA',
    'sola_lettura', true,
    'id_esito', v_esito_id,
    'esito_pratica', p_esito,
    'data_chiusura', v_now,
    'id_transizione', v_transizione_id,
    'audit_id', v_audit_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cdf_chiudi_pratica(UUID, UUID, TEXT, TEXT, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cdf_chiudi_pratica(UUID, UUID, TEXT, TEXT, TEXT, TEXT)
  TO service_role;

-- 5. Estensione rpc_cdf_consulta_pratica: include sola_lettura, note_cdf ed esito_pratica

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
  v_note JSONB;
  v_esito JSONB;
  v_audit_id BIGINT;
BEGIN
  PERFORM public.verifica_cdf_attivo(p_cdf_id);

  SELECT
    p.id,
    p.codice_pratica,
    p.tipologia,
    p.data_ricezione,
    p.stato_corrente,
    p.sola_lettura,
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

  SELECT jsonb_build_object(
    'id', ep.id,
    'esito', ep.esito,
    'nota_conclusiva_cifrata', ep.nota_conclusiva_cifrata,
    'iv', ep.iv,
    'versione_algoritmo', ep.versione_algoritmo,
    'data_chiusura', ep.data_chiusura
  )
  INTO v_esito
  FROM public.esito_pratica ep
  WHERE ep.pratica_id = p_pratica_id;

  RETURN jsonb_build_object(
    'audit_id', v_audit_id,
    'id', v_pratica.id,
    'codice_pratica', v_pratica.codice_pratica,
    'tipologia', v_pratica.tipologia,
    'data_ricezione', v_pratica.data_ricezione,
    'stato_corrente', v_pratica.stato_corrente,
    'sola_lettura', v_pratica.sola_lettura,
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
    'note_cdf', v_note,
    'esito_pratica', v_esito
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cdf_consulta_pratica(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cdf_consulta_pratica(UUID, UUID) TO service_role;

-- 6. Estensione rpc_utente_dettaglio_pratica: include esito_pratica -------------------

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
  v_esito JSONB;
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

  SELECT jsonb_build_object(
    'id', ep.id,
    'esito', ep.esito,
    'nota_conclusiva_cifrata', ep.nota_conclusiva_cifrata,
    'iv', ep.iv,
    'versione_algoritmo', ep.versione_algoritmo,
    'data_chiusura', ep.data_chiusura
  )
  INTO v_esito
  FROM public.esito_pratica ep
  WHERE ep.pratica_id = p_pratica_id;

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
    'note_visibili', v_note,
    'esito_pratica', v_esito
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_utente_dettaglio_pratica(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_utente_dettaglio_pratica(UUID, UUID) TO service_role;
