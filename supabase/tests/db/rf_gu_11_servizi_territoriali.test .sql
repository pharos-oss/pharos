-- RF_GU_11: tabella servizio_territoriale (RLS, vincoli e dati nazionali di emergenza).
BEGIN;
SELECT plan(14);

SELECT has_table('public', 'servizio_territoriale', 'la tabella servizio_territoriale esiste');

SELECT ok(
  (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class
    WHERE oid = 'public.servizio_territoriale'::regclass),
  'RLS attiva e forzata su servizio_territoriale'
);

SELECT ok(
  EXISTS (SELECT 1 FROM public.servizio_territoriale WHERE telefono = '1522' AND ambito = 'NAZIONALE'),
  'il numero nazionale 1522 è presente'
);

SELECT ok(
  EXISTS (SELECT 1 FROM public.servizio_territoriale WHERE telefono = '112' AND ambito = 'NAZIONALE'),
  'il numero unico di emergenza 112 è presente'
);

SELECT throws_ok(
  $$INSERT INTO public.servizio_territoriale (nome, categoria) VALUES ('Senza contatti', 'FORZE_ORDINE')$$,
  '23514', NULL,
  'un servizio senza telefono, e-mail né sito è rifiutato'
);

SELECT throws_ok(
  $$INSERT INTO public.servizio_territoriale (nome, categoria, telefono) VALUES ('Categoria errata', 'INVENTATA', '1')$$,
  '23514', NULL,
  'una categoria non prevista è rifiutata'
);

SELECT throws_ok(
  $$INSERT INTO public.servizio_territoriale (nome, categoria, url) VALUES ('Sito pericoloso', 'FORZE_ORDINE', 'javascript:alert(1)')$$,
  '23514', NULL,
  'un sito web che non è un indirizzo http(s) è rifiutato'
);

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
VALUES (
  '00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'utente.gu11@studenti.unisa.it', '', now(),
  '{"ruolo":"UTENTE"}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''
);

INSERT INTO public.servizio_territoriale (id, nome, categoria, ambito, telefono, attivo)
VALUES
  ('b2000000-0000-4000-8000-000000000001', 'Centro attivo', 'CENTRO_ANTIVIOLENZA', 'Salerno', '089000000', true),
  ('b2000000-0000-4000-8000-000000000002', 'Centro sospeso', 'CENTRO_ANTIVIOLENZA', 'Salerno', '089111111', false);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"ruolo":"UTENTE"}}', true);

SELECT is(
  (SELECT count(*)::int FROM public.servizio_territoriale WHERE nome = 'Centro attivo'),
  1,
  'un utente autenticato legge i servizi attivi'
);

SELECT is(
  (SELECT count(*)::int FROM public.servizio_territoriale WHERE nome = 'Centro sospeso'),
  0,
  'un utente autenticato non vede i servizi disattivati'
);

SELECT throws_ok(
  $$INSERT INTO public.servizio_territoriale (nome, categoria, telefono) VALUES ('Abusivo', 'FORZE_ORDINE', '1')$$,
  '42501', NULL,
  'un utente non può inserire servizi'
);

SELECT throws_ok(
  $$UPDATE public.servizio_territoriale SET nome = 'Modificato'$$,
  '42501', NULL,
  'un utente non può modificare servizi'
);

SELECT throws_ok(
  $$DELETE FROM public.servizio_territoriale$$,
  '42501', NULL,
  'un utente non può cancellare servizi'
);

-- Utente non autenticato: legge l'elenco pubblico (solo servizi attivi) ma non scrive.
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);

SELECT is(
  (SELECT count(*)::int FROM public.servizio_territoriale WHERE nome = 'Centro attivo'),
  1,
  'un visitatore non autenticato legge i servizi attivi'
);

SELECT is(
  (SELECT count(*)::int FROM public.servizio_territoriale WHERE nome = 'Centro sospeso'),
  0,
  'un visitatore non autenticato non vede i servizi disattivati'
);

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
