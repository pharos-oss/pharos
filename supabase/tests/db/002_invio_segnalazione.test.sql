-- ============================================================================
-- Suite pgTAP — Invio Segnalazione E2EE, Pratica, Metadati Anonimi, RLS e RNF_A_02
-- Riferimenti: RF_GU_05, UC_03, STD_01, ADR-002 (§4.4, §4.5, §7)
-- ============================================================================

BEGIN;

SELECT plan(14);

-- 1. Presenza tabelle
SELECT has_table('public', 'segnalazione', 'Tabella public.segnalazione presente');
SELECT has_table('public', 'pratica', 'Tabella public.pratica presente');
SELECT has_table('public', 'storico_transizione', 'Tabella public.storico_transizione presente');
SELECT has_table('public', 'metadato_statistico', 'Tabella public.metadato_statistico presente');
SELECT has_table('public', 'notifica', 'Tabella public.notifica presente');

-- 2. MetadatoStatistico priva di FK verso utenti/segnalazioni/pratiche (ADR-002 §4.4)
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name = 'metadato_statistico'
      AND constraint_type = 'FOREIGN KEY'
  ),
  'public.metadato_statistico non ha alcuna foreign key verso identità o pratiche'
);

-- 3. Preparazione account di test
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
VALUES
  (
    '00000000-0000-4000-8000-000000000000',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000011', 'authenticated', 'authenticated',
    'utente1.segn@studenti.unisa.it', 'hash',
    now(), '{"ruolo":"UTENTE"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-4000-8000-000000000000',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000012', 'authenticated', 'authenticated',
    'utente2.segn@studenti.unisa.it', 'hash',
    now(), '{"ruolo":"UTENTE"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-4000-8000-000000000000',
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000011', 'authenticated', 'authenticated',
    'cdf.segn@unisa.it', 'hash',
    now(), '{"ruolo":"CDF"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  )
ON CONFLICT (id) DO NOTHING;

-- 4. Hardening SECURITY DEFINER: authenticated NON può invocare direttamente rpc_invia_segnalazione
SELECT ok(
  NOT has_function_privilege(
    'authenticated',
    'public.rpc_invia_segnalazione(uuid,text,text,smallint,smallint,text,text,text,text,text,text,text,uuid[],integer,uuid)',
    'EXECUTE'
  ),
  'Il ruolo authenticated non ha EXECUTE su rpc_invia_segnalazione'
);

-- 5. Esecuzione atomica della RPC (come service_role / postgres)
SELECT ok(
  (
    SELECT codice_pratica LIKE 'PH-%' AND stato = 'INVIATA'
    FROM public.rpc_invia_segnalazione(
      'aaaaaaaa-aaaa-4aaa-8aaa-000000000011'::uuid,
      'VIOLENZA_DI_GENERE',
      'STUDENTE',
      2026::smallint,
      12::smallint,
      'Y2lwaGVydGV4dF9lMmVl',
      'MTIzNDU2Nzg5MDEy',
      'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
      'ZGVrX3dyYXBwZWRfY2Rm',
      'ZGVrX3dyYXBwZWRfdXRlbnRl',
      'MjM0NTY3ODkwMTIz',
      'cdf-key-2026-v1',
      ARRAY[]::uuid[],
      1,
      NULL
    )
  ),
  'rpc_invia_segnalazione crea atomicamente segnalazione, pratica con codice PH-*, storico, metadato e notifica'
);

-- 6. Trigger append-only su storico_transizione
SELECT throws_ok(
  $$
  UPDATE public.storico_transizione SET stato_nuovo = 'CHIUSA';
  $$,
  NULL,
  'Operazione negata: storico_transizione è append-only (ADR-002).',
  'Impedisce UPDATE su storico_transizione (append-only)'
);

-- 7. Trigger immutabilità su pratica CHIUSA (RNF_A_02)
UPDATE public.pratica
SET stato_corrente = 'CHIUSA'
WHERE owner_id = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000011';

SELECT throws_ok(
  $$
  UPDATE public.pratica
  SET stato_corrente = 'IN_LAVORAZIONE'
  WHERE owner_id = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000011';
  $$,
  NULL,
  'Operazione negata: una pratica CHIUSA o ARCHIVIATA è in sola lettura (RNF_A_02).',
  'Impedisce UPDATE su una pratica in stato CHIUSA (RNF_A_02)'
);

-- 8. RLS: UTENTE 2 non può vedere la segnalazione o la pratica di UTENTE 1
SET LOCAL role = authenticated;
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-000000000012","role":"authenticated","app_metadata":{"ruolo":"UTENTE"}}',
  true
);

SELECT is(
  (SELECT count(*)::int FROM public.segnalazione WHERE owner_id = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000011'),
  0,
  'UTENTE 2 non vede le segnalazioni di UTENTE 1'
);

SELECT is(
  (SELECT count(*)::int FROM public.pratica WHERE owner_id = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000011'),
  0,
  'UTENTE 2 non vede le pratiche di UTENTE 1'
);

-- 9. RLS: client UTENTE non può inserire direttamente in public.metadato_statistico
SELECT throws_ok(
  $$
  INSERT INTO public.metadato_statistico (tipologia, componente_accademica, anno, mese)
  VALUES ('STALKING', 'STUDENTE', 2026, 12);
  $$,
  '42501',
  NULL,
  'Client UTENTE bloccato su INSERT diretto in metadato_statistico'
);

-- 10. RLS: CDF vede la segnalazione INVIATA e la notifica cieca
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-000000000011","role":"authenticated","app_metadata":{"ruolo":"CDF"}}',
  true
);

SELECT ok(
  (SELECT count(*)::int FROM public.notifica WHERE destinatario_ruolo = 'CDF') >= 1,
  'CDF riceve la notifica cieca per la nuova segnalazione'
);

SELECT * FROM finish();
ROLLBACK;
