# ADR-002: Architettura Tecnologica, Sicurezza, Infrastruttura, UI e Strategia di Testing per l'MVP di Pharos

- **Stato:** Approvato
- **Autori:** Gianmarco Raimondi, Alessia D'Amico, Carmine Saggese, Francesco Imbriaco
- **Data:** 08-12-2026
- **Riferimenti:**
  - RAD_Pharos (v1.0)
  - SDD_Pharos (v0.8)
  - DPD_Pharos (v0.2)
  - C09_Minuta_2026-11-27

## 1. Contesto e Definizione del Problema

Il progetto **Pharos** prevede la realizzazione di una piattaforma web ad alta riservatezza dedicata alla raccolta di evidenze personali (Diario) e alla gestione delle segnalazioni rivolte al **Consigliere di Fiducia (CDF)**, con produzione di reportistica statistica anonima per il **CUG**.

Il team (6 componenti) deve consegnare un **MVP funzionante in tempi ristretti** senza compromettere i requisiti critici di sicurezza, riservatezza, integrità, accessibilità e disponibilità offline definiti in `RAD_Pharos`, `SDD_Pharos` e `DPD_Pharos`, mantenendo al contempo un percorso evolutivo privo di riscritture verso l'architettura target a regime.

Come stabilito nella `C09_Minuta_2026-11-27`, il **Modulo IA di Triage** è escluso dallo scope dell'MVP. Occorre pertanto formalizzare lo stack tecnologico definitivo, la prioritizzazione tra componenti obbligatori per l'MVP e componenti differibili al rilascio, il modello crittografico e di autenticazione, le linee guida di progettazione del database e del backend, l'architettura client/UI, le notifiche sicure, la strategia di testing e le deviazioni controllate rispetto all'SDD.

---

## 2. Driver Decisionali

* **Riservatezza End-to-End (`RNF_A_01`):** contenuti sensibili (`Diario`, `Segnalazione`, `Allegato`, `NotaCDF`, `EsitoPratica`) cifrati lato client prima della trasmissione; backend e database trattano esclusivamente payload opachi.
* **Integrità delle pratiche concluse (`RNF_A_02`):** blocco rigoroso in sola lettura delle pratiche in stato `CHIUSA` o `ARCHIVIATA`.
* **Disponibilità offline (`RNF_A_03`):** accesso offline al Diario delle evidenze e alla rubrica `ServizioTerritoriale` tramite PWA.
* **Audit Log immodificabile e isolato (`RNF_L_02`):** tracciamento sincrono e atomico delle operazioni del CDF con isolamento completo dal CDF stesso e canale separato di consultazione per DPO/Autorità.
* **Portabilità, open-source e residenza dati in UE (`RNF_PK_01`):** riduzione del vendor lock-in, containerizzabilità completa e collocazione di dati e infrastruttura in regione UE (con percorso verso self-hosting in Ateneo).
* **Accessibilità e usabilità istituzionale:** conformità **WCAG 2.1 livello AA** adeguata al contesto universitario/PA e componenti rapidi per filtri e gestione pratiche (`RF_GCDF_02`).
* **Reportistica CUG anonima (`RF_GCDF_08`):** aggregazioni disaccoppiate da qualsiasi identificativo utente.
* **Sostenibilità dell'MVP:** omogeneità tecnologica (TypeScript full-stack), separazione tra requisiti obbligatori per la consegna MVP (incluso il testing) e provisioning infrastrutturale differibile, e transizione fluida all'architettura target SDD.

---

## 3. Opzioni Considerate

Per ciascun macro-componente sono state valutate le seguenti alternative:

1. **Front-end (Framework):** Vue.js (Vue 3 + TypeScript) *(confermato da SDD)*.
2. **Libreria UI/CSS e Accessibilità:** Bootstrap vs Tailwind CSS puro vs **PrimeVue (Vue 3) + Tailwind CSS**.
3. **Back-end:** Firebase vs **Supabase**.
4. **Database:** Firestore vs MongoDB vs **Supabase (PostgreSQL)**.
5. **Hosting Frontend PWA & CI/CD:** Vercel/Netlify vs Cloudflare Pages vs **Container Docker + Nginx su nodo UE** con **GitHub Actions**.
6. **Provider SMTP / E-mail UE:** SMTP interno Supabase vs solo notifiche Realtime in-app vs **Provider SMTP UE (Brevo)** in MVP *(opt-in)* → **SMTP di Ateneo** a regime.
7. **Audit Log (`RNF_L_02`):** **Opzione A** (tabella `append-only` con trigger e *hash-chaining* — MVP) vs Opzione C (ancoraggio periodico hash su WORM — ponte) vs Opzione B (replica su Object Storage WORM esterno su account separato — target a regime).
8. **Custodia Chiave Privata CDF (`IServizioHSM`):** **Opzione 1** (keystore `RSA-OAEP` cifrato lato client + Recovery Key — MVP) vs Opzione 2 (Cloud KMS UE — ponte) vs Opzione 3 (HSM Istituzionale con *escrow* M-di-N — target a regime).
9. **Stack di Testing & Accessibilità:** Jest vs **Vitest**; solo test API vs **pgTAP**; mock Node vs **Deno Test**; Cypress vs **Playwright** (+ **`@axe-core/playwright`**).

---

## 4. Esito della Decisione

### 4.1 Riepilogo dello Stack Scelto e Prioritizzazione per l'MVP

Per garantire il rispetto delle scadenze del team (6 persone) senza compromettere sicurezza e qualità, lo stack è suddiviso tra **Core MVP (obbligatorio per la consegna)** e **Provisioning di rilascio (differibile post-MVP)**:

| Componente | Decisione Definitiva | Priorità MVP |
| :--- | :--- | :--- |
| **Front-end (PWA Utente & CDF)** | **Vue.js (Vue 3 + TypeScript)**, `vite-plugin-pwa` (Workbox), **Dexie.js** (IndexedDB), **Web Crypto API** | **Core MVP** |
| **UI, CSS e Accessibilità** | **PrimeVue (Vue 3) + Tailwind CSS**, conformità **WCAG 2.1 livello AA** | **Core MVP** |
| **Back-end** | **Supabase** (regione UE): Auth (Email istituzionale + Password + MFA TOTP + rate limiting), Edge Functions (TypeScript/Deno), RPC SQL, Storage privato, Realtime | **Core MVP** |
| **Database** | **Supabase (PostgreSQL)** con RLS *default-deny*, separazione in 4 aree logiche e trigger nativi di immutabilità | **Core MVP** |
| **Audit Log (`RNF_L_02`)** | **MVP:** Opzione A (`append-only` + trigger + *hash-chaining*) — **Evoluzione:** Opzione C → Opzione B (WORM esterno) | **Core MVP** |
| **Cifratura e Chiavi (`RNF_A_01`)** | **Invariante:** *Envelope Encryption* (`AES-256-GCM` + `RSA-OAEP` SHA-256) via Web Crypto API — **MVP:** Opzione 1 (keystore CDF cifrato + Recovery Key dietro `IServizioHSM`) — **Evoluzione:** Opzione 2/3 (KMS/HSM) | **Core MVP** |
| **Testing, Sicurezza & QA** | **Vitest** (`@vue/test-utils`, `fake-indexeddb`), **pgTAP** (`supabase test db`), **Deno Test**, **Playwright** + **`@axe-core/playwright`**, **GitHub Actions** (CI) | **Core MVP** *(parte integrante della consegna)* |
| **Notifiche E-mail (SMTP UE)** | **In-app Realtime (default)** + e-mail opzionali (*opt-in*) neutre via **Brevo (UE)** → **SMTP di Ateneo** a regime | **Core MVP** (logica opt-in + Realtime) / **Differibile** (setup DNS/Brevo prod; test con Mailpit/Inbucket locale) |
| **Hosting PWA & Ambienti Remoti** | **Docker + Nginx** (CSP/HSTS rigorosi, no log IP) su **VPS UE** → **Ateneo** a regime; ambienti `staging`/`prod`; backup automatici | **Differibile al rilascio** *(in MVP sviluppo e validazione via Supabase CLI + ambiente locale)* |

### 4.2 Modello Crittografico, Gestione Chiavi (`RNF_A_01`) e Controllo Identità

#### Crittografia Client-Side e Custodia Chiave CDF
Tutte le operazioni crittografiche sui contenuti avvengono esclusivamente nel browser tramite **Web Crypto API**:

* **Diario (`Diario`, `EventoDiario`, `Allegato`):** cifratura `AES-256-GCM` (IV casuale a 96 bit per record/file) con chiave simmetrica `DEK_Diario`, archiviata solo *wrapped* in due copie: derivata da passphrase utente (`PBKDF2-SHA256`, ≥ 600.000 iterazioni + salt casuale ≥ 128 bit) e protetta da `Recovery Key` a 256 bit (`gestisciRecoveryKey()`).
* **Segnalazioni, Pratiche e Note (`Segnalazione`, `Allegato`, `NotaCDF`, `EsitoPratica`):** *Envelope Encryption* con chiave simmetrica per pratica `DEK_Pratica` (`AES-256-GCM`), wrappata in `dek_cifrata_cdf` (con chiave pubblica `RSA-OAEP` SHA-256 3072/4096 bit del CDF, versionata con `key_version_id`) e `dek_cifrata_utente` (per storico e `NotaCDF` con `visibileUtente = true`). Le `NotaCDF` riservate (`visibileUtente = false`) usano una chiave separata `DEK_Interna_Pratica` wrappata **esclusivamente** per il CDF (`dek_cifrata_utente = NULL`).
* **Hardening del Keystore CDF nell'MVP (Opzione 1):** nell'MVP la chiave privata `RSA-OAEP` del CDF è archiviata cifrata sul database (`PBKDF2-SHA256`, **≥ 600.000 iterazioni**, salt casuale ≥ 128 bit) dietro l'interfaccia `IServizioHSM`, con copia di recupero (`Recovery Key`) in *escrow* offline. Poiché un dump non autorizzato del database consentirebbe tentativi di decifratura offline del keystore, sono imposti tre controlli obbligatori:
  1. **Passphrase CDF dedicata e ad alta entropia:** distinta dalla password di login, con lunghezza minima obbligatoria di **20 caratteri** (o passphrase *diceware* di almeno 5 parole casuali), verificata prima della creazione del keystore;
  2. **Accesso controllato e limitato al keystore:** il blob cifrato del keystore non è accessibile via query diretta PostgREST, ma restituito esclusivamente da un'Edge Function dedicata previa autenticazione valida con **MFA TOTP**, **rate limiting restrittivo** (blocco temporaneo dopo tentativi falliti ripetuti) e registrazione obbligatoria in `VoceAudit` / `LogTecnico`;
  3. **Migrazione senza ricifratura verso KMS/HSM:** la compatibilità di `RSA-OAEP (SHA-256)` con Cloud KMS e HSM PKCS#11 consente di eliminare la custodia sul DB introducendo una nuova `key_version_id` ed eseguendo il solo *re-wrapping* delle DEK storiche lato client CDF.
* **Precisazione terminologica:** in fase MVP la protezione del keystore CDF rispetto a un accesso diretto al database dipende dall'entropia della passphrase (si veda la Sezione 6, *Rischi residui*). Inoltre, sia nell'MVP sia a regime (con *escrow* istituzionale per continuità del servizio), il modello è qualificato come **cifratura End-to-End rispetto a backend e database**, non *zero-knowledge* priva di recupero.

#### Registrazione Utenti, Provisioning Ruoli e Protezione Anti-Abuso (Sostituzione SSO nell'MVP)
In assenza dell'SSO istituzionale SAML 2.0, l'integrità delle identità e la prevenzione di account falsi o *privilege escalation* sono garantite tramite quattro vincoli obbligatori:

1. **Registrazione vincolata al dominio istituzionale e verifica e-mail:** un *Supabase Auth Hook* (`Before User Created`, o trigger `BEFORE INSERT` su `auth.users`) rifiuta qualsiasi registrazione il cui dominio e-mail non rientri nella whitelist ufficiale dell'Ateneo (configurabile via variabili d'ambiente). La verifica dell'indirizzo e-mail tramite link di conferma è obbligatoria prima del primo accesso.
2. **Assegnazione sicura dei ruoli (mai auto-assegnabili):** la registrazione self-service assegna esclusivamente il ruolo minimo `UTENTE`. Qualsiasi campo ruolo presente nel payload di signup client (`user_metadata`) viene ignorato; i ruoli applicativi risiedono in `app_metadata` / tabella protetta non modificabile dal client.
3. **Provisioning lato server degli account privilegiati:** gli account `CDF` e `AUDIT_AUTORIZZATO` non possono essere auto-registrati; vengono creati o promossi esclusivamente lato server tramite procedura/script amministrativo autenticato con `service_role`, con **attivazione obbligatoria della MFA (TOTP)** prima di accedere alle funzionalità del ruolo.
4. **Rate limiting nativo e applicativo:** abilitazione dei limiti di frequenza di Supabase Auth su registrazione, login, verifica MFA e reset password, integrati dal rate limiting sulle Edge Functions sensibili (recupero keystore, invio segnalazioni, upload allegati).

### 4.3 Strategia Audit Log (`RNF_L_02`)

* **MVP (Opzione A):** tabella `VoceAudit` con privilegi `UPDATE`/`DELETE` revocati a tutti i ruoli applicativi, trigger SQL `append-only`, serializzazione transazionale (*advisory lock*) contro biforcazioni concorrenti e concatenazione `hashPrecedente → hashCorrente` (*tamper-evident*).
* **Vincoli invarianti in tutte le fasi:**
  1. divieto assoluto di lettura/scrittura per il ruolo `CDF`;
  2. consultazione in sola lettura per `AUDIT_AUTORIZZATO` (DPO/Sicurezza/Autorità) su canale separato con tracciamento autonomo degli accessi;
  3. scrittura sincrona e vincolante nella stessa transazione ACID dell'operazione del CDF (se l'audit fallisce, l'operazione esegue rollback).

### 4.4 Regole Progettuali del Database (PostgreSQL & RLS)

La stesura dello schema SQL definitivo è demandata alla fase successiva (Sezione 8), nel rispetto di sei regole vincolanti:

1. **Separazione in 4 aree logiche:** (a) *Anagrafica e Identità* (`AccountIstituzionale`, `Utente`, `Cdf`, registro chiavi `key_version_id`, keystore); (b) *Contenuti Cifrati* (`Diario`, `EventoDiario`, `Allegato`, `Segnalazione`, `Pratica`, `StoricoTransizione`, `NotaCDF`, `EsitoPratica`, `PeriodoAssenza`); (c) *Metadati Statistici e Supporto* (`MetadatoStatistico`, `ReportStatistico`, `Notifica`, `ServizioTerritoriale`); (d) *Audit e Log Tecnici isolati* (`VoceAudit`, `LogTecnico`).
2. **Standard crittografico uniforme:** colonne standard (`payload_cifrato`, `iv`, `versione_algoritmo`; più `dek_cifrata_cdf`, `dek_cifrata_utente`, `key_version_id` dove applicabile, con vincolo `CHECK` che impone `dek_cifrata_utente IS NULL` per `NotaCDF` interne). Divieto assoluto di testo in chiaro o nomi file originali in colonne indicizzate o metadati Storage (allegati su bucket privati con UUID opaco).
3. **Integrità e anonimato:** chiavi primarie esposte in **UUIDv4** (eccetto il contatore sequenziale monotono interno di `VoceAudit`), `ENUM` PostgreSQL per stati/ruoli, `TIMESTAMPTZ` (UTC) per tutte le date. `MetadatoStatistico` priva di FK verso `Utente`/`Segnalazione`/`Pratica`, popolata solo server-side e con granularità temporale limitata ad `anno`/`mese`.
4. **RLS *Default Deny* e perimetro CRUD:** RLS obbligatoria su tutte le tabelle. CRUD diretto dal client ammesso solo per `UTENTE` sul proprio `Diario`/`EventoDiario` e bozze private (protetto da RLS + vincoli `CHECK` di integrità strutturale del payload cifrato). Blocco totale di `INSERT`/`UPDATE`/`DELETE` diretti dal client su `Pratica`, `StoricoTransizione`, `VoceAudit`, `MetadatoStatistico`, `Notifica` e sul keystore CDF.
5. **Immutabilità a livello di engine:** trigger nativi di sola lettura per pratiche in stato `CHIUSA`/`ARCHIVIATA` (`RNF_A_02`) e trigger `append-only` su `VoceAudit` e `StoricoTransizione`.
6. **Hardening delle funzioni `SECURITY DEFINER`:** tutte le RPC e funzioni trigger eseguite con `SECURITY DEFINER` devono dichiarare obbligatoriamente **`SET search_path = pg_catalog, public`** (o gli schemi strettamente necessari), qualificare esplicitamente i nomi di tabelle/funzioni e avere il privilegio `EXECUTE` revocato a `PUBLIC`, `anon` e `authenticated` (concesso esclusivamente al ruolo applicativo server `service_role`), prevenendo vulnerabilità di *search_path hijacking* ed escalation di privilegi.

### 4.5 Architettura delle Funzioni Lato Server (Edge Functions e RPC)

Il Livello Applicativo dell'SDD è suddiviso in **Edge Functions (TypeScript/Deno)** — *gateway applicativo*, verifica JWT/ruolo/MFA (`GestoreAccessiSicurezza`), rate limiting, validazione strutturale payload, orchestrazione Storage/notifiche e `LoggerApplicativo` — e **RPC PostgreSQL (`SECURITY DEFINER` con `search_path` fissato)** — esecuzione atomica ACID multi-tabella (non invocabili direttamente dal client).

| Modulo SDD | Funzione (Tipo) | Ruolo | Responsabilità principali |
| :--- | :--- | :--- | :--- |
| **Accessi, Sicurezza & Audit** | `auth-guard` *(helper Edge)* | Autenticati | Valida JWT, ruolo (`app_metadata`), sessione MFA (obbligatoria per CDF), rate limit e conformità strutturale dei payload cifrati. |
| | `cdf-recupera-keystore` *(Edge)* | `CDF` (MFA) | Restituisce il keystore cifrato del CDF previa MFA valida, con rate limiting restrittivo e registrazione dell'accesso. |
| | `log-tecnico` *(helper Edge)* | Server interno | Registra metriche tecniche (endpoint, esito HTTP, latenza) con token pseudonimo ruotato, senza PII né contenuti. |
| | `rpc_registra_voce_audit` *(RPC interna)* | Solo transazioni server | Acquisisce lock di catena, calcola `hashCorrente` da `hashPrecedente` e inserisce `VoceAudit` con rollback vincolante. |
| | `audit-consulta-log` *(Edge + vista SQL)* | `AUDIT_AUTORIZZATO` | Legge `VoceAudit` su canale separato, verifica la catena di hash e traccia l'accesso di consultazione. |
| **Gestione Utente (`MO_GU`)** | `allegati-prepara-upload` *(Edge)* | `UTENTE`, `CDF` | Verifica permessi, dimensione massima e quota allegati; rilascia URL firmato temporaneo su bucket privato. |
| | `segnalazione-invia` *(Edge + RPC)* | `UTENTE` | Promuove la bozza cifrata a `Segnalazione` inviata, crea `Pratica`, inserisce `MetadatoStatistico` anonimo e invia notifica cieca al CDF. |
| | `segnalazione-integra` *(Edge + RPC)* | `UTENTE` | Aggiunge integrazioni/allegati cifrati a pratica in attesa, aggiorna stato/storico e notifica il CDF. |
| | `segnalazione-interrompi` *(Edge + RPC)* | `UTENTE` | Interrompe l'iter della segnalazione, registra `StoricoTransizione` e notifica il CDF. |
| **Gestione CDF (`MO_GCDF`)** | `pratiche-cdf-lista` *(Edge + RPC)* | `CDF` (MFA) | Restituisce i soli metadati non sensibili dell'elenco pratiche e KPI dashboard, registrando `CONSULTAZIONE_ELENCO` in `VoceAudit`. |
| | `pratiche-cdf-dettaglio` *(Edge + RPC)* | `CDF` (MFA) | Restituisce il payload E2EE della pratica e la cronologia stati previa scrittura sincrona di `CONSULTAZIONE_PRATICA` in `VoceAudit`. |
| | `pratica-prendi-in-carico` *(Edge + RPC)* | `CDF` (MFA) | Lock `FOR UPDATE`, assegna `cdf_id`, aggiorna `pratica` (`INVIATA` → `PRESA_IN_CARICO`) + `storico_transizione`, scrive `VoceAudit` (`SUCCESSO`/`NEGATO` su `409`) e attiva `notifica-invia-cieca` in modo disaccoppiato. |
| | `pratica-aggiorna-stato` *(Edge + RPC)* | `CDF` (MFA) | Valida transizioni (rifiuta modifiche su `CHIUSA`/`ARCHIVIATA`), salva eventuale `NotaCDF` cifrata, aggiorna storico + `VoceAudit` e notifica se visibile. |
| | `pratica-aggiungi-nota` *(Edge + RPC)* | `CDF` (MFA) | Consente di aggiungere `NotaCDF` cifrata (interna o visibile all'utente) anche senza cambiare stato, scrivendo `VoceAudit` e notifica cieca se visibile. |
| | `pratica-richiedi-integrazioni` *(Edge + RPC)* | `CDF` (MFA) | Sposta la pratica in attesa integrazioni, salva richiesta cifrata, scrive `VoceAudit` e invia notifica cieca. |
| | `pratica-chiudi` *(Edge + RPC)* | `CDF` (MFA) | Registra `EsitoPratica` cifrato, imposta stato `CHIUSA` (blocco `RNF_A_02`), scrive `VoceAudit` e notifica l'utente. |
| | `cdf-gestisci-assenza` *(Edge + RPC)* | `CDF` (MFA) | Registra/chiude `PeriodoAssenza`, aggiorna avviso pubblico di indisponibilità e scrive `VoceAudit`. |
| **Reportistica CUG** | `report-genera-cug` *(Edge + RPC)* | `CDF` (MFA) | Aggrega `MetadatoStatistico` applicando soglie minime di anonimato (soppressione celle a bassa numerosità) ed esporta il report. |
| **Notifiche** | `notifica-invia-cieca` *(helper Edge)* | Solo server | Inserisce avvisi generici in `Notifica` (Supabase Realtime) e inoltra e-mail neutra via SMTP solo se l'utente ha attivato l'opt-in. |

### 4.6 Modulo Client: UI/Accessibilità, Crittografia, PWA Offline-First e Panic Button

* **Libreria UI e Accessibilità (WCAG 2.1 AA):**
  * adozione di **PrimeVue (Vue 3)** affiancato da **Tailwind CSS** per il layout responsive e la personalizzazione del tema istituzionale (con importazione selettiva *tree-shakable* per contenere il peso del bundle PWA);
  * conformità obbligatoria **WCAG 2.1 livello AA** in linea con gli standard universitari/PA: attributi WAI-ARIA nativi, navigazione completa da tastiera (incluso il focus management di modali e dialog), contrasto minimo 4.5:1 su testi normali (3:1 su testi grandi/controlli), supporto screen reader ed etichette chiare per errori di validazione.
* **Igiene delle chiavi e della sessione:** le `CryptoKey` decifrate risiedono esclusivamente in RAM (`extractable: false`), scadono per inattività/logout e non vengono mai persistite in `localStorage`/`sessionStorage`/cookie.
* **PWA Offline-First (`RNF_A_03`):**
  * Workbox: precaching per *App Shell*; `Stale-While-Revalidate` per `ServizioTerritoriale`; **`NetworkOnly` obbligatorio** per tutte le API dati sensibili e gli allegati Storage.
  * `ArchivioOfflineLocale` (Dexie.js/IndexedDB): contiene solo record già cifrati + coda FIFO `sync_queue` con retry a *backoff* esponenziale. Per l'MVP si adotta la risoluzione conflitti **Last-Write-Wins (LWW)** sul Diario personale, accettandone il trade-off (si veda Sezione 6) vista la natura monoutente del Diario e la bassa probabilità di modifica concorrente dello stesso evento da più dispositivi offline; un'eventuale conservazione delle versioni in conflitto è rimandata a fasi post-MVP.
* **Panic Button (uscita < 200 ms):** accessibile in ogni vista e via scorciatoia rapida da tastiera; esegue in sequenza sincrona: (1) azzeramento store in RAM (`CryptoKey` e testi decifrati); (2) chiusura canali Realtime e pulizia immediata dei token di sessione Supabase Auth dallo storage del browser; (3) navigazione immediata con `window.location.replace(...)` verso sito neutro (impedendo il ritorno via tasto *Indietro*). I record su IndexedDB restano cifrati a riposo.

### 4.7 Infrastruttura, Hosting PWA, CI/CD, Ambienti e Notifiche E-mail Sicure

* **Hosting Frontend PWA (`RNF_PK_01` — differibile al rilascio):**
  * il target di rilascio impacchetta il bundle statico Vue.js in un'immagine **Docker basata su Nginx** (multi-stage build), distribuibile su un nodo/VPS in **regione UE** (es. Hetzner o Scaleway UE) e portabile senza modifiche sull'infrastruttura di Ateneo a regime;
  * configurazione di sicurezza obbligatoria su Nginx al rilascio: **Content-Security-Policy (CSP)** restrittiva (senza `unsafe-inline`/`unsafe-eval`, mitigazione primaria contro XSS a tutela delle `CryptoKey` in RAM), **HSTS**, `X-Frame-Options: DENY` (`frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` e **disabilitazione/anonimizzazione dei log IP** di accesso;
  * **semplificazione MVP:** per rispettare le tempistiche di consegna dell'MVP, il provisioning del VPS UE con Docker/Nginx può essere rimandato alla fase di rilascio, eseguendo sviluppo, demo e validazione in ambiente **`local`** (Supabase CLI su Docker locale + Vite).
* **Ambienti, CI/CD e Backup:**
  * pipeline **GitHub Actions** (**Core MVP**) eseguita a ogni Pull Request e merge su `main`: lint/type-check TypeScript → `Vitest` → `Deno Test` → `supabase test db` (`pgTAP`) → `Playwright` (incluso audit `@axe-core/playwright`). Il job di build/deploy Docker su ambienti remoti (`staging`/`prod`) è previsto ma differibile al rilascio;
  * a regime/rilascio: separazione degli ambienti (`local`, `staging`, `prod`) e backup automatici giornalieri del database PostgreSQL cifrati in regione UE con verifica periodica di *restore* su `staging`.
* **Notifiche E-mail Protette (Opt-in e Mittente/Oggetto Neutri):**
  * **Canale primario sicuro:** le notifiche **in-app via Supabase Realtime** sono il canale predefinito; le notifiche e-mail verso l'utente sono **disattivate di default** e attivabili solo tramite **opt-in esplicito** nelle impostazioni (con avviso sui rischi in caso di dispositivi o caselle condivise);
  * **Discrezione anti-esposizione:** per non rivelare a terzi l'utilizzo della piattaforma (notifiche su smartphone o accesso alla casella), sia le e-mail di verifica account sia le eventuali notifiche opt-in usano **mittente istituzionale generico** (es. `noreply@servizi.<ateneo>.it` — *"Servizi Digitali di Ateneo"*), **oggetto neutro** (es. *"Avviso di servizio – Nuovo messaggio in area riservata"*) e **corpo generico privo di qualsiasi riferimento a "Pharos", "CDF", "segnalazione", titoli o allegati**;
  * **Provider SMTP:** in ambiente locale di sviluppo/test dell'MVP si utilizza il server SMTP integrato di Supabase CLI (Mailpit/Inbucket); per il rilascio si utilizza **Brevo** (sede e datacenter in UE, SPF/DKIM/DMARC), esternalizzato tramite variabili d'ambiente per il passaggio immediato al **server SMTP istituzionale di Ateneo** a regime.
* **Residenza Dati UE e Aspetti Contrattuali GDPR:**
  * tutti i servizi cloud dell'MVP sono configurati con **residenza primaria dei dati in regione UE**;
  * poiché Supabase è un fornitore con sede negli Stati Uniti, l'impiego in ambienti con dati reali richiede la sottoscrizione del **Data Processing Agreement (DPA)** comprensivo di **Clausole Contrattuali Standard (SCC)** e la valutazione DPIA da parte del DPO relativamente ai metadati non cifrati (indirizzi e-mail istituzionali, IP tecnici, timestamp). Il percorso verso il **self-hosting di Supabase e del container Nginx sull'infrastruttura di Ateneo** a regime elimina in via definitiva ogni trasferimento o accesso extra-UE.

### 4.8 Deviazioni Controllate dell'MVP rispetto a `SDD_Pharos`

| Area | Previsione SDD (A regime) | Scelta MVP | Percorso di evoluzione |
| :--- | :--- | :--- | :--- |
| **Modulo IA di Triage** | Componente stateless *Zero-Retention* | **Escluso dall'MVP** (Minuta n° 7) | Aggiunta futura tramite Edge Function dedicata (`triage-avvia`) senza impatti sullo schema. |
| **Autenticazione (`IServizioSSO`)** | SSO istituzionale SAML 2.0 | **Email istituzionale (whitelist) + Password + MFA (TOTP) + provisioning server-side CDF** | Logica isolata dietro interfaccia dedicata; passaggio a SAML 2.0 tramite configurazione su piano/self-hosting idoneo. |
| **Audit Log (`RNF_L_02`)** | Storage WORM esterno su account separato | **Opzione A:** `append-only` + trigger + *hash-chaining* | Consolidamento con Opzione C (ancoraggio hash giornaliero su WORM) e poi Opzione B (Object Lock Compliance). |
| **Custodia Chiave CDF (`IServizioHSM`)** | HSM hardware con *escrow* M-di-N | **Opzione 1:** Keystore `RSA-OAEP` cifrato (passphrase ≥ 20 char + accesso via Edge Function con MFA/rate limit) + Recovery Key | Sostituzione implementazione `IServizioHSM`, nuova `key_version_id` e solo *re-wrapping* delle DEK storiche. |
| **CRUD Diario (`MO_GU`)** | Transito integrale via `GestoreAccessiSicurezza` | **PostgREST diretto + RLS + vincoli SQL `CHECK`** | Ottimizza la latenza della sincronizzazione offline; instradabile via Edge Function se richiesto in produzione. |
| **Hosting PWA & SMTP** | Infrastruttura e server SMTP di Ateneo | **Ambiente locale in MVP**; target **Docker/Nginx UE + Brevo (UE)** al rilascio | Immagine Docker e variabili SMTP identiche: migrazione sull'infrastruttura di Ateneo per sola configurazione. |

---

## 5. Analisi Comparativa delle Opzioni (Pro e Contro)

### 5.1 Back-end e Database

| Criterio | Firebase / Firestore | MongoDB (custom backend) | **Supabase / PostgreSQL (Scelto)** |
| :--- | :--- | :--- | :--- |
| **Lock-in & Portabilità (`RNF_PK_01`)** | Elevato (ecosistema Google proprietario) | Buona sul DB, alto sforzo su layer applicativo | **Open-source**, standard SQL, containerizzabile, residenza dati UE e self-hosting nativo |
| **Aderenza al Class Diagram** | Modello documentale rigido su relazioni complesse | Relazioni e integrità referenziale a carico del codice | **Allineamento diretto** con relazioni 1:1 e 1:N, `ENUM`, FK e query CUG |
| **Sicurezza a livello di engine** | Security Rules proprietarie | Nessuna RLS nativa; autorizzazioni interamente in codice server | **RLS nativa PostgreSQL** + trigger di immutabilità + transazioni ACID |
| **Valore rispetto a `RNF_A_01`** | Neutro | CSFLE ridondante rispetto alla cifratura client-side; ampia superficie d'attacco da gestire da zero | Stack integrato (Auth, RLS, Edge Functions, Storage, Realtime) con superficie d'attacco ridotta |

### 5.2 Custodia Chiave Privata CDF (`IServizioHSM`)

| Opzione | Pro | Contro |
| :--- | :--- | :--- |
| **Opzione 1 — Keystore cifrato client + Recovery Key (Scelta MVP)** | Zero costi/servizi esterni, 100% Web Crypto API, nessuna chiave privata in chiaro su backend/DB. | Esposto ad attacchi brute-force offline in caso di dump del DB se la passphrase è debole; *escrow* manuale. |
| **Opzione 2 — Cloud KMS UE (Ponte)** | Chiave non esportabile, audit KMS nativo, costi contenuti. | Account cloud/IAM esterni; richiede attenzione affinché il backend non veda DEK in chiaro. |
| **Opzione 3 — HSM Istituzionale (Target SDD)** | Isolamento hardware FIPS 140-3 ed *escrow* multi-custode conforme all'SDD. | Tempi, costi e dipendenze infrastrutturali incompatibili con l'MVP. |

### 5.3 Hosting Frontend, SMTP e Libreria UI

* **Docker + Nginx in UE (target di rilascio)** scelto rispetto a Vercel/Netlify/Cloudflare Pages per controllare integralmente gli header di sicurezza (CSP/HSTS), disabilitare i log IP e soddisfare `RNF_PK_01` con un artefatto già pronto per il deploy on-premise in Ateneo, differendone però il provisioning su VPS rispetto alla consegna MVP.
* **Realtime di default + Brevo (UE) opt-in** scelto rispetto all'invio automatico di e-mail per tutelare le vittime dall'esposizione su dispositivi/caselle controllate, garantendo al contempo recapito affidabile e sostituzione trasparente con l'SMTP di Ateneo.
* **PrimeVue + Tailwind CSS** scelto rispetto a Bootstrap (integrazione meno fluida con Vue 3 + TypeScript) e a Tailwind puro (tempi eccessivi per costruire da zero data-table, filtri avanzati `RF_GCDF_02`, datepicker e modali accessibili), combinando rapidità di sviluppo e supporto nativo WAI-ARIA per WCAG 2.1 AA.

### 5.4 Stack di Testing e Accessibilità

* **Vitest** scelto rispetto a Jest per integrazione nativa con Vite/TypeScript e supporto diretto a Web Crypto API + `fake-indexeddb`.
* **pgTAP** scelto rispetto a test solo via API perché verifica direttamente in PostgreSQL (via `supabase test db`) le policy RLS per ruolo, i trigger e il rollback ACID dell'Audit Log.
* **Deno Test** scelto rispetto a mock Node per piena coincidenza con il runtime delle Edge Functions Supabase.
* **Playwright + `@axe-core/playwright`** scelto rispetto a Cypress per gestione nativa di contesti browser multipli simultanei (sessione `UTENTE` + `CDF`), emulazione offline PWA reale (`setOffline`), ispezione del traffico di rete e audit automatico WCAG 2.1 AA.

---

## 6. Conseguenze

### Positive
* **Stack unificato e gestibile nei tempi dell'MVP:** TypeScript su frontend Vue, Edge Functions e test client/E2E, unito a PrimeVue e al differimento del provisioning VPS/Docker, permette al team da 6 persone di concentrarsi su sicurezza, funzionalità core e suite di test completa.
* **Difesa in profondità end-to-end:** cifratura client-side, whitelist dominio + provisioning server-side dei ruoli, notifiche e-mail opt-in neutre, funzioni `SECURITY DEFINER` con `search_path` bloccato e RLS/trigger nativi PostgreSQL proteggono riservatezza e integrità su ogni strato.
* **Portabilità e residenza dati UE:** tutti i componenti risiedono primariamente in UE ed evolvono verso l'infrastruttura on-premise di Ateneo (SAML 2.0, SMTP Ateneo, self-hosting Supabase/Nginx, KMS/HSM, WORM) senza riscritture né migrazione dei payload cifrati.

### Negative e Trade-off
* **Integrità Audit Log MVP limitata a *tamper-evident*:** nell'Opzione A un superuser del DB potrebbe tecnicamente alterare trigger e ricalcolare la catena (limite superato solo con Opzione C/B).
* **Impossibilità di ricerca full-text lato server:** i contenuti cifrati impediscono ricerche per parola chiave su PostgreSQL; i filtri CDF (`RF_GCDF_02`) operano sui soli metadati strutturati non sensibili o lato client dopo decifratura.
* **Complessità della gestione chiavi utente/CDF:** la perdita congiunta di passphrase e Recovery Key comporta l'impossibilità permanente di recuperare il Diario cifrato.
* **Gestione conflitti offline sul Diario (LWW):** l'adozione di *Last-Write-Wins* nell'MVP implica che, nel caso raro in cui lo stesso utente modifichi offline il medesimo evento del Diario su due dispositivi diversi, l'ultima sincronizzazione sovrascriva la precedente; è un trade-off accettato per l'MVP, rimandando l'eventuale salvataggio di copie di conflitto a fasi successive.
* **Manutenzione infrastrutturale al rilascio:** rispetto a un PaaS gestito, il container Nginx su VPS UE richiederà al rilascio la configurazione del rinnovo automatico certificati TLS (es. Caddy/Traefik o Certbot).

### Rischi residui e mitigazioni
* *Attacco brute-force offline sul keystore CDF in caso di dump del database (Opzione 1)* → mitigato nell'MVP imponendo passphrase dedicata ≥ 20 caratteri, `PBKDF2-SHA256` ≥ 600.000 iterazioni e accesso al keystore solo tramite Edge Function con MFA e rate limiting; **rischio eliminato strutturalmente solo migrando a Opzione 2/3 (KMS/HSM)** prima della messa in produzione con dati reali.
* *Trasferimento/accesso extra-UE sui metadati non cifrati (Supabase azienda USA)* → mitigato tramite regione UE e cifratura client-side dei contenuti, ma richiede formalmente **firma del DPA con SCC** e valutazione DPIA per dati reali, fino al passaggio al self-hosting di Ateneo.
* *Esposizione sessione post-Panic Button* → mitigata azzerando sia le `CryptoKey` in RAM sia i token Supabase Auth dallo storage del browser prima di `window.location.replace`.
* *Compromissione chiavi in RAM tramite XSS* → mitigata con CSP rigorosa su Nginx (al rilascio), sanitizzazione dell'output Vue e audit dipendenze in CI.
* *Esposizione della vittima tramite notifiche e-mail* → mitigata disabilitando le e-mail di default (*opt-in*) e usando mittente/oggetto/corpo neutri.

---

## 7. Conferma e Validazione

L'aderenza dell'implementazione al presente ADR è verificata automaticamente nella pipeline **GitHub Actions** (**Core MVP**) attraverso cinque batterie obbligatorie di controllo:

1. **Identità, isolamento RLS e controllo accessi (`pgTAP` + `Deno Test`):** rifiuto registrazioni da domini non istituzionali e blocco auto-assegnazione ruolo `CDF`; isolamento tra utenti; blocco assoluto del `CDF` su `Diario`, bozze non inviate e `VoceAudit`; visibilità `UTENTE` limitata alle sole `NotaCDF` con `visibileUtente = true`; blocco scritture dirette client su tabelle di workflow e keystore CDF; rifiuto richieste CDF prive di MFA e verifica rate limiting.
2. **Integrità workflow, hardening SQL e Audit Log (`pgTAP`):** blocco `UPDATE`/`DELETE` su pratiche `CHIUSA`/`ARCHIVIATA`; trigger `append-only` su `VoceAudit` e `StoricoTransizione`; rollback dell'operazione CDF in caso di errore simulato in `rpc_registra_voce_audit`; assenza di biforcazioni della catena di hash in concorrenza; verifica privilegi `EXECUTE` e `search_path` fissato sulle RPC `SECURITY DEFINER`.
3. **Crittografia E2E e zero dati in chiaro (`Vitest` + `Playwright`):** round-trip `AES-256-GCM` e *Envelope Encryption*; rilevamento manomissione di un singolo byte su `payload_cifrato`/`iv`; recupero via `Recovery Key`; ispezione rete Playwright a conferma dell'assenza di testo in chiaro, nomi file originali o notifiche/e-mail contenenti riferimenti a Pharos o alla pratica.
4. **PWA Offline, Panic Button e Anonimato CUG (`Playwright` + `Vitest`):** consultazione rubrica e modifica Diario in modalità `setOffline(true)` con sincronizzazione `sync_queue` al ripristino; azzeramento RAM + token auth + redirect su Panic Button; soppressione celle sotto soglia di anonimato in `report-genera-cug`.
5. **Accessibilità WCAG 2.1 AA e Hardening HTTP (`Playwright` + `@axe-core/playwright`):** zero violazioni critiche/serie WCAG 2.1 AA sulle viste principali (Diario, Segnalazione, Dashboard CDF, Rubrica); verifica automatica degli header di sicurezza Nginx (`CSP`, `HSTS`, `X-Frame-Options`, `Referrer-Policy`) al rilascio su `staging`.

---

## 8. Ulteriori Informazioni, Decisioni Aperte e Artefatti Rimandati

### Decisioni operative ancora aperte (da risolvere prima o durante l'implementazione)
1. **Dimensione massima allegati cifrati** (vincolo RAM Web Crypto su mobile) e policy di cleanup degli allegati orfani su Storage.
2. **Modello chiavi in presenza di più CDF / sostituto** durante `PeriodoAssenza` (chiave condivisa di ruolo vs *multi-wrapping*).
3. **Transizione `CHIUSA` → `ARCHIVIATA` e Data Retention GDPR** (incluse policy di rotazione `LogTecnico`, modalità di gestione della rubrica `ServizioTerritoriale` e formato/persistenza di `ReportStatistico`).
4. **Canale operativo del ruolo `AUDIT_AUTORIZZATO` nell'MVP** (vista dedicata vs strumento CLI) e verifica della soglia di *k-anonymity*, dell'elenco esatto degli stati in `StatoPratica` e dell'eventuale segnalazione anonima sui testi integrali di `RAD_Pharos`, `SDD_Pharos` e `DPD_Pharos`.
5. **Sottoscrizione DPA/SCC con Supabase e Brevo** (o pianificazione del self-hosting su infrastruttura di Ateneo) prima dell'avvio di qualsiasi pilota con dati reali.

### Artefatti esecutivi rimandati alla fase successiva
1. **Progettazione esecutiva dello Schema SQL (PostgreSQL):** tabelle, colonne, indici, `ENUM`, migration, policy RLS per ruolo, trigger e codice SQL delle RPC `SECURITY DEFINER` (secondo la Sezione 4.4).
2. **Contratti API dettagliati delle Edge Functions:** endpoint, schemi JSON di input/output, soglie di rate limiting, codici di errore e macchina a stati completa di `StatoPratica` (secondo la Sezione 4.5).