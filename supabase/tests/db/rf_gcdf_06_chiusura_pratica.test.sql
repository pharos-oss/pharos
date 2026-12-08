-- ============================================================================
-- Suite pgTAP — RF_GCDF_06 Chiusura formale della pratica (CDF)
-- Riferimenti: RF_GCDF_06, UC_CDF_02, SC_CDF_03, STD_01, CD_02_02,
--              RNF_A_01, RNF_A_02, RNF_L_02, ADR-002
-- ============================================================================

BEGIN;

SELECT plan(25);

-- Helper temporanei (automaticamente eliminati al ROLLBACK) per evitare duplicazioni
CREATE FUNCTION pg_temp.verifica_conflitto_chiusura(
  p_cdf_id UUID,
  p_pratica_id UUID,
  p_esito TEXT,
  p_codice_atteso TEXT,
  p_richiedi_audit BOOLEAN DEFAULT true
)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
  v_res JSONB;
BEGIN
  v_res := public.rpc_cdf_chiudi_pratica(p_cdf_id, p_pratica_id, p_esito);
  RETURN (v_res ->> 'esito') = 'CONFLITTO'
     AND (v_res ->> 'codice_conflitto') = p_codice_atteso
     AND (NOT p_richiedi_audit OR (v_res ->> 'audit_id') IS NOT NULL);
END;
$$;

CREATE FUNCTION pg_temp.conta_esiti_come(p_sub TEXT, p_ruolo TEXT)
RETURNS INT
LANGUAGE plpgsql
AS $$
DECLARE
  v_totale INT;
BEGIN
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object(
      'sub', p_sub,
      'role', 'authenticated',
      'app_metadata', json_build_object('ruolo', p_ruolo)
    )::text,
    true
  );
  SELECT count(*)::int INTO v_totale
  FROM public.esito_pratica
  WHERE pratica_id IN (
    'dddddddd-dddd-4ddd-8ddd-000000000601',
    'dddddddd-dddd-4ddd-8ddd-000000000602'
  );
  RETURN v_totale;
END;
$$;

-- 1. Hardening SECURITY DEFINER: search_path fissato e revoca EXECUTE a anon/authenticated
SELECT is(
  (SELECT proconfig FROM pg_proc WHERE proname = 'rpc_cdf_chiudi_pratica'),
  ARRAY['search_path=pg_catalog, public'],
  'rpc_cdf_chiudi_pratica fissa search_path in modo sicuro'
);

SELECT ok(
  NOT has_function_privilege('authenticated', 'public.rpc_cdf_chiudi_pratica(uuid, uuid, text, text, text, text)', 'EXECUTE'),
  'Il ruolo authenticated non può invocare direttamente rpc_cdf_chiudi_pratica'
);

SELECT ok(
  NOT has_function_privilege('anon', 'public.rpc_cdf_chiudi_pratica(uuid, uuid, text, text, text, text)', 'EXECUTE'),
  'Il ruolo anon non può invocare direttamente rpc_cdf_chiudi_pratica'
);

-- 2. Preparazione dati sintetici: 2 UTENTI, 2 CDF attivi, 5 pratiche in stati diversi
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
SELECT
  '00000000-0000-4000-8000-000000000000'::uuid, u.id::uuid, 'authenticated', 'authenticated',
  u.email, 'hash', now(), jsonb_build_object('ruolo', u.ruolo), '{}'::jsonb,
  now(), now(), '', '', '', ''
FROM (VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-000000000601', 'utente1.chiudi@studenti.unisa.it', 'UTENTE'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-000000000602', 'utente2.chiudi@studenti.unisa.it', 'UTENTE'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'cdf1.chiudi@unisa.it', 'CDF'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000602', 'cdf2.chiudi@unisa.it', 'CDF')
) AS u(id, email, ruolo)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.cdf (account_id, attivo)
VALUES
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000601', true),
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000602', true)
ON CONFLICT (account_id) DO NOTHING;

INSERT INTO public.segnalazione (
  id, owner_id, tipologia, payload_cifrato, iv, versione_algoritmo,
  dek_cifrata_cdf, dek_cifrata_utente, iv_dek_utente, key_version_id, stato
)
SELECT
  s.id::uuid, 'aaaaaaaa-aaaa-4aaa-8aaa-000000000601'::uuid, s.tipologia, s.payload, s.iv,
  'E2EE-AES256GCM-RSAOAEP-SHA256-v1', s.dek_cdf, s.dek_ute, s.iv_ute, 'cdf-key-2026-v1', 'INVIATA'
FROM (VALUES
  ('cccccccc-cccc-4ccc-8ccc-000000000601', 'MOLESTIE_MORALI_MOBBING', 'Y2lwaGVydGV4dF9jaDFfMQ==', 'MTIzNDU2Nzg5MDEy', 'ZGVrX2NkZl82MDE=', 'ZGVrX3V0ZV82MDE=', 'QUFBQUFBQUFBQUFB'),
  ('cccccccc-cccc-4ccc-8ccc-000000000602', 'DISCRIMINAZIONE',         'Y2lwaGVydGV4dF9jaDFfMg==', 'MjM0NTY3ODkwMTIz', 'ZGVrX2NkZl82MDI=', 'ZGVrX3V0ZV82MDI=', 'QkJCQkJCQkJCQkJC'),
  ('cccccccc-cccc-4ccc-8ccc-000000000603', 'STALKING',                'Y2lwaGVydGV4dF9jaDFfMw==', 'MzQ1Njc4OTAxMjM0', 'ZGVrX2NkZl82MDM=', NULL,               NULL),
  ('cccccccc-cccc-4ccc-8ccc-000000000604', 'ABUSO_DI_POTERE',         'Y2lwaGVydGV4dF9jaDFfNA==', 'NDU2Nzg5MDEyMzQ1', 'ZGVrX2NkZl82MDQ=', NULL,               NULL),
  ('cccccccc-cccc-4ccc-8ccc-000000000605', 'ALTRO',                   'Y2lwaGVydGV4dF9jaDFfNQ==', 'NTY3ODkwMTIzNDU2', 'ZGVrX2NkZl82MDU=', NULL,               NULL)
) AS s(id, tipologia, payload, iv, dek_cdf, dek_ute, iv_ute)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pratica (
  id, codice_pratica, segnalazione_id, owner_id, cdf_id, tipologia, stato_corrente, sola_lettura
)
SELECT
  p.id::uuid, p.codice, p.segn_id::uuid, 'aaaaaaaa-aaaa-4aaa-8aaa-000000000601'::uuid,
  p.cdf_id::uuid, p.tipologia, p.stato, p.sola_lettura
FROM (VALUES
  ('dddddddd-dddd-4ddd-8ddd-000000000601', 'PH-2026-CHI001', 'cccccccc-cccc-4ccc-8ccc-000000000601', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'MOLESTIE_MORALI_MOBBING', 'PRESA_IN_CARICO',        false),
  ('dddddddd-dddd-4ddd-8ddd-000000000602', 'PH-2026-CHI002', 'cccccccc-cccc-4ccc-8ccc-000000000602', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'DISCRIMINAZIONE',         'IN_LAVORAZIONE',         false),
  ('dddddddd-dddd-4ddd-8ddd-000000000603', 'PH-2026-CHI003', 'cccccccc-cccc-4ccc-8ccc-000000000603', NULL,                                   'STALKING',                'INVIATA',                false),
  ('dddddddd-dddd-4ddd-8ddd-000000000604', 'PH-2026-CHI004', 'cccccccc-cccc-4ccc-8ccc-000000000604', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'ABUSO_DI_POTERE',         'ARCHIVIATA',             true),
  ('dddddddd-dddd-4ddd-8ddd-000000000605', 'PH-2026-CHI005', 'cccccccc-cccc-4ccc-8ccc-000000000605', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000602', 'ALTRO',                   'IN_ATTESA_INTEGRAZIONI', false)
) AS p(id, codice, segn_id, cdf_id, tipologia, stato, sola_lettura)
ON CONFLICT (id) DO NOTHING;

-- 3. Controlli autorizzazione e validazione parametri
SELECT throws_ok(
  $$SELECT public.rpc_cdf_chiudi_pratica('aaaaaaaa-aaaa-4aaa-8aaa-000000000601'::uuid, 'dddddddd-dddd-4ddd-8ddd-000000000601'::uuid, 'RISOLTA_PROCEDURA_INFORMALE')$$,
  '42501', NULL,
  'Un account non-CDF viene rifiutato con SQLSTATE 42501'
);

SELECT throws_ok(
  $$SELECT public.rpc_cdf_chiudi_pratica('bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid, 'dddddddd-dddd-4ddd-8ddd-999999999999'::uuid, 'RISOLTA_PROCEDURA_INFORMALE')$$,
  'P0002', NULL,
  'Una pratica inesistente viene rifiutata con SQLSTATE P0002'
);

SELECT throws_ok(
  $$SELECT public.rpc_cdf_chiudi_pratica('bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid, 'dddddddd-dddd-4ddd-8ddd-000000000601'::uuid, 'ESITO_INESISTENTE')$$,
  '22023', NULL,
  'Un esito non valido viene rifiutato con SQLSTATE 22023'
);

SELECT throws_ok(
  $$SELECT public.rpc_cdf_chiudi_pratica('bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid, 'dddddddd-dddd-4ddd-8ddd-000000000602'::uuid, 'NON_PROCEDIBILE', NULL, NULL)$$,
  '22023', NULL,
  'Esito NON_PROCEDIBILE senza nota conclusiva cifrata viene rifiutato (22023)'
);

SELECT throws_ok(
  $$SELECT public.rpc_cdf_chiudi_pratica('bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid, 'dddddddd-dddd-4ddd-8ddd-000000000601'::uuid, 'RISOLTA_PROCEDURA_INFORMALE', 'bm90YV9jaWZyYXRh', 'IV_CORTO')$$,
  '22023', NULL,
  'IV non a 96 bit (16 char Base64) viene rifiutato (22023)'
);

-- 4. Edge case di stato e titolarità (CONFLITTO + Audit Log NEGATO)
SELECT ok(
  pg_temp.verifica_conflitto_chiusura(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'dddddddd-dddd-4ddd-8ddd-000000000603',
    'RISOLTA_PROCEDURA_INFORMALE', 'PRATICA_NON_PRESA_IN_CARICO'
  ),
  'Chiusura su pratica INVIATA restituisce CONFLITTO PRATICA_NON_PRESA_IN_CARICO con audit NEGATO'
);

SELECT ok(
  pg_temp.verifica_conflitto_chiusura(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'dddddddd-dddd-4ddd-8ddd-000000000604',
    'AVVIATA_PROCEDURA_FORMALE', 'PRATICA_SOLA_LETTURA'
  ),
  'Chiusura su pratica ARCHIVIATA restituisce CONFLITTO PRATICA_SOLA_LETTURA con audit NEGATO'
);

SELECT ok(
  pg_temp.verifica_conflitto_chiusura(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'dddddddd-dddd-4ddd-8ddd-000000000605',
    'RISOLTA_PROCEDURA_INFORMALE', 'PRATICA_ASSEGNATA_ALTRO_CDF'
  ),
  'Chiusura su pratica assegnata a un altro CDF restituisce CONFLITTO PRATICA_ASSEGNATA_ALTRO_CDF'
);

-- 5. Chiusura valida da PRESA_IN_CARICO senza nota conclusiva (RISOLTA_PROCEDURA_INFORMALE)
SELECT ok(
  (
    SELECT (res ->> 'esito') = 'SUCCESSO'
       AND (res ->> 'stato_precedente') = 'PRESA_IN_CARICO'
       AND (res ->> 'stato_corrente') = 'CHIUSA'
       AND (res ->> 'sola_lettura')::boolean = true
       AND (res ->> 'esito_pratica') = 'RISOLTA_PROCEDURA_INFORMALE'
       AND (res ->> 'id_esito') IS NOT NULL
       AND (res ->> 'audit_id') IS NOT NULL
    FROM (
      SELECT public.rpc_cdf_chiudi_pratica(
        'bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid,
        'dddddddd-dddd-4ddd-8ddd-000000000601'::uuid,
        'RISOLTA_PROCEDURA_INFORMALE'
      ) AS res
    ) t
  ),
  'Chiusura valida da PRESA_IN_CARICO con RISOLTA_PROCEDURA_INFORMALE riesce e imposta CHIUSA + sola_lettura'
);

-- 6. Chiusura valida da IN_LAVORAZIONE con NON_PROCEDIBILE + nota cifrata E2EE
SELECT ok(
  (
    SELECT (res ->> 'esito') = 'SUCCESSO'
       AND (res ->> 'stato_precedente') = 'IN_LAVORAZIONE'
       AND (res ->> 'stato_corrente') = 'CHIUSA'
       AND (res ->> 'esito_pratica') = 'NON_PROCEDIBILE'
    FROM (
      SELECT public.rpc_cdf_chiudi_pratica(
        'bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid,
        'dddddddd-dddd-4ddd-8ddd-000000000602'::uuid,
        'NON_PROCEDIBILE',
        'bm90YV9tb3RpdmF0YV9jaWZyYXRh',
        'MTIzNDU2Nzg5MDEy'
      ) AS res
    ) t
  ),
  'Chiusura valida da IN_LAVORAZIONE con NON_PROCEDIBILE e nota cifrata riesce'
);

-- 7. Verifica persistenza su pratica, esito_pratica, storico_transizione e voce_audit
SELECT is(
  (SELECT count(*)::int FROM public.voce_audit
   WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000602'
     AND azione = 'CHIUSURA_PRATICA'
     AND esito = 'SUCCESSO'
     AND metadati ->> 'esito_pratica' = 'NON_PROCEDIBILE'
     AND (metadati ->> 'con_nota_conclusiva')::boolean = true),
  1,
  'Audit Log registra CHIUSURA_PRATICA con esito e metadati senza testo in chiaro'
);

SELECT is(
  (SELECT stato_nuovo FROM public.storico_transizione
   WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000602'
   ORDER BY data_transizione DESC LIMIT 1),
  'CHIUSA',
  'storico_transizione registra la transizione verso CHIUSA'
);

-- 8. Immutabilità post-chiusura a livello di engine (RNF_A_02)
SELECT ok(
  pg_temp.verifica_conflitto_chiusura(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'dddddddd-dddd-4ddd-8ddd-000000000601',
    'AVVIATA_PROCEDURA_FORMALE', 'PRATICA_SOLA_LETTURA', false
  ),
  'Tentativo di seconda chiusura su pratica già CHIUSA restituisce CONFLITTO PRATICA_SOLA_LETTURA'
);

SELECT throws_ok(
  $$UPDATE public.pratica SET stato_corrente = 'IN_LAVORAZIONE' WHERE id = 'dddddddd-dddd-4ddd-8ddd-000000000601'$$,
  'P0001', NULL,
  'Trigger sola lettura rifiuta UPDATE diretto su pratica CHIUSA (RNF_A_02)'
);

SELECT throws_ok(
  $$UPDATE public.esito_pratica SET esito = 'AVVIATA_PROCEDURA_FORMALE' WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000601'$$,
  'P0001', NULL,
  'Trigger append-only rifiuta UPDATE su esito_pratica (RNF_A_02)'
);

SELECT throws_ok(
  $$DELETE FROM public.esito_pratica WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000601'$$,
  'P0001', NULL,
  'Trigger append-only rifiuta DELETE su esito_pratica (RNF_A_02)'
);

SELECT throws_ok(
  $$INSERT INTO public.nota_cdf (pratica_id, payload_cifrato, iv, visibile_utente) VALUES ('dddddddd-dddd-4ddd-8ddd-000000000601', 'bm90YQ==', 'MTIzNDU2Nzg5MDEy', true)$$,
  'P0001', NULL,
  'Trigger sola lettura rifiuta INSERT su nota_cdf per pratica CHIUSA (RNF_A_02)'
);

-- 9. Consultazione CDF e Utente includono esito_pratica
SELECT is(
  public.rpc_cdf_consulta_pratica(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid,
    'dddddddd-dddd-4ddd-8ddd-000000000602'::uuid
  ) -> 'esito_pratica' ->> 'esito',
  'NON_PROCEDIBILE',
  'rpc_cdf_consulta_pratica restituisce esito_pratica per la pratica chiusa'
);

SELECT is(
  public.rpc_utente_dettaglio_pratica(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000601'::uuid,
    'dddddddd-dddd-4ddd-8ddd-000000000602'::uuid
  ) -> 'esito_pratica' ->> 'nota_conclusiva_cifrata',
  'bm90YV9tb3RpdmF0YV9jaWZyYXRh',
  'rpc_utente_dettaglio_pratica restituisce esito_pratica cifrato per l''utente proprietario'
);

-- 10. RLS su esito_pratica: isolamento tra utenti e blocco accesso diretto CDF
SET LOCAL ROLE authenticated;

SELECT is(
  pg_temp.conta_esiti_come('aaaaaaaa-aaaa-4aaa-8aaa-000000000601', 'UTENTE'),
  2,
  'RLS esito_pratica: l''utente proprietario legge gli esiti delle proprie pratiche'
);

SELECT is(
  pg_temp.conta_esiti_come('aaaaaaaa-aaaa-4aaa-8aaa-000000000602', 'UTENTE'),
  0,
  'RLS esito_pratica: un altro utente non vede esiti di pratiche altrui'
);

SELECT is(
  pg_temp.conta_esiti_come('bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'CDF'),
  0,
  'RLS esito_pratica: il CDF non legge direttamente (deve passare dalla RPC auditata)'
);

RESET ROLE;

SELECT * FROM finish();

ROLLBACK;
