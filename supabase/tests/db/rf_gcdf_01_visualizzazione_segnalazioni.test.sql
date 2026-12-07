BEGIN;
SELECT plan(5);

-- 1. Verifica hardened search_path e revoca EXECUTE a PUBLIC/authenticated sulle RPC
SELECT is(
  (SELECT proconfig FROM pg_proc WHERE proname = 'rpc_cdf_consulta_pratica'),
  ARRAY['search_path=pg_catalog, public'],
  'rpc_cdf_consulta_pratica fissa search_path in modo sicuro'
);

SELECT ok(
  NOT has_function_privilege('authenticated', 'public.rpc_cdf_consulta_pratica(uuid, uuid)', 'EXECUTE'),
  'authenticated non può invocare direttamente rpc_cdf_consulta_pratica'
);

-- 2. Verifica che rpc_cdf_elenco_pratiche non esponga colonne di payload cifrati
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM information_schema.parameters
    WHERE specific_schema = 'public'
      AND specific_name LIKE 'rpc_cdf_elenco_pratiche%'
      AND parameter_name IN ('payload_cifrato', 'dek_cifrata_cdf')
  ),
  'rpc_cdf_elenco_pratiche espone esclusivamente metadati non riservati'
);

-- 3. Verifica che il ruolo CDF non possa leggere direttamente public.voce_audit (RNF_L_02)
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-4000-8000-000000000cdf", "app_metadata": {"ruolo": "CDF"}}';

SELECT is(
  (SELECT count(*)::int FROM public.voce_audit),
  0,
  'Il ruolo CDF non ha visibilità diretta su voce_audit'
);

-- 4. Verifica che il ruolo CDF non possa leggere direttamente public.segnalazione senza RPC auditata
SELECT is(
  (SELECT count(*)::int FROM public.segnalazione),
  0,
  'Il ruolo CDF non può eseguire SELECT diretto su segnalazione bypassando l''Audit Log'
);

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
