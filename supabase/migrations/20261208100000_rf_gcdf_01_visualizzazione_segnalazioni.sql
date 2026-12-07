-- ============================================================================
-- Pharos MVP — RF_GCDF_01 Visualizzazione segnalazioni e consultazione auditata (CDF)
-- Riferimenti: RF_GCDF_01, RF_GCDF_03, RNF_A_01, RNF_A_02, RNF_L_02, ADR-002 (§4.2, §4.3, §4.4)
--
-- Sostituisce le migrazioni 20261206150000 e 20261207120000, che facevano riferimento
-- a tabelle non presenti nello schema (pratiche, segnalazioni, diari, eventi_diario, ...).
--
-- Dipendenze di schema:
--   * 20261207101500_invio_segnalazione.sql definisce segnalazione, pratica e
--     storico_transizione: le stesse definizioni sono riprese qui con IF NOT EXISTS,
--     così la migrazione è eseguibile in qualunque ordine di merge.
--   * Il contenuto di eventi del diario e allegati inclusi nella segnalazione viaggia
--     nel payload cifrato E2EE della segnalazione stessa (DEK_Pratica wrappata per il CDF):
--     il server non lo legge né lo ricompone.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Tabelle di dominio condivise con la migrazione di invio segnalazione ----------

CREATE TABLE IF NOT EXISTS public.segnalazione (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tipologia TEXT NOT NULL,
  payload_cifrato TEXT NOT NULL,
  iv TEXT NOT NULL,
  versione_algoritmo TEXT NOT NULL DEFAULT 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
  dek_cifrata_cdf TEXT NOT NULL,
  dek_cifrata_utente TEXT,
  iv_dek_utente TEXT,
  key_version_id TEXT NOT NULL,
  stato TEXT NOT NULL DEFAULT 'INVIATA',
  eventi_diario_ids UUID[] NOT NULL DEFAULT '{}',
  numero_allegati INTEGER NOT NULL DEFAULT 0,
  data_creazione TIMESTAMPTZ NOT NULL DEFAULT now(),
  data_invio TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT segnalazione_tipologia_valida CHECK (
    tipologia IN (
      'MOLESTIE_SESSUALI',
      'MOLESTIE_MORALI_MOBBING',
      'VIOLENZA_DI_GENERE',
      'DISCRIMINAZIONE',
      'STALKING',
      'STRAINING',
      'ABUSO_DI_POTERE',
      'ALTRO'
    )
  ),
  CONSTRAINT segnalazione_payload_non_vuoto CHECK (length(trim(payload_cifrato)) > 0),
  CONSTRAINT segnalazione_iv_96bit_b64 CHECK (length(iv) = 16),
  CONSTRAINT segnalazione_algoritmo_valido CHECK (
    versione_algoritmo = 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'
  ),
  CONSTRAINT segnalazione_dek_cdf_non_vuota CHECK (length(trim(dek_cifrata_cdf)) > 0),
  CONSTRAINT segnalazione_iv_dek_utente_valido CHECK (
    iv_dek_utente IS NULL OR length(iv_dek_utente) = 16
  ),
  CONSTRAINT segnalazione_key_version_non_vuoto CHECK (length(trim(key_version_id)) > 0),
  CONSTRAINT segnalazione_stato_valido CHECK (stato IN ('BOZZA', 'INVIATA')),
  CONSTRAINT segnalazione_allegati_non_negativi CHECK (numero_allegati >= 0)
);

CREATE INDEX IF NOT EXISTS idx_segnalazione_owner ON public.segnalazione (owner_id, data_invio DESC);

CREATE TABLE IF NOT EXISTS public.pratica (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codice_pratica TEXT NOT NULL UNIQUE,
  segnalazione_id UUID NOT NULL UNIQUE REFERENCES public.segnalazione(id) ON DELETE RESTRICT,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cdf_id UUID REFERENCES auth.users(id),
  tipologia TEXT NOT NULL,
  stato_corrente TEXT NOT NULL DEFAULT 'INVIATA',
  sola_lettura BOOLEAN NOT NULL DEFAULT false,
  data_ricezione TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT pratica_stato_valido CHECK (
    stato_corrente IN (
      'INVIATA',
      'PRESA_IN_CARICO',
      'IN_LAVORAZIONE',
      'IN_ATTESA_INTEGRAZIONI',
      'CHIUSA',
      'ARCHIVIATA'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_pratica_owner ON public.pratica (owner_id, data_ricezione DESC);
CREATE INDEX IF NOT EXISTS idx_pratica_stato ON public.pratica (stato_corrente, data_ricezione DESC);

CREATE TABLE IF NOT EXISTS public.storico_transizione (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pratica_id UUID NOT NULL REFERENCES public.pratica(id) ON DELETE CASCADE,
  stato_precedente TEXT,
  stato_nuovo TEXT NOT NULL,
  data_transizione TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT storico_stato_nuovo_valido CHECK (
    stato_nuovo IN (
      'INVIATA',
      'PRESA_IN_CARICO',
      'IN_LAVORAZIONE',
      'IN_ATTESA_INTEGRAZIONI',
      'CHIUSA',
      'ARCHIVIATA'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_storico_pratica ON public.storico_transizione (pratica_id, data_transizione ASC);

ALTER TABLE public.segnalazione ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.segnalazione FORCE ROW LEVEL SECURITY;
ALTER TABLE public.pratica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pratica FORCE ROW LEVEL SECURITY;
ALTER TABLE public.storico_transizione ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storico_transizione FORCE ROW LEVEL SECURITY;

-- 2. Profilo CDF, keystore cifrato e Audit Log ---------------------------------------

-- Profilo CDF: `account_id` è l'identificativo dell'account (auth.users.id, claim `sub` del JWT);
-- `id` è l'identificativo del profilo, referenziato dal keystore.
CREATE TABLE IF NOT EXISTS public.cdf (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  attivo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Keystore CDF (ADR-002 §4.2, Opzione 1): solo materiale cifrato, rilasciato esclusivamente
-- dalla Edge Function `cdf-recupera-keystore`; una riga per ogni versione della chiave.
CREATE TABLE IF NOT EXISTS public.keystore_cdf (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cdf_id UUID NOT NULL REFERENCES public.cdf(id) ON DELETE CASCADE,
  key_version_id TEXT NOT NULL,
  keystore_cifrato TEXT NOT NULL,
  iv TEXT NOT NULL,
  salt_kdf TEXT NOT NULL,
  versione_algoritmo TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT keystore_cdf_versione_unica UNIQUE (cdf_id, key_version_id),
  CONSTRAINT keystore_cdf_iv_96bit_b64 CHECK (length(iv) = 16),
  CONSTRAINT keystore_cdf_campi_non_vuoti CHECK (
    length(trim(key_version_id)) > 0
    AND length(trim(keystore_cifrato)) > 0
    AND length(trim(salt_kdf)) > 0
  )
);

-- Audit Log immodificabile con hash-chaining (RNF_L_02, ADR-002 §4.3)
CREATE TABLE IF NOT EXISTS public.voce_audit (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  attore_id UUID NOT NULL,
  azione TEXT NOT NULL,
  pratica_id UUID,
  esito TEXT NOT NULL DEFAULT 'SUCCESSO',
  metadati JSONB NOT NULL DEFAULT '{}'::jsonb,
  hash_precedente TEXT NOT NULL,
  hash_corrente TEXT NOT NULL,
  creato_il TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

  CONSTRAINT voce_audit_azione_non_vuota CHECK (length(trim(azione)) > 0),
  CONSTRAINT voce_audit_esito_valido CHECK (esito IN ('SUCCESSO', 'ERRORE', 'NEGATO'))
);

CREATE INDEX IF NOT EXISTS idx_voce_audit_attore ON public.voce_audit (attore_id, azione, creato_il DESC);

CREATE OR REPLACE FUNCTION public.trg_voce_audit_append_only()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'Operazione negata: voce_audit è immodificabile (RNF_L_02).';
END;
$$;

DROP TRIGGER IF EXISTS trg_voce_audit_immodificabile ON public.voce_audit;
CREATE TRIGGER trg_voce_audit_immodificabile
  BEFORE UPDATE OR DELETE ON public.voce_audit
  FOR EACH ROW EXECUTE FUNCTION public.trg_voce_audit_append_only();

ALTER TABLE public.cdf ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdf FORCE ROW LEVEL SECURITY;
ALTER TABLE public.keystore_cdf ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.keystore_cdf FORCE ROW LEVEL SECURITY;
ALTER TABLE public.voce_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voce_audit FORCE ROW LEVEL SECURITY;

-- 3. Policy: il CDF legge solo tramite le RPC auditate ---------------------------------

-- Audit Log: lettura riservata al ruolo AUDIT_AUTORIZZATO; nessuna scrittura dal client;
-- nessun accesso per il ruolo CDF (RNF_L_02).
DROP POLICY IF EXISTS voce_audit_select_audit ON public.voce_audit;
CREATE POLICY voce_audit_select_audit ON public.voce_audit
  FOR SELECT
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'AUDIT_AUTORIZZATO');

DROP POLICY IF EXISTS voce_audit_nessuna_scrittura_client ON public.voce_audit;
CREATE POLICY voce_audit_nessuna_scrittura_client ON public.voce_audit
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'AUDIT_AUTORIZZATO')
  WITH CHECK (false);

-- Segnalazioni, pratiche e storico: qualunque policy permissiva (anche quella della
-- migrazione di invio) non può consentire al ruolo CDF la lettura diretta, che
-- bypasserebbe la consultazione auditata `rpc_cdf_consulta_pratica`.
DROP POLICY IF EXISTS cdf_no_select_diretto_segnalazione ON public.segnalazione;
CREATE POLICY cdf_no_select_diretto_segnalazione ON public.segnalazione
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') <> 'CDF');

DROP POLICY IF EXISTS cdf_no_select_diretto_pratica ON public.pratica;
CREATE POLICY cdf_no_select_diretto_pratica ON public.pratica
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') <> 'CDF');

DROP POLICY IF EXISTS cdf_no_select_diretto_storico ON public.storico_transizione;
CREATE POLICY cdf_no_select_diretto_storico ON public.storico_transizione
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') <> 'CDF');

-- 4. Funzioni interne ---------------------------------------------------------------

-- Registrazione sincrona sull'Audit Log con hash-chaining (RNF_L_02)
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
  PERFORM pg_advisory_xact_lock(hashtext('pharos_voce_audit_chain'));

  SELECT va.hash_corrente
    INTO v_hash_precedente
    FROM public.voce_audit va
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

  INSERT INTO public.voce_audit (
    attore_id, azione, pratica_id, esito, metadati, hash_precedente, hash_corrente, creato_il
  )
  VALUES (
    p_attore_id, p_azione, p_pratica_id, p_esito, p_metadati,
    v_hash_precedente, v_hash_corrente, v_timestamp
  )
  RETURNING id INTO v_nuovo_id;

  RETURN v_nuovo_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_registra_voce_audit(UUID, TEXT, UUID, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_registra_voce_audit(UUID, TEXT, UUID, TEXT, JSONB)
  TO service_role;

-- Verifica del profilo CDF attivo a partire dall'ACCOUNT autenticato (auth.users.id),
-- non dall'identificativo del profilo `cdf.id`.
CREATE OR REPLACE FUNCTION public.verifica_cdf_attivo(p_account_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.cdf c
    WHERE c.account_id = p_account_id AND c.attivo = true
  ) THEN
    RAISE EXCEPTION 'Accesso non autorizzato: profilo CDF non valido' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.verifica_cdf_attivo(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verifica_cdf_attivo(UUID) TO service_role;

-- 5. RPC elenco pratiche: SOLI metadati non riservati, con audit (RF_GCDF_01) --------

CREATE OR REPLACE FUNCTION public.rpc_cdf_elenco_pratiche(
  p_cdf_id UUID
)
RETURNS TABLE (
  id UUID,
  codice_pratica TEXT,
  tipologia TEXT,
  data_ricezione TIMESTAMPTZ,
  stato_corrente TEXT,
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
    s.key_version_id,
    COALESCE(cardinality(s.eventi_diario_ids), 0)::integer AS numero_eventi_allegati
  FROM public.pratica p
  JOIN public.segnalazione s ON s.id = p.segnalazione_id
  WHERE p.cdf_id = p_cdf_id
     OR (p.cdf_id IS NULL AND p.stato_corrente = 'INVIATA')
  ORDER BY
    CASE WHEN p.stato_corrente = 'INVIATA' THEN 0 ELSE 1 END ASC,
    p.data_ricezione DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cdf_elenco_pratiche(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cdf_elenco_pratiche(UUID) TO service_role;

-- 6. RPC apertura pratica: audit sincrono e vincolante (RF_GCDF_01, RNF_L_02) ---------
-- Restituisce il payload cifrato della segnalazione (che contiene descrizione, eventi del
-- diario allegati e metadati degli allegati) e la DEK_Pratica wrappata per il CDF.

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
    'cronologia_stati', v_storico
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cdf_consulta_pratica(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cdf_consulta_pratica(UUID, UUID) TO service_role;

-- 7. RPC rilascio keystore: versione richiesta, rate limiting e audit (ADR-002 §4.2) ----
-- Se `p_key_version_id` è NULL restituisce la versione più recente, altrimenti quella
-- richiesta (necessario per aprire pratiche cifrate con chiavi storiche).
-- Il limite di accessi è calcolato lato server sull'Audit Log: oltre 10 rilasci in
-- 15 minuti la RPC risponde con SQLSTATE 'PT429' (mappato a HTTP 429 dall'Edge Function).

CREATE OR REPLACE FUNCTION public.rpc_cdf_recupera_keystore(
  p_cdf_id UUID,
  p_key_version_id TEXT DEFAULT NULL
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
  c_max_accessi CONSTANT INTEGER := 10;
  c_finestra CONSTANT INTERVAL := interval '15 minutes';
  v_keystore RECORD;
  v_accessi_recenti INTEGER;
  v_audit_id BIGINT;
BEGIN
  PERFORM public.verifica_cdf_attivo(p_cdf_id);

  SELECT count(*)::integer
    INTO v_accessi_recenti
    FROM public.voce_audit va
   WHERE va.attore_id = p_cdf_id
     AND va.azione = 'ACCESSO_KEYSTORE'
     AND va.creato_il > clock_timestamp() - c_finestra;

  IF v_accessi_recenti >= c_max_accessi THEN
    RAISE EXCEPTION 'Troppi accessi al keystore CDF: riprovare più tardi' USING ERRCODE = 'PT429';
  END IF;

  SELECT
    k.key_version_id,
    k.keystore_cifrato,
    k.iv,
    k.salt_kdf,
    k.versione_algoritmo
  INTO v_keystore
  FROM public.keystore_cdf k
  JOIN public.cdf c ON c.id = k.cdf_id
  WHERE c.account_id = p_cdf_id
    AND (p_key_version_id IS NULL OR k.key_version_id = p_key_version_id)
  ORDER BY k.created_at DESC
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

REVOKE ALL ON FUNCTION public.rpc_cdf_recupera_keystore(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cdf_recupera_keystore(UUID, TEXT) TO service_role;
