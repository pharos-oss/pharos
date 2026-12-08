-- ============================================================================
-- Suite pgTAP — RF_GCDF_06 Chiusura formale della pratica (CDF)
-- Riferimenti: RF_GCDF_06, UC_CDF_02, SC_CDF_03, STD_01, CD_02_02,
--              RNF_A_01, RNF_A_02, RNF_L_02, ADR-002
-- ============================================================================

BEGIN;

SELECT plan(25);

-- 1. Hardening SECURITY DEFINER: search_path fissato e revoca EXECUTE a anon/authenticated
SELECT is(
  (SELECT proconfig FROM pg_proc WHERE proname = 'rpc_cdf_chiudi_pratica'),
  ARRAY['search_path=pg_catalog, public'],
  'rpc_cdf_chiudi_pratica fissa search_path in modo sicuro'
);

SELECT ok(
  NOT has_function_privilege(
    'authenticated',
    'public.rpc_cdf_chiudi_pratica(uuid, uuid, text, text, text, text)',
    'EXECUTE'
  ),
  'Il ruolo authenticated non può invocare direttamente rpc_cdf_chiudi_pratica'
);

SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.rpc_cdf_chiudi_pratica(uuid, uuid, text, text, text, text)',
    'EXECUTE'
  ),
  'Il ruolo anon non può invocare direttamente rpc_cdf_chiudi_pratica'
);

-- 2. Preparazione dati sintetici: 2 UTENTI, 2 CDF attivi, 5 pratiche in stati diversi
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
VALUES
  (
    '00000000-0000-4000-8000-000000000000',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000601', 'authenticated', 'authenticated',
    'utente1.chiudi@studenti.unisa.it', 'hash',
    now(), '{"ruolo":"UTENTE"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-4000-8000-000000000000',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000602', 'authenticated', 'authenticated',
    'utente2.chiudi@studenti.unisa.it', 'hash',
    now(), '{"ruolo":"UTENTE"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-4000-8000-000000000000',
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'authenticated', 'authenticated',
    'cdf1.chiudi@unisa.it', 'hash',
    now(), '{"ruolo":"CDF"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-4000-8000-000000000000',
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000602', 'authenticated', 'authenticated',
    'cdf2.chiudi@unisa.it', 'hash',
    now(), '{"ruolo":"CDF"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  )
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
VALUES
  (
    'cccccccc-cccc-4ccc-8ccc-000000000601', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000601',
    'MOLESTIE_MORALI_MOBBING', 'Y2lwaGVydGV4dF9jaDFfMQ==', 'MTIzNDU2Nzg5MDEy',
    'E2EE-AES256GCM-RSAOAEP-SHA256-v1', 'ZGVrX2NkZl82MDE=', 'ZGVrX3V0ZV82MDE=',
    'QUFBQUFBQUFBQUFB', 'cdf-key-2026-v1', 'INVIATA'
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-000000000602', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000601',
    'DISCRIMINAZIONE', 'Y2lwaGVydGV4dF9jaDFfMg==', 'MjM0NTY3ODkwMTIz',
    'E2EE-AES256GCM-RSAOAEP-SHA256-v1', 'ZGVrX2NkZl82MDI=', 'ZGVrX3V0ZV82MDI=',
    'QkJCQkJCQkJCQkJC', 'cdf-key-2026-v1', 'INVIATA'
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-000000000603', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000601',
    'STALKING', 'Y2lwaGVydGV4dF9jaDFfMw==', 'MzQ1Njc4OTAxMjM0',
    'E2EE-AES256GCM-RSAOAEP-SHA256-v1', 'ZGVrX2NkZl82MDM=', NULL, NULL, 'cdf-key-2026-v1', 'INVIATA'
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-000000000604', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000601',
    'ABUSO_DI_POTERE', 'Y2lwaGVydGV4dF9jaDFfNA==', 'NDU2Nzg5MDEyMzQ1',
    'E2EE-AES256GCM-RSAOAEP-SHA256-v1', 'ZGVrX2NkZl82MDQ=', NULL, NULL, 'cdf-key-2026-v1', 'INVIATA'
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-000000000605', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000601',
    'ALTRO', 'Y2lwaGVydGV4dF9jaDFfNQ==', 'NTY3ODkwMTIzNDU2',
    'E2EE-AES256GCM-RSAOAEP-SHA256-v1', 'ZGVrX2NkZl82MDU=', NULL, NULL, 'cdf-key-2026-v1', 'INVIATA'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pratica (
  id, codice_pratica, segnalazione_id, owner_id, cdf_id, tipologia, stato_corrente, sola_lettura
)
VALUES
  -- 601: PRESA_IN_CARICO assegnata a CDF 1 (chiudibile senza nota)
  (
    'dddddddd-dddd-4ddd-8ddd-000000000601', 'PH-2026-CHI001',
    'cccccccc-cccc-4ccc-8ccc-000000000601', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000601',
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'MOLESTIE_MORALI_MOBBING', 'PRESA_IN_CARICO', false
  ),
  -- 602: IN_LAVORAZIONE assegnata a CDF 1 (chiudibile con NON_PROCEDIBILE + nota cifrata)
  (
    'dddddddd-dddd-4ddd-8ddd-000000000602', 'PH-2026-CHI002',
    'cccccccc-cccc-4ccc-8ccc-000000000602', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000601',
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'DISCRIMINAZIONE', 'IN_LAVORAZIONE', false
  ),
  -- 603: INVIATA non presa in carico
  (
    'dddddddd-dddd-4ddd-8ddd-000000000603', 'PH-2026-CHI003',
    'cccccccc-cccc-4ccc-8ccc-000000000603', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000601',
    NULL, 'STALKING', 'INVIATA', false
  ),
  -- 604: ARCHIVIATA (sola lettura)
  (
    'dddddddd-dddd-4ddd-8ddd-000000000604', 'PH-2026-CHI004',
    'cccccccc-cccc-4ccc-8ccc-000000000604', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000601',
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601', 'ABUSO_DI_POTERE', 'ARCHIVIATA', true
  ),
  -- 605: IN_ATTESA_INTEGRAZIONI assegnata a CDF 2
  (
    'dddddddd-dddd-4ddd-8ddd-000000000605', 'PH-2026-CHI005',
    'cccccccc-cccc-4ccc-8ccc-000000000605', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000601',
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000602', 'ALTRO', 'IN_ATTESA_INTEGRAZIONI', false
  )
ON CONFLICT (id) DO NOTHING;

-- 3. Controlli autorizzazione e validazione parametri
SELECT throws_ok(
  $$
  SELECT public.rpc_cdf_chiudi_pratica(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000601'::uuid,
    'dddddddd-dddd-4ddd-8ddd-000000000601'::uuid,
    'RISOLTA_PROCEDURA_INFORMALE'
  );
  $$,
  '42501', NULL,
  'Un account non-CDF viene rifiutato con SQLSTATE 42501'
);

SELECT throws_ok(
  $$
  SELECT public.rpc_cdf_chiudi_pratica(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid,
    'dddddddd-dddd-4ddd-8ddd-999999999999'::uuid,
    'RISOLTA_PROCEDURA_INFORMALE'
  );
  $$,
  'P0002', NULL,
  'Una pratica inesistente viene rifiutata con SQLSTATE P0002'
);

SELECT throws_ok(
  $$
  SELECT public.rpc_cdf_chiudi_pratica(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid,
    'dddddddd-dddd-4ddd-8ddd-000000000601'::uuid,
    'ESITO_INESISTENTE'
  );
  $$,
  '22023', NULL,
  'Un esito non valido viene rifiutato con SQLSTATE 22023'
);

SELECT throws_ok(
  $$
  SELECT public.rpc_cdf_chiudi_pratica(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid,
    'dddddddd-dddd-4ddd-8ddd-000000000602'::uuid,
    'NON_PROCEDIBILE',
    NULL,
    NULL
  );
  $$,
  '22023', NULL,
  'Esito NON_PROCEDIBILE senza nota conclusiva cifrata viene rifiutato (22023)'
);

SELECT throws_ok(
  $$
  SELECT public.rpc_cdf_chiudi_pratica(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid,
    'dddddddd-dddd-4ddd-8ddd-000000000601'::uuid,
    'RISOLTA_PROCEDURA_INFORMALE',
    'bm90YV9jaWZyYXRh',
    'IV_CORTO'
  );
  $$,
  '22023', NULL,
  'IV non a 96 bit (16 char Base64) viene rifiutato (22023)'
);

-- 4. Edge case di stato e titolarità (CONFLITTO + Audit Log NEGATO)
SELECT ok(
  (
    SELECT (res ->> 'esito') = 'CONFLITTO'
       AND (res ->> 'codice_conflitto') = 'PRATICA_NON_PRESA_IN_CARICO'
       AND (res ->> 'audit_id') IS NOT NULL
    FROM (
      SELECT public.rpc_cdf_chiudi_pratica(
        'bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid,
        'dddddddd-dddd-4ddd-8ddd-000000000603'::uuid,
        'RISOLTA_PROCEDURA_INFORMALE'
      ) AS res
    ) t
  ),
  'Chiusura su pratica INVIATA restituisce CONFLITTO PRATICA_NON_PRESA_IN_CARICO con audit NEGATO'
);

SELECT ok(
  (
    SELECT (res ->> 'esito') = 'CONFLITTO'
       AND (res ->> 'codice_conflitto') = 'PRATICA_SOLA_LETTURA'
       AND (res ->> 'audit_id') IS NOT NULL
    FROM (
      SELECT public.rpc_cdf_chiudi_pratica(
        'bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid,
        'dddddddd-dddd-4ddd-8ddd-000000000604'::uuid,
        'AVVIATA_PROCEDURA_FORMALE'
      ) AS res
    ) t
  ),
  'Chiusura su pratica ARCHIVIATA restituisce CONFLITTO PRATICA_SOLA_LETTURA con audit NEGATO'
);

SELECT ok(
  (
    SELECT (res ->> 'esito') = 'CONFLITTO'
       AND (res ->> 'codice_conflitto') = 'PRATICA_ASSEGNATA_ALTRO_CDF'
       AND (res ->> 'audit_id') IS NOT NULL
    FROM (
      SELECT public.rpc_cdf_chiudi_pratica(
        'bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid,
        'dddddddd-dddd-4ddd-8ddd-000000000605'::uuid,
        'RISOLTA_PROCEDURA_INFORMALE'
      ) AS res
    ) t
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
  (
    SELECT (res ->> 'esito') = 'CONFLITTO'
       AND (res ->> 'codice_conflitto') = 'PRATICA_SOLA_LETTURA'
    FROM (
      SELECT public.rpc_cdf_chiudi_pratica(
        'bbbbbbbb-bbbb-4bbb-8bbb-000000000601'::uuid,
        'dddddddd-dddd-4ddd-8ddd-000000000601'::uuid,
        'AVVIATA_PROCEDURA_FORMALE'
      ) AS res
    ) t
  ),
  'Tentativo di seconda chiusura su pratica già CHIUSA restituisce CONFLITTO PRATICA_SOLA_LETTURA'
);

SELECT throws_ok(
  $$
  UPDATE public.pratica
  SET stato_corrente = 'IN_LAVORAZIONE'
  WHERE id = 'dddddddd-dddd-4ddd-8ddd-000000000601';
  $$,
  'P0001', NULL,
  'Trigger sola lettura rifiuta UPDATE diretto su pratica CHIUSA (RNF_A_02)'
);

SELECT throws_ok(
  $$
  UPDATE public.esito_pratica
  SET esito = 'AVVIATA_PROCEDURA_FORMALE'
  WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000601';
  $$,
  'P0001', NULL,
  'Trigger append-only rifiuta UPDATE su esito_pratica (RNF_A_02)'
);

SELECT throws_ok(
  $$
  DELETE FROM public.esito_pratica
  WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000601';
  $$,
  'P0001', NULL,
  'Trigger append-only rifiuta DELETE su esito_pratica (RNF_A_02)'
);

SELECT throws_ok(
  $$
  INSERT INTO public.nota_cdf (pratica_id, payload_cifrato, iv, visibile_utente)
  VALUES ('dddddddd-dddd-4ddd-8ddd-000000000601', 'bm90YQ==', 'MTIzNDU2Nzg5MDEy', true);
  $$,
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

SELECT set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-000000000601","role":"authenticated","app_metadata":{"ruolo":"UTENTE"}}', true);
SELECT is(
  (SELECT count(*)::int FROM public.esito_pratica
   WHERE pratica_id IN ('dddddddd-dddd-4ddd-8ddd-000000000601', 'dddddddd-dddd-4ddd-8ddd-000000000602')),
  2,
  'RLS esito_pratica: l''utente proprietario legge gli esiti delle proprie pratiche'
);

SELECT set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-000000000602","role":"authenticated","app_metadata":{"ruolo":"UTENTE"}}', true);
SELECT is(
  (SELECT count(*)::int FROM public.esito_pratica
   WHERE pratica_id IN ('dddddddd-dddd-4ddd-8ddd-000000000601', 'dddddddd-dddd-4ddd-8ddd-000000000602')),
  0,
  'RLS esito_pratica: un altro utente non vede esiti di pratiche altrui'
);

SELECT set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-000000000601","role":"authenticated","app_metadata":{"ruolo":"CDF"}}', true);
SELECT is(
  (SELECT count(*)::int FROM public.esito_pratica
   WHERE pratica_id IN ('dddddddd-dddd-4ddd-8ddd-000000000601', 'dddddddd-dddd-4ddd-8ddd-000000000602')),
  0,
  'RLS esito_pratica: il CDF non legge direttamente (deve passare dalla RPC auditata)'
);

RESET ROLE;

SELECT * FROM finish();

ROLLBACK;
