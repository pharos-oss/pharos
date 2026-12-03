#import "../../templates/common.typ": table-style, palette-primary

= Materiale di testing <materiale_testing>
Per assicurare esecuzioni deterministiche, isolate e riproducibili da parte di tutto il team, la verifica dell'MVP di Pharos utilizza lo stack open-source containerizzato definito nell'ADR-002, in coerenza con il vincolo di residenza primaria dei dati in area UE (RNF_PK_01).

== Ambienti di esecuzione: locale e ambienti condivisi
Le attività di testing si svolgono in locale sulle workstation del team e su due ambienti condivisi:

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (21%, 32%, 23%, 24%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*Ambiente*],
      [*Infrastruttura*],
      [*Attività Eseguite*],
      [*Finalità*],
    ),
    [*Ambiente Locale*],
    [Workstation sviluppatore con Docker, Supabase CLI (PostgreSQL, Auth, Edge Runtime, Storage, Realtime, Mailpit/Inbucket) e server Vite],
    [Analisi statica, Vitest, pgTAP, Deno Test, Playwright, `@axe-core/playwright`],
    [Sviluppo, debug pre-PR e riproduzione isolata dei TIR.],
    [*Ambiente Condiviso CI* \ (GitHub Actions)],
    [Runner Linux effimeri con avvio da zero dello stack Supabase CLI e applicazione pulita di migrazioni e dati di seed],
    [Analisi statica, tutte le 5 suite automatizzate e verifica soglie di coverage],
    [Regressione uniforme su ogni Pull Request e gate di merge.],
    [*Ambiente Condiviso di Staging* \ (Supabase UE)],
    [Istanza cloud Supabase configurata in regione europea (area UE) con HTTPS/TLS reale e frontend PWA servito in origine sicura],
    [Acceptance testing, subset E2E critico, verifiche prestazioni e WCAG],
    [Validazione residenza dati UE (RNF_PK_01), latenza CDF (≤ 2 s) e comportamento PWA su HTTPS.],
  )
]

== Requisiti Hardware e Software
La tabella definisce i requisiti minimi per l'esecuzione uniforme dei test in locale e sui runner condivisi:

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (23%, 34%, 43%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*Categoria*],
      [*Requisito*],
      [*Ruolo nell'Ambiente di Test*],
    ),
    [*Hardware minimo* \ (Locale e Runner CI)],
    [CPU multi-core (x86_64 o ARM64, ≥ 4 vCPU); RAM ≥ 8 GB (consigliati 16 GB in locale); spazio disco libero ≥ 10 GB],
    [Sostiene l'esecuzione simultanea dei container Supabase, del server Vite e dei browser headless Playwright.],
    [*Sistema Operativo e Container*],
    [Linux (inclusi runner CI), macOS o Windows con WSL2; Docker Engine e Docker Compose],
    [Garantisce isolamento dal sistema host e parità di ambiente tra workstation locali e CI condivisa.],
    [*Runtime e Frontend*],
    [Node.js LTS, gestore pacchetti npm, Vite (Vue 3 / TypeScript / PrimeVue)],
    [Analisi statica, compilazione ed erogazione della PWA con Service Worker attivo per i test offline-first.],
    [*Backend Containerizzato*],
    [Supabase CLI (PostgreSQL, PostgREST, Supabase Auth, Storage, Realtime, Edge Runtime Deno)],
    [Replica fedele del backend BaaS comprensiva di RLS, trigger SQL, SECURITY DEFINER ed Edge Functions.],
    [*Browser e Viewport*],
    [Chromium, Firefox e WebKit gestiti da Playwright, in configurazione desktop e mobile],
    [Verifica cross-browser di Web Crypto API, IndexedDB, Service Worker, Panic Button e WCAG 2.1 AA.],
    [*Toolchain di Testing*],
    [Vitest, `@vue/test-utils`, fake-indexeddb, pgTAP, Deno Test, Playwright, `@axe-core/playwright`],
    [Esecuzione delle cinque suite definite nell'ADR-002 e generazione dei relativi report.],
  )
]

== Configurazione, isolamento delle dipendenze e dati di test
Il database di test PostgreSQL replica integralmente le quattro aree logiche dello schema (Anagrafica e Identità, Contenuti Cifrati, Metadati e Supporto, Audit/Log isolati), complete di policy RLS default-deny, trigger di sola lettura su CHIUSA/ARCHIVIATA, trigger append-only con hash-chaining su VoceAudit, vincoli CHECK e bucket Storage privati (UUID opachi). La configurazione di test utilizza esclusivamente variabili d'ambiente e chiavi non produttive.

Per isolare le dipendenze esterne escluse dall'MVP (SSO SAML 2.0, HSM/KMS hardware IServizioHSM, Object Storage WORM esterno e SMTP di Ateneo), l'ambiente adotta i seguenti meccanismi:

- *Server SMTP locale (Mailpit/Inbucket):* integrato in Supabase CLI, intercetta le e-mail di verifica dominio e le notifiche opt-in (notifica-invia-cieca) per verificarne via API HTTP consegna e neutralità.

- *Emulazione IndexedDB (fake-indexeddb):* sostituisce IndexedDB nei test di unità Vitest per verificare Dexie.js, ArchivioOfflineLocale e sync_queue con stato pulito a ogni test.

- *Simulazione connettività (Playwright setOffline):* simula disconnessioni e riconnessioni per validare il Diario cifrato offline, la rubrica ServizioTerritoriale e la sincronizzazione Last-Write-Wins.

- *MFA TOTP e keystore CDF sintetici:* segreti TOTP di test e keystore RSA-OAEP cifrato con passphrase sintetica (≥ 20 caratteri) per eseguire i flussi autenticati senza dispositivi fisici o HSM esterni.

- *Isolamento database:* rollback transazionale automatico in pgTAP e ripristino completo tramite supabase db reset tra sessioni di test.

Dati di test sintetici (GDPR-compliant): nessun dato personale reale è impiegato negli ambienti di test. Gli script di seed e le fixture versionate forniscono:

- Profili sintetici per tutti i ruoli applicativi (UTENTE su dominio istituzionale ammesso, almeno due utenze per verificare l'isolamento RLS orizzontale; un indirizzo con dominio esterno non autorizzato per i test negativi; un profilo CDF e un profilo AUDIT_AUTORIZZATO con provisioning server-side e MFA TOTP attivo).

- Allegati sintetici nei formati ammessi (entro la soglia limite di 50 MB) e file non conformi (oltre 50 MB o MIME vietati) per verificare RNF_U_02.

- Record sintetici in ServizioTerritoriale e in MetadatoStatistico (calibrati sotto e sopra la soglia minima di anonimato CUG per verificare la soppressione automatica delle celle aggregate).

Procedura di inizializzazione ed esecuzione (identica in locale e in GitHub Actions):

1. Caricamento delle variabili d'ambiente di test con endpoint locali e chiavi non produttive.

2. Avvio e reset del backend containerizzato (supabase start e supabase db reset) con applicazione delle migrazioni SQL, avvio delle Edge Functions locali e caricamento dei dati di seed.

3. Esecuzione dell'analisi statica e avvio della build frontend (vite build e vite preview) per i test E2E con Service Worker attivo.

4. Esecuzione sequenziale di Vitest, supabase test db (pgTAP), Deno Test e Playwright (comprensivo di `@axe-core/playwright`), con azzeramento dello stato locale del browser e della coda SMTP tra scenari indipendenti.