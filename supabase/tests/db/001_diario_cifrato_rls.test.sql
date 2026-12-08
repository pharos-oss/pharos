-- ============================================================================
-- Suite pgTAP — Isolamento RLS, vincoli crittografici e immutabilità Diario
-- Riferimenti: RF_GU_02, UC_03, STD_02, RNF_A_01, ADR-002 (§4.4, §7)
-- ============================================================================

BEGIN;

SELECT plan(18);

-- 1. Presenza tabelle e bucket privato
SELECT has_table('public', 'diario', 'Tabella public.diario presente');
SELECT has_table('public', 'evento_diario', 'Tabella public.evento_diario presente');
SELECT has_table('public', 'allegato_diario', 'Tabella public.allegato_diario presente');
SELECT has_table('public', 'bozza_segnalazione', 'Tabella public.bozza_segnalazione presente');
SELECT ok(
  EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id = 'allegati-diario' AND public = false AND file_size_limit = 52428816
  ),
  'Bucket privato allegati-diario configurato per file da 50 MiB più il tag AES-GCM'
);

-- 2. Preparazione utenti di test (2 UTENTE + 1 CDF)
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
VALUES
  (
    '00000000-0000-4000-8000-000000000000',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001', 'authenticated', 'authenticated',
    'utente1.pgtap@studenti.unisa.it', 'hash',
    now(), '{"ruolo":"UTENTE"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-4000-8000-000000000000',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000002', 'authenticated', 'authenticated',
    'utente2.pgtap@studenti.unisa.it', 'hash',
    now(), '{"ruolo":"UTENTE"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-4000-8000-000000000000',
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000001', 'authenticated', 'authenticated',
    'cdf.pgtap@unisa.it', 'hash',
    now(), '{"ruolo":"CDF"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  )
ON CONFLICT (id) DO NOTHING;

-- 3. Contesto UTENTE 1: inserimento diario, evento, allegato e bozza cifrati
SET LOCAL role = authenticated;
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-000000000001","role":"authenticated","app_metadata":{"ruolo":"UTENTE"}}',
  true
);

SELECT lives_ok(
  $$
  INSERT INTO public.diario (id, owner_id, cifrato, key_bundle)
  VALUES (
    '11111111-1111-4111-8111-000000000001',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
    true,
    '{"versione":1,"versione_algoritmo":"AES-256-GCM-v1","copiaUtente":{},"copiaRecovery":{}}'::jsonb
  );
  $$,
  'UTENTE 1 può inizializzare il proprio diario cifrato'
);

SELECT lives_ok(
  $$
  INSERT INTO public.evento_diario (id, diario_id, owner_id, payload_cifrato, iv, versione_algoritmo, stato)
  VALUES (
    '22222222-2222-4222-8222-000000000001',
    '11111111-1111-4111-8111-000000000001',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
    'Y2lwaGVydGV4dA==',
    'MTIzNDU2Nzg5MDEy',
    'AES-256-GCM-v1',
    'REGISTRATO'
  );
  $$,
  'UTENTE 1 può salvare un evento cifrato nel proprio diario'
);

SELECT lives_ok(
  $$
  INSERT INTO public.allegato_diario (
    id, owner_id, entita_id, tipo_entita, storage_path,
    metadati_cifrati, iv_metadati, iv_contenuto, dimensione_bytes
  )
  VALUES (
    '33333333-3333-4333-8333-000000000001',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
    '22222222-2222-4222-8222-000000000001',
    'evento',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001/33333333-3333-4333-8333-000000000001.enc',
    'bWV0YWRhdGlfY2lmcmF0aQ==',
    'MTIzNDU2Nzg5MDEy',
    'MjM0NTY3ODkwMTIz',
    2048
  );
  $$,
  'UTENTE 1 può salvare un allegato cifrato con path UUID opaco'
);

SELECT lives_ok(
  $$
  INSERT INTO public.bozza_segnalazione (id, owner_id, payload_cifrato, iv)
  VALUES (
    '44444444-4444-4444-8444-000000000001',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
    'Ym96emFfY2lmcmF0YQ==',
    'MTIzNDU2Nzg5MDEy'
  );
  $$,
  'UTENTE 1 può salvare una bozza cifrata'
);

-- 4. Vincoli CHECK di integrità crittografica e privacy
SELECT throws_ok(
  $$
  INSERT INTO public.evento_diario (diario_id, owner_id, payload_cifrato, iv)
  VALUES (
    '11111111-1111-4111-8111-000000000001',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
    'Y2lwaGVydGV4dA==',
    'corto'
  );
  $$,
  '23514',
  NULL,
  'Rifiuta evento_diario con IV di lunghezza diversa da 96 bit Base64'
);

SELECT throws_ok(
  $$
  INSERT INTO public.allegato_diario (
    owner_id, entita_id, tipo_entita, storage_path,
    metadati_cifrati, iv_metadati, iv_contenuto, dimensione_bytes
  )
  VALUES (
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
    '22222222-2222-4222-8222-000000000001',
    'evento',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001/prova_in_chiaro.pdf',
    'bWV0YQ==',
    'MTIzNDU2Nzg5MDEy',
    'MjM0NTY3ODkwMTIz',
    1024
  );
  $$,
  '23514',
  NULL,
  'Rifiuta allegato con nome file in chiaro nello storage_path'
);

SELECT throws_ok(
  $$
  INSERT INTO public.allegato_diario (
    owner_id, entita_id, tipo_entita, storage_path,
    metadati_cifrati, iv_metadati, iv_contenuto, dimensione_bytes
  )
  VALUES (
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
    '22222222-2222-4222-8222-000000000001',
    'evento',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001/33333333-3333-4333-8333-000000000099.enc',
    'bWV0YQ==',
    'MTIzNDU2Nzg5MDEy',
    'MjM0NTY3ODkwMTIz',
    52428801
  );
  $$,
  '23514',
  NULL,
  'Rifiuta allegato oltre il limite massimo di 50 MiB'
);

-- 5. Trigger sola lettura su evento_diario INVIATO (STD_02)
UPDATE public.evento_diario
SET stato = 'INVIATO'
WHERE id = '22222222-2222-4222-8222-000000000001';

SELECT throws_ok(
  $$
  UPDATE public.evento_diario
  SET payload_cifrato = 'bW9kaWZpY2F0bw=='
  WHERE id = '22222222-2222-4222-8222-000000000001';
  $$,
  NULL,
  'Operazione negata: un evento_diario in stato INVIATO è in sola lettura (STD_02).',
  'Impedisce UPDATE su un evento_diario in stato INVIATO'
);

-- 6. Isolamento RLS: UTENTE 2 non vede nulla di UTENTE 1
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-000000000002","role":"authenticated","app_metadata":{"ruolo":"UTENTE"}}',
  true
);

SELECT is(
  (SELECT count(*)::int FROM public.evento_diario WHERE id = '22222222-2222-4222-8222-000000000001'),
  0,
  'UTENTE 2 non può leggere gli eventi del diario di UTENTE 1'
);

-- 7. Isolamento RLS: CDF ha 0 visibilità su diario, eventi, allegati e bozze
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-000000000001","role":"authenticated","app_metadata":{"ruolo":"CDF"}}',
  true
);

SELECT is(
  (SELECT count(*)::int FROM public.diario),
  0,
  'CDF non può leggere alcun diario'
);

SELECT is(
  (SELECT count(*)::int FROM public.evento_diario),
  0,
  'CDF non può leggere alcun evento_diario'
);

SELECT is(
  (SELECT count(*)::int FROM public.allegato_diario),
  0,
  'CDF non può leggere alcun allegato_diario'
);

SELECT is(
  (SELECT count(*)::int FROM public.bozza_segnalazione),
  0,
  'CDF non può leggere alcuna bozza_segnalazione'
);

SELECT * FROM finish();
ROLLBACK;
