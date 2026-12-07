-- ============================================================================
-- Pharos MVP — Invio Segnalazione E2EE, Pratica, Metadati Anonimi e Notifica
-- Riferimenti: RF_GU_05, UC_03, STD_01, ADR-002 (§4.2, §4.4, §4.5, §4.7)
-- ============================================================================

-- 1. Tabella Segnalazione (contenuto E2EE opaco; solo UTENTE via Edge Function + RPC)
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

-- 1b. Tabella AllegatoSegnalazione (solo riferimenti opachi Storage + chiavi E2EE; zero nomi file in chiaro)
CREATE TABLE IF NOT EXISTS public.allegato_segnalazione (
  id UUID PRIMARY KEY,
  segnalazione_id UUID NOT NULL REFERENCES public.segnalazione(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bucket TEXT NOT NULL DEFAULT 'allegati-segnalazioni',
  storage_path TEXT NOT NULL UNIQUE,
  iv TEXT NOT NULL,
  versione_algoritmo TEXT NOT NULL DEFAULT 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
  dek_cifrata_cdf TEXT NOT NULL,
  dek_cifrata_utente TEXT,
  iv_dek_utente TEXT,
  key_version_id TEXT NOT NULL,
  dimensione_bytes BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT allegato_segnalazione_bucket_valido CHECK (bucket = 'allegati-segnalazioni'),
  CONSTRAINT allegato_segnalazione_path_opaco CHECK (
    storage_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.enc$'
  ),
  CONSTRAINT allegato_segnalazione_iv_96bit_b64 CHECK (length(iv) = 16),
  CONSTRAINT allegato_segnalazione_algoritmo_valido CHECK (
    versione_algoritmo = 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'
  ),
  CONSTRAINT allegato_segnalazione_dek_cdf_non_vuota CHECK (length(trim(dek_cifrata_cdf)) > 0),
  CONSTRAINT allegato_segnalazione_iv_dek_utente_valido CHECK (
    iv_dek_utente IS NULL OR length(iv_dek_utente) = 16
  ),
  CONSTRAINT allegato_segnalazione_key_version_non_vuoto CHECK (length(trim(key_version_id)) > 0),
  CONSTRAINT allegato_segnalazione_dimensione_valida CHECK (
    dimensione_bytes > 0 AND dimensione_bytes <= 52428800
  )
);

CREATE INDEX IF NOT EXISTS idx_allegato_segnalazione_segn ON public.allegato_segnalazione (segnalazione_id);

-- 2. Tabella Pratica (ciclo di vita STD_01 + blocco sola lettura su CHIUSA/ARCHIVIATA)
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

-- 3. Tabella StoricoTransizione (append-only, ADR-002 §4.4)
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

-- 4. Tabella MetadatoStatistico (priva di FK verso utente/segnalazione/pratica — ADR-002 §4.4)
CREATE TABLE IF NOT EXISTS public.metadato_statistico (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipologia TEXT NOT NULL,
  componente_accademica TEXT NOT NULL,
  anno SMALLINT NOT NULL,
  mese SMALLINT NOT NULL,
  stato_finale TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT metadato_componente_valida CHECK (
    componente_accademica IN (
      'STUDENTE',
      'DOCENTE',
      'PERSONALE_TA',
      'DOTTORANDO_ASSEGNISTA',
      'ALTRO'
    )
  ),
  CONSTRAINT metadato_anno_valido CHECK (anno >= 2024 AND anno <= 2100),
  CONSTRAINT metadato_mese_valido CHECK (mese >= 1 AND mese <= 12)
);

CREATE INDEX IF NOT EXISTS idx_metadato_periodo ON public.metadato_statistico (anno, mese, tipologia);

-- 5. Tabella Notifica (avvisi ciechi privi di dettagli riservati — ADR-002 §4.7)
CREATE TABLE IF NOT EXISTS public.notifica (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destinatario_ruolo TEXT NOT NULL,
  destinatario_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  messaggio_generico TEXT NOT NULL,
  letta BOOLEAN NOT NULL DEFAULT false,
  data_invio TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT notifica_ruolo_valido CHECK (destinatario_ruolo IN ('UTENTE', 'CDF'))
);

CREATE INDEX IF NOT EXISTS idx_notifica_destinatario ON public.notifica (destinatario_ruolo, destinatario_id, data_invio DESC);

-- 6. Trigger di immutabilità (RNF_A_02 + append-only StoricoTransizione)
CREATE OR REPLACE FUNCTION public.trg_pratica_immutabile_se_terminale()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF OLD.stato_corrente IN ('CHIUSA', 'ARCHIVIATA') OR OLD.sola_lettura = true THEN
    RAISE EXCEPTION 'Operazione negata: una pratica CHIUSA o ARCHIVIATA è in sola lettura (RNF_A_02).';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := now();
    IF NEW.stato_corrente IN ('CHIUSA', 'ARCHIVIATA') THEN
      NEW.sola_lettura := true;
    END IF;
    RETURN NEW;
  END IF;

  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_storico_transizione_append_only()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'Operazione negata: storico_transizione è append-only (ADR-002).';
END;
$$;

DROP TRIGGER IF EXISTS trg_pratica_sola_lettura ON public.pratica;
CREATE TRIGGER trg_pratica_sola_lettura
  BEFORE UPDATE OR DELETE ON public.pratica
  FOR EACH ROW EXECUTE FUNCTION public.trg_pratica_immutabile_se_terminale();

DROP TRIGGER IF EXISTS trg_storico_append_only ON public.storico_transizione;
CREATE TRIGGER trg_storico_append_only
  BEFORE UPDATE OR DELETE ON public.storico_transizione
  FOR EACH ROW EXECUTE FUNCTION public.trg_storico_transizione_append_only();

-- 7. RLS Default-Deny su tutte le tabelle (scritture di workflow bloccate al client)
ALTER TABLE public.segnalazione ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.segnalazione FORCE ROW LEVEL SECURITY;

ALTER TABLE public.allegato_segnalazione ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allegato_segnalazione FORCE ROW LEVEL SECURITY;

ALTER TABLE public.pratica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pratica FORCE ROW LEVEL SECURITY;

ALTER TABLE public.storico_transizione ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storico_transizione FORCE ROW LEVEL SECURITY;

ALTER TABLE public.metadato_statistico ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.metadato_statistico FORCE ROW LEVEL SECURITY;

ALTER TABLE public.notifica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifica FORCE ROW LEVEL SECURITY;

-- Segnalazione: lettura solo proprietario UTENTE o CDF (solo INVIATA); nessuna scrittura diretta
DROP POLICY IF EXISTS segnalazione_select_owner_o_cdf ON public.segnalazione;
CREATE POLICY segnalazione_select_owner_o_cdf ON public.segnalazione
  FOR SELECT
  TO authenticated
  USING (
    (owner_id = auth.uid() AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE')
    OR (stato = 'INVIATA' AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'CDF')
  );

-- AllegatoSegnalazione: lettura solo proprietario UTENTE o CDF su segnalazioni INVIATE; nessuna scrittura diretta
DROP POLICY IF EXISTS allegato_segnalazione_select_owner_o_cdf ON public.allegato_segnalazione;
CREATE POLICY allegato_segnalazione_select_owner_o_cdf ON public.allegato_segnalazione
  FOR SELECT
  TO authenticated
  USING (
    (owner_id = auth.uid() AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE')
    OR (
      COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'CDF'
      AND EXISTS (
        SELECT 1 FROM public.segnalazione s
        WHERE s.id = segnalazione_id AND s.stato = 'INVIATA'
      )
    )
  );

-- Pratica: lettura solo proprietario UTENTE o CDF; nessuna scrittura diretta dal client
DROP POLICY IF EXISTS pratica_select_owner_o_cdf ON public.pratica;
CREATE POLICY pratica_select_owner_o_cdf ON public.pratica
  FOR SELECT
  TO authenticated
  USING (
    (owner_id = auth.uid() AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE')
    OR COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'CDF'
  );

-- StoricoTransizione: lettura solo per pratiche visibili; nessuna scrittura diretta dal client
DROP POLICY IF EXISTS storico_select_owner_o_cdf ON public.storico_transizione;
CREATE POLICY storico_select_owner_o_cdf ON public.storico_transizione
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pratica p
      WHERE p.id = pratica_id
        AND (
          (p.owner_id = auth.uid() AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE')
          OR COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'CDF'
        )
    )
  );

-- MetadatoStatistico: lettura solo CDF (reportistica CUG); nessuna scrittura diretta dal client
DROP POLICY IF EXISTS metadato_select_cdf ON public.metadato_statistico;
CREATE POLICY metadato_select_cdf ON public.metadato_statistico
  FOR SELECT
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'CDF');

-- Notifica: lettura per destinatario; aggiornamento solo flag letta; nessun INSERT/DELETE client
DROP POLICY IF EXISTS notifica_select_destinatario ON public.notifica;
CREATE POLICY notifica_select_destinatario ON public.notifica
  FOR SELECT
  TO authenticated
  USING (
    (destinatario_id = auth.uid())
    OR (
      destinatario_id IS NULL
      AND destinatario_ruolo = 'CDF'
      AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'CDF'
    )
  );

-- 8. RPC atomica ACID `rpc_invia_segnalazione` (SECURITY DEFINER + search_path fissato)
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

  -- Notifica cieca al CDF priva di dettagli riservati (ADR-002 §4.7)
  INSERT INTO public.notifica (
    destinatario_ruolo,
    destinatario_id,
    tipo,
    messaggio_generico,
    letta,
    data_invio
  )
  VALUES (
    'CDF',
    NULL,
    'NUOVA_SEGNALAZIONE',
    'Avviso di servizio: è presente una nuova segnalazione in area riservata.',
    false,
    v_now
  );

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

-- 9. Bucket Storage privato per gli allegati E2EE delle segnalazioni (FT_04 / ADR-002 §4.4)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'allegati-segnalazioni',
  'allegati-segnalazioni',
  false,
  52428800,
  ARRAY['application/octet-stream']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS allegati_segnalazioni_storage_utente_insert ON storage.objects;
CREATE POLICY allegati_segnalazioni_storage_utente_insert ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'allegati-segnalazioni'
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS allegati_segnalazioni_storage_select ON storage.objects;
CREATE POLICY allegati_segnalazioni_storage_select ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'allegati-segnalazioni'
    AND (
      (
        COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
      OR (
        COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'CDF'
        AND EXISTS (
          SELECT 1
          FROM public.allegato_segnalazione a
          JOIN public.segnalazione s ON s.id = a.segnalazione_id
          WHERE a.storage_path = name
            AND s.stato = 'INVIATA'
        )
      )
    )
  );
