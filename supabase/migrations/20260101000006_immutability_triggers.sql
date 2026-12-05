-- ============================================================================
-- Migration 006: Trigger Nativi di Immutabilità (RNF_A_02, RNF_L_02) e STD_01
-- ============================================================================

-- 1. Blocco UPDATE/DELETE su Pratica CHIUSA/ARCHIVIATA + validazione transizioni STD_01
CREATE OR REPLACE FUNCTION public.enforce_pratica_state_and_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.stato IN ('CHIUSA', 'ARCHIVIATA') OR OLD.sola_lettura_db = true THEN
      RAISE EXCEPTION 'RNF_A_02: Impossibile eliminare una pratica conclusa (% - stato %).',
        OLD.codice_pratica, OLD.stato
        USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN OLD;
  END IF;

  -- TG_OP = 'UPDATE'
  IF OLD.stato IN ('CHIUSA', 'ARCHIVIATA') OR OLD.sola_lettura_db = true THEN
    -- Consente esclusivamente l'archiviazione formale da CHIUSA -> ARCHIVIATA se autorizzata dal contesto server
    IF OLD.stato = 'CHIUSA'
       AND NEW.stato = 'ARCHIVIATA'
       AND NEW.sola_lettura_db = true
       AND NEW.codice_pratica = OLD.codice_pratica
       AND NEW.segnalazione_id = OLD.segnalazione_id
       AND NEW.cdf_id IS NOT DISTINCT FROM OLD.cdf_id
       AND NEW.tipologia = OLD.tipologia
       AND current_setting('pharos.allow_archiviazione', true) = 'true'
    THEN
      NEW.aggiornata_il := timezone('UTC', now());
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'RNF_A_02: La pratica % è in stato % (sola lettura permanente) e non può essere modificata.',
      OLD.codice_pratica, OLD.stato
      USING ERRCODE = 'restrict_violation';
  END IF;

  -- Verifica transizioni consentite dallo statechart STD_01
  IF NEW.stato <> OLD.stato THEN
    IF NOT (
      (OLD.stato = 'INVIATA' AND NEW.stato IN ('PRESA_IN_CARICO', 'ARCHIVIATA'))
      OR (OLD.stato = 'PRESA_IN_CARICO' AND NEW.stato IN ('IN_LAVORAZIONE', 'IN_ATTESA_INTEGRAZIONI', 'CHIUSA'))
      OR (OLD.stato = 'IN_LAVORAZIONE' AND NEW.stato IN ('IN_ATTESA_INTEGRAZIONI', 'CHIUSA'))
      OR (OLD.stato = 'IN_ATTESA_INTEGRAZIONI' AND NEW.stato IN ('IN_LAVORAZIONE', 'CHIUSA'))
      OR (OLD.stato = 'CHIUSA' AND NEW.stato = 'ARCHIVIATA')
    ) THEN
      RAISE EXCEPTION 'STD_01: Transizione di stato non consentita da % a % per la pratica %.',
        OLD.stato, NEW.stato, OLD.codice_pratica
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NEW.stato IN ('CHIUSA', 'ARCHIVIATA') THEN
    NEW.sola_lettura_db := true;
  END IF;

  NEW.aggiornata_il := timezone('UTC', now());
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_pratica_state_and_immutability() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_pratica_immutability ON public.pratica;
CREATE TRIGGER trg_pratica_immutability
  BEFORE UPDATE OR DELETE ON public.pratica
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_pratica_state_and_immutability();

-- 2. Blocco modifiche su entità figlie (NotaCDF, EsitoPratica, Allegato) di pratiche concluse
CREATE OR REPLACE FUNCTION public.enforce_pratica_children_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_stato public.stato_pratica;
  v_sola_lettura BOOLEAN;
  v_pratica_id UUID;
BEGIN
  IF TG_TABLE_NAME = 'allegato' THEN
    SELECT p.id, p.stato, p.sola_lettura_db
    INTO v_pratica_id, v_stato, v_sola_lettura
    FROM public.pratica p
    WHERE p.segnalazione_id = COALESCE(NEW.segnalazione_id, OLD.segnalazione_id);
  ELSE
    v_pratica_id := COALESCE(NEW.pratica_id, OLD.pratica_id);
    SELECT p.stato, p.sola_lettura_db
    INTO v_stato, v_sola_lettura
    FROM public.pratica p
    WHERE p.id = v_pratica_id;
  END IF;

  IF v_stato IN ('CHIUSA', 'ARCHIVIATA') OR v_sola_lettura = true THEN
    RAISE EXCEPTION 'RNF_A_02: Operazione % vietata su %: la pratica % è conclusa (%).',
      TG_OP, TG_TABLE_NAME, v_pratica_id, v_stato
      USING ERRCODE = 'restrict_violation';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_pratica_children_immutability() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_nota_cdf_immutability ON public.nota_cdf;
CREATE TRIGGER trg_nota_cdf_immutability
  BEFORE INSERT OR UPDATE OR DELETE ON public.nota_cdf
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_pratica_children_immutability();

DROP TRIGGER IF EXISTS trg_esito_pratica_immutability ON public.esito_pratica;
CREATE TRIGGER trg_esito_pratica_immutability
  BEFORE INSERT OR UPDATE OR DELETE ON public.esito_pratica
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_pratica_children_immutability();

DROP TRIGGER IF EXISTS trg_allegato_immutability ON public.allegato;
CREATE TRIGGER trg_allegato_immutability
  BEFORE INSERT OR UPDATE OR DELETE ON public.allegato
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_pratica_children_immutability();

-- 3. Trigger APPEND-ONLY su VoceAudit e StoricoTransizione (RNF_L_02)
CREATE OR REPLACE FUNCTION public.enforce_append_only_table()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'RNF_L_02: La tabella % è strettamente append-only; % non consentito.',
    TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_append_only_table() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_voce_audit_append_only ON public.voce_audit;
CREATE TRIGGER trg_voce_audit_append_only
  BEFORE UPDATE OR DELETE ON public.voce_audit
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_append_only_table();

DROP TRIGGER IF EXISTS trg_storico_transizione_append_only ON public.storico_transizione;
CREATE TRIGGER trg_storico_transizione_append_only
  BEFORE UPDATE OR DELETE ON public.storico_transizione
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_append_only_table();