-- ============================================================================
-- Pharos MVP — Persistenza Dati Cifrata del Diario, Allegati e Bozze (RF_GU_02)
-- Riferimenti: ADR-002 (§4.2, §4.4), ADR-003 (§4.3), UC_03, STD_02, RNF_A_01
-- ============================================================================

-- 1. Tabella Diario (1:1 con l'utente proprietario; conserva solo il key_bundle wrapped)
CREATE TABLE IF NOT EXISTS public.diario (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  cifrato BOOLEAN NOT NULL DEFAULT true,
  key_bundle JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT diario_sempre_cifrato CHECK (cifrato = true),
  CONSTRAINT diario_key_bundle_valido CHECK (
    jsonb_typeof(key_bundle) = 'object'
    AND key_bundle ? 'copiaUtente'
    AND key_bundle ? 'copiaRecovery'
    AND (key_bundle ->> 'versione_algoritmo') = 'AES-256-GCM-v1'
  )
);

-- 2. Tabella EventoDiario (contenuto sensibile esclusivamente cifrato AES-256-GCM)
CREATE TABLE IF NOT EXISTS public.evento_diario (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  diario_id UUID NOT NULL REFERENCES public.diario(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data_evento DATE,
  ora_evento TIME,
  payload_cifrato TEXT NOT NULL,
  iv TEXT NOT NULL,
  versione_algoritmo TEXT NOT NULL DEFAULT 'AES-256-GCM-v1',
  stato TEXT NOT NULL DEFAULT 'REGISTRATO',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT evento_diario_payload_non_vuoto CHECK (length(trim(payload_cifrato)) > 0),
  CONSTRAINT evento_diario_iv_96bit_b64 CHECK (length(iv) = 16),
  CONSTRAINT evento_diario_algoritmo_valido CHECK (versione_algoritmo = 'AES-256-GCM-v1'),
  CONSTRAINT evento_diario_stato_valido CHECK (
    stato IN ('REGISTRATO', 'ALLEGATO_A_SEGNALAZIONE', 'INVIATO')
  )
);

CREATE INDEX IF NOT EXISTS idx_evento_diario_owner ON public.evento_diario (owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_evento_diario_diario ON public.evento_diario (diario_id, data_evento DESC);

-- 3. Tabella AllegatoDiario (metadati sensibili cifrati + path Storage UUID opaco)
CREATE TABLE IF NOT EXISTS public.allegato_diario (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entita_id UUID NOT NULL,
  tipo_entita TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  metadati_cifrati TEXT NOT NULL,
  iv_metadati TEXT NOT NULL,
  iv_contenuto TEXT NOT NULL,
  dimensione_bytes BIGINT NOT NULL,
  versione_algoritmo TEXT NOT NULL DEFAULT 'AES-256-GCM-v1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT allegato_diario_tipo_valido CHECK (tipo_entita IN ('evento', 'bozza')),
  CONSTRAINT allegato_diario_path_opaco CHECK (
    storage_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.enc$'
  ),
  CONSTRAINT allegato_diario_metadati_non_vuoti CHECK (length(trim(metadati_cifrati)) > 0),
  CONSTRAINT allegato_diario_iv_metadati_96bit_b64 CHECK (length(iv_metadati) = 16),
  CONSTRAINT allegato_diario_iv_contenuto_96bit_b64 CHECK (length(iv_contenuto) = 16),
  CONSTRAINT allegato_diario_dimensione_valida CHECK (
    dimensione_bytes > 0 AND dimensione_bytes <= 52428800
  ),
  CONSTRAINT allegato_diario_algoritmo_valido CHECK (versione_algoritmo = 'AES-256-GCM-v1')
);

CREATE INDEX IF NOT EXISTS idx_allegato_diario_entita ON public.allegato_diario (owner_id, tipo_entita, entita_id);

-- 4. Tabella BozzaSegnalazione (cifrata con sola DEK_Diario; inaccessibile a server e CDF — UC_03)
CREATE TABLE IF NOT EXISTS public.bozza_segnalazione (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payload_cifrato TEXT NOT NULL,
  iv TEXT NOT NULL,
  versione_algoritmo TEXT NOT NULL DEFAULT 'AES-256-GCM-v1',
  eventi_collegati_ids UUID[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT bozza_payload_non_vuoto CHECK (length(trim(payload_cifrato)) > 0),
  CONSTRAINT bozza_iv_96bit_b64 CHECK (length(iv) = 16),
  CONSTRAINT bozza_algoritmo_valido CHECK (versione_algoritmo = 'AES-256-GCM-v1')
);

CREATE INDEX IF NOT EXISTS idx_bozza_segnalazione_owner ON public.bozza_segnalazione (owner_id, updated_at DESC);

-- 5. Trigger di manutenzione updated_at e protezione sola lettura per eventi INVIATO (STD_02)
CREATE OR REPLACE FUNCTION public.trg_diario_aggiorna_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_evento_diario_immutabile_se_inviato()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF OLD.stato = 'INVIATO' THEN
    -- Consente la cancellazione a cascata solo in caso di eliminazione dell'account/diario (STD_02)
    IF TG_OP = 'DELETE' AND NOT EXISTS (
      SELECT 1 FROM public.diario d WHERE d.id = OLD.diario_id
    ) THEN
      RETURN OLD;
    END IF;
    RAISE EXCEPTION 'Operazione negata: un evento_diario in stato INVIATO è in sola lettura (STD_02).';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_diario_set_updated_at ON public.diario;
CREATE TRIGGER trg_diario_set_updated_at
  BEFORE UPDATE ON public.diario
  FOR EACH ROW EXECUTE FUNCTION public.trg_diario_aggiorna_updated_at();

DROP TRIGGER IF EXISTS trg_evento_diario_set_updated_at ON public.evento_diario;
CREATE TRIGGER trg_evento_diario_set_updated_at
  BEFORE UPDATE ON public.evento_diario
  FOR EACH ROW EXECUTE FUNCTION public.trg_diario_aggiorna_updated_at();

DROP TRIGGER IF EXISTS trg_evento_diario_sola_lettura ON public.evento_diario;
CREATE TRIGGER trg_evento_diario_sola_lettura
  BEFORE UPDATE OR DELETE ON public.evento_diario
  FOR EACH ROW EXECUTE FUNCTION public.trg_evento_diario_immutabile_se_inviato();

DROP TRIGGER IF EXISTS trg_allegato_diario_set_updated_at ON public.allegato_diario;
CREATE TRIGGER trg_allegato_diario_set_updated_at
  BEFORE UPDATE ON public.allegato_diario
  FOR EACH ROW EXECUTE FUNCTION public.trg_diario_aggiorna_updated_at();

DROP TRIGGER IF EXISTS trg_bozza_segnalazione_set_updated_at ON public.bozza_segnalazione;
CREATE TRIGGER trg_bozza_segnalazione_set_updated_at
  BEFORE UPDATE ON public.bozza_segnalazione
  FOR EACH ROW EXECUTE FUNCTION public.trg_diario_aggiorna_updated_at();

-- 6. RLS Default-Deny (solo UTENTE proprietario; blocco assoluto per CDF, AUDIT_AUTORIZZATO e anon)
ALTER TABLE public.diario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diario FORCE ROW LEVEL SECURITY;

ALTER TABLE public.evento_diario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evento_diario FORCE ROW LEVEL SECURITY;

ALTER TABLE public.allegato_diario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allegato_diario FORCE ROW LEVEL SECURITY;

ALTER TABLE public.bozza_segnalazione ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bozza_segnalazione FORCE ROW LEVEL SECURITY;

-- Policy su public.diario
DROP POLICY IF EXISTS diario_owner_utente_all ON public.diario;
CREATE POLICY diario_owner_utente_all ON public.diario
  FOR ALL
  TO authenticated
  USING (
    owner_id = auth.uid()
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
  )
  WITH CHECK (
    owner_id = auth.uid()
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
  );

-- Policy su public.evento_diario
DROP POLICY IF EXISTS evento_diario_owner_utente_all ON public.evento_diario;
CREATE POLICY evento_diario_owner_utente_all ON public.evento_diario
  FOR ALL
  TO authenticated
  USING (
    owner_id = auth.uid()
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
  )
  WITH CHECK (
    owner_id = auth.uid()
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
    AND EXISTS (
      SELECT 1 FROM public.diario d
      WHERE d.id = diario_id AND d.owner_id = auth.uid()
    )
  );

-- Policy su public.allegato_diario
DROP POLICY IF EXISTS allegato_diario_owner_utente_all ON public.allegato_diario;
CREATE POLICY allegato_diario_owner_utente_all ON public.allegato_diario
  FOR ALL
  TO authenticated
  USING (
    owner_id = auth.uid()
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
  )
  WITH CHECK (
    owner_id = auth.uid()
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
    AND storage_path LIKE (auth.uid()::text || '/%')
  );

-- Policy su public.bozza_segnalazione
DROP POLICY IF EXISTS bozza_segnalazione_owner_utente_all ON public.bozza_segnalazione;
CREATE POLICY bozza_segnalazione_owner_utente_all ON public.bozza_segnalazione
  FOR ALL
  TO authenticated
  USING (
    owner_id = auth.uid()
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
  )
  WITH CHECK (
    owner_id = auth.uid()
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
  );

-- 7. Bucket Storage privato per gli allegati cifrati del diario (limite 50 MiB, solo blob opachi)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'allegati-diario',
  'allegati-diario',
  false,
  52428800,
  ARRAY['application/octet-stream']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS allegati_diario_storage_owner_utente_all ON storage.objects;
CREATE POLICY allegati_diario_storage_owner_utente_all ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'allegati-diario'
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'allegati-diario'
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'ruolo', '') = 'UTENTE'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
