#import "../../templates/common.typ": table-style, palette-primary

= Esigenze ambientali <esigenze_ambientali>

La presente sezione specifica i requisiti ambientali necessari all'esecuzione dei *48 casi di test di sistema* (`TC-SYS-101`--`TC-SYS-409`): configurazioni hardware, software e di rete, strumenti di supporto, simulazioni delle dipendenze e dati di popolamento iniziale. Non sostituisce la sezione _Materiale di testing_ del `TP_Pharos`, che definisce l'ambiente standard di verifica: la integra con quanto serve ai singoli casi e ne evidenzia gli scostamenti (@scostamenti_ambiente). I riferimenti per versioni e configurazione sono gli stessi riportati nelle schede dei casi (_Versioni e configurazione_).

== Ambiente di esecuzione e requisiti minimi <ambiente_esecuzione>

I casi di test di sistema sono eseguiti sullo stack locale containerizzato dell'MVP, sulla workstation del team o su un _runner_ della pipeline CI, come previsto dal `TP_Pharos`. Non è richiesto alcun ambiente cloud: lo _staging_ UE e la produzione sono condizionali al rilascio post-MVP e non sono necessari per questi casi.

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (22%, 40%, 38%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: left + horizon,
    table.header([*Categoria*], [*Requisito*], [*Note*]),
    [*Hardware*], [CPU a 4 o più vCPU (x86-64 o ARM64); RAM ≥ 8 GB (16 GB consigliati in locale); disco libero ≥ 10 GB.], [Valori minimi del `TP_Pharos`. Sostengono i container dello stack, il server di sviluppo e il browser dei test.],
    [*Sistema operativo e container*], [Linux, macOS o Windows con WSL2; Docker Engine e Docker Compose v2.], [Su macOS il motore Docker può essere fornito da un'alternativa a Docker Desktop (vedi `SETUP.md`).],
    [*Runtime*], [Node.js 22 LTS con npm; Deno `2.1.4` (versione della pipeline CI).], [In locale può essere presente una versione di Deno più recente: per confrontare i risultati con la CI fa fede `2.1.4`.],
    [*Backend locale*], [Supabase CLI `3.5.0` (`supabase start`) con PostgreSQL 15, Auth con MFA TOTP, PostgREST, Realtime, Storage privato, Edge Runtime e Mailpit.], [Configurazione di riferimento del `TP_Pharos` e delle schede dei casi. Alternativa: `docker-compose.yml` del repository (@alternativa_compose).],
    [*Frontend*], [PWA Vue 3 / TypeScript con Vite e PrimeVue, servita in sviluppo (`npm run dev`) o come _build_ (`npm run build`).], [Necessaria a tutti i casi scritti come flussi da interfaccia (aree invio segnalazione, richiesta integrazioni, chiusura e notifiche, compresa la campanella in tempo reale).],
    [*Strumento di test*], [Playwright (`@playwright/test` 1.50 o successivo) con i browser installati (`npx playwright install`).], [Vedi @scostamenti_ambiente sui browser configurati.],
  )
]

=== Servizi, porte e variabili <servizi_porte>

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (30%, 22%, 48%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: left + horizon,
    table.header([*Servizio*], [*Porta locale*], [*Uso nei casi di test*]),
    [API Supabase (Edge Functions su `/functions/v1/`, PostgREST, Auth)], [`54321`], [Chiamate alle funzioni `pratica-prendi-in-carico`, `pratica-aggiorna-stato`, `pratica-chiudi`, `invia-segnalazione` e `notifica-invia-cieca`; autenticazione degli utenti di prova.],
    [PostgreSQL], [`54322`], [Verifica degli effetti sui dati (`pratica`, `storico_transizione`, `voce_audit`, `esito_pratica`, `nota_cdf`, `notifica`).],
    [Mailpit (interfaccia e API HTTP)], [`54324`], [Lettura delle e-mail recapitate (`/api/v1/messages`) e svuotamento della casella prima di ogni caso.],
    [Frontend], [`5173` (sviluppo)], [Esecuzione dei casi da interfaccia (tutte le aree).],
  )
]

Le chiavi di accesso (anonima e _service role_) sono quelle dell'istanza locale e non sono mai di produzione; vanno fornite ai test come variabili d'ambiente e non vanno inserite nel repository. Le Edge Functions leggono la configurazione SMTP da `supabase/functions/.env` (`SMTP_HOST`, `SMTP_PORT`): in locale non risolvono i nomi dei container, quindi `SMTP_HOST` deve contenere l'indirizzo IP corrente di Mailpit, che cambia a ogni riavvio dello stack. Lo script `just funzioni` lo aggiorna prima di avviare le funzioni.

== Strumenti di supporto, simulazioni e dati di popolamento <strumenti_dati>

=== Dati di popolamento iniziale

Il comando `supabase start` e il file `supabase/seed.sql` caricano esclusivamente dati sintetici (nessun dato personale reale): un `UTENTE` con diario creato e _opt-in_ e-mail attivo, un secondo `UTENTE` con _opt-in_ disattivo, un `CDF` attivo con keystore di prova e un account `AUDIT_AUTORIZZATO`, più una pratica in stato `INVIATA` con la relativa segnalazione. Le credenziali di prova sono quelle indicate nel file di seed. Il secondo `UTENTE` serve a verificare l'isolamento tra utenti e il comportamento con _opt-in_ disattivo.

Per le aree richiesta di integrazioni, chiusura e notifiche, ogni caso richiede una pratica nello stato indicato dal Test Frame (`INVIATA`, `PRESA_IN_CARICO`, `IN_LAVORAZIONE`, `IN_ATTESA_INTEGRAZIONI`, `CHIUSA`, `ARCHIVIATA`). Tali pratiche non sono nel seed: sono create dal test con la chiave _service role_, assegnate al `CDF` di prova (tranne `INVIATA`) e con `sola_lettura` coerente con lo stato. Ogni caso usa una pratica nuova, per non dipendere dall'esito dei casi precedenti.

=== Strumenti e simulazioni per area

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (20%, 46%, 34%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: left + horizon,
    table.header([*Area (casi)*], [*Strumenti e simulazioni richiesti*], [*Dipendenze simulate*]),
    [Invio segnalazione (`TC-SYS-101`--`112`)], [Browser Playwright con Web Crypto API e IndexedDB reali; simulazione di assenza di rete (`setOffline`) e intercettazione delle richieste per forzare l'errore `5xx` di `invia-segnalazione` (`TC-SYS-110`); file di prova per gli allegati conformi e non conformi (oltre 50 MB o formato non ammesso, `TC-SYS-112`).], [Storage privato locale; nessuna e-mail reale.],
    [Richiesta integrazioni (`TC-SYS-201`--`211`)], [Token del `CDF` con secondo fattore completato: il `CDF` di prova richiede un fattore TOTP da registrare via API e confermare con un codice calcolato dal segreto, perché le funzioni rifiutano le sessioni senza MFA; token di un `UTENTE` per i casi RBAC (`TC-SYS-209`); payload cifrati di prova con IV a 96 bit e un payload in chiaro per `TC-SYS-211`.], [Segreto TOTP sintetico; Mailpit al posto dell'SMTP di Ateneo.],
    [Chiusura pratica (`TC-SYS-301`--`316`)], [Come l'area precedente; note conclusive cifrate di prova, con IV valido e non valido (`TC-SYS-314`); un esito già presente per `TC-SYS-309`.], [Come sopra.],
    [Notifiche di stato (`TC-SYS-401`--`409`)], [Impostazione dell'_opt-in_ e-mail dell'utente (tabella `preferenze_notifiche`); API HTTP di Mailpit per verificare consegna e neutralità del messaggio; lettura della tabella `notifica` per la notifica in-app. La ricezione in tempo reale nella campanella richiede il browser.], [Mailpit; guasto SMTP simulato per `TC-SYS-409`.],
  )
]

=== Simulazione dei guasti <simulazione_guasti>

I casi `TC-SYS-202` e `TC-SYS-316` richiedono che l'endpoint `notifica-invia-cieca` risponda con errore HTTP `500`: si ottiene fermando il servizio delle funzioni (per esempio interrompendo `supabase functions serve`) o sostituendolo con un simulatore che risponda `500`. Fermare Mailpit non basta, perché la funzione intercetta l'errore SMTP, lo registra in `errore_notifica` e risponde comunque `200`. Il caso `TC-SYS-409` richiede invece proprio l'interruzione del servizio SMTP (per esempio fermando Mailpit o impostando un `SMTP_HOST` non raggiungibile). I casi `TC-SYS-210` e `TC-SYS-315` richiedono il fallimento della scrittura su `VoceAudit` dentro la transazione: serve un'alterazione di prova dello schema (per esempio un vincolo o un permesso che faccia fallire `rpc_registra_voce_audit`). Tali alterazioni vanno applicate solo a un database locale usa e getta e ripristinate al termine (`supabase db reset`).

== Esigenze che differiscono dall'ambiente standard del Test Plan <scostamenti_ambiente>

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (26%, 44%, 30%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: left + horizon,
    table.header([*Esigenza*], [*Motivo*], [*Effetto sull'esecuzione*]),
    [Esecuzione sequenziale (un solo _worker_)], [La casella Mailpit e la tabella delle preferenze sono condivise: casi in parallelo si disturberebbero a vicenda.], [Tempi più lunghi, risultati ripetibili.],
    [Chiave _service role_ disponibile ai test], [Serve a creare le pratiche negli stati richiesti e a leggere i dati per i controlli.], [Ambiente esclusivamente locale e non produttivo.],
    [Fattore TOTP registrato a ogni esecuzione], [Il `CDF` di prova deve completare il secondo fattore; i fattori precedenti vanno eliminati.], [Richiede la chiave _service role_.],
    [Alterazioni di prova dello schema e dell'SMTP], [Simulare i guasti dei casi di @simulazione_guasti.], [Solo su database locale usa e getta; i casi non sono eseguibili su CI condivisa senza isolamento.],
    [Browser configurati], [Il `TP_Pharos` prevede Chromium, Firefox e WebKit, in versione desktop e mobile; `playwright.config.ts` definisce oggi il solo progetto Chromium.], [Incongruenza aperta: i casi sono eseguibili su Chromium; gli altri browser vanno aggiunti alla configurazione.],
    [Porte libere (`54321`, `54322`, `54323`, `54324`)], [Un altro stack locale già attivo le occupa e impedisce l'avvio.], [Fermare lo stack precedente prima di avviare quello di test.],
  )
]

=== Configurazione alternativa con `docker-compose.yml` <alternativa_compose>

Il repository contiene anche un `docker-compose.yml` che avvia lo stesso backend con immagini fissate (PostgreSQL 15.20, Supabase Auth 2.199, PostgREST 16.6, Realtime 2.181, Storage 1.103, Edge Runtime 1.80, Kong 2.8, Mailpit 1.31) e il frontend. Il `TP_Pharos` e le schede dei casi fanno riferimento alla Supabase CLI: questa configurazione è alternativa e non è quella di riferimento. Nel servizio delle funzioni la variabile `SUPABASE_PUBLISHABLE_KEY` deve essere impostata esplicitamente (la CLI la fornisce da sola); senza di essa `notifica-invia-cieca` risponde con errore. Il popolamento iniziale (utenti di prova e pratica `PH-2026-DEMO01`) in questa configurazione non è applicato per impostazione predefinita: va avviata con `APPLY_SEED=true`, e il ripristino dei dati si fa ricreando i volumi (`docker compose down -v`) invece di `supabase db reset`. Il frontend è raggiungibile su `http://localhost:8080` e non su `5173`. Nel `docker-compose.yml` l'SMTP è raggiunto tramite il nome del servizio, non tramite l'indirizzo IP.

== Procedura di preparazione <preparazione_ambiente>

+ Avviare il backend locale (`supabase start`, che applica migrazioni e seed) e verificare che le porte della @servizi_porte siano libere.
+ Aggiornare l'indirizzo SMTP e avviare le Edge Functions (`just funzioni`), lasciando il terminale aperto.
+ Impostare le variabili d'ambiente con endpoint e chiavi locali ottenute da `supabase status`.
+ Per l'area invio segnalazione, avviare il frontend (`npm run dev`).
+ Installare i browser (`npx playwright install`) ed eseguire Playwright con un solo _worker_, svuotando Mailpit prima di ogni caso.
+ Al termine o tra sessioni, riportare i dati allo stato iniziale con `supabase db reset`.
