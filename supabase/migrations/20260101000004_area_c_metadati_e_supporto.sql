-- ============================================================================
-- Migration 004: Area (c) Metadati Statistici Anonimi e Supporto
-- Riferimenti: ADR-002 Sez. 4.4 (regole 1c, 3), RF_GCDF_08, RF_GU_07
-- ============================================================================

-- Record statistico disaccoppiato: NESSUNA FK verso utente, segnalazione o pratica
CREATE TABLE public.metadato_statistico (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  tipologia public.tipologia_segnalazione NOT NULL,
  componente_accademica public.componente_accademica NOT NULL,
  anno_mese TEXT NOT NULL CHECK (anno_mese ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  creato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

CREATE INDEX idx_metadato_statistico_aggregazione
  ON public.metadato_statistico (anno_mese, tipologia, componente_accademica);

-- Report statistici aggregati esportati per il CUG (RF_GCDF_08, RF_GCDF_09)
CREATE TABLE public.report_statistico (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  cdf_id UUID NOT NULL REFERENCES public.cdf(id) ON DELETE RESTRICT,
  periodo_da TEXT NOT NULL CHECK (periodo_da ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  periodo_a TEXT NOT NULL CHECK (periodo_a ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  soglia_k_anonimato INTEGER NOT NULL DEFAULT 5 CHECK (soglia_k_anonimato >= 3),
  dati_aggregati JSONB NOT NULL,
  formato TEXT NOT NULL CHECK (formato IN ('JSON', 'CSV', 'PDF')),
  data_generazione TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

-- Notifiche cieche/neutre in-app via Supabase Realtime (RF_GU_07, RNF_A_01)
CREATE TABLE public.notifica (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  destinatario_account_id UUID NOT NULL REFERENCES public.account_istituzionale(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  messaggio_generico TEXT NOT NULL,
  letta BOOLEAN NOT NULL DEFAULT false,
  creata_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

CREATE INDEX idx_notifica_destinatario ON public.notifica (destinatario_account_id, letta, creata_il DESC);

-- Rubrica pubblica e offline-first dei Servizi Territoriali (RNF_A_03)
CREATE TABLE public.servizio_territoriale (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  nome TEXT NOT NULL,
  categoria TEXT NOT NULL,
  descrizione TEXT NOT NULL,
  telefono TEXT,
  email TEXT,
  sito_web TEXT,
  indirizzo TEXT,
  attivo BOOLEAN NOT NULL DEFAULT true,
  aggiornato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);