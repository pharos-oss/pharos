-- ============================================================================
-- Pharos MVP - Seed dati di sviluppo locale (ADR-002 / ADR-003)
-- Password di tutti gli account di test locali: PharosTest2026!
-- ============================================================================

DO $$
DECLARE
  v_utente_id  CONSTANT UUID := '10000000-0000-4000-8000-000000000001';
  v_cdf_acc_id CONSTANT UUID := '20000000-0000-4000-8000-000000000001';
  v_audit_id   CONSTANT UUID := '30000000-0000-4000-8000-000000000001';

  v_profilo_utente_id CONSTANT UUID := '11111111-1111-4111-8111-111111111111';
  v_profilo_cdf_id    CONSTANT UUID := '22222222-2222-4222-8222-222222222222';

  v_password_hash TEXT := extensions.crypt('PharosTest2026!', extensions.gen_salt('bf'));
  v_now TIMESTAMPTZ := now();
BEGIN
  -- 1. Account di test in Supabase Auth (sempre disponibili)
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  )
  VALUES
    (
      '00000000-0000-0000-0000-000000000000',
      v_utente_id, 'authenticated', 'authenticated',
      'giulia.rossi@studenti.unisa.it', v_password_hash,
      v_now,
      '{"provider":"email","providers":["email"],"ruolo":"UTENTE"}'::jsonb,
      '{"nome":"Giulia Rossi"}'::jsonb,
      v_now, v_now, '', '', '', ''
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      v_cdf_acc_id, 'authenticated', 'authenticated',
      'elena.bianchi@unisa.it', v_password_hash,
      v_now,
      '{"provider":"email","providers":["email"],"ruolo":"CDF"}'::jsonb,
      '{"nome":"Elena Bianchi"}'::jsonb,
      v_now, v_now, '', '', '', ''
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      v_audit_id, 'authenticated', 'authenticated',
      'dpo.audit@unisa.it', v_password_hash,
      v_now,
      '{"provider":"email","providers":["email"],"ruolo":"AUDIT_AUTORIZZATO"}'::jsonb,
      '{"nome":"DPO Audit"}'::jsonb,
      v_now, v_now, '', '', '', ''
    )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  )
  VALUES
    (
      v_utente_id, v_utente_id, 'giulia.rossi@studenti.unisa.it',
      jsonb_build_object('sub', v_utente_id::text, 'email', 'giulia.rossi@studenti.unisa.it'),
      'email', v_now, v_now, v_now
    ),
    (
      v_cdf_acc_id, v_cdf_acc_id, 'elena.bianchi@unisa.it',
      jsonb_build_object('sub', v_cdf_acc_id::text, 'email', 'elena.bianchi@unisa.it'),
      'email', v_now, v_now, v_now
    ),
    (
      v_audit_id, v_audit_id, 'dpo.audit@unisa.it',
      jsonb_build_object('sub', v_audit_id::text, 'email', 'dpo.audit@unisa.it'),
      'email', v_now, v_now, v_now
    )
  ON CONFLICT DO NOTHING;

  -- 2. Tabelle applicative (eseguito solo dopo l'applicazione delle migration)
  IF to_regclass('public.account_istituzionale') IS NOT NULL THEN
    INSERT INTO public.account_istituzionale (id, email_istituzionale, ruolo, opt_in_email)
    VALUES
      (v_utente_id,  'giulia.rossi@studenti.unisa.it', 'UTENTE',            false),
      (v_cdf_acc_id, 'elena.bianchi@unisa.it',         'CDF',               true),
      (v_audit_id,   'dpo.audit@unisa.it',             'AUDIT_AUTORIZZATO', false)
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF to_regclass('public.utente') IS NOT NULL THEN
    INSERT INTO public.utente (id, account_id, componente_accademica)
    VALUES (v_profilo_utente_id, v_utente_id, 'STUDENTE')
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF to_regclass('public.cdf') IS NOT NULL THEN
    INSERT INTO public.cdf (id, account_id, attivo)
    VALUES (v_profilo_cdf_id, v_cdf_acc_id, true)
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF to_regclass('public.keystore_cdf') IS NOT NULL THEN
    INSERT INTO public.keystore_cdf (
      id, cdf_id, key_version_id, keystore_cifrato, iv, salt_kdf, versione_algoritmo
    )
    VALUES (
      '22222222-2222-4222-8222-000000000001',
      v_profilo_cdf_id,
      'cdf-key-2026-v1',
      'U0VFRF9LRVlTVE9SRV9DSUZSQVRPX0RFVl9PTkxZ',
      'MTIzNDU2Nzg5MDEy',
      'c2FsdC1rZGYtc3ZpbHVwcG8tMjAyNg==',
      'AES-256-GCM+PBKDF2-SHA256-600K'
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF to_regclass('public.diario') IS NOT NULL THEN
    INSERT INTO public.diario (id, owner_id, cifrato, key_bundle)
    VALUES (
      'dddddddd-dddd-4ddd-8ddd-000000000001',
      v_utente_id,
      true,
      '{
        "versione": 1,
        "versione_algoritmo": "AES-256-GCM-v1",
        "copiaUtente": {
          "dek_wrapped": "U0VFRF9ERV9XUkFQUEVEX1VURU5URQ==",
          "iv": "MTIzNDU2Nzg5MDEy",
          "salt": "c2FsdC1zZWVkLWRpYXJpby0x",
          "iterazioni": 600000
        },
        "copiaRecovery": {
          "dek_wrapped": "U0VFRF9ERV9XUkFQUEVEX1JFQ09WRVJZ",
          "iv": "MjM0NTY3ODkwMTIz"
        },
        "creatoIl": "2026-12-06T00:00:00.000Z",
        "aggiornatoIl": "2026-12-06T00:00:00.000Z"
      }'::jsonb
    )
    ON CONFLICT (owner_id) DO NOTHING;
  END IF;

  IF to_regclass('public.evento_diario') IS NOT NULL THEN
    INSERT INTO public.evento_diario (
      id, diario_id, owner_id, payload_cifrato, iv, versione_algoritmo, stato
    )
    VALUES
      (
        'eeeeeeee-eeee-4eee-8eee-000000000001',
        'dddddddd-dddd-4ddd-8ddd-000000000001',
        v_utente_id,
        'U0VFRF9FVkVOVE9fRElBUklPXzFfQ0lGUkFUTw==',
        'MTIzNDU2Nzg5MDEy',
        'AES-256-GCM-v1',
        'REGISTRATO'
      ),
      (
        'eeeeeeee-eeee-4eee-8eee-000000000002',
        'dddddddd-dddd-4ddd-8ddd-000000000001',
        v_utente_id,
        'U0VFRF9FVkVOVE9fRElBUklPXzJfQ0lGUkFUTw==',
        'MjM0NTY3ODkwMTIz',
        'AES-256-GCM-v1',
        'REGISTRATO'
      )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF to_regclass('public.whitelist_domini') IS NOT NULL THEN
    INSERT INTO public.whitelist_domini (dominio, attivo)
    VALUES
      ('studenti.unisa.it', true),
      ('unisa.it', true)
    ON CONFLICT DO NOTHING;
  END IF;

  IF to_regclass('public.servizio_territoriale') IS NOT NULL THEN
    INSERT INTO public.servizio_territoriale (id, nome, categoria, telefono, email, url, attivo)
    VALUES
      (
        '40000000-0000-4000-8000-000000000001',
        'Numero Antiviolenza e Stalking 1522',
        'EMERGENZA_NAZIONALE',
        '1522',
        NULL,
        'https://www.1522.eu',
        true
      ),
      (
        '40000000-0000-4000-8000-000000000002',
        'Sportello Consigliere di Fiducia di Ateneo',
        'ATENEI_CDF',
        NULL,
        'consigliere.fiducia@unisa.it',
        'https://cug.unisa.it',
        true
      )
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;