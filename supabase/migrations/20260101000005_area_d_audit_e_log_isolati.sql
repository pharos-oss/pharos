-- ============================================================================
-- Migration 005: Area (d) Audit Log Immodificabile (Hash-Chaining) e Log Tecnici
-- Riferimenti: ADR-002 Sez. 4.4 (regola 1d), RNF_L_02, DPD Observer
-- ============================================================================

CREATE TABLE public.voce_audit (
  sequenza BIGSERIAL PRIMARY KEY,
  id UUID NOT NULL UNIQUE DEFAULT extensions.gen_random_uuid(),
  timestamp_utc TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now()),
  attore_hash TEXT NOT NULL CHECK (length(attore_hash) = 64),
  azione public.azione_audit NOT NULL,
  id_pratica UUID,
  esito_operazione TEXT NOT NULL CHECK (esito_operazione IN ('SUCCESSO', 'RIFIUTATO', 'ERRORE')),
  dettagli_tecnici JSONB NOT NULL DEFAULT '{}'::jsonb,
  hash_precedente TEXT NOT NULL CHECK (length(hash_precedente) = 64),
  hash_corrente TEXT NOT NULL UNIQUE CHECK (length(hash_corrente) = 64)
);

CREATE INDEX idx_voce_audit_timestamp ON public.voce_audit (timestamp_utc DESC);
CREATE INDEX idx_voce_audit_pratica ON public.voce_audit (id_pratica);

-- Telemetria applicativa priva di PII e con identificativo pseudonimo ruotato
CREATE TABLE public.log_tecnico (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  timestamp_utc TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now()),
  endpoint TEXT NOT NULL,
  esito_http INTEGER NOT NULL,
  latenza_ms INTEGER NOT NULL CHECK (latenza_ms >= 0),
  token_pseudonimo TEXT NOT NULL,
  codice_errore TEXT
);

CREATE INDEX idx_log_tecnico_timestamp ON public.log_tecnico (timestamp_utc DESC);