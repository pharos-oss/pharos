-- ============================================================================
-- Suite pgTAP — RF_GCDF_04 Avanzamento iter e note (CDF)
-- Riferimenti: RF_GCDF_04, UC_CDF_01, SC_CDF_02, STD_01, RNF_A_02, RNF_L_02, ADR-002
-- ============================================================================

BEGIN;

SELECT plan(24);

-- 1. Hardening SECURITY DEFINER
SELECT is(
  (SELECT proconfig FROM pg_proc WHERE proname = 'rpc_cdf_aggiorna_pratica'),
  ARRAY['search_path=pg_catalog, public'],
  'rpc_cdf_aggiorna_pratica fissa search_path in modo sicuro'
);
SELECT ok(
  NOT has_function_privilege('authenticated', 'public.rpc_cdf_aggiorna_pratica(uuid, uuid, text, text, text, boolean)', 'EXECUTE'),
  'authenticated non può invocare direttamente rpc_cdf_aggiorna_pratica'
);
SELECT ok(
  NOT has_function_privilege('anon', 'public.rpc_cdf_aggiorna_pratica(uuid, uuid, text, text, text, boolean)', 'EXECUTE'),
  'anon non può invocare direttamente rpc_cdf_aggiorna_pratica'
);

-- 2. Dati sintetici: 1 utente, 2 CDF, 4 pratiche (PRESA_IN_CARICO del CDF1, INVIATA, ARCHIVIATA, e una per l''altro CDF)
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
VALUES
  ('00000000-0000-4000-8000-000000000000', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000401', 'authenticated', 'authenticated',
   'utente.avn@studenti.unisa.it', 'hash', now(), '{"ruolo":"UTENTE"}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''),
  ('00000000-0000-4000-8000-000000000000', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'authenticated', 'authenticated',
   'cdf1.avn@unisa.it', 'hash', now(), '{"ruolo":"CDF"}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''),
  ('00000000-0000-4000-8000-000000000000', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000402', 'authenticated', 'authenticated',
   'cdf2.avn@unisa.it', 'hash', now(), '{"ruolo":"CDF"}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', '')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.cdf (account_id, attivo)
VALUES
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000401', true),
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000402', true)
ON CONFLICT (account_id) DO NOTHING;

INSERT INTO public.segnalazione (
  id, owner_id, tipologia, payload_cifrato, iv, versione_algoritmo, dek_cifrata_cdf, key_version_id, stato
)
SELECT
  ('cccccccc-cccc-4ccc-8ccc-00000000040' || n)::uuid,
  'aaaaaaaa-aaaa-4aaa-8aaa-000000000401',
  'STALKING',
  'Y2lwaGVydGV4dF9hdm4=',
  'MTIzNDU2Nzg5MDEy',
  'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
  'ZGVrX2NkZl9hdm4=',
  'cdf-key-2026-v1',
  'INVIATA'
FROM generate_series(1, 3) AS n
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pratica (id, codice_pratica, segnalazione_id, owner_id, cdf_id, tipologia, stato_corrente, sola_lettura)
VALUES
  ('dddddddd-dddd-4ddd-8ddd-000000000401', 'PH-2026-AVN001', 'cccccccc-cccc-4ccc-8ccc-000000000401',
   'aaaaaaaa-aaaa-4aaa-8aaa-000000000401', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'STALKING', 'PRESA_IN_CARICO', false),
  ('dddddddd-dddd-4ddd-8ddd-000000000402', 'PH-2026-AVN002', 'cccccccc-cccc-4ccc-8ccc-000000000402',
   'aaaaaaaa-aaaa-4aaa-8aaa-000000000401', NULL, 'STALKING', 'INVIATA', false),
  ('dddddddd-dddd-4ddd-8ddd-000000000403', 'PH-2026-AVN003', 'cccccccc-cccc-4ccc-8ccc-000000000403',
   'aaaaaaaa-aaaa-4aaa-8aaa-000000000401', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'STALKING', 'ARCHIVIATA', true)
ON CONFLICT (id) DO NOTHING;

-- 3. Richieste non valide
SELECT throws_ok(
  $$SELECT public.rpc_cdf_aggiorna_pratica('aaaaaaaa-aaaa-4aaa-8aaa-000000000401', 'dddddddd-dddd-4ddd-8ddd-000000000401', 'IN_LAVORAZIONE')$$,
  '42501', NULL, 'Un account non CDF viene rifiutato'
);
SELECT throws_ok(
  $$SELECT public.rpc_cdf_aggiorna_pratica('bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'dddddddd-dddd-4ddd-8ddd-000000000401')$$,
  '22023', NULL, 'Senza stato né nota non c''è nulla da fare'
);
SELECT throws_ok(
  $$SELECT public.rpc_cdf_aggiorna_pratica('bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'dddddddd-dddd-4ddd-8ddd-000000000401', 'CHIUSA')$$,
  '22023', NULL, 'La chiusura non è selezionabile da questa funzione'
);
SELECT throws_ok(
  $$SELECT public.rpc_cdf_aggiorna_pratica('bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'dddddddd-dddd-4ddd-8ddd-000000000401', NULL, 'Ym9ndXM=', 'corto')$$,
  '22023', NULL, 'Una nota con IV di lunghezza errata viene rifiutata'
);
SELECT throws_ok(
  $$SELECT public.rpc_cdf_aggiorna_pratica('bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'dddddddd-dddd-4ddd-8ddd-0000000009ff', 'IN_LAVORAZIONE')$$,
  'P0002', NULL, 'Una pratica inesistente restituisce P0002'
);

-- 4. Successo: PRESA_IN_CARICO -> IN_LAVORAZIONE con nota visibile
CREATE TEMP TABLE esiti AS
SELECT 1 AS n, public.rpc_cdf_aggiorna_pratica(
  'bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'dddddddd-dddd-4ddd-8ddd-000000000401',
  'IN_LAVORAZIONE', 'bm90YV9jaWZyYXRhX3Zpc2liaWxl', 'MTIzNDU2Nzg5MDEy', true
) AS r;

SELECT is((SELECT r ->> 'esito' FROM esiti WHERE n = 1), 'SUCCESSO', 'Il CDF assegnato aggiorna lo stato');
SELECT is(
  (SELECT stato_corrente FROM public.pratica WHERE id = 'dddddddd-dddd-4ddd-8ddd-000000000401'),
  'IN_LAVORAZIONE', 'La pratica risulta In lavorazione'
);
SELECT is(
  (SELECT count(*)::int FROM public.storico_transizione
    WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000401' AND stato_precedente = 'PRESA_IN_CARICO' AND stato_nuovo = 'IN_LAVORAZIONE'),
  1, 'La transizione è registrata nella cronologia'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM public.nota_cdf
     WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000401'
       AND visibile_utente = true AND cdf_id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000401'
  ),
  'La nota visibile è salvata con l''autore'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM public.voce_audit
     WHERE azione = 'AGGIORNAMENTO_STATO' AND esito = 'SUCCESSO'
       AND pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000401'
       AND metadati::text NOT LIKE '%bm90YV9jaWZyYXRhX3Zpc2liaWxl%'
  ),
  'Audit di successo registrato senza il contenuto della nota'
);

-- 5. Solo nota riservata, senza cambio di stato
SELECT is(
  (SELECT public.rpc_cdf_aggiorna_pratica(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'dddddddd-dddd-4ddd-8ddd-000000000401',
    NULL, 'bm90YV9yaXNlcnZhdGE=', 'MjM0NTY3ODkwMTIz', false) ->> 'esito'),
  'SUCCESSO', 'Una nota si può aggiungere senza cambiare stato'
);
SELECT is(
  (SELECT count(*)::int FROM public.storico_transizione WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000401' AND stato_nuovo = 'IN_LAVORAZIONE'),
  1, 'Nessuna nuova transizione per la sola nota'
);
SELECT ok(
  EXISTS (SELECT 1 FROM public.voce_audit WHERE azione = 'INSERIMENTO_NOTA' AND esito = 'SUCCESSO'),
  'La sola nota è registrata come INSERIMENTO_NOTA'
);

-- 6. Conflitti, tutti tracciati con esito NEGATO e senza modifiche
SELECT is(
  (SELECT public.rpc_cdf_aggiorna_pratica(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000402', 'dddddddd-dddd-4ddd-8ddd-000000000401', 'IN_ATTESA_INTEGRAZIONI') ->> 'codice_conflitto'),
  'PRATICA_ASSEGNATA_AD_ALTRO_CDF', 'Un altro CDF non può modificare la pratica'
);
SELECT is(
  (SELECT public.rpc_cdf_aggiorna_pratica(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'dddddddd-dddd-4ddd-8ddd-000000000401', 'IN_LAVORAZIONE') ->> 'codice_conflitto'),
  'TRANSIZIONE_NON_AMMESSA', 'Una transizione non ammessa è rifiutata'
);
SELECT is(
  (SELECT public.rpc_cdf_aggiorna_pratica(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'dddddddd-dddd-4ddd-8ddd-000000000402', 'IN_LAVORAZIONE') ->> 'codice_conflitto'),
  'PRATICA_NON_PRESA_IN_CARICO', 'Una pratica non ancora presa in carico non si può avanzare'
);
SELECT is(
  (SELECT public.rpc_cdf_aggiorna_pratica(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'dddddddd-dddd-4ddd-8ddd-000000000403',
    'IN_LAVORAZIONE', 'bm90YV9ub24gYW1tZXNzYQ==', 'MzQ1Njc4OTAxMjM0', true) ->> 'codice_conflitto'),
  'PRATICA_SOLA_LETTURA', 'Una pratica archiviata è in sola lettura'
);
SELECT is(
  (SELECT count(*)::int FROM public.nota_cdf WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000403'),
  0, 'Nessuna nota salvata su una pratica archiviata'
);
SELECT is(
  (SELECT count(*)::int FROM public.voce_audit WHERE azione = 'AGGIORNAMENTO_PRATICA' AND esito = 'NEGATO'),
  4, 'I quattro tentativi negati sono nell''Audit Log'
);

-- 7. Lettura: il CDF vede tutte le note, l'utente solo quelle visibili
SELECT is(
  (SELECT jsonb_array_length(public.rpc_cdf_consulta_pratica(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000401', 'dddddddd-dddd-4ddd-8ddd-000000000401') -> 'note_cdf')),
  2, 'Il CDF riceve le note visibili e riservate (ancora cifrate)'
);
SELECT is(
  (SELECT jsonb_array_length(public.rpc_utente_dettaglio_pratica(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000401', 'dddddddd-dddd-4ddd-8ddd-000000000401') -> 'note_visibili')),
  1, 'L''utente riceve solo la nota visibile'
);

SELECT * FROM finish();
ROLLBACK;
