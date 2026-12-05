-- ============================================================================
-- Migration 003: Area (b) Contenuti Cifrati End-to-End (RNF_A_01)
-- Riferimenti: ADR-002 Sez. 4.4 (regole 1b, 2), SDD CD_01_Piattaforma
-- ============================================================================

CREATE SEQUENCE IF NOT EXISTS public.seq_codice_pratica START WITH 1 INCREMENT BY 1;

-- Diario personale cifrato lato client con DEK_Diario (inaccessibile a server e CDF)
CREATE TABLE public.diario (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  utente_id UUID NOT NULL UNIQUE REFERENCES public.utente(id) ON DELETE CASCADE,
  dek_diario_cifrata TEXT NOT NULL CHECK (length(trim(dek_diario_cifrata)) > 0),
  iv TEXT NOT NULL CHECK (length(trim(iv)) > 0),
  salt_kdf TEXT NOT NULL CHECK (length(trim(salt_kdf)) > 0),
  versione_algoritmo TEXT NOT NULL DEFAULT 'PBKDF2-SHA256+AES-256-GCM',
  aggiornato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

CREATE TABLE public.evento_diario (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  diario_id UUID NOT NULL REFERENCES public.diario(id) ON DELETE CASCADE,
  utente_id UUID NOT NULL REFERENCES public.utente(id) ON DELETE CASCADE,
  payload_cifrato TEXT NOT NULL CHECK (length(trim(payload_cifrato)) > 0),
  iv TEXT NOT NULL CHECK (length(trim(iv)) > 0),
  versione_algoritmo TEXT NOT NULL DEFAULT 'AES-256-GCM',
  gia_segnalato BOOLEAN NOT NULL DEFAULT false,
  creato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now()),
  aggiornato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

CREATE INDEX idx_evento_diario_utente ON public.evento_diario (utente_id, aggiornato_il DESC);

-- Bozze private cifrate dell'utente (RF_GU_04, SC_U_06)
CREATE TABLE public.bozza_segnalazione (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  utente_id UUID NOT NULL REFERENCES public.utente(id) ON DELETE CASCADE,
  payload_cifrato TEXT NOT NULL CHECK (length(trim(payload_cifrato)) > 0),
  iv TEXT NOT NULL CHECK (length(trim(iv)) > 0),
  versione_algoritmo TEXT NOT NULL DEFAULT 'AES-256-GCM',
  creata_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now()),
  aggiornata_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

CREATE INDEX idx_bozza_segnalazione_utente ON public.bozza_segnalazione (utente_id, aggiornata_il DESC);

-- Segnalazione inviata con Envelope Encryption (DEK_Pratica cifrata per CDF e UTENTE)
CREATE TABLE public.segnalazione (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  utente_id UUID NOT NULL REFERENCES public.utente(id) ON DELETE RESTRICT,
  stato public.stato_segnalazione NOT NULL DEFAULT 'INVIATA',
  payload_cifrato TEXT NOT NULL CHECK (length(trim(payload_cifrato)) > 0),
  iv TEXT NOT NULL CHECK (length(trim(iv)) > 0),
  versione_algoritmo TEXT NOT NULL DEFAULT 'AES-256-GCM+RSA-OAEP-SHA256',
  dek_cifrata_cdf TEXT NOT NULL CHECK (length(trim(dek_cifrata_cdf)) > 0),
  dek_cifrata_utente TEXT NOT NULL CHECK (length(trim(dek_cifrata_utente)) > 0),
  key_version_id TEXT NOT NULL REFERENCES public.registro_chiavi_cdf(key_version_id),
  inviata_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

CREATE INDEX idx_segnalazione_utente ON public.segnalazione (utente_id, inviata_il DESC);

-- Vincolo univoco sugli eventi del diario allegati a una segnalazione (TF_INV_13)
CREATE TABLE public.segnalazione_evento_collegato (
  segnalazione_id UUID NOT NULL REFERENCES public.segnalazione(id) ON DELETE RESTRICT,
  evento_id UUID NOT NULL UNIQUE,
  creato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now()),
  PRIMARY KEY (segnalazione_id, evento_id)
);

-- Pratica gestita dal Consigliere di Fiducia (STD_01)
CREATE TABLE public.pratica (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  codice_pratica TEXT NOT NULL UNIQUE,
  segnalazione_id UUID NOT NULL UNIQUE REFERENCES public.segnalazione(id) ON DELETE RESTRICT,
  cdf_id UUID REFERENCES public.cdf(id) ON DELETE RESTRICT,
  tipologia public.tipologia_segnalazione NOT NULL,
  stato public.stato_pratica NOT NULL DEFAULT 'INVIATA',
  sola_lettura_db BOOLEAN NOT NULL DEFAULT false,
  data_ricezione TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now()),
  aggiornata_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now()),
  CONSTRAINT chk_pratica_sola_lettura_coerente CHECK (
    (stato IN ('CHIUSA', 'ARCHIVIATA') AND sola_lettura_db = true)
    OR (stato NOT IN ('CHIUSA', 'ARCHIVIATA'))
  )
);

CREATE INDEX idx_pratica_stato_data ON public.pratica (stato, data_ricezione DESC);
CREATE INDEX idx_pratica_cdf ON public.pratica (cdf_id, stato);

-- Allegati cifrati memorizzati su Storage privato con UUID opachi (RNF_U_02)
CREATE TABLE public.allegato (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  segnalazione_id UUID NOT NULL REFERENCES public.segnalazione(id) ON DELETE RESTRICT,
  evento_id UUID,
  storage_object_id UUID NOT NULL UNIQUE,
  iv TEXT NOT NULL CHECK (length(trim(iv)) > 0),
  metadati_cifrati TEXT NOT NULL CHECK (length(trim(metadati_cifrati)) > 0),
  metadati_iv TEXT NOT NULL CHECK (length(trim(metadati_iv)) > 0),
  dimensione_cifrata_bytes BIGINT NOT NULL CHECK (
    dimensione_cifrata_bytes > 0 AND dimensione_cifrata_bytes <= 536870912
  ),
  versione_algoritmo TEXT NOT NULL DEFAULT 'AES-256-GCM+RSA-OAEP-SHA256',
  creato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

CREATE INDEX idx_allegato_segnalazione ON public.allegato (segnalazione_id);

-- Cronologia append-only delle transizioni di stato della Pratica (STD_01)
CREATE TABLE public.storico_transizione (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  pratica_id UUID NOT NULL REFERENCES public.pratica(id) ON DELETE RESTRICT,
  stato_precedente public.stato_pratica,
  stato_nuovo public.stato_pratica NOT NULL,
  autore_ruolo public.ruolo_sistema NOT NULL,
  nota_tecnica TEXT,
  data_transizione TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

CREATE INDEX idx_storico_transizione_pratica ON public.storico_transizione (pratica_id, data_transizione ASC);

-- Note del CDF (interne con DEK_Interna_Pratica oppure condivise con l'utente)
CREATE TABLE public.nota_cdf (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  pratica_id UUID NOT NULL REFERENCES public.pratica(id) ON DELETE RESTRICT,
  cdf_id UUID NOT NULL REFERENCES public.cdf(id) ON DELETE RESTRICT,
  visibile_utente BOOLEAN NOT NULL DEFAULT false,
  is_richiesta_integrazione BOOLEAN NOT NULL DEFAULT false,
  payload_cifrato TEXT NOT NULL CHECK (length(trim(payload_cifrato)) > 0),
  iv TEXT NOT NULL CHECK (length(trim(iv)) > 0),
  versione_algoritmo TEXT NOT NULL DEFAULT 'AES-256-GCM+RSA-OAEP-SHA256',
  dek_cifrata_cdf TEXT NOT NULL CHECK (length(trim(dek_cifrata_cdf)) > 0),
  dek_cifrata_utente TEXT,
  key_version_id TEXT NOT NULL REFERENCES public.registro_chiavi_cdf(key_version_id),
  data_inserimento TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now()),
  CONSTRAINT chk_nota_cdf_chiave_utente CHECK (
    (visibile_utente = false AND dek_cifrata_utente IS NULL)
    OR (visibile_utente = true AND dek_cifrata_utente IS NOT NULL AND length(trim(dek_cifrata_utente)) > 0)
  )
);

CREATE INDEX idx_nota_cdf_pratica ON public.nota_cdf (pratica_id, data_inserimento ASC);

-- Esito formale di chiusura della Pratica (FT_08, RF_GCDF_06)
CREATE TABLE public.esito_pratica (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  pratica_id UUID NOT NULL UNIQUE REFERENCES public.pratica(id) ON DELETE RESTRICT,
  cdf_id UUID NOT NULL REFERENCES public.cdf(id) ON DELETE RESTRICT,
  esito public.esito_pratica_enum NOT NULL,
  payload_cifrato TEXT NOT NULL CHECK (length(trim(payload_cifrato)) > 0),
  iv TEXT NOT NULL CHECK (length(trim(iv)) > 0),
  versione_algoritmo TEXT NOT NULL DEFAULT 'AES-256-GCM+RSA-OAEP-SHA256',
  dek_cifrata_cdf TEXT NOT NULL CHECK (length(trim(dek_cifrata_cdf)) > 0),
  dek_cifrata_utente TEXT NOT NULL CHECK (length(trim(dek_cifrata_utente)) > 0),
  key_version_id TEXT NOT NULL REFERENCES public.registro_chiavi_cdf(key_version_id),
  data_chiusura TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

-- Periodi di assenza del Consigliere di Fiducia (RF_GCDF_07)
CREATE TABLE public.periodo_assenza (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  cdf_id UUID NOT NULL REFERENCES public.cdf(id) ON DELETE RESTRICT,
  data_inizio TIMESTAMPTZ NOT NULL,
  data_fine TIMESTAMPTZ NOT NULL,
  avviso_attivo BOOLEAN NOT NULL DEFAULT true,
  messaggio_pubblico TEXT NOT NULL DEFAULT 'Il servizio del Consigliere di Fiducia è temporaneamente sospeso per assenza programmata.',
  creato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now()),
  aggiornato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now()),
  CONSTRAINT chk_periodo_assenza_intervallo CHECK (data_fine > data_inizio)
);