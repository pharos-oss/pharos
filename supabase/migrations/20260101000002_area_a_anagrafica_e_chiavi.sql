-- ============================================================================
-- Migration 002: Area (a) Anagrafica, Identità e Registro Chiavi Crittografiche
-- Riferimenti: ADR-002 Sez. 4.4 (regola 1a), Flusso [F1] (whitelist + anti-escalation)
-- ============================================================================

CREATE TABLE public.dominio_istituzionale_ammesso (
  dominio TEXT PRIMARY KEY CHECK (dominio = lower(trim(dominio)) AND length(dominio) > 2),
  descrizione TEXT NOT NULL,
  attivo BOOLEAN NOT NULL DEFAULT true,
  creato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

CREATE TABLE public.account_istituzionale (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email_istituzionale TEXT NOT NULL UNIQUE CHECK (email_istituzionale = lower(trim(email_istituzionale))),
  ruolo public.ruolo_sistema NOT NULL DEFAULT 'UTENTE',
  opt_in_email BOOLEAN NOT NULL DEFAULT false,
  chiave_pubblica_spki TEXT,
  creato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now()),
  aggiornato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

CREATE TABLE public.utente (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  account_id UUID NOT NULL UNIQUE REFERENCES public.account_istituzionale(id) ON DELETE CASCADE,
  componente_accademica public.componente_accademica NOT NULL DEFAULT 'STUDENTE',
  creato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

CREATE TABLE public.cdf (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  account_id UUID NOT NULL UNIQUE REFERENCES public.account_istituzionale(id) ON DELETE CASCADE,
  qualifica TEXT NOT NULL DEFAULT 'Consigliere/a di Fiducia',
  attivo BOOLEAN NOT NULL DEFAULT true,
  creato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

CREATE TABLE public.registro_chiavi_cdf (
  key_version_id TEXT PRIMARY KEY CHECK (length(trim(key_version_id)) > 0),
  chiave_pubblica_spki TEXT NOT NULL CHECK (length(trim(chiave_pubblica_spki)) > 0),
  algoritmo TEXT NOT NULL DEFAULT 'RSA-OAEP-SHA256',
  attiva BOOLEAN NOT NULL DEFAULT true,
  creata_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now()),
  revocata_il TIMESTAMPTZ
);

-- Garantisce al massimo una chiave pubblica CDF attiva alla volta per nuove segnalazioni
CREATE UNIQUE INDEX idx_registro_chiavi_cdf_unica_attiva
  ON public.registro_chiavi_cdf (attiva)
  WHERE attiva = true;

CREATE TABLE public.keystore_cdf (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  cdf_id UUID NOT NULL UNIQUE REFERENCES public.cdf(id) ON DELETE CASCADE,
  key_version_id TEXT NOT NULL REFERENCES public.registro_chiavi_cdf(key_version_id),
  keystore_cifrato TEXT NOT NULL CHECK (length(trim(keystore_cifrato)) > 0),
  iv TEXT NOT NULL CHECK (length(trim(iv)) > 0),
  salt_kdf TEXT NOT NULL CHECK (length(trim(salt_kdf)) > 0),
  versione_algoritmo TEXT NOT NULL DEFAULT 'PBKDF2-SHA256+AES-256-GCM',
  aggiornato_il TIMESTAMPTZ NOT NULL DEFAULT timezone('UTC', now())
);

-- ============================================================================
-- Trigger provisioning & hardening registrazione (Flusso [F1]):
-- 1. Verifica whitelist dominio istituzionale
-- 2. Impedisce auto-assegnazione ruoli privilegiati (CDF / AUDIT_AUTORIZZATO)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
  v_email TEXT;
  v_dominio TEXT;
  v_ruolo_richiesto TEXT;
  v_ruolo_finale public.ruolo_sistema := 'UTENTE';
  v_componente public.componente_accademica := 'STUDENTE';
  v_account_id UUID;
BEGIN
  v_email := lower(trim(coalesce(NEW.email, '')));
  IF v_email = '' OR position('@' IN v_email) = 0 THEN
    RAISE EXCEPTION 'Indirizzo e-mail istituzionale obbligatorio.'
      USING ERRCODE = 'check_violation';
  END IF;

  v_dominio := split_part(v_email, '@', 2);

  IF NOT EXISTS (
    SELECT 1
    FROM public.dominio_istituzionale_ammesso d
    WHERE d.dominio = v_dominio
      AND d.attivo = true
  ) THEN
    RAISE EXCEPTION 'Dominio e-mail % non presente nella whitelist istituzionale.', v_dominio
      USING ERRCODE = 'check_violation';
  END IF;

  -- Solo il provisioning server-side tramite app_metadata._provisioned_role può assegnare CDF/AUDIT
  v_ruolo_richiesto := NEW.raw_app_meta_data ->> '_provisioned_role';
  IF v_ruolo_richiesto IN ('CDF', 'AUDIT_AUTORIZZATO') THEN
    v_ruolo_finale := v_ruolo_richiesto::public.ruolo_sistema;
  ELSE
    v_ruolo_finale := 'UTENTE';
  END IF;

  -- Normalizza raw_app_meta_data rimuovendo eventuali flag interni e fissando il ruolo autorevole
  UPDATE auth.users
  SET raw_app_meta_data =
    (coalesce(raw_app_meta_data, '{}'::jsonb) - '_provisioned_role')
    || jsonb_build_object('ruolo', v_ruolo_finale::text)
  WHERE id = NEW.id;

  IF (NEW.raw_user_meta_data ->> 'componente_accademica') IN (
    'STUDENTE',
    'DOCENTE',
    'PERSONALE_TA',
    'DOTTORANDO_ASSEGNISTA',
    'ALTRO'
  ) THEN
    v_componente := (NEW.raw_user_meta_data ->> 'componente_accademica')::public.componente_accademica;
  END IF;

  INSERT INTO public.account_istituzionale (id, email_istituzionale, ruolo)
  VALUES (NEW.id, v_email, v_ruolo_finale)
  RETURNING id INTO v_account_id;

  IF v_ruolo_finale = 'UTENTE' THEN
    INSERT INTO public.utente (account_id, componente_accademica)
    VALUES (v_account_id, v_componente);
  ELSIF v_ruolo_finale = 'CDF' THEN
    INSERT INTO public.cdf (account_id)
    VALUES (v_account_id);
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();