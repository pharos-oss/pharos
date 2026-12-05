-- ============================================================================
-- Migration 001: Estensioni crittografiche ed ENUM di dominio (Pharos MVP)
-- Riferimenti: ADR-002 Sez. 4.4, SDD_Pharos V1.0
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ruolo_sistema') THEN
    CREATE TYPE public.ruolo_sistema AS ENUM (
      'UTENTE',
      'CDF',
      'AUDIT_AUTORIZZATO'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'stato_segnalazione') THEN
    CREATE TYPE public.stato_segnalazione AS ENUM (
      'BOZZA',
      'INVIATA',
      'INTERROTTA'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'stato_pratica') THEN
    CREATE TYPE public.stato_pratica AS ENUM (
      'INVIATA',
      'PRESA_IN_CARICO',
      'IN_LAVORAZIONE',
      'IN_ATTESA_INTEGRAZIONI',
      'CHIUSA',
      'ARCHIVIATA'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'esito_pratica_enum') THEN
    CREATE TYPE public.esito_pratica_enum AS ENUM (
      'RISOLTA_INFORMALE',
      'AVVIATA_FORMALE',
      'NON_PROCEDIBILE'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tipologia_segnalazione') THEN
    CREATE TYPE public.tipologia_segnalazione AS ENUM (
      'MOLESTIA_SESSUALE',
      'MOLESTIA_MORALE',
      'MOBBING',
      'STRAINING',
      'DISCRIMINAZIONE',
      'STALKING',
      'VIOLENZA_GENERE',
      'ABUSO',
      'ALTRO'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'componente_accademica') THEN
    CREATE TYPE public.componente_accademica AS ENUM (
      'STUDENTE',
      'DOCENTE',
      'PERSONALE_TA',
      'DOTTORANDO_ASSEGNISTA',
      'ALTRO'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'azione_audit') THEN
    CREATE TYPE public.azione_audit AS ENUM (
      'ACCESSO_KEYSTORE_CDF',
      'CONSULTAZIONE_PRATICA',
      'DECIFRATURA_PRATICA',
      'PRESA_IN_CARICO_PRATICA',
      'AGGIORNAMENTO_STATO_PRATICA',
      'AGGIUNTA_NOTA_CDF',
      'RICHIESTA_INTEGRAZIONI',
      'CHIUSURA_PRATICA',
      'GESTIONE_ASSENZA_CDF',
      'GENERAZIONE_REPORT_CUG',
      'CONSULTAZIONE_AUDIT_LOG'
    );
  END IF;
END
$$;