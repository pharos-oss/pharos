# Setup dell'ambiente di sviluppo locale

Guida per configurare l'ambiente di sviluppo di Pharos in locale, con le tecnologie scelte nell'ADR-002.
Testata su macOS (Apple Silicon). Versioni usate nella verifica: Node 26, Deno 2.9, Supabase CLI 3.5, Docker 29.

## 1. Prerequisiti

| Strumento | A cosa serve | Installazione su macOS |
| :--- | :--- | :--- |
| Git | controllo di versione | già presente (`git --version`) |
| Node.js (LTS) | frontend Vue 3 + Vite e test | `brew install node` |
| Docker Desktop | ambiente locale di Supabase | `brew install --cask docker` (poi aprire l'app) |
| Deno | test delle Edge Functions | `brew install deno` |
| Supabase CLI | ambiente locale, test del database | `brew install supabase/tap/supabase` |

Verifica:

```bash
node -v && git --version && deno --version && supabase --version && docker --version
```

Docker Desktop deve essere **acceso** (icona della balena ferma) prima di avviare Supabase.

## 2. Hook di Git (una sola volta)

Dalla radice della repo:

```bash
./scripts/setup.sh
```

Installa `just` e `prek` e attiva i controlli che girano a ogni commit (ortografia, dimensione file, formato del messaggio).

## 3. Frontend

```bash
cd frontend
npm install
npx playwright install
```

Comandi utili (sempre da `frontend/`):

| Comando | Cosa fa |
| :--- | :--- |
| `npm run dev` | avvia il sito su `http://localhost:5173` |
| `npm run test` | esegue i test unitari (Vitest) |
| `npm run build` | controlla i tipi e produce la build PWA |

## 4. Supabase locale

Dalla radice della repo (Docker acceso):

```bash
supabase start
supabase status
```

La prima volta scarica diverse immagini e può richiedere alcuni minuti. `supabase status` mostra gli URL e le chiavi **locali**.
Per spegnere l'ambiente: `supabase stop`.

## 5. Test

| Livello | Comando (dalla radice) |
| :--- | :--- |
| Unità frontend | `cd frontend && npm run test` |
| Edge Functions | `deno test supabase/functions/` |
| Database (pgTAP) | `supabase test db` (Supabase acceso) |

Con la CLI 3.x i test del database stanno in `supabase/tests/*_test.sql` e la configurazione in `supabase/config.jsonc`.

## 6. Struttura delle cartelle

| Cartella | Contenuto |
| :--- | :--- |
| `frontend/` | applicazione Vue 3 + TypeScript (PWA) |
| `supabase/functions/` | Edge Functions (Deno) |
| `supabase/tests/` | test del database (pgTAP) |
| `docs/` | documentazione di progetto (Typst) |

## 7. Problemi comuni

- **`command not found: supabase` o errore sui Command Line Tools durante `brew install`:** aggiornare i Command Line Tools da Impostazioni di Sistema, Aggiornamento Software, oppure con `sudo rm -rf /Library/Developer/CommandLineTools && sudo xcode-select --install`, poi ripetere l'installazione.
- **`supabase start` fallisce con "port is already allocated" o "address already in use" (porta 54321):** un altro programma occupa la porta. Individuarlo con `lsof -i :54321` e chiuderlo. In alternativa, cambiare **solo in locale** la porta `api` in `supabase/config.jsonc`, senza includere la modifica nel commit.
- **`supabase test db` risponde "No tests run":** il file di test è vuoto o nel percorso sbagliato; controllare che sia in `supabase/tests/` e che contenga `plan(N)` e almeno un test.
- **Il commit viene rifiutato per parole sconosciute (CSpell):** aggiungere il termine tecnico a `words` in `.cspell.json`, oppure il percorso a `ignorePaths` se si tratta di file generati.
