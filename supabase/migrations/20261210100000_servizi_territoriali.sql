-- ============================================================================
-- Pharos MVP — RF_GU_11 Servizi territoriali e rubrica di primo soccorso
-- Riferimenti: RF_GU_11, SC_U_04, MU_03, RNF_A_03 (consultazione offline), ADR-002 (§4.6)
--
-- Elenco pubblico di strutture di assistenza (forze dell'ordine, centri antiviolenza,
-- supporto psicologico, sportelli di Ateneo). Non contiene dati personali: è lo stesso per
-- tutti gli utenti, quindi può essere letto da ogni utente autenticato e conservato offline.
-- Lo schema è compatibile con le righe già presenti in `supabase/seed.sql`.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.servizio_territoriale (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  categoria TEXT NOT NULL,
  -- Breve descrizione mostrata sotto il nome (es. «Attivo 24/7 — Gratuito»).
  descrizione TEXT,
  indirizzo TEXT,
  -- Area di competenza: 'NAZIONALE' oppure il nome della provincia/città (es. 'Salerno').
  ambito TEXT NOT NULL DEFAULT 'NAZIONALE',
  telefono TEXT,
  email TEXT,
  url TEXT,
  attivo BOOLEAN NOT NULL DEFAULT true,
  aggiornato_il TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT servizio_territoriale_categoria_valida CHECK (
    categoria IN (
      'EMERGENZA_NAZIONALE',
      'FORZE_ORDINE',
      'CENTRO_ANTIVIOLENZA',
      'SUPPORTO_PSICOLOGICO',
      'ATENEI_CDF'
    )
  ),
  CONSTRAINT servizio_territoriale_nome_non_vuoto CHECK (length(trim(nome)) > 0),
  CONSTRAINT servizio_territoriale_ambito_non_vuoto CHECK (length(trim(ambito)) > 0),
  -- Il sito è mostrato come link: solo indirizzi http(s) (niente `javascript:` o `data:`).
  CONSTRAINT servizio_territoriale_url_http CHECK (url IS NULL OR url ~* '^https?://'),
  -- Un servizio senza alcun modo per essere contattato non serve all'utente.
  CONSTRAINT servizio_territoriale_contatto_presente CHECK (
    telefono IS NOT NULL OR email IS NOT NULL OR url IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_servizio_territoriale_categoria
  ON public.servizio_territoriale (categoria, ambito, nome);

ALTER TABLE public.servizio_territoriale ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.servizio_territoriale FORCE ROW LEVEL SECURITY;

-- Lettura: sono dati pubblici e servono anche a chi non ha (ancora) effettuato l'accesso, ad
-- esempio per cercare aiuto prima di segnalare: la vedono tutti, ma solo i servizi attivi.
-- Nessuna scrittura dal client: l'elenco si aggiorna con migrazioni o dal pannello di
-- amministrazione del database.
DROP POLICY IF EXISTS servizio_territoriale_select_attivi ON public.servizio_territoriale;
CREATE POLICY servizio_territoriale_select_attivi ON public.servizio_territoriale
  FOR SELECT
  TO anon, authenticated
  USING (attivo = true);

GRANT SELECT ON public.servizio_territoriale TO anon, authenticated;

REVOKE INSERT, UPDATE, DELETE ON public.servizio_territoriale FROM anon, authenticated;

-- Numeri nazionali di emergenza: sempre disponibili, anche prima di aggiungere i servizi locali.
INSERT INTO public.servizio_territoriale
  (id, nome, categoria, descrizione, ambito, telefono, url, attivo)
VALUES
  (
    '40000000-0000-4000-8000-000000000001',
    'Numero Antiviolenza e Stalking 1522',
    'EMERGENZA_NAZIONALE',
    'Attivo 24/7 — Gratuito',
    'NAZIONALE',
    '1522',
    'https://www.1522.eu',
    true
  ),
  (
    '40000000-0000-4000-8000-000000000003',
    'Numero Unico di Emergenza 112',
    'FORZE_ORDINE',
    'Forze dell''ordine e soccorso — Attivo 24/7',
    'NAZIONALE',
    '112',
    NULL,
    true
  )
ON CONFLICT (id) DO NOTHING;
