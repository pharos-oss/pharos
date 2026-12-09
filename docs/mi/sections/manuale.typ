#import "../../templates/common.typ": table-style, palette-primary

= A cosa serve questa guida
Questa guida spiega come far partire Pharos sul tuo computer. Bastano Docker, Git e pochi comandi: database, servizi e sito web partono insieme, dentro dei contenitori (container) già pronti. Non devi installare nient'altro.

= Cosa ti serve
- Un computer in cui funzioni Docker (Linux, oppure macOS con Docker Desktop o Colima), con almeno 2 CPU, 8 GB di RAM e 15 GB di spazio libero.
- *Docker Engine* con il plugin *Docker Compose* (versione 2 o successiva) e *Git*. Su Linux il tuo utente deve poter usare Docker senza `sudo`: se non è così, esegui `sudo usermod -aG docker $USER` e riapri il terminale.
- Il programma `openssl`, già presente su Linux e macOS.
- Una connessione a Internet per il primo avvio, che scarica tutto il necessario.

= Come installare e avviare Pharos
+ Scarica il progetto ed entra nella cartella:
  ```bash
  git clone https://github.com/pharos-oss/pharos.git
  cd pharos
  ```
+ Crea il file con le impostazioni e le chiavi di sicurezza locali. Copia e incolla questo blocco intero nel terminale: genera chiavi nuove, valide solo sul tuo computer, e le scrive in un file chiamato `.env.docker`.
  ```bash
  cp .env.docker.example .env.docker
  JWT=$(openssl rand -hex 32)
  b64() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
  firma() {
    H=$(printf '{"alg":"HS256","typ":"JWT"}' | b64)
    P=$(printf '{"role":"%s","iss":"supabase","iat":1700000000,"exp":4800000000}' "$1" | b64)
    S=$(printf '%s.%s' "$H" "$P" | openssl dgst -sha256 -hmac "$JWT" -binary | b64)
    echo "$H.$P.$S"
  }
  ANON=$(firma anon)
  SERVICE=$(firma service_role)
  sed -i.bak "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=postgres|" .env.docker
  sed -i.bak "s|^JWT_SECRET=.*|JWT_SECRET=$JWT|" .env.docker
  sed -i.bak "s|^ANON_KEY=.*|ANON_KEY=$ANON|" .env.docker
  sed -i.bak "s|^SERVICE_ROLE_KEY=.*|SERVICE_ROLE_KEY=$SERVICE|" .env.docker
  rm -f .env.docker.bak
  ```
+ Avvia tutto con un solo comando:
  ```bash
  docker compose --env-file .env.docker up -d --build --wait
  ```
  Il primo avvio richiede alcuni minuti. Quando il comando finisce senza errori, Pharos è pronto.

+ Apri il browser su `http://localhost:8080`.

#[
  #set par(justify: false)
  Per spegnere Pharos scrivi `docker compose --env-file .env.docker down`; per riaccenderlo ripeti il comando del punto 3 (le chiavi del punto 2 si creano una volta sola). Se hai installato il programma `just`, gli stessi comandi sono `just docker-up` e `just docker-down`.
]

Pharos usa queste porte, che devono essere libere: `8080` (sito), `54321` (servizi), `54322` (database), `54324` (e-mail di prova).

= Impostazioni opzionali
Di solito non serve cambiare nulla. Se vuoi personalizzare qualcosa, modifica le righe che ti interessano nel file `.env.docker` e riavvia Pharos.

#[
#set par(justify: false)
#table(
  columns: (1.6fr, 2.4fr),
  ..table-style(palette-primary),
  inset: 6pt,
  align: (col, row) => if row == 0 { center + horizon } else { left + horizon },
  table.header([*Impostazione*], [*A cosa serve (valore predefinito)*]),
  [`FRONTEND_PORT`, `API_PORT`, `DB_PORT`, `MAILPIT_UI_PORT`], [Porte usate sul tuo computer (`8080`, `54321`, `54322`, `54324`). Cambiale solo se sono già occupate.],
  [`SMTP_ADMIN_EMAIL`, `SMTP_SENDER_NAME`], [Indirizzo e nome del mittente delle e-mail di notifica ("Servizi Digitali di Ateneo").],
  [`VITE_ALLOWED_EMAIL_DOMAINS`], [Domini e-mail ammessi (`studenti.unisa.it,unisa.it`).],
  [`VITE_PANIC_EXIT_URL`], [Pagina a cui porta il pulsante di uscita rapida (`https://www.google.it`).],
  [`APPLY_SEED`], [Con `true` all'avvio vengono creati gli account e i dati di prova descritti qui sotto. Mettilo a `false` per un uso reale.],
)
]

Dopo aver cambiato `VITE_ALLOWED_EMAIL_DOMAINS` o `VITE_PANIC_EXIT_URL` il sito va ricostruito: scrivi di nuovo il comando del punto 3.

= Account di prova

All'avvio vengono creati quattro account per provare Pharos, tutti con password `PharosTest2026!`: 

- `giulia.rossi@studenti.unisa.it` (utente con il diario già creato), 
- `marco.verdi@studenti.unisa.it` (utente senza diario, per vedere come si crea), 
- `elena.bianchi@unisa.it` (Consigliere di Fiducia) 
- `dpo.audit@unisa.it` (responsabile della protezione dei dati).

Si entra dalla pagina *Accedi a Pharos*, scrivendo e-mail e password.

Per provare tutto il percorso servono anche queste chiavi di prova:

- *Consigliere di Fiducia:* al primo accesso Pharos mostra un codice QR da inquadrare con un'app di autenticazione (ad esempio Google Authenticator); poi chiede il codice a 6 cifre. Per leggere le segnalazioni va sbloccata la chiave con la passphrase `PharosSblocco2026-Demo`.

- *Utente (Giulia):* il diario di prova si sblocca con la password `DiarioDemo2026!`. Un nuovo utente invece crea il proprio diario al primo accesso e salva la chiave di recupero che Pharos mostra una sola volta.

Le e-mail di notifica non arrivano in una vera casella: per vederle apri `http://localhost:54324`, dove Pharos le raccoglie a scopo di prova.
