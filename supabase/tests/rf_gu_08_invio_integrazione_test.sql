-- RF_GU_08 / UC_01: invio E2EE atomico, autorizzato e con storicizzazione/notifica CDF.
BEGIN;

SELECT plan(12);

SELECT is(
  (SELECT proconfig FROM pg_proc WHERE proname = 'rpc_utente_invia_integrazione'),
  ARRAY['search_path=pg_catalog, public'],
  'La RPC fissa search_path'
);
SELECT ok(
  NOT has_function_privilege(
    'authenticated',
    'public.rpc_utente_invia_integrazione(uuid,uuid,text,text,text,text,text,uuid[],jsonb)',
    'EXECUTE'
  ),
  'authenticated non può invocare direttamente la RPC'
);
SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.rpc_utente_invia_integrazione(uuid,uuid,text,text,text,text,text,uuid[],jsonb)',
    'EXECUTE'
  ),
  'anon non può invocare direttamente la RPC'
);

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
VALUES
  ('00000000-0000-4000-8000-000000000000',
   'aaaaaaaa-aaaa-4aaa-8aaa-000000000501', 'authenticated', 'authenticated',
   'integrazione.utente@studenti.unisa.it', 'hash', now(),
   '{"ruolo":"UTENTE"}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-4000-8000-000000000000',
   'bbbbbbbb-bbbb-4bbb-8bbb-000000000501', 'authenticated', 'authenticated',
   'integrazione.cdf@unisa.it', 'hash', now(),
   '{"ruolo":"CDF"}', '{}', now(), now(), '', '', '', '')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.cdf (account_id, attivo)
VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-000000000501', true)
ON CONFLICT (account_id) DO NOTHING;

INSERT INTO public.segnalazione (
  id, owner_id, tipologia, payload_cifrato, iv, versione_algoritmo,
  dek_cifrata_cdf, key_version_id
)
VALUES
  ('cccccccc-cccc-4ccc-8ccc-000000000501',
   'aaaaaaaa-aaaa-4aaa-8aaa-000000000501', 'ALTRO',
   'Y2lwaGVydGV4dA==', 'MTIzNDU2Nzg5MDEy', 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
   'ZGVr', 'cdf-key-v1'),
  ('cccccccc-cccc-4ccc-8ccc-000000000502',
   'aaaaaaaa-aaaa-4aaa-8aaa-000000000501', 'ALTRO',
   'Y2lwaGVydGV4dA==', 'MTIzNDU2Nzg5MDEy', 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
   'ZGVr', 'cdf-key-v1')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pratica (
  id, codice_pratica, segnalazione_id, owner_id, cdf_id, tipologia, stato_corrente
)
VALUES
  ('dddddddd-dddd-4ddd-8ddd-000000000501', 'PH-2026-INT501',
   'cccccccc-cccc-4ccc-8ccc-000000000501',
   'aaaaaaaa-aaaa-4aaa-8aaa-000000000501',
   'bbbbbbbb-bbbb-4bbb-8bbb-000000000501', 'ALTRO', 'IN_ATTESA_INTEGRAZIONI'),
  ('dddddddd-dddd-4ddd-8ddd-000000000502', 'PH-2026-INT502',
   'cccccccc-cccc-4ccc-8ccc-000000000502',
   'aaaaaaaa-aaaa-4aaa-8aaa-000000000501',
   'bbbbbbbb-bbbb-4bbb-8bbb-000000000501', 'ALTRO', 'IN_ATTESA_INTEGRAZIONI')
ON CONFLICT (id) DO NOTHING;

SELECT throws_ok(
  $$
  SELECT public.rpc_utente_invia_integrazione(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000501',
    'dddddddd-dddd-4ddd-8ddd-000000000501',
    'Y2lwaGVydGV4dA==', 'MTIzNDU2Nzg5MDEy',
    'E2EE-AES256GCM-RSAOAEP-SHA256-v1', 'ZGVr', 'cdf-key-v1',
    '{}'::uuid[], '[]'::jsonb
  );
  $$,
  'P0002',
  NULL,
  'Un account diverso dal proprietario non può integrare la pratica'
);

SELECT is(
  public.rpc_utente_invia_integrazione(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000501',
    'dddddddd-dddd-4ddd-8ddd-000000000501',
    'Y2lwaGVydGV4dA==', 'MTIzNDU2Nzg5MDEy',
    'E2EE-AES256GCM-RSAOAEP-SHA256-v1', 'ZGVr', 'cdf-key-v1',
    ARRAY['eeeeeeee-eeee-4eee-8eee-000000000501'::uuid], '[]'::jsonb
  ) ->> 'stato_corrente',
  'IN_LAVORAZIONE',
  'La RPC porta la pratica in IN_LAVORAZIONE'
);

SELECT is(
  (SELECT count(*)::int FROM public.integrazione_pratica
   WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000501'
     AND payload_cifrato = 'Y2lwaGVydGV4dA=='),
  1,
  'Il payload E2EE viene salvato nella tabella delle integrazioni'
);

SELECT is(
  (SELECT count(*)::int FROM public.storico_transizione
   WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000501'
     AND stato_precedente = 'IN_ATTESA_INTEGRAZIONI'
     AND stato_nuovo = 'IN_LAVORAZIONE'),
  1,
  'La transizione viene storicizzata nella stessa RPC'
);

SELECT throws_ok(
  $$
  SELECT public.rpc_utente_invia_integrazione(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000501',
    'dddddddd-dddd-4ddd-8ddd-000000000501',
    'Y2lwaGVydGV4dA==', 'MTIzNDU2Nzg5MDEy',
    'E2EE-AES256GCM-RSAOAEP-SHA256-v1', 'ZGVr', 'cdf-key-v1',
    '{}'::uuid[], '[]'::jsonb
  );
  $$,
  'PT409',
  NULL,
  'Una seconda risposta viene rifiutata dopo il cambio di stato'
);

SELECT throws_ok(
  $$
  SELECT public.rpc_utente_invia_integrazione(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000501',
    'dddddddd-dddd-4ddd-8ddd-000000000502',
    'Y2lwaGVydGV4dA==', 'MTIzNDU2Nzg5MDEy',
    'E2EE-AES256GCM-RSAOAEP-SHA256-v1', 'ZGVr', 'cdf-key-v1',
    '{}'::uuid[],
    '[{"id":"ffffffff-ffff-4fff-8fff-ffffffffffff","bucket":"allegati-segnalazioni","storagePath":"aaaaaaaa-aaaa-4aaa-8aaa-000000000501/ffffffff-ffff-4fff-8fff-ffffffffffff.enc","iv":"MTIzNDU2Nzg5MDEy","versioneAlgoritmo":"E2EE-AES256GCM-RSAOAEP-SHA256-v1","dekCifrataCdf":"ZGVr","dekCifrataUtente":null,"ivDekUtente":null,"keyVersionId":"cdf-key-v1","dimensioneBytes":10,"nomeFile":"sensibile.pdf"}]'::jsonb
  );
  $$,
  '22023',
  NULL,
  'La RPC rifiuta nomi file non cifrati e annulla l’operazione'
);

SELECT is(
  (SELECT count(*)::int FROM public.integrazione_pratica
   WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000502'),
  0,
  'Una RPC non valida non lascia integrazioni parziali'
);

SELECT is(
  jsonb_array_length(public.rpc_cdf_consulta_integrazioni(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000501',
    'dddddddd-dddd-4ddd-8ddd-000000000501'
  )),
  1,
  'Il CDF assegnato può recuperare il payload cifrato dell’integrazione'
);

SELECT throws_ok(
  $$
  SELECT public.rpc_cdf_consulta_integrazioni(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000501',
    'dddddddd-dddd-4ddd-8ddd-000000000501'
  );
  $$,
  '42501',
  NULL,
  'Un account UTENTE non può consultare tramite RPC i payload CDF'
);

SELECT * FROM finish();
ROLLBACK;
