#import "../../templates/common.typ": table-style, palette-primary

= Approccio <approccio>

La strategia di Verifica e Convalida (V&V) della piattaforma Pharos adotta un modello incrementale, automatizzato e basato sul rischio (_risk-based_). Le attività si articolano sui livelli di Unità, Integrazione e Sistema (*Functional Testing* e *Acceptance Testing*), integrati dalla revisione del codice in Continuous Integration (`GitHub Actions`).

== Test di Unità 

Verifica in isolamento i singoli moduli TypeScript, gli store di stato, i validatori, i componenti Vue 3/PrimeVue e i servizi crittografici del client.

- *Approccio operativo:* combina tecniche *White-Box* con soglie di _line coverage_ differenziate per criticità - ≥ 90% sui moduli critici di sicurezza, ≥ 80% sulla logica applicativa client (servizi, store di stato e validatori), con i componenti di interfaccia Vue 3/PrimeVue verificati dai test di sistema e non misurati in _line coverage_ - con tecniche *Black-Box* di partizionamento in classi di equivalenza e analisi ai valori limite (dimensione allegati 0 B, superamento della soglia di 50 MB, formati/MIME ammessi e vietati secondo `RNF_U_02`, lunghezza minima della passphrase del keystore `CDF` pari a 20 caratteri, whitelist domini istituzionali, transizioni lecite e illecite della `Pratica`).

- *Giustificazione:* i moduli basati su Web Crypto API (`AES-256-GCM`, `RSA-OAEP` SHA-256, `PBKDF2-SHA256`), la gestione delle chiavi (`DEK_Diario`, `DEK_Pratica`, `DEK_Interna_Pratica`, `Recovery Key`), la non esportabilità delle `CryptoKey`, il Panic Button e i design pattern attivi di `DPD_Pharos` (`State` e `Observer`) includono percorsi difensivi ed eccezioni critiche (tag GCM alterati, chiavi corrotte, stati terminali) non osservabili solo dall'esterno. L'approccio ibrido, quindi, assicura contemporaneamente la copertura delle istruzioni dedicate alla gestione degli errori e la verifica dei confini di dominio.

== Test di Integrazione 
I test di integrazione verificano le interfacce, le transazioni ACID e i confini di sicurezza tra livello di persistenza PostgreSQL, Edge Functions lato server e archivio cifrato locale del client lungo tre stadi progressivi:

1. *Persistenza e Sicurezza Database (`pgTAP`):* verifica diretta su PostgreSQL delle policy RLS _default-deny_ (in positivo e in negativo per `UTENTE`, `CDF`, `AUDIT_AUTORIZZATO` e utente non autenticato), dei vincoli `CHECK`, dei trigger di sola lettura su `CHIUSA`/`ARCHIVIATA` (`RNF_A_02`), dei trigger _append-only_ con _hash-chaining_ (`hashPrecedente` → `hashCorrente`) su `VoceAudit` e `StoricoTransizione` (`RNF_L_02`), dell'isolamento di `MetadatoStatistico` e del `search_path` fissato sulle funzioni `SECURITY DEFINER`.

2. *Logica Applicativa Server (`Deno Test`):* verifica delle Supabase Edge Functions incluse nell'MVP contro PostgreSQL containerizzato, Storage privato (UUID opachi) e server SMTP locale (`Mailpit`/`Inbucket`), accertando validazione JWT/ruolo/MFA, rate limiting, neutralità delle notifiche _opt-in_ e ≥ 80% di _line coverage_ sulle Edge Functions dell'MVP (`auth-guard`, `invia-segnalazione`, `pratica-aggiorna-stato`, `pratica-chiudi`, `notifica-invia-cieca`, `report-genera-cug`).

3. *Integrazione Client–Persistenza Locale (`Vitest` + `fake-indexeddb`):* verifica della cooperazione tra Web Crypto API, `Dexie.js` (`ArchivioOfflineLocale`) e `sync_queue` (salvataggio _offline_ e risoluzione conflitti Last-Write-Wins).

- *Giustificazione:* le invarianti di sicurezza e integrità probatoria di Pharos risiedono nello strato inferiore PostgreSQL. Un approccio *Top-Down* richiederebbe stub estesi del database col rischio di mascherare vulnerabilità reali; un approccio *Sandwich* introdurrebbe complessità superflua su uno stack a tre livelli; un approccio *Big-Bang* renderebbe onerosa la localizzazione dei difetti tra cifratura client, Edge Functions e trigger SQL. L'integrazione *Bottom-Up*, invece, certifica prima lo strato database reale mediante driver leggeri e isola con precisione ogni anomalia.

#pagebreak()

== Test di Sistema: Functional Testing e Acceptance Testing 

I test di sistema, validano il System Under Test (SUT) integrato (PWA/CDF ↔ Edge Functions ↔ PostgreSQL/Auth/Storage/Realtime ↔ SMTP locale) lungo l'intero stack applicativo in due momenti complementari:

- *Functional Testing:* esecuzione automatizzata multi-browser (*Black-Box*) lungo i flussi `[F1]`–`[F4]` e le feature `FT_01`–`FT_09` su percorsi nominali, alternativi e di errore, guidata per le quattro aree critiche del flusso `[F3]` dai 48 casi di test derivati con metodologia *Category-Partition* (Test Frame completi) nel `TCS_Pharos`, affiancata da:

  - _Verifiche negative di sicurezza ed E2EE:_ ispezione di richieste HTTP, bucket Storage e tabelle PostgreSQL per dimostrare l'assenza di testo in chiaro (`RNF_A_01`), la non correlabilità di `LogTecnico` (`RNF_S_01`), il blocco di accessi trasversali tra utenti, la neutralità delle notifiche cieche e la soppressione delle celle sotto soglia nei report CUG.
  
  - _Resilienza offline-first e prestazioni:_ simulazione di disconnessione e ripristino di rete (`setOffline`) per Diario cifrato e rubrica `ServizioTerritoriale` (`RNF_A_03`), misurazione del tempo di uscita del Panic Button (< 200 ms) e del caricamento lato `CDF` (≤ 2 s, `RNF_P_02`).
  
  - _Accessibilità WCAG 2.1 AA:_ audit automatizzato (`@axe-core/playwright`) sulle viste core di Applicazione Web Utente (PWA) e Applicazione Web CDF (0 violazioni `critical`/`serious`).
  
- *Acceptance Testing:* esecuzione strutturata end-to-end dei cinque Use Case ad alta priorità di `RAD_Pharos` (`UC_01`, `UC_03`, `UC_04`, `UC_CDF_01`, `UC_CDF_02`) dal punto di vista degli attori `UTENTE`, `CDF` e `AUDIT_AUTORIZZATO`, integrata da verifica manuale di navigazione da tastiera, gestione del focus e contrasto cromatico (`RNF_U_03`, `RNF_U_04`) per confermare la conformità allo Statement of Work.

== Strumenti di testing
La tabella riepiloga gli strumenti adottati in coerenza con la toolchain definita nell'`ADR-002`:

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (24%, 24%, 56%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*Strumento*],
      [*Livello / Ambito*],
      [*Utilizzo Operativo*]
    ),
    [*`Vitest`*, *`@vue/test-utils`*, *`fake-indexeddb`*],
    [Unità e Integrazione client],
    [Test di moduli TypeScript, Web Crypto API, validazioni, Panic Button, componenti Vue/PrimeVue, `IndexedDB` e `sync_queue`, con calcolo della _line coverage_ differenziata per criticità (sicurezza e logica applicativa).],
    [*`pgTAP`* (`supabase test db`)],
    [Integrazione Database],
    [Verifica SQL con rollback transazionale di policy RLS _default-deny_, trigger `CHIUSA`/`ARCHIVIATA`, _append-only_, _hash-chaining_ e `SECURITY DEFINER`.],
    [*`Deno Test`*],
    [Integrazione API / Edge Functions],
    [Verifica delle Supabase Edge Functions (JWT/MFA, rate limiting, contratti payload, transazioni RPC) e _line coverage_ sulle funzioni critiche.],
    [*`Playwright`*],
    [Sistema (Functional e Acceptance)],
    [Automazione multi-browser (Chromium, Firefox, WebKit) su `[F1]`–`[F4]`, simulazione `setOffline`, ispezione E2EE e misurazione delle latenze.],
    [*`@axe-core/playwright`*],
    [Sistema - Accessibilità],
    [Audit automatizzato WCAG 2.1 livello AA sulle viste core dell'Applicazione Web Utente (PWA) e dell'Applicazione Web CDF.],
    [*`vue-tsc`*, *`prek`* (`Gitleaks`, `CSpell`), *`deno check`*, *`deno lint`*, *`deno fmt`*],
    [Analisi statica e Qualità del codice],
    [Controllo statico dei tipi TypeScript su client Vue 3 (`vue-tsc` via `npm run build`) ed Edge Functions (`deno check`), analisi sintattica e formattazione (`deno lint`, `deno fmt --check`) e hook di qualità/sicurezza (`prek`: `Gitleaks`, `CSpell`, limiti file) eseguite automaticamente in CI prima del merge.],
    [*`Supabase CLI`*, *`Mailpit`/`Inbucket`*, *`GitHub Actions`*],
    [Infrastruttura, Mock SMTP, CI],
    [Avvio containerizzato dello stack locale, intercettazione e-mail _opt-in_ e di verifica via API HTTP, esecuzione automatica delle suite di regressione in CI.],
  )
]

#pagebreak()

== Revisione del codice
A complemento delle verifiche dinamiche, la qualità del codice è garantita attraverso un flusso uniforme di analisi statica e revisione su GitHub:

- *Analisi statica automatizzata:* ogni modifica è sottoposta al controllo statico dei tipi TypeScript (`vue-tsc` sul client Vue 3 tramite `npm run build` e `deno check` sulle Edge Functions), all'analisi sintattica e di stile (`deno lint`, `deno fmt --check`), agli hook `prek` (`Gitleaks` e `CSpell`), alla verifica della compilazione del frontend e alla validazione dell'applicazione pulita delle migrazioni SQL sullo stack `Supabase CLI`.

- *Flusso di Pull Request su GitHub:* ogni sviluppo o correzione avviene su un branch dedicato collegato alla relativa Issue (ramificato da `dev`). Il merge è consentito solo tramite Pull Request che soddisfi congiuntamente:

  1. Superamento in `GitHub Actions` dei controlli di analisi statica e dell'intera batteria di regressione (`Vitest`, `pgTAP`, `Deno Test`, `Playwright`, `@axe-core/playwright`), incluse le soglie di copertura.
  
  2. Revisione paritaria (peer review) da parte di almeno due revisori (un `TM` e un `PM`, con approvazione esplicita del `PM`) secondo la checklist di progetto (`RC1`–`RC17` in `CONTRIBUTING.md`), verificando aderenza a `RAD_Pharos`, `SDD_Pharos`, `DPD_Pharos` e `ADR-002` e assenza di regressioni di sicurezza.
  
  3. Risoluzione di tutti i commenti bloccanti e, in caso di correzione di un Test Incident Report (`TIR`), presenza del relativo test automatizzato di regressione.