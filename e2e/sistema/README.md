# Test di sistema (TC-SYS-201 … TC-SYS-409)

Coprono le aree Richiesta integrazioni, Chiusura pratica e Notifiche di stato del TCS (36 casi su 48).
Livello API: chiamano le Edge Function con un token CDF aal2 (TOTP) e controllano database e Mailpit.

## Esecuzione

```bash
docker compose --env-file .env.docker up -d --build --wait
export E2E_SUPABASE_ANON_KEY=<ANON_KEY di .env.docker>
export E2E_SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY di .env.docker>
npm run test:sistema
```

Variabili opzionali: `E2E_SUPABASE_URL` (default `http://127.0.0.1:54321`), `E2E_MAILPIT_URL` (default `http://127.0.0.1:54324`).

I test creano pratiche con codice `PH-E2E-xxxxxxxx` e non le cancellano (`voce_audit` è append-only). Per ripartire puliti: `docker compose down -v`.

## Casi `test.fixme`

TC-SYS-202, 210, 315, 316, 409 richiedono di far fallire Audit Log o servizio notifiche durante la chiamata: non simulabile dall'esterno.
