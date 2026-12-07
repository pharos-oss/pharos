-- RF_GU_06: consultazione stato segnalazione (lato UTENTE) con dati sintetici (rollback finale).
-- Verifica isolamento tra utenti, cronologia, note visibili vs riservate, append-only e privilegi.
BEGIN;
SELECT plan(14);

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
SELECT
  '00000000-0000-0000-0000-000000000000', v.id, 'authenticated', 'authenticated', v.email, '',
  now(), v.meta::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''
FROM (VALUES
  ('a1000000-0000-4000-8000-000000000001'::uuid, 'giulia.gu06@studenti.unisa.it', '{"ruolo":"UTENTE"}'),
  ('a1000000-0000-4000-8000-000000000002'::uuid, 'marco.gu06@studenti.unisa.it', '{"ruolo":"UTENTE"}')
) AS v(id, email, meta);

INSERT INTO public.segnalazione (id, owner_id, tipologia, payload_cifrato, iv, dek_cifrata_cdf, dek_cifrata_utente, iv_dek_utente, key_version_id, numero_allegati)
VALUES
  ('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'STALKING',
   'cGF5bG9hZDE=', 'AAAAAAAAAAAAAAAA', 'ZGVrMQ==', 'dGVrMQ==', 'BBBBBBBBBBBBBBBB', 'k1', 3),
  ('b1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', 'ALTRO',
   'cGF5bG9hZDI=', 'AAAAAAAAAAAAAAAA', 'ZGVrMg==', NULL, NULL, 'k1', 0),
  ('b1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000002', 'ALTRO',
   'cGF5bG9hZDM=', 'AAAAAAAAAAAAAAAA', 'ZGVrMw==', 'dGVrMw==', 'BBBBBBBBBBBBBBBB', 'k1', 0);

INSERT INTO public.pratica (id, codice_pratica, segnalazione_id, owner_id, tipologia, stato_corrente, data_ricezione)
VALUES
  ('e1000000-0000-4000-8000-000000000001', '#GU06-0001', 'b1000000-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000001', 'STALKING', 'IN_LAVORAZIONE', '2026-11-05T11:22:00Z'),
  ('e1000000-0000-4000-8000-000000000002', '#GU06-0002', 'b1000000-0000-4000-8000-000000000002',
   'a1000000-0000-4000-8000-000000000001', 'ALTRO', 'INVIATA', '2026-11-20T08:00:00Z'),
  ('e1000000-0000-4000-8000-000000000003', '#GU06-0003', 'b1000000-0000-4000-8000-000000000003',
   'a1000000-0000-4000-8000-000000000002', 'ALTRO', 'INVIATA', '2026-11-21T08:00:00Z');

INSERT INTO public.storico_transizione (pratica_id, stato_precedente, stato_nuovo, data_transizione)
VALUES
  ('e1000000-0000-4000-8000-000000000001', NULL, 'INVIATA', '2026-11-05T11:22:00Z'),
  ('e1000000-0000-4000-8000-000000000001', 'INVIATA', 'PRESA_IN_CARICO', '2026-11-08T14:30:00Z'),
  ('e1000000-0000-4000-8000-000000000001', 'PRESA_IN_CARICO', 'IN_LAVORAZIONE', '2026-11-12T09:45:00Z');

INSERT INTO public.nota_cdf (id, pratica_id, payload_cifrato, iv, visibile_utente, stato_associato, data_inserimento)
VALUES
  ('f1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001',
   'bm90YTE=', 'CCCCCCCCCCCCCCCC', true, 'PRESA_IN_CARICO', '2026-11-08T14:30:00Z'),
  ('f1000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-000000000001',
   'bm90YTI=', 'CCCCCCCCCCCCCCCC', true, 'IN_LAVORAZIONE', '2026-11-12T09:45:00Z'),
  ('f1000000-0000-4000-8000-000000000003', 'e1000000-0000-4000-8000-000000000001',
   'cmlzZXJ2YXRh', 'CCCCCCCCCCCCCCCC', false, 'IN_LAVORAZIONE', '2026-11-13T09:45:00Z');

-- 1-2. Elenco: solo le pratiche dell'utente, dalla più recente.
SELECT is(
  array(SELECT codice_pratica FROM public.rpc_utente_elenco_pratiche('a1000000-0000-4000-8000-000000000001')),
  ARRAY['#GU06-0002', '#GU06-0001'],
  'elenco: solo pratiche proprie, ordinate per data di invio decrescente'
);

SELECT is(
  (SELECT count(*)::int FROM public.rpc_utente_elenco_pratiche('a1000000-0000-4000-8000-000000000002')),
  1,
  'elenco: un altro utente vede solo la propria pratica'
);

-- 3-4. Dettaglio: cronologia ordinata e numero allegati.
SELECT is(
  jsonb_array_length(public.rpc_utente_dettaglio_pratica(
    'a1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001') -> 'cronologia_stati'),
  3,
  'dettaglio: la cronologia contiene le tre transizioni'
);

SELECT is(
  public.rpc_utente_dettaglio_pratica(
    'a1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001') -> 'cronologia_stati' -> 0 ->> 'stato',
  'INVIATA',
  'dettaglio: la cronologia è in ordine cronologico crescente'
);

-- 5-6. Note: solo quelle visibili.
SELECT is(
  jsonb_array_length(public.rpc_utente_dettaglio_pratica(
    'a1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001') -> 'note_visibili'),
  2,
  'dettaglio: la nota riservata del CDF non viene restituita all''utente'
);

SELECT is(
  public.rpc_utente_dettaglio_pratica(
    'a1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001') -> 'note_visibili' -> 0 ->> 'stato_associato',
  'PRESA_IN_CARICO',
  'dettaglio: la nota è associata allo stato in cui è stata inserita'
);

-- 7. Dettaglio: il payload cifrato della segnalazione e la DEK del CDF non vengono esposti.
SELECT ok(
  NOT (public.rpc_utente_dettaglio_pratica(
    'a1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001') ?| ARRAY['dek_cifrata_cdf', 'payload_cifrato']),
  'dettaglio: nessuna chiave di cifratura del CDF né payload della segnalazione nella risposta'
);

-- 8. Isolamento: la pratica di un altro utente è indistinguibile da una inesistente.
SELECT throws_ok(
  $$SELECT public.rpc_utente_dettaglio_pratica(
      'a1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000003')$$,
  'P0002', NULL,
  'dettaglio: una pratica altrui produce P0002'
);

-- 9-10. nota_cdf append-only.
SELECT throws_ok(
  $$UPDATE public.nota_cdf SET visibile_utente = false WHERE id = 'f1000000-0000-4000-8000-000000000001'$$,
  'P0001', NULL,
  'nota_cdf: UPDATE negato (append-only)'
);

SELECT throws_ok(
  $$DELETE FROM public.nota_cdf WHERE id = 'f1000000-0000-4000-8000-000000000001'$$,
  'P0001', NULL,
  'nota_cdf: DELETE negato (append-only)'
);

-- 11-12. RLS: l'utente legge solo le proprie note visibili; il CDF non legge direttamente.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"ruolo":"UTENTE"}}', true);
SELECT is(
  (SELECT count(*)::int FROM public.nota_cdf),
  2,
  'RLS: l''utente proprietario vede solo le note visibili della propria pratica'
);

SELECT set_config('request.jwt.claims',
  '{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"ruolo":"UTENTE"}}', true);
SELECT is(
  (SELECT count(*)::int FROM public.nota_cdf),
  0,
  'RLS: un altro utente non vede note di pratiche altrui'
);
RESET ROLE;

-- 13-14. Privilegi: le RPC non sono invocabili dal client.
SELECT ok(
  NOT has_function_privilege('authenticated', 'public.rpc_utente_elenco_pratiche(uuid)', 'EXECUTE'),
  'rpc_utente_elenco_pratiche non è eseguibile dal ruolo authenticated'
);

SELECT ok(
  NOT has_function_privilege('authenticated', 'public.rpc_utente_dettaglio_pratica(uuid, uuid)', 'EXECUTE'),
  'rpc_utente_dettaglio_pratica non è eseguibile dal ruolo authenticated'
);

SELECT * FROM finish();
ROLLBACK;
