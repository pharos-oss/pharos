# Setup dell'ambiente di sviluppo locale

Guida per configurare l'ambiente di sviluppo locale di Pharos secondo le scelte tecnologiche dell'ADR-002.
Il setup è completamente automatizzato e supporta **Windows (WSL2 Ubuntu headless)**, **macOS** e **Linux** (Debian/Ubuntu, Fedora, Arch, openSUSE), utilizzando **Docker Engine** senza Docker Desktop per ridurre il consumo di RAM.

Versioni di riferimento testate: Node.js LTS (20+ / 26 via `nvm`), Deno 2.9, Supabase CLI 3.5, Docker 29, Typst.

---

## 1. Strumenti installati automaticamente

Gli script di setup installano e configurano l'intera toolchain di progetto:

| Strumento | A cosa serve | Modalità di installazione |
| :--- | :--- | :--- |
| **Git & Git LFS** | Controllo di versione e gestione file binari/grandi | Package manager di sistema (`git lfs install` e `git lfs pull` automatici) |
| **Docker Engine & Compose** | Container locali di Supabase (DB, Auth, Mailpit) | Nativo su WSL2/Linux; headless via **Colima** + plugin CLI `docker compose` su macOS |
| **Node.js (LTS)** | Frontend Vue 3 + Vite, Vitest e Playwright | Unificato via **`nvm`** su macOS, Linux e WSL2 |
| **Deno** | Esecuzione e test delle Edge Functions | Installer ufficiale su Linux/WSL2; Homebrew su macOS |
| **Supabase CLI** | Stack locale e test pgTAP del database | Binario universale `.tar.gz` in `~/.local/bin` su Linux/WSL2; Homebrew su macOS |
| **`just` e `prek`** | Task runner e hook Git pre-commit (ortografia, file size, commit) | Binari locali in `~/.local/bin` su Linux/WSL2; Homebrew su macOS |
| **Typst** | Compilazione della documentazione di progetto (`docs/`) | Binario statico ufficiale in `~/.local/bin` su Linux/WSL2; Homebrew su macOS |
| **Liberation Sans** | Font tipografico richiesto dai template Typst di Pharos | Pacchetto nativo di sistema su Linux/WSL2; Homebrew Cask (`font-liberation`) su macOS |

---

## 2. Configurazione iniziale per sistema operativo

### Windows (WSL2 Headless + Ubuntu, senza Docker Desktop)

Su Windows tutto l'ambiente gira dentro **WSL2 (Ubuntu)** con Docker Engine nativo e un limite massimo di RAM/CPU configurato in `%UserProfile%\.wslconfig`, evitando il sovraccarico di Docker Desktop.

1. **Avvia il bootstrap Windows:** apri **PowerShell come Amministratore** nella cartella degli script (o del repository) ed esegui:
   ```powershell
   .\scripts\setup.ps1
   ```
   - **Se WSL2/Ubuntu non è ancora installato:** lo script lo installa, crea `.wslconfig` (tetto RAM 3 GB su PC da 8 GB, 4 GB su PC superiori) e installa l'estensione WSL per VS Code. Riavvia Windows se richiesto, apri **Ubuntu** dal menu Start per creare utente/password Linux, poi rilancia `.\scripts\setup.ps1`.
   - **Se WSL2/Ubuntu è già presente:** lo script avvia automaticamente `setup.sh` dentro Ubuntu e installa Docker Engine e l'intera toolchain.
2. **Riavvio unico WSL2 (per `systemd` e gruppo `docker`):** al termine della prima esecuzione, da PowerShell esegui:
   ```powershell
   wsl --shutdown
   ```
3. **Clona il repository nel filesystem Linux:** apri il terminale **Ubuntu** e clona il progetto nella tua home Linux (**mai** sotto `/mnt/c/`, per evitare cali di prestazioni ed errori di permessi):
   ```bash
   mkdir -p ~/projects && cd ~/projects
   git clone --recurse-submodules https://github.com/pharos-oss/pharos.git
   cd pharos
   ```
   *(Se hai già clonato il repository senza `--recurse-submodules`, scarica i sottomoduli con `git submodule update --init --recursive`.)*

4. **Completa il setup del repository** (oggetti Git LFS, hook Git, pacchetti `frontend` e Playwright):
   ```bash
   ./scripts/setup.sh
   ```
5. **Sviluppo quotidiano:** lancia `code .` dal terminale Ubuntu per aprire VS Code connesso direttamente a WSL2. Le porte locali (es. `localhost:5173`) vengono inoltrate automaticamente ai browser di Windows.

---

### macOS

Prerequisito: [Homebrew](https://brew.sh) installato.

Dalla radice del repository:

```bash
./scripts/setup.sh
```

Lo script installa i tool di sistema tramite Homebrew (`docker`, `docker-compose`, `colima`, `deno`, `supabase`, `just`, `prek`, `git-lfs`, `typst` e il font `font-liberation`), collega il plugin CLI v2 `docker compose`, avvia **Colima** (`--cpu 2 --memory 4`) configurando `DOCKER_HOST`, installa **Node.js LTS tramite `nvm`**, sincronizza gli oggetti Git LFS (`git lfs pull`), attiva gli hook Git e installa le dipendenze `frontend` e Playwright.

Al termine, **apri un nuovo terminale** (oppure esegui `exec $SHELL -l`) per caricare `nvm` e la variabile `DOCKER_HOST` di Colima.

> **Uso quotidiano su macOS:** dopo un riavvio del Mac, assicurati che Docker Engine sia attivo con `colima start` prima di lanciare Supabase. A fine sessione puoi liberare memoria con `colima stop`.

---

### Linux (nativo, non-WSL)

Supporta automaticamente `apt` (Ubuntu/Debian), `dnf` (Fedora/RHEL), `pacman` (Arch) e `zypper` (openSUSE).

Dalla radice del repository:

```bash
./scripts/setup.sh
```

Lo script installa le dipendenze di sistema (inclusi `git-lfs`, `xz` e il font **Liberation Sans**), Docker Engine nativo, Deno, Supabase CLI, `just`, `prek`, Typst (binario statico ufficiale), Node.js LTS tramite `nvm`, sincronizza gli oggetti Git LFS, attiva gli hook Git e installa `frontend` + Playwright. Per tutti gli strumenti installati al di fuori del package manager di sistema (`~/.local/bin`, `~/.deno/bin`, `~/.nvm`), aggiorna automaticamente e in modo persistente la variabile `PATH` nei profili della shell (`.bashrc`, `.zshrc`, `.profile` e Fish).

Al termine, **apri un nuovo terminale** (oppure esegui `exec $SHELL -l`) per applicare il nuovo `PATH`, `nvm` e i permessi del gruppo `docker`.

---

### Aggiornamento dei sottomoduli Git e dei file LFS

Quando vengono aggiornati i riferimenti ai sottomoduli nel repository principale (es. template condivisi o cartelle collegate) o nuovi asset gestiti con Git LFS, allinea i contenuti in locale con:

```bash
git submodule update --init --recursive
git lfs pull
```

---

### Verifica dell'installazione (tutti gli OS)

Apri un nuovo terminale (su Windows: **Ubuntu**) e verifica che tutti i comandi e il font rispondano senza errori:

```bash
git --version && git lfs version && docker --version && docker compose version && docker ps && node -v && deno --version && supabase --version && just --version && prek --version && typst --version && typst fonts | grep -i "Liberation Sans"
```

---

## 3. Frontend

Le dipendenze e i browser di Playwright vengono già installati da `./scripts/setup.sh`. Se in seguito vengono aggiunti nuovi pacchetti in `frontend/package.json`, aggiorna con:

```bash
cd frontend
npm install
```

Comandi principali (da eseguire in `frontend/`):

| Comando | Cosa fa |
| :--- | :--- |
| `npm run dev` | Avvia il server di sviluppo su `http://localhost:5173` |
| `npm run test` | Esegue i test unitari (Vitest) |
| `npm run build` | Esegue il type-check TypeScript e genera la build PWA |

---

## 4. Supabase locale

Assicurati che Docker Engine sia attivo (`docker ps` senza errori), poi dalla radice del repository:

```bash
supabase start
supabase status
```

La prima esecuzione scarica le immagini Docker e richiede qualche minuto. `supabase status` stampa gli URL e le chiavi **locali** (incluso l'indirizzo del server SMTP locale **Mailpit/Inbucket** per ispezionare le notifiche email opt-in).

### Edge Function ed e-mail di notifica in locale

Le notifiche e-mail (opt-in) partono dalle Edge Function, che in locale vanno avviate a parte e leggono le variabili da `supabase/functions/.env` (copialo da `supabase/functions/.env.example` e compila le chiavi con i valori di `supabase status`). Le e-mail non escono davvero: arrivano in **Mailpit**, consultabile su `http://127.0.0.1:54324`.

Le funzioni non risolvono i nomi dei container Docker, quindi `SMTP_HOST` deve essere l'IP di Mailpit, che cambia a ogni `supabase stop` / `supabase start`. Il comando seguente lo aggiorna in automatico e poi avvia le funzioni (lascia il terminale aperto):

```bash
just funzioni
```

### Modalità leggera (risparmio RAM)

Se stai lavorando su un portatile con risorse limitate e non ti serve l'interfaccia web **Supabase Studio** o i moduli di analytics (usando ad esempio un client SQL leggero o l'estensione PostgreSQL di VS Code), avvia Supabase escludendo i servizi opzionali senza modificare `supabase/config.jsonc`:

```bash
supabase start --exclude studio,logflare,vector
```

Per spegnere tutti i container e liberare RAM a fine sessione:

```bash
supabase stop
```

---

## 5. Test

| Livello | Comando (dalla radice) | Prerequisiti |
| :--- | :--- | :--- |
| **Unità frontend (Vitest)** | `cd frontend && npm run test` | Nessuno |
| **Edge Functions (Deno)** | `deno test supabase/functions/` | Nessuno |
| **Database (pgTAP)** | `supabase test db` | `supabase start` attivo |
| **E2E (Playwright)** | `cd frontend && npx playwright test` | Stack locale avviato |

Con Supabase CLI 3.x i test del database si trovano in `supabase/tests/*_test.sql` e la configurazione locale in `supabase/config.jsonc`.

---

## 6. Struttura delle cartelle

| Cartella | Contenuto |
| :--- | :--- |
| `frontend/` | Applicazione Vue 3 + TypeScript (PWA) e test Vitest/Playwright |
| `supabase/functions/` | Edge Functions (Deno) |
| `supabase/tests/` | Test del database (pgTAP) |
| `scripts/` | Script di bootstrap (`setup.ps1` per Windows, `setup.sh` per WSL2/macOS/Linux) |
| `docs/` | Documentazione di progetto (Typst) |

---

## 7. Problemi comuni

- **`permission denied` sul socket Docker (`/var/run/docker.sock`) su Linux/WSL2:** i permessi del gruppo `docker` richiedono una nuova sessione. Su Linux esegui `exec $SHELL -l` (o riapri il terminale); su WSL2 esegui `wsl --shutdown` da PowerShell e riapri Ubuntu.
- **`Cannot connect to the Docker daemon`:**
  - **macOS:** avvia Colima con `colima start` e verifica che `DOCKER_HOST` punti a `unix://$HOME/.colima/default/docker.sock` (riapri il terminale o esegui `exec $SHELL -l`).
  - **WSL2:** verifica che `/etc/wsl.conf` contenga `[boot]` e `systemd=true`, poi esegui `wsl --shutdown` in PowerShell e riapri Ubuntu.
  - **Linux:** avvia il servizio con `sudo systemctl enable --now docker`.
- **Errore "Repository is located on a Windows mount (`/mnt/...`)" su WSL2:** il progetto è stato clonato sul disco Windows. Spostalo nella home Linux (es. `~/projects/pharos`) e rilancia `./scripts/setup.sh`.
- **Comandi non trovati (`supabase`, `just`, `prek`, `deno`, `typst`, `nvm`/`node`) dopo `./scripts/setup.sh`:** apri un nuovo terminale oppure esegui `exec $SHELL -l` per caricare il `PATH` aggiornato e `nvm`.
- **Typst non rileva il font `Liberation Sans`:** su Linux rigenera la cache dei font con `fc-cache -f`; su macOS verifica l'installazione del cask con `brew install --cask font-liberation`.
- **File binari/immagini risultano puntatori testuali Git LFS:** esegui `git lfs install && git lfs pull` dalla radice del repository.
- **Playwright segnala librerie di sistema mancanti su Linux non-Ubuntu (Fedora/Arch/openSUSE):** l'opzione `--with-deps` è automatica solo su distro `apt`; installa le librerie browser richieste (`nss`, `gtk3`, `alsa-lib`) tramite il package manager della tua distribuzione.
- **`command not found: supabase` o errore sui Command Line Tools su macOS:** aggiorna i Command Line Tools da *Impostazioni di Sistema → Aggiornamento Software*, oppure esegui `sudo rm -rf /Library/Developer/CommandLineTools && sudo xcode-select --install` e rilancia `./scripts/setup.sh`.
- **`supabase start` fallisce con "port is already allocated" o "address already in use" (porta 54321):** un altro processo occupa la porta. Individualo con `lsof -i :54321` (o `ss -tulpn | grep 54321` su Linux) e chiudilo. In alternativa modifica **solo in locale** la porta `api` in `supabase/config.jsonc` senza includere la modifica nei commit.
- **`supabase test db` risponde "No tests run":** il file di test è vuoto o nel percorso sbagliato; verifica che si trovi in `supabase/tests/` con suffisso `_test.sql` e che contenga `plan(N)` e almeno un test.
- **Commit rifiutato per parole sconosciute (CSpell):** aggiungi il termine tecnico a `words` in `.cspell.json`, oppure il percorso a `ignorePaths` se si tratta di file generati.