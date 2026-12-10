# pharos

## Tools del Progetto

L'ecosistema di Pharos si basa su strumenti moderni e leggeri:

* **[Just](https://just.systems/) (`just`)**: Un task runner scritto in Rust. Funge da orchestratore per i comandi. Invece di ricordare lunghi comandi da terminale, utilizziamo ricette semplici e standardizzate.
* **[prek](https://github.com/jdx/prek)**: Un orchestratore di Git Hook ultraleggero. Controlla automaticamente ogni commit prima del salvataggio.
* **[CSpell](https://cspell.org)**: Un correttore ortografico orientato al codice. Verifica che non ci siano refusi nei documenti Typst, ignorandone la sintassi. Viene eseguito in background da `prek`.
* **[Commitizen](https://commitizen-tools.github.io/commitizen/)**: Uno strumento che impone le regole dei *Conventional Commits* (es. `feat: aggiunta sezione`, `fix: corretto refuso`). Viene eseguito in background da `prek`.
* **[Typst](https://typst.app/)**: Il compilatore documentale super-veloce che trasforma i nostri file sorgente (`.typ`) in PDF.

---

## Setup Iniziale

Per iniziare a contribuire, è necessario configurare gli hook locali. Sono stati preparati degli script automatici per facilitare questo processo.

**⚠️ Importante:** Gli script devono essere eseguiti rimanendo nella **root (cartella principale) del progetto**.

### Utenti macOS e Linux (Terminale)
```bash
chmod +x scripts/setup.sh

./scripts/setup.sh
```

**Post-Setup per Linux/macOS:**
Se lo script ha dovuto installare manualmente `just` o `prek` (senza usare `brew`), questi sono stati scaricati nelle tue cartelle utente locali (`~/bin` e `~/.local/bin`). 
Per poterli usare, **devi assicurarti che queste cartelle siano nel tuo `PATH` permanente**. 

Aggiungi queste due righe in fondo al file di configurazione della tua shell (`~/.bashrc` oppure `~/.zshrc`):
```bash
export PATH="$PATH:$HOME/bin"
export PATH="$PATH:$HOME/.local/bin"
```
Salva il file e ricarica il terminale (oppure esegui `source ~/.bashrc` / `source ~/.zshrc`).

### Utenti Windows (PowerShell)
```powershell
.\scripts\setup.ps1
```

*(Lo script verificherà l'installazione dei binari e attiverà gli hook di `prek`. Non sono necessarie configurazioni manuali del PATH, Winget se ne occuperà automaticamente).*

---

## Flusso di Lavoro (Just Commands)

Una volta completato il setup, questi saranno i comandi utilizzabili:
> **Note per utenti Windows:** Utilizzate **Git Bash** o **WSL** per eseguire i comandi `just`. Evitate il Prompt dei Comandi (CMD) o PowerShell, poiché non riconoscono nativamente la sintassi Unix usata nel nostro `justfile`.

| Comando | Descrizione | Esempio |
|---------|-------------|---------|
| `just build <nome_doc>` | Compila un singolo documento specifico. | `just build rad` |
| `just build-all` | Compila massivamente tutti i documenti Typst in `docs/`. | `just build-all` |
| `just watch <nome_doc>` | Avvia la compilazione con live-reload a ogni salvataggio. | `just watch sdd` |
| `just lint` | Forza l'esecuzione manuale dei controlli di qualità sui file. | `just lint` |
| `just clean` | Svuota la cartella di output, eliminando i PDF generati. | `just clean` |
| `just docker-up` | Avvia l'intero stack Docker (Supabase + Frontend PWA) e mostra gli URL pronti. | `just docker-up` |
| `just docker-down` | Ferma tutti i container dello stack Docker. | `just docker-down` |
| `just` | Mostra a schermo la lista di tutti i comandi disponibili. | `just` |

---

## Avvio Full-Stack con Docker Compose (Demo)

Per avviare l'intero stack (PostgreSQL, Auth, REST, Realtime, Storage, Edge Functions, Mailpit e Frontend PWA) senza avviare la CLI `supabase`:

> **Attenzione alle porte:** se hai già avviato lo stack locale con `supabase start`, fermalo prima con `supabase stop` per evitare conflitti sulla porta `54322` (oppure cambia `DB_PORT` in `.env.docker`).

### 1. Configurazione di `.env.docker`
1. Crea il file locale partendo dal template:
   ```bash
   cp .env.docker.example .env.docker
   ```
2. Compila le variabili obbligatorie in `.env.docker`:
   - `POSTGRES_PASSWORD`: password del DB locale (es. `postgres` su un volume nuovo).
   - `JWT_SECRET`, `ANON_KEY` e `SERVICE_ROLE_KEY`: devono essere **firmati con lo stesso `JWT_SECRET`** (puoi usare i valori di `supabase status -o env` oppure il comando Node indicato in `.env.docker.example`). Non esportare vecchie chiavi nella shell corrente prima di lanciare `docker compose`, perché le variabili d'ambiente della shell prevalgono su `--env-file`.
   - `VITE_CDF_PUBLIC_KEY_SPKI` e `VITE_CDF_KEY_VERSION_ID`: per lo sviluppo locale (`APPLY_SEED=true`), copia entrambi i valori da `frontend/.env.example` (vengono incorporati nel bundle Vite durante il build Docker).

### 2. Avvio e arresto
```bash
just docker-up      # oppure: docker compose --env-file .env.docker up -d --build --wait
just docker-down    # ferma i container
```

Servizi esposti di default:
* **Frontend PWA:** `http://localhost:8080`
* **Supabase API (Kong):** `http://localhost:54321`
* **Mailpit UI (e-mail locali):** `http://localhost:54324`
* **PostgreSQL:** `127.0.0.1:54322`

> **Consigli pratici:**
> - Se cambi `POSTGRES_PASSWORD`, `JWT_SECRET` o aggiorni `supabase/seed.sql` su un ambiente già avviato in precedenza, resetta il volume DB con `docker compose --env-file .env.docker down -v` prima di `just docker-up`.
> - Dopo una modifica a `ANON_KEY` o `VITE_CDF_PUBLIC_KEY_SPKI`, ricostruisci il frontend (`docker compose --env-file .env.docker up -d --build frontend`) e svuota i dati del sito nel browser (DevTools → *Application* → *Storage* → *Clear site data*) per evitare che il Service Worker PWA serva il vecchio bundle.

### 3. Credenziali di test e flusso demo (`APPLY_SEED=true`)
Password comune a tutti gli account di seed: **`PharosTest2026!`**

| Ruolo | E-mail | Credenziale aggiuntiva di sblocco |
|-------|--------|-----------------------------------|
| **Utente (con Diario pronto)** | `giulia.rossi@studenti.unisa.it` | Passphrase Diario: `DiarioDemo2026!` |
| **Utente (senza Diario)** | `marco.verdi@studenti.unisa.it` | Creazione nuovo Diario al primo accesso |
| **Consigliere di Fiducia (`CDF`)** | `elena.bianchi@unisa.it` | Passphrase Keystore: `PharosSblocco2026-Demo` |
| **Audit / DPO** | `dpo.audit@unisa.it` | — |

> **Nota sul flusso E2EE utente ↔ CDF:** affinché l'utente possa decifrare le note visibili del CDF e la nota conclusiva della pratica, deve **sbloccare il Diario prima di inviare una nuova segnalazione nella stessa sessione** (in questo modo la copia della chiave viene salvata cifrata per l'utente; la pratica di seed `PH-2026-DEMO01` è inserita via SQL ed è priva di copia chiave utente).

---

## Regole di Qualità e Commit

Ad ogni `git commit`, `prek` verifica automaticamente i file modificati.

### 1. Formato dei Messaggi di Commit
Vengono utilizzati i *Conventional Commits*. Il formato richiesto è:
`<tipo>(<ambito>): <descrizione>` (l'ambito tra parentesi è facoltativo).

* **Tipi ammessi:** `feat`, `fix`, `docs`, `chore`, `refactor`, `ci`.
* **Esempi:** `docs(rad): aggiunta sezione requisiti` oppure `fix(sdd): corretto diagramma`.

### 2. Vincoli sui File e Ortografia
* **Dimensioni massime:** 1 MB sia per le immagini (`.png`, `.jpg`, `.svg`, ecc.) che per gli altri file.
* **Nomenclatura:** Bloccati i file che differiscono solo per maiuscole/minuscole o non validi su Windows.
* **Dizionario (CSpell):** Se un acronimo corretto o un termine tecnico viene segnalato come errore, va aggiunto alla lista `"words"` nel file `.cspell.json` nella root del progetto.

---

## CI/CD su GitHub Actions (Diff-Driven)

La remota ottimizza i tempi di esecuzione analizzando automaticamente i file modificati (`git diff`), indipendentemente dal titolo della Pull Request:

1. **Compilazione Mirata:** Se si modifica solo file dentro una cartella specifica (es. `docs/rad/`), la pipeline compila esclusivamente quel documento.
2. **Compilazione Massiva:** Se si modifica template condivisi o configurazioni globali (es. `justfile`), la pipeline forza la ricompilazione di tutti i PDF per prevenire regressioni.
3. **Skip Compilazione:** Se i commit riguardano esclusivamente l'infrastruttura di codice o script fuori dall'ambito documentale, la generazione di Typst viene saltata per risparmiare risorse.