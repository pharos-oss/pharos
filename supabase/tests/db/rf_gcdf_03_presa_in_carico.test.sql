-- ============================================================================
-- Suite pgTAP — RF_GCDF_03 Presa in carico della segnalazione (CDF)
-- Riferimenti: RF_GCDF_03, UC_CDF_01, STD_01, RNF_A_02, RNF_L_02, ADR-002
-- ============================================================================

BEGIN;

SELECT plan(15);

-- 1. Hardening SECURITY DEFINER: search_path fissato e revoca EXECUTE a anon/authenticated
SELECT is(
  (SELECT proconfig FROM pg_proc WHERE proname = 'rpc_cdf_prendi_in_carico'),
  ARRAY['search_path=pg_catalog, public'],
  'rpc_cdf_prendi_in_carico fissa search_path in modo sicuro'
);

SELECT ok(
  NOT has_function_privilege(
    'authenticated',
    'public.rpc_cdf_prendi_in_carico(uuid, uuid)',
    'EXECUTE'
  ),
  'Il ruolo authenticated non può invocare direttamente rpc_cdf_prendi_in_carico'
);

SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.rpc_cdf_prendi_in_carico(uuid, uuid)',
    'EXECUTE'
  ),
  'Il ruolo anon non può invocare direttamente rpc_cdf_prendi_in_carico'
);

-- 2. Preparazione dati sintetici: 1 UTENTE, 2 CDF attivi, 2 pratiche (INVIATA e ARCHIVIATA)
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
VALUES
  (
    '00000000-0000-4000-8000-000000000000',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000301', 'authenticated', 'authenticated',
    'utente.pic@studenti.unisa.it', 'hash',
    now(), '{"ruolo":"UTENTE"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-4000-8000-000000000000',
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000301', 'authenticated', 'authenticated',
    'cdf1.pic@unisa.it', 'hash',
    now(), '{"ruolo":"CDF"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-4000-8000-000000000000',
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000302', 'authenticated', 'authenticated',
    'cdf2.pic@unisa.it', 'hash',
    now(), '{"ruolo":"CDF"}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.cdf (account_id, attivo)
VALUES
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000301', true),
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000302', true)
ON CONFLICT (account_id) DO NOTHING;

INSERT INTO public.segnalazione (
  id, owner_id, tipologia, payload_cifrato, iv, versione_algoritmo,
  dek_cifrata_cdf, key_version_id, stato
)
VALUES
  (
    'cccccccc-cccc-4ccc-8ccc-000000000301',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000301',
    'MOLESTIE_MORALI_MOBBING',
    'Y2lwaGVydGV4dF9waWMx',
    'MTIzNDU2Nzg5MDEy',
    'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
    'ZGVrX2NkZl8x',
    'cdf-key-2026-v1',
    'INVIATA'
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-000000000302',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000301',
    'STALKING',
    'Y2lwaGVydGV4dF9waWMy',
    'MjM0NTY3ODkwMTIz',
    'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
    'ZGVrX2NkZl8y',
    'cdf-key-2026-v1',
    'INVIATA'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pratica (
  id, codice_pratica, segnalazione_id, owner_id, tipologia, stato_corrente, sola_lettura
)
VALUES
  (
    'dddddddd-dddd-4ddd-8ddd-000000000301',
    'PH-2026-PIC001',
    'cccccccc-cccc-4ccc-8ccc-000000000301',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000301',
    'MOLESTIE_MORALI_MOBBING',
    'INVIATA',
    false
  ),
  (
    'dddddddd-dddd-4ddd-8ddd-000000000302',
    'PH-2026-PIC002',
    'cccccccc-cccc-4ccc-8ccc-000000000302',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000301',
    'STALKING',
    'ARCHIVIATA',
    true
  )
ON CONFLICT (id) DO NOTHING;

-- 3. Utente non-CDF rifiutato (42501)
SELECT throws_ok(
  $$
  SELECT public.rpc_cdf_prendi_in_carico(
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000301'::uuid,
    'dddddddd-dddd-4ddd-8ddd-000000000301'::uuid
  );
  $$,
  '42501',
  NULL,
  'Un account non-CDF viene rifiutato con SQLSTATE 42501'
);

-- 4. Pratica inesistente rifiutata (P0002)
SELECT throws_ok(
  $$
  SELECT public.rpc_cdf_prendi_in_carico(
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000301'::uuid,
    'dddddddd-dddd-4ddd-8ddd-999999999999'::uuid
  );
  $$,
  'P0002',
  NULL,
  'Una pratica inesistente viene rifiutata con SQLSTATE P0002'
);

-- 5. Presa in carico valida da parte di CDF 1 (INVIATA -> PRESA_IN_CARICO)
SELECT ok(
  (
    SELECT (res ->> 'esito') = 'SUCCESSO'
       AND (res ->> 'stato_precedente') = 'INVIATA'
       AND (res ->> 'stato_corrente') = 'PRESA_IN_CARICO'
       AND (res ->> 'audit_id') IS NOT NULL
       AND (res ->> 'id_transizione') IS NOT NULL
    FROM (
      SELECT public.rpc_cdf_prendi_in_carico(
        'bbbbbbbb-bbbb-4bbb-8bbb-000000000301'::uuid,
        'dddddddd-dddd-4ddd-8ddd-000000000301'::uuid
      ) AS res
    ) q
  ),
  'CDF 1 prende in carico la pratica INVIATA con esito SUCCESSO, audit_id e id_transizione'
);

-- 6. Verifica aggiornamento su public.pratica e invarianza di public.segnalazione.stato
SELECT ok(
  EXISTS (
    SELECT 1 FROM public.pratica
    WHERE id = 'dddddddd-dddd-4ddd-8ddd-000000000301'
      AND stato_corrente = 'PRESA_IN_CARICO'
      AND cdf_id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000301'
  ),
  'public.pratica aggiornata a PRESA_IN_CARICO con cdf_id assegnato a CDF 1'
);

SELECT is(
  (SELECT stato FROM public.segnalazione WHERE id = 'cccccccc-cccc-4ccc-8ccc-000000000301'),
  'INVIATA',
  'public.segnalazione.stato rimane INVIATA nel rispetto del vincolo CHECK di schema'
);

-- 7. Verifica registrazione in public.storico_transizione e public.voce_audit
SELECT is(
  (
    SELECT count(*)::int FROM public.storico_transizione
    WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000301'
      AND stato_precedente = 'INVIATA'
      AND stato_nuovo = 'PRESA_IN_CARICO'
  ),
  1,
  'storico_transizione registra la transizione INVIATA -> PRESA_IN_CARICO'
);

SELECT is(
  (
    SELECT count(*)::int FROM public.voce_audit
    WHERE pratica_id = 'dddddddd-dddd-4ddd-8ddd-000000000301'
      AND attore_id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000301'
      AND azione = 'PRESA_IN_CARICO'
      AND esito = 'SUCCESSO'
      AND length(hash_corrente) = 64
  ),
  1,
  'voce_audit registra PRESA_IN_CARICO con esito SUCCESSO e hash SHA-256 valido'
);

-- 8. Conflitto: CDF 2 tenta di prendere in carico una pratica già assegnata a CDF 1
SELECT ok(
  (
    SELECT (res ->> 'esito') = 'CONFLITTO'
       AND (res ->> 'codice_conflitto') = 'PRATICA_GIA_PRESA_IN_CARICO'
       AND (res ->> 'audit_id') IS NOT NULL
    FROM (
      SELECT public.rpc_cdf_prendi_in_carico(
        'bbbbbbbb-bbbb-4bbb-8bbb-000000000302'::uuid,
        'dddddddd-dddd-4ddd-8ddd-000000000301'::uuid
      ) AS res
    ) q
  ),
  'CDF 2 riceve CONFLITTO PRATICA_GIA_PRESA_IN_CARICO con traccia audit dedicata'
);

SELECT is(
  (SELECT cdf_id::text FROM public.pratica WHERE id = 'dddddddd-dddd-4ddd-8ddd-000000000301'),
  'bbbbbbbb-bbbb-4bbb-8bbb-000000000301',
  'Il tentativo concorrente di CDF 2 non sovrascrive cdf_id di CDF 1'
);

-- 9. Conflitto: tentativo su pratica ARCHIVIATA in sola lettura (RNF_A_02)
SELECT ok(
  (
    SELECT (res ->> 'esito') = 'CONFLITTO'
       AND (res ->> 'codice_conflitto') = 'PRATICA_SOLA_LETTURA'
       AND (res ->> 'audit_id') IS NOT NULL
    FROM (
      SELECT public.rpc_cdf_prendi_in_carico(
        'bbbbbbbb-bbbb-4bbb-8bbb-000000000301'::uuid,
        'dddddddd-dddd-4ddd-8ddd-000000000302'::uuid
      ) AS res
    ) q
  ),
  'Il tentativo su pratica ARCHIVIATA restituisce CONFLITTO PRATICA_SOLA_LETTURA'
);

-- 10. Entrambi i conflitti risultano tracciati con esito NEGATO e catena hash integra (RNF_L_02)
SELECT is(
  (
    SELECT count(*)::int FROM public.voce_audit
    WHERE azione = 'PRESA_IN_CARICO'
      AND esito = 'NEGATO'
      AND pratica_id IN (
        'dddddddd-dddd-4ddd-8ddd-000000000301'::uuid,
        'dddddddd-dddd-4ddd-8ddd-000000000302'::uuid
      )
  ),
  2,
  'I tentativi negati (altro CDF e pratica archiviata) restano registrati in voce_audit'
);

SELECT ok(
  (
    WITH ultime AS (
      SELECT id, hash_precedente, hash_corrente,
             lag(hash_corrente) OVER (ORDER BY id ASC) AS prev_hash
      FROM public.voce_audit
      WHERE pratica_id IN (
        'dddddddd-dddd-4ddd-8ddd-000000000301'::uuid,
        'dddddddd-dddd-4ddd-8ddd-000000000302'::uuid
      )
    )
    SELECT bool_and(prev_hash IS NULL OR hash_precedente = prev_hash)
    FROM ultime
  ),
  'La catena hash_precedente -> hash_corrente in voce_audit è coerente tra gli eventi'
);

SELECT * FROM finish();
ROLLBACK;
