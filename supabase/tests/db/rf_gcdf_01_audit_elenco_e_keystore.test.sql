BEGIN;
SELECT plan(6);

-- 1. La RPC di rilascio keystore fissa search_path in modo sicuro
SELECT is(
  (SELECT proconfig FROM pg_proc WHERE proname = 'rpc_cdf_recupera_keystore'),
  ARRAY['search_path=pg_catalog, public'],
  'rpc_cdf_recupera_keystore fissa search_path in modo sicuro'
);

-- 2. Il ruolo authenticated non può invocare direttamente la RPC keystore
SELECT ok(
  NOT has_function_privilege(
    'authenticated', 'public.rpc_cdf_recupera_keystore(uuid, text)', 'EXECUTE'
  ),
  'authenticated non può invocare direttamente rpc_cdf_recupera_keystore'
);

-- 3. La consultazione dell'elenco registra una voce di audit dedicata (RNF_L_02)
SELECT ok(
  position(
    'CONSULTAZIONE_ELENCO'
    IN pg_get_functiondef('public.rpc_cdf_elenco_pratiche(uuid)'::regprocedure)
  ) > 0,
  'rpc_cdf_elenco_pratiche registra CONSULTAZIONE_ELENCO sull''Audit Log'
);

-- 4. Il rilascio del keystore registra una voce di audit dedicata (RNF_L_02)
SELECT ok(
  position(
    'ACCESSO_KEYSTORE'
    IN pg_get_functiondef('public.rpc_cdf_recupera_keystore(uuid, text)'::regprocedure)
  ) > 0,
  'rpc_cdf_recupera_keystore registra ACCESSO_KEYSTORE sull''Audit Log'
);

-- 5. Il rilascio del keystore applica un rate limiting lato server (ADR-002 §4.2)
SELECT ok(
  position(
    'PT429'
    IN pg_get_functiondef('public.rpc_cdf_recupera_keystore(uuid, text)'::regprocedure)
  ) > 0,
  'rpc_cdf_recupera_keystore limita gli accessi ripetuti con SQLSTATE PT429'
);

-- 6. Il keystore può essere richiesto per una versione storica della chiave
SELECT ok(
  position(
    'p_key_version_id'
    IN pg_get_functiondef('public.rpc_cdf_recupera_keystore(uuid, text)'::regprocedure)
  ) > 0,
  'rpc_cdf_recupera_keystore accetta la versione di chiave richiesta'
);

SELECT * FROM finish();
ROLLBACK;
