-- ============================================================================
-- Pharos MVP - Seed dati di sviluppo locale (ADR-002 / ADR-003)
-- Password di tutti gli account di test locali: PharosTest2026!
-- Utenti: Giulia Rossi (con diario gia' creato, password diario DiarioDemo2026!) e
-- Marco Verdi (senza diario: serve per vedere la creazione del diario).
-- ============================================================================

DO $$
DECLARE
  v_utente_id  CONSTANT UUID := '10000000-0000-4000-8000-000000000001';
  v_cdf_acc_id CONSTANT UUID := '20000000-0000-4000-8000-000000000001';
  v_audit_id   CONSTANT UUID := '30000000-0000-4000-8000-000000000001';
  v_utente2_id CONSTANT UUID := '10000000-0000-4000-8000-000000000002';

  v_profilo_utente_id  CONSTANT UUID := '11111111-1111-4111-8111-111111111111';
  v_profilo_utente2_id CONSTANT UUID := '11111111-1111-4111-8111-111111111112';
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
      v_utente2_id, 'authenticated', 'authenticated',
      'marco.verdi@studenti.unisa.it', v_password_hash,
      v_now,
      '{"provider":"email","providers":["email"],"ruolo":"UTENTE"}'::jsonb,
      '{"nome":"Marco Verdi"}'::jsonb,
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
      v_utente2_id, v_utente2_id, 'marco.verdi@studenti.unisa.it',
      jsonb_build_object('sub', v_utente2_id::text, 'email', 'marco.verdi@studenti.unisa.it'),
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
      (v_utente_id,  'giulia.rossi@studenti.unisa.it', 'UTENTE',            true),
      (v_utente2_id, 'marco.verdi@studenti.unisa.it',  'UTENTE',            false),
      (v_cdf_acc_id, 'elena.bianchi@unisa.it',         'CDF',               true),
      (v_audit_id,   'dpo.audit@unisa.it',             'AUDIT_AUTORIZZATO', false)
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF to_regclass('public.utente') IS NOT NULL THEN
    INSERT INTO public.utente (id, account_id, componente_accademica)
    VALUES
      (v_profilo_utente_id,  v_utente_id,  'STUDENTE'),
      (v_profilo_utente2_id, v_utente2_id, 'STUDENTE')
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
      'Gtl35xSfDAIH03Fn3rUP7psvT1XlEJ+hYMkVZTnR2D1SU8a0cWo5TwC2ICUwHZ+/Dqacpqe5VoQcEwLmr0iaQHEwlDqEWdAFFTVUjlymGY14+pjs4pVxp14SYqlv54tzXqNkLxA2GN1OODSksP2Adk89zMQXY5LYGubX2e9p9Sr3oQQlEwxZwzvGCDkzOOlRORkzCRcc+THIBMAMqzNVnE9uFlHCZdb467oqQa/zVz3m+qRGPxpP5/11NqwUuOhFN5XSlrC4ooR4DYAzjIechOOrt1809OthBXF9xcPNLST1V+7MUrxgKT2/DSbqiAOrjILtylgh8WXiFr2HCXa+6KjoPbeV55FRdtaEvjrUKYPaIDX6jKT7WTY3VazDCZuCBGqkOONBjegYIKLi4gWJYFSd4r5GWLMGROF+HJk36kOiN8xxjRlinL+URJ5atTM+Ci7mUGzJb6JvP/QGqxKV9hIehPf6vQ6JOENC6efcA5Bq2P3cN2Jenqdpm1MJOvoomjJUwFyfBwKuXAyvDe57D4UViz2MEtGbIcBdqKeLIuR5oENgXivSN3I15Np+bj00O5alDaXDHpwuPugH1fjL/B3vtHVyYS8YHuf7w9K82tXftF/jhx+NeGPjqOZ/NryqOZFp6JhDDibSnzParlxx+PdRud2wAySivnqawMa4PSYcHxzULcSKSdqUSO3ISisD2KzfJ9v+sG6F1kavgGKRYnTwbpWqRVF9ybx7DQGrgED6ijrGy7tuf3Y6dQlEV1S/wPD34vP2/4pPQt+lSffU6mEGZqRGBU+IFdY9m8wgWO8UvvWEF135iGYEQ0ex14BDVmZxQDBXQkmXts6c0GzmLiKcGa3sROj1+9mas0pdl7f0DZGYjtc7qx9fwMA6jaCVq4bXiqEaUOJAH3PPHFw1WNTTjBepIEvXJeTDFQzs/bnOjkI7r/pSgrLJwAiTgamfbYC4FzzxMGoXZtm97DclRrphtq7dBdnIL4j/zcQqMWc0vz7doPr/+h1UhdHOX25k8ht2Q0LWc0AvhOgaK6DzYAhOWdUPUkP+CY5+uFQsdWGpOUykTYZUZb78LE5LawQ2kHsTZ8wv7VWbn7hJkm4TrZZB4DU/x/Oi1xOFJDQePcB/DGIy588Yp3fxeYyp+GJJiVC3sJzNC90VugT2oy9NMWHMI8N+IT0EwnrhRKYm7agykYoy4STw3fQ08ftt0dPQkzOAh1VSpklqT1aSQkyirPArlb1oYjy9/sWutFQnBKNITLgp8vop/NHXozGS2nWO+6zMSt5wshGiTLnC8uyKogv6XCRJWmqAazyglDsmk/0lyTm3BhQRljdWlsychzgIzIyZ7vsKzZcEA89KRU0fa1rzg1LNhjD7tiu+MNBNkICGumgBn8I+Mslc8z4F5OUjQ5MgBWXZmEjo1TLJprhhgV1L1d3mxmv18c2dvAQnK/C85wD8+W0NzIfyLIfmzrWpfRReyKwy34bO4ViHxEX5VcWaQAQUMp2PkDoAUlavaKTInvhPl1VYnjl758cmJzXOz5VZxA/KDV1AyFNBpI8PSQEx0SP01j5GlLKb9MWzSuEoRzT1raMqw4j2Jfq6pxPl05IMo6yrIQn+ugmXUwQe7ZecmYl+6ktQklMyuJCqGQ==',
      '/OGSp0IEx5ZkUehs',
      '+V7hCsUV3udyHzzaUAtAyg==',
      'AES-256-GCM+PBKDF2-SHA256-600K'
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;
  -- Keystore CDF di demo: la chiave privata RSA e' cifrata con la frase di sblocco
  -- "PharosSblocco2026-Demo" (PBKDF2 600K). La chiave pubblica corrispondente (SPKI) va in
  -- frontend/.env come VITE_CDF_PUBLIC_KEY_SPKI (vedi frontend/.env.example).

  IF to_regclass('public.diario') IS NOT NULL THEN
    INSERT INTO public.diario (id, owner_id, cifrato, key_bundle)
    VALUES (
      'dddddddd-dddd-4ddd-8ddd-000000000001',
      v_utente_id,
      true,
      $bundle${"versione":1,"versione_algoritmo":"AES-256-GCM-v1","copiaUtente":{"dek_wrapped":"W1G2p531CuQhHw10XcE19cjP/1ZflBLgCzIN7v1zSbMUyVk3QWREZ5UYwSPH63pZ","iv":"vw6iAxGZ8xhz4W7A","salt":"GB7mu4tgFbQXYE2W3vVG3w==","iterazioni":600000},"copiaRecovery":{"dek_wrapped":"NwyOIZ18EDuou7AKlQ5r9Ee2tXRTrvGDvfyX2GfJNPWoNb8AsYghCVpRoW8qnjCx","iv":"xpqxHXdizjB5Q0mB"},"creatoIl":"2026-12-06T00:00:00.000Z","aggiornatoIl":"2026-12-06T00:00:00.000Z"}$bundle$::jsonb
    )
    ON CONFLICT (owner_id) DO UPDATE SET key_bundle = EXCLUDED.key_bundle;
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
        'iyGN9xlBbSZ2rZ0SuZReq8QyffvD99a37c0mNEelPy2Uz2p95UmT4v9oE+0CUKqH6FCRSRphGK0Zj7kXH7l4oTehl7rtqHMosPT2aoFEhk+/V6qqMKNzuLY18ToH2WEA0vIVzRukrT9ue+VaiMfn/5mG32Bwqp+p1n80hnnJyrAc2a+1+wZAqcSTzab5fsCPWzYM5Lvh8DeubQTQKh7n//eyoeukmnnTQ4HaHy9DqwWZYJUvaPkQXBKheRWb8l3DUUlSpdQdyrRZCuSmSG0saMPt2eNn',
        'MTIzNDU2Nzg5MDEy',
        'AES-256-GCM-v1',
        'REGISTRATO'
      ),
      (
        'eeeeeeee-eeee-4eee-8eee-000000000002',
        'dddddddd-dddd-4ddd-8ddd-000000000001',
        v_utente_id,
        '3aE/oHsgjMpj3qfLqL3eFXFsOCU3Lkv6IqfPFjBGDsWABF/HfXAeSuzmr7Xo3TXxslVPV59DalC/OolEAXKQ5zwMBcqmS7nsAzug6OgNQcfB/N9PL6ZAqWNh2S6A2Vsz9e3dSg3UhyRsVM11HY1PRZdEh6CIBXuwj2J2zMPyzcp40LSy0yyAkqCeE34ow6/KfGaf8xvQb0J3KUVwOD1JqzkQit2iK7bx6R8ZH5MRnDSKCgCfg8XpaGqzHPeuM7lpCFAYSQKC9KPn',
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

  -- Pratica di demo gia' inviata dall'utente di test, pronta per la presa in carico del CDF.
  -- Il contenuto e' cifrato E2EE con la chiave pubblica del keystore CDF di demo (nessuna copia utente).
  IF to_regclass('public.pratica') IS NOT NULL AND to_regclass('public.segnalazione') IS NOT NULL THEN
    INSERT INTO public.segnalazione (
      id, owner_id, tipologia, payload_cifrato, iv, versione_algoritmo,
      dek_cifrata_cdf, key_version_id, stato
    )
    VALUES (
      '50000000-0000-4000-8000-000000000001',
      v_utente_id,
      'MOLESTIE_MORALI_MOBBING',
      'tAY9dqTAUkLAIPY2EfeDLjq+Qgmws0lQgo5IeFrSRZ7hSu8b+EUfyqk3mXEvqvFgNIbPxvzIF1RSm+SrWZIel1kuABb4oPOFRVlYJ+ajjIhXhGH6hnUmSmO2rDGdmOVyVos65ag6M7w6na0FJPsx1uvKdP4bYVUlv5nXUQokcemJ57dq34GnqQAELV1xTXplGRE0X3N7OYCHfEkOy+g93knKSUDGJkZvghyEBdX8oW47nqVr4eRPMj565Vl/UW97bbNCXcbuxUj1992o5FXttpZV4VrYE8IvAbv5WLllqL4IbZq64Cy3UOwql7raUOGLTruMP0qvrQ/xUP3BHpJ4590Q3JSAV2XW8NsduN9zmerlJniI35bVgK4AcyY7dhrO84LaK/Iaav2rZsivjHKAOGp6G8uZjMdY2Af9yJlXNHQH3YELBNnDv/aIOTtSgkpDmjUb8flzdq5u13WeHfY6HLiB+DUX/FUnslknzTVZYsO+SKJo5ByCjzS1AJFbRYd14S4/+HenVsfocVmA0WHh21OPxol9mPPyrOs+IQtlU7OAp7y41M7zkuS2aUBshDiUPNTnT+13GYiE6pmxLDRFHah9m1Ka2KsmhrMGZN+o8lSknDbdGvLD4kREHc/EFmPX2bA4FuEhHX1Oja5weJJoevTjgxJayhz/VNRVp8zsPMsMh0f3ClK0/O+3eXKaspeS3q0EtA0BRXhFIp7+LzN8zhkpxrlPbXiqO1CKb1Jmp8OCxNO0Siat0ZwHqm3NmqsypmkfcIl6zMoJFRysaK8mYLHqNQWZIGWavZepQjP3akqBOXDSzX4wvQbtFH7umilSYyP4YKdaDEQvmch3ApGLcbm4Xu2u3RDVtftc8Q4Hvgy9gmdFTEZKfYQ=',
      'z451XddKWPyYeLvb',
      'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
      'jHFjNTgsvsm9AuQ1hfhnF5sJ1/UyiaAnGhgBW5GR2YgpRxvGv9rm9FBnM3DshNUdQl8i4Za5LQGKD+/eys8dwYhkE/ZG5+BKUJyp7ns+o9QmrFGwOsFheInO4OeItKhFyDtzjSRITsfkMEBz38Ie/kR+evykQkzELKugX03E5bnaT+yqUxV+6XqMLZPy4JIsMN0ijsBcU+S1uTkclEBHIC1zShu+2XNRguiOWThfPpEJ5cC8p0YZ7IjLf+/fmeMoyfC0ceMagQm3EwqZGOUkILV7A53y4u8K00ZVEjUCjIuhhEmUJdMVVVLi79Aba+6evuSVZiv73PRb2ciFdCQ4pw==',
      'cdf-key-2026-v1',
      'INVIATA'
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.pratica (
      id, codice_pratica, segnalazione_id, owner_id, tipologia, stato_corrente
    )
    VALUES (
      '60000000-0000-4000-8000-000000000001',
      'PH-2026-DEMO01',
      '50000000-0000-4000-8000-000000000001',
      v_utente_id,
      'MOLESTIE_MORALI_MOBBING',
      'INVIATA'
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.storico_transizione (pratica_id, stato_precedente, stato_nuovo)
    SELECT '60000000-0000-4000-8000-000000000001', NULL, 'INVIATA'
    WHERE NOT EXISTS (
      SELECT 1 FROM public.storico_transizione
      WHERE pratica_id = '60000000-0000-4000-8000-000000000001'
    );

    -- Avviso «nuova segnalazione» per il CDF di demo, come lo crea rpc_invia_segnalazione:
    -- dopo il reset la campanella dell'area CDF mostra subito una notifica da aprire.
    IF to_regclass('public.notifica') IS NOT NULL
       AND EXISTS (
         SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'notifica' AND column_name = 'chiave_deduplica'
       ) THEN
      INSERT INTO public.notifica (
        destinatario_ruolo, destinatario_id, tipo, id_pratica, messaggio_generico, chiave_deduplica
      )
      VALUES (
        'CDF',
        v_cdf_acc_id,
        'NUOVA_SEGNALAZIONE',
        '60000000-0000-4000-8000-000000000001',
        'Avviso di servizio: è presente una nuova segnalazione in area riservata.',
        '60000000-0000-4000-8000-000000000001:' || v_cdf_acc_id::text || ':NUOVA_SEGNALAZIONE'
      )
      ON CONFLICT (chiave_deduplica) DO NOTHING;
    END IF;
  END IF;

  -- Consenso alle e-mail per l'utente di test: senza una riga le notifiche restano solo in-app.
  IF to_regclass('public.preferenze_notifiche') IS NOT NULL THEN
    INSERT INTO public.preferenze_notifiche (id_utente, email_attiva)
    VALUES (v_utente_id, true)
    ON CONFLICT (id_utente) DO UPDATE SET email_attiva = true;
  END IF;
END $$;
