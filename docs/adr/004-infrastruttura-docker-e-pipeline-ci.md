# ADR-004: Infrastruttura Docker Full-Stack e Pipeline CI Applicativa Hardened

- **Stato:** Approvato
- **Autori:** Gianmarco Raimondi
- **Data:** 08-12-2026

---

## 1. Contesto e Definizione del Problema

L'`ADR-002` (§4.7) e l'`ADR-003` (§4.1) stabiliscono due requisiti infrastrutturali chiave per la portabilità (`RNF_PK_01`) e la qualità dell'MVP di **Pharos**:

1. **Impacchettamento riproducibile dell'intera applicazione:** disporre di un artefatto containerizzato che esegua in modo autonomo sia il frontend PWA (`Vue 3` + `Nginx` hardened) sia l'intero stack backend `Supabase` (PostgreSQL, Auth/GoTrue con MFA TOTP, PostgREST, Realtime, Storage privato, Edge Runtime Deno, Kong API Gateway e Mailpit SMTP), pronto per essere distribuito su VPS in regione UE o sull'infrastruttura *on-premise* di Ateneo senza dipendere da servizi SaaS proprietari.
2. **Pipeline CI applicativa continua e sicura (`.github/workflows/ci.yml`):** automatizzare a ogni Pull Request e merge su `dev`/`main` i controlli di qualità, sicurezza, build, validazione Docker e l'esecuzione delle batterie di test (Frontend, Backend, E2E/Accessibilità), ereditando le tecniche di *hardening* già adottate in `.github/workflows/pr-docs.yml` e `.github/workflows/opencode-review.yml`.

Poiché lo sviluppo procede in modo incrementale, alcune batterie o sottoaree di test (es. `e2e/` o `frontend/src/**/tests/integration/`) non contengono ancora test eseguibili (o contengono solo file segnaposto vuoti): una pipeline rigida fallirebbe bloccando le PR o richiederebbe di disabilitare manualmente i job.

---

## 2. Driver Decisionali

* **Portabilità e autonomia (`RNF_PK_01`):** avviare l'intero stack applicativo (Supabase + Frontend PWA) con un singolo `docker compose up`, senza dipendenza dalla Supabase CLI sul nodo di rilascio.
* **Sicurezza e privacy *by design* (`RNF_A_01`, `ADR-002 §4.7`):** container Nginx non-root (`nginx-unprivileged`), disabilitazione dei log IP (`access_log off`), header HTTP di sicurezza (`CSP`, `HSTS`, `X-Frame-Options`, `nosniff`, `Referrer-Policy`) e nessun segreto cablato nel repository.
* **Hardening della supply chain CI (`actionlint` / `zizmor --pedantic`):** permessi minimi (`permissions: {}`), pinning delle GitHub Actions al commit SHA completo, `persist-credentials: false`, nessuna interpolazione `${{ ... }}` inline nei blocchi `run:` e gestione `concurrency`.
* **Parallelismo e resilienza allo stato incrementale dei test:** eseguire in parallelo le tre macroaree (`test-frontend`, `test-backend`, `test-e2e`) articolate per sottoarea (`unit`, `integration`, `system`), saltando automaticamente (`skipped`) le macroaree o sottoaree prive di test reali senza compromettere i *required status checks* della Branch Protection.

---

## 3. Opzioni Considerate

### 3.1 Impacchettamento Docker (`docker-compose.yml`)
1. **Opzione A — Stack completo autonomo (Scelta):** `docker-compose.yml` definisce sia il container `frontend` (build multi-stage Vue/Vite → Nginx unprivileged) sia l'intero stack Supabase self-hosted (10 servizi con tag versione pinnati allineati a Supabase CLI `3.5.0`, router Edge Runtime, Kong dichiarativo e runner idempotente delle migration SQL).
2. **Opzione B — Compose snello solo Frontend + Supabase CLI esterna:** `docker-compose.yml` avvia solo `frontend`, delegando il backend a `supabase start`. Riduce i file di configurazione, ma non fornisce un artefatto di deploy autonomo per VPS/Ateneo.

### 3.2 Organizzazione dei Job di Test in CI (`.github/workflows/ci.yml`)
1. **Opzione A — Architettura ibrida per macroarea e sottoarea (Scelta):** gate iniziale `quality-checks` (controllo codice + discovery file non vuoti) → **3 macroaree parallele**:
   - `test-frontend` (sottoaree: `unit`, `integration`, `system` con Vitest);
   - `test-backend` (sottoaree: `unit` Deno Edge Functions, `integration` pgTAP su Supabase CLI low-RAM);
   - `test-e2e` (comune a entrambi gli ambienti: Playwright + `@axe-core/playwright`);
   seguite dal gate finale `ci-summary` (`if: always()`).
2. **Opzione B — Suddivisione piatta per solo livello (`unit` / `integration` / `e2e`):** mescola runtime Node.js e Deno nello stesso job `unit`, riducendo la chiarezza diagnostica per macroarea.

### 3.3 Content-Security-Policy su Nginx (`frontend/nginx-security-headers.conf`)
1. **Opzione A — `script-src 'self'` rigido + `style-src 'self' 'unsafe-inline'` (Scelta):** blocca completamente script inline e `eval` (mitigazione XSS primaria a tutela delle `CryptoKey` in RAM), consentendo al contempo i fogli di stile iniettati a runtime dal motore tematico di PrimeVue v5 (`@primeuix/styled`).
2. **Opzione B — `style-src 'self'` stretto senza `'unsafe-inline'`:** comprometterebbe il rendering dinamico dei componenti PrimeVue v5 in produzione senza un'infrastruttura di nonce per-request lato server.

---

## 4. Esito della Decisione

Si adottano:
1. **Stack full-stack self-hosted in `docker-compose.yml`** (Opzione 3.1.A), accompagnato da:
   - `frontend/Dockerfile` (multi-stage `node:22-alpine` → `nginxinc/nginx-unprivileged:1.27-alpine`, porta `8080`, healthcheck `/healthz`), `frontend/nginx.conf`, `frontend/nginx-security-headers.conf` (incluso anche nelle `location` con `Cache-Control` per preservare l'ereditarietà degli header in Nginx) e `frontend/.dockerignore`;
   - `docker/kong.yml` (configurazione dichiarativa API Gateway con sostituzione sicura delle chiavi via `sed`), `docker/apply-migrations.sh` (applicazione idempotente delle migration in `supabase/migrations/` tracciata su `pharos_internal.docker_migrations` + seed opzionale) e `docker/edge-main/index.ts` (main router Supabase Edge Runtime);
   - `.env.docker.example` come unico template versionato: il file `.env.docker` **non viene tracciato su Git** (escluso da `.gitignore` via `.env.*`, con eccezione esplicita `!.env.docker.example`) e va creato in locale solo quando si avvia lo stack con `docker compose --env-file .env.docker up --build`.
2. **Pipeline CI `.github/workflows/ci.yml` con architettura ibrida a 3 macroaree parallele** (Opzione 3.2.A), attivata su `pull_request` (`dev`, `main`), `push` (`dev`, `main`) e `workflow_dispatch`:
   - **`quality-checks`:** `just lint` (`prek`: Gitleaks, CSpell, limiti dimensione, case-sensitivity), `cz check` su PR, `npm run build` (`vue-tsc` + Vite PWA), `deno check` sulle Edge Functions, `docker compose --env-file .env.docker.example config --quiet`, `docker build` del frontend e step `detect` che esporta i flag booleani per ogni macroarea e sottoarea ispezionando solo file **non vuoti** (`-size +0c` e presenza di `test(`/`it(` per `e2e/`).
   - **`test-frontend` / `test-backend` / `test-e2e` (in parallelo):** ciascun job e ciascuna sottoarea interna è condizionata al relativo output di `detect`, risultando automaticamente `skipped` in assenza di test reali.
   - **`ci-summary` (`if: always()`):** pubblica il riepilogo tabellare in `$GITHUB_STEP_SUMMARY` e funge da **unico status check obbligatorio** per la Branch Protection, accettando `success` o `skipped` sulle 3 macroaree di test e fallendo in caso di `failure` o `cancelled`.

### 4.1 Hardening della Pipeline CI (allineamento a `pr-docs.yml`)
* `permissions: {}` a livello di workflow; ogni job dichiara solo `contents: read`.
* Tutte le GitHub Actions pinnate al **commit SHA completo** con commento di versione (`actions/checkout`, `actions/setup-node`, `actions/cache`, `actions/upload-artifact`, `extractions/setup-just`, `denoland/setup-deno`, `supabase/setup-cli`).
* `persist-credentials: false` su tutti gli step di checkout.
* `timeout-minutes` espliciti su ogni job e `concurrency` con `cancel-in-progress: true`.
* Variabili di contesto passate tramite `env:` (mai interpolate direttamente in `run:`) e `set -euo pipefail` in ogni script.
* Commenti dei file DevOps e di automazione uniformati in lingua inglese.

---

## 5. Analisi Comparativa delle Opzioni

| Criterio | **Scelta adottata (Compose full-stack + CI ibrida)** | Alternative scartate |
| :--- | :--- | :--- |
| **Portabilità VPS / Ateneo (`RNF_PK_01`)** | **Alta:** un singolo `docker-compose.yml` avvia intero backend + frontend hardened senza Supabase CLI. | **Media:** compose solo-frontend richiede provisioning separato di Supabase. |
| **Chiarezza e velocità CI** | **Alta:** 3 macroaree parallele con visibilità per sottoarea (`unit`/`integration`/`system`) e auto-skip pulito. | **Media:** job monolitici o misti Node/Deno rallentano il feedback e complicano il debug. |
| **Compatibilità Branch Protection** | **Completa:** `ci-summary` gestisce in modo deterministico gli stati `skipped` senza bloccare le PR. | **Bassa:** check diretti sui singoli job condizionali o `paths-ignore` restano in stato *Pending*. |
| **Sicurezza runtime & supply chain** | **Elevata:** Nginx non-root, `access_log off`, CSP strict su script, immagini pinnate, Actions pinnate a SHA. | **Inferiore:** tag `:latest` o permessi default espongono a regressioni e supply-chain risk. |

---

## 6. Conseguenze

### Positive
* L'intera piattaforma è distribuibile ed eseguibile in modo uniforme in locale, in staging e in produzione su infrastruttura UE/Ateneo.
* Ogni PR verso `dev`/`main` verifica automaticamente qualità del codice, sicurezza (Gitleaks), build frontend/backend, configurazione Docker e tutte le batterie di test esistenti.
* L'aggiunta futura di test `frontend/.../tests/integration/*.spec.ts` o `e2e/*.spec.ts` attiva automaticamente i relativi step/job senza alcuna modifica al workflow CI.
* Nessun segreto viene mai tracciato su Git grazie alla separazione netta tra `.env.docker.example` (template) e `.env.docker` (locale, ignorato).

### Negative e Trade-off
* I tag delle immagini Supabase in `docker-compose.yml` vanno mantenuti allineati manualmente quando si aggiorna `SUPABASE_VERSION` in `scripts/setup.sh`.
* `style-src 'unsafe-inline'` in `frontend/nginx-security-headers.conf` è un trade-off accettato per PrimeVue v5; l'eventuale rimozione futura richiederà un meccanismo di nonce/hash sugli stili.

---

## 7. Conferma e Validazione

L'aderenza alla presente decisione è verificata tramite:
1. `docker compose --env-file .env.docker.example config --quiet` (validazione schema e interpolazione variabili).
2. `docker build -f frontend/Dockerfile -t pharos-frontend:ci frontend` e `nginx -t` sul container runtime unprivileged.
3. `deno check --config supabase/functions/deno.json supabase/functions/*/index.ts`.
4. `prek run --all-files` (Gitleaks, CSpell, limiti dimensione, case-sensitivity).
5. `actionlint .github/workflows/*.yml` e `zizmor --pedantic .github/workflows` (quando eseguiti in ambiente dotato dei relativi linter).
