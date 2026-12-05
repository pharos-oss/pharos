-- ============================================================================
-- Migration 007: Row-Level Security (RLS Default Deny) per ruolo applicativo
-- Riferimenti: ADR-002 Sez. 4.4 (regola 4), Flussi [F1]–[F4]
-- ============================================================================

-- Abilitazione obbligatoria RLS su tutte le tabelle
ALTER TABLE public.dominio_istituzionale_ammesso ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_istituzionale ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.utente ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdf ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registro_chiavi_cdf ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.keystore_cdf ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evento_diario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bozza_segnalazione ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.segnalazione ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.segnalazione_evento_collegato ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pratica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allegato ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storico_transizione ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nota_cdf ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.esito_pratica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.periodo_assenza ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.metadato_statistico ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_statistico ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.servizio_territoriale ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voce_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.log_tecnico ENABLE ROW LEVEL SECURITY;

-- Helper RLS per estrarre ruolo e ID dominio dell'utente autenticato
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS public.ruolo_sistema
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT COALESCE(
    NULLIF(auth.jwt() -> 'app_metadata' ->> 'ruolo', '')::public.ruolo_sistema,
    (SELECT a.ruolo FROM public.account_istituzionale a WHERE a.id = auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.current_utente_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT u.id
  FROM public.utente u
  WHERE u.account_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_cdf_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT c.id
  FROM public.cdf c
  WHERE c.account_id = auth.uid()
    AND c.attivo = true;
$$;

GRANT EXECUTE ON FUNCTION public.current_app_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_utente_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_cdf_id() TO authenticated;

-- ----------------------------------------------------------------------------
-- Area (a): Anagrafica e Identità
-- ----------------------------------------------------------------------------
CREATE POLICY "dominio_ammesso_select_authenticated"
  ON public.dominio_istituzionale_ammesso
  FOR SELECT TO authenticated
  USING (attivo = true);

CREATE POLICY "account_select_own"
  ON public.account_istituzionale
  FOR SELECT TO authenticated
  USING (id = auth.uid());

CREATE POLICY "account_update_own_preferences"
  ON public.account_istituzionale
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND ruolo = (SELECT a.ruolo FROM public.account_istituzionale a WHERE a.id = auth.uid())
  );

CREATE POLICY "utente_select_own"
  ON public.utente
  FOR SELECT TO authenticated
  USING (account_id = auth.uid());

CREATE POLICY "cdf_select_authenticated"
  ON public.cdf
  FOR SELECT TO authenticated
  USING (attivo = true);

CREATE POLICY "registro_chiavi_cdf_select_authenticated"
  ON public.registro_chiavi_cdf
  FOR SELECT TO authenticated
  USING (true);

-- keystore_cdf: ZERO policy per authenticated -> accessibile solo via Edge Function cdf-recupera-keystore

-- ----------------------------------------------------------------------------
-- Area (b): Diario e Bozze (CRUD diretto solo dal proprietario UTENTE)
-- ----------------------------------------------------------------------------
CREATE POLICY "diario_crud_own_utente"
  ON public.diario
  FOR ALL TO authenticated
  USING (
    public.current_app_role() = 'UTENTE'
    AND utente_id = public.current_utente_id()
  )
  WITH CHECK (
    public.current_app_role() = 'UTENTE'
    AND utente_id = public.current_utente_id()
  );

CREATE POLICY "evento_diario_crud_own_utente"
  ON public.evento_diario
  FOR ALL TO authenticated
  USING (
    public.current_app_role() = 'UTENTE'
    AND utente_id = public.current_utente_id()
  )
  WITH CHECK (
    public.current_app_role() = 'UTENTE'
    AND utente_id = public.current_utente_id()
  );

CREATE POLICY "bozza_segnalazione_crud_own_utente"
  ON public.bozza_segnalazione
  FOR ALL TO authenticated
  USING (
    public.current_app_role() = 'UTENTE'
    AND utente_id = public.current_utente_id()
  )
  WITH CHECK (
    public.current_app_role() = 'UTENTE'
    AND utente_id = public.current_utente_id()
  );

-- ----------------------------------------------------------------------------
-- Area (b): Segnalazioni, Pratiche, Allegati, Note, Esiti (SOLA LETTURA client;
-- scritture esclusivamente via Edge Functions + RPC SECURITY DEFINER)
-- ----------------------------------------------------------------------------
CREATE POLICY "segnalazione_select_utente_o_cdf"
  ON public.segnalazione
  FOR SELECT TO authenticated
  USING (
    (public.current_app_role() = 'UTENTE' AND utente_id = public.current_utente_id())
    OR (public.current_app_role() = 'CDF' AND public.current_cdf_id() IS NOT NULL)
  );

CREATE POLICY "segnalazione_eventi_select_utente"
  ON public.segnalazione_evento_collegato
  FOR SELECT TO authenticated
  USING (
    public.current_app_role() = 'UTENTE'
    AND EXISTS (
      SELECT 1 FROM public.segnalazione s
      WHERE s.id = segnalazione_id AND s.utente_id = public.current_utente_id()
    )
  );

CREATE POLICY "pratica_select_utente_o_cdf"
  ON public.pratica
  FOR SELECT TO authenticated
  USING (
    (
      public.current_app_role() = 'UTENTE'
      AND EXISTS (
        SELECT 1 FROM public.segnalazione s
        WHERE s.id = pratica.segnalazione_id AND s.utente_id = public.current_utente_id()
      )
    )
    OR (public.current_app_role() = 'CDF' AND public.current_cdf_id() IS NOT NULL)
  );

CREATE POLICY "allegato_select_utente_o_cdf"
  ON public.allegato
  FOR SELECT TO authenticated
  USING (
    (
      public.current_app_role() = 'UTENTE'
      AND EXISTS (
        SELECT 1 FROM public.segnalazione s
        WHERE s.id = allegato.segnalazione_id AND s.utente_id = public.current_utente_id()
      )
    )
    OR (public.current_app_role() = 'CDF' AND public.current_cdf_id() IS NOT NULL)
  );

CREATE POLICY "storico_transizione_select_utente_o_cdf"
  ON public.storico_transizione
  FOR SELECT TO authenticated
  USING (
    (
      public.current_app_role() = 'UTENTE'
      AND EXISTS (
        SELECT 1
        FROM public.pratica p
        JOIN public.segnalazione s ON s.id = p.segnalazione_id
        WHERE p.id = storico_transizione.pratica_id
          AND s.utente_id = public.current_utente_id()
      )
    )
    OR (public.current_app_role() = 'CDF' AND public.current_cdf_id() IS NOT NULL)
  );

-- NotaCDF: visibile all'UTENTE solo se visibile_utente = true; sempre visibile al CDF
CREATE POLICY "nota_cdf_select_visibile_utente_o_cdf"
  ON public.nota_cdf
  FOR SELECT TO authenticated
  USING (
    (
      public.current_app_role() = 'UTENTE'
      AND visibile_utente = true
      AND EXISTS (
        SELECT 1
        FROM public.pratica p
        JOIN public.segnalazione s ON s.id = p.segnalazione_id
        WHERE p.id = nota_cdf.pratica_id
          AND s.utente_id = public.current_utente_id()
      )
    )
    OR (public.current_app_role() = 'CDF' AND public.current_cdf_id() IS NOT NULL)
  );

CREATE POLICY "esito_pratica_select_utente_o_cdf"
  ON public.esito_pratica
  FOR SELECT TO authenticated
  USING (
    (
      public.current_app_role() = 'UTENTE'
      AND EXISTS (
        SELECT 1
        FROM public.pratica p
        JOIN public.segnalazione s ON s.id = p.segnalazione_id
        WHERE p.id = esito_pratica.pratica_id
          AND s.utente_id = public.current_utente_id()
      )
    )
    OR (public.current_app_role() = 'CDF' AND public.current_cdf_id() IS NOT NULL)
  );

CREATE POLICY "periodo_assenza_select_authenticated"
  ON public.periodo_assenza
  FOR SELECT TO authenticated
  USING (true);

-- ----------------------------------------------------------------------------
-- Area (c): Metadati Statistici, Report CUG, Notifiche e Servizi Territoriali
-- ----------------------------------------------------------------------------
-- metadato_statistico: nessuna policy diretta per client -> accesso solo server-side

CREATE POLICY "report_statistico_select_cdf"
  ON public.report_statistico
  FOR SELECT TO authenticated
  USING (public.current_app_role() = 'CDF' AND public.current_cdf_id() IS NOT NULL);

CREATE POLICY "notifica_select_own"
  ON public.notifica
  FOR SELECT TO authenticated
  USING (destinatario_account_id = auth.uid());

CREATE POLICY "notifica_update_letta_own"
  ON public.notifica
  FOR UPDATE TO authenticated
  USING (destinatario_account_id = auth.uid())
  WITH CHECK (destinatario_account_id = auth.uid());

CREATE POLICY "servizio_territoriale_select_public"
  ON public.servizio_territoriale
  FOR SELECT TO anon, authenticated
  USING (attivo = true);

-- ----------------------------------------------------------------------------
-- Area (d): Audit Log Immodificabile (interdetto a UTENTE e CDF)
-- ----------------------------------------------------------------------------
CREATE POLICY "voce_audit_select_solo_audit_autorizzato"
  ON public.voce_audit
  FOR SELECT TO authenticated
  USING (public.current_app_role() = 'AUDIT_AUTORIZZATO');

-- log_tecnico: nessuna policy diretta per client -> accesso solo service_role