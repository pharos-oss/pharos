#import "../../templates/common.typ": table-style, palette-primary

= Introduzione <introduzione>
Il presente Test Plan Document (`TP_Pharos`) definisce l'organizzazione, la strategia, i ruoli, gli ambienti, gli strumenti, i criteri di accettazione e la pianificazione temporale delle attività di Verifica e Convalida (V&V) della piattaforma Pharos. L'obiettivo è individuare in modo sistematico le discrepanze tra il comportamento osservato del sistema implementato (SUT) e le specifiche formalizzate nei documenti di analisi, progettazione e decisione architetturale, riducendo il rischio di difetti critici prima del rilascio operativo.

== Obiettivo del documento
Il Test Plan stabilisce un quadro metodologico e operativo condiviso per dimostrare, in modo tracciabile e ripetibile, che l'MVP di Pharos soddisfi i requisiti funzionali, di sicurezza, di riservatezza, di affidabilità e di accessibilità stabiliti a monte.

In conformità con `SDD_Pharos` (v1.0) e con l'architettura formalizzata in `ADR-002`, la campagna di testing esercita i sottosistemi dell'MVP distribuiti su tre livelli:
- *Livello di Presentazione:* Applicazione Web Utente (PWA) e Applicazione Web CDF (Vue 3 + TypeScript, PrimeVue, Tailwind CSS, `vite-plugin-pwa`/Workbox, Dexie.js su IndexedDB e Web Crypto API).

- *Livello Applicativo:* Controllo Accessi e Sicurezza (`auth-guard`, `cdf-recupera-keystore`, `log-tecnico`), Gestione Utente (`MO_GU`), Gestione CDF (`MO_GCDF`), Reportistica CUG e Gestione Notifiche (realizzati tramite Supabase Edge Functions in TypeScript/Deno e RPC PostgreSQL `SECURITY DEFINER`).

- *Livello di Persistenza e Sicurezza:* Persistenza Dati e Audit Log Immodificabile (`VoceAudit`), su database PostgreSQL (Supabase in regione UE) protetto da policy Row-Level Security (RLS) _default-deny_, trigger nativi di immutabilità, Supabase Auth, Storage privato e Realtime.

La campagna di testing copre l'intero perimetro applicativo e di sicurezza effettivamente implementato per l'MVP di Pharos (PWA Vue.js/PrimeVue e backend Supabase/PostgreSQL configurato per la residenza primaria dei dati in area UE, con validazione in ambiente locale containerizzato), articolato nei quattro flussi architetturali attivi:

- *`[F1]`* Autenticazione tramite e-mail istituzionale (whitelist di dominio), password e MFA (TOTP) per i ruoli privilegiati, controllo accessi RBAC/RLS _default-deny_ e rate limiting;

- *`[F2]`* Gestione del Diario delle evidenze cifrato lato client (_offline-first_ via PWA), Recovery Key, Panic Button e consultazione della rubrica dei Servizi Territoriali;

- *`[F3]`* Inoltro cifrato End-to-End, lavorazione e chiusura immutabile delle Pratiche, notifiche cieche/neutre (Realtime in-app e, su _opt-in_, e-mail) e registrazione atomica su Audit Log _append-only_ con _hash-chaining_;

- *`[F4]`* Generazione ed esportazione di Report Statistici anonimizzati per il Comitato Unico di Garanzia (CUG) con applicazione delle soglie minime di anonimato e registrazione dell'esportazione sull'Audit Log.

La verifica include inoltre i requisiti non funzionali critici dell'MVP (`RAD_Pharos` e `ADR-002`), tra cui la riservatezza End-to-End con assenza di dati sensibili in chiaro sul traffico di rete, nello Storage e sul database (`RNF_A_01`, fatti salvi i metadati operativi minimi e i record anonimi di `MetadatoStatistico`), l'integrità e l'immutabilità delle pratiche concluse (`RNF_A_02`), la disponibilità offline (`RNF_A_03`), il tracciamento atomico su Audit Log (`RNF_L_02`), l'hardening delle funzioni SQL `SECURITY DEFINER` (`search_path` fissato), la portabilità e residenza dati in area UE (`RNF_PK_01`) e la conformità di accessibilità WCAG 2.1 livello AA.

== Obiettivi delle attività di testing
Le attività di Verifica e Convalida descritte nel presente documento perseguono i seguenti obiettivi:

- *Conformità ai requisiti:* accertare che ciascun requisito funzionale (`RF_GU`, `RF_GCDF`) e non funzionale (sicurezza, riservatezza, integrità, accessibilità, disponibilità offline, portabilità) del RAD compreso nel perimetro dell'MVP sia soddisfatto e coperto da almeno un caso di test.

- *Coerenza con la progettazione:* verificare che l'implementazione rispetti la decomposizione in sottosistemi dell'SDD, i flussi `[F1]`–`[F4]` e i pattern del DPD (Adapter, State, Observer), tenuto conto delle deviazioni controllate formalizzate nell'ADR-002.

- *Tutela dei dati sensibili:* dimostrare che backend e database trattino esclusivamente payload cifrati, che l'Audit Log sia effettivamente _append-only_ e che le pratiche chiuse siano immutabili.

- *Individuazione precoce dei difetti:* rilevare i difetti al livello più basso possibile (unità, integrazione DB e API, sistema, accessibilità), così da contenerne il costo di correzione.

- *Tracciabilità e criteri di uscita:* rendere ogni esito riconducibile al requisito verificato e fornire gli elementi per valutare i criteri di accettazione della campagna.

== Definizioni, acronimi e abbreviazioni
La tabella seguente raccoglie la terminologia specifica delle attività di Verifica e Convalida, integrata con gli acronimi e i concetti di dominio allineati ai glossari di `RAD_Pharos`, `SDD_Pharos`, `DPD_Pharos` e `ADR-002`.

#table(
  columns: 2,
  ..table-style(palette-primary),
  inset: 10pt,
  align: horizon,
  table.header(
    [*Termine / Acronimo*],
    [*Definizione*],
  ),
  [TPD], [Test Plan Document – documento che pianifica l'organizzazione, la strategia, i ruoli, gli ambienti, i criteri di accettazione e le attività di Verifica e Convalida del sistema.],
  [V&V], [Verifica e Convalida – insieme delle attività volte ad accertare rispettivamente la conformità del software alle specifiche progettuali (verifica) e la rispondenza ai bisogni reali degli utenti (convalida).],
  [SUT], [System Under Test – il sistema software sottoposto a verifica nella campagna di testing, corrispondente nell'MVP all'ecosistema Pharos descritto nell'`ADR-002`.],
  [Test Case], [Specifica strutturata di precondizioni, dati di input, passi di esecuzione e risultato atteso progettata per verificare uno specifico requisito o comportamento del SUT.],
  [Oracolo], [Fonte autorevole (requisiti di `RAD_Pharos`, specifiche di `SDD_Pharos` e `DPD_Pharos`, decisioni dell'`ADR-002`) utilizzata per stabilire se il risultato osservato di un Test Case sia conforme o difettoso.],
  [Suite (Test Suite)], [Raccolta organica di Test Case raggruppati per livello di verifica, sottosistema o framework di esecuzione automatizzata (`Vitest`, `pgTAP`, `Deno Test`, `Playwright`, `@axe-core/playwright`).],
  [Regressione (Test di Regressione)], [Riesecuzione automatizzata delle Test Suite esistenti a seguito di modifiche o correzioni per accertare che non siano stati introdotti nuovi difetti in funzionalità precedentemente validate.],
  [Coverage (Copertura)], [Metrica che quantifica il grado con cui i Test Case esercitano i requisiti di `RAD_Pharos` (copertura dei requisiti) e i percorsi critici del codice applicativo o delle policy RLS (copertura strutturale).],
  [Test di Unità], [Verifica isolata delle singole unità software (funzioni crittografiche, servizi client, componenti) rispetto alle responsabilità e ai pattern definiti in `DPD_Pharos`.],
  [Test di Integrazione], [Verifica delle interazioni tra sottosistemi, Edge Functions, RPC PostgreSQL e policy RLS rispetto alle interfacce definite in `SDD_Pharos` e `ADR-002`.],
  [Test di Sistema (E2E)], [Verifica del comportamento complessivo del SUT lungo i flussi operativi completi `[F1]`–`[F4]`, includendo sicurezza, operatività _offline-first_ e accessibilità.],
  [Test di Accettazione], [Verifica finale volta a confermare che il sistema soddisfi i criteri di accettazione e gli scenari d'uso concordati in `RAD_Pharos`.],
  [Difetto / Incidente], [Qualunque discrepanza rilevata durante l'esecuzione di un Test Case tra il comportamento osservato del SUT e l'oracolo atteso, tracciata mediante TIR.],
  [TCS], [Test Case Specification – documento che dettaglia i singoli Test Case derivati dal TPD, includendo precondizioni, input, passi operativi, oracolo e tracciabilità verso i requisiti.],
  [TIR], [Test Incident Report – documento che registra ogni anomalia o fallimento emerso durante l'esecuzione dei test, con relativa severità, priorità e stato di risoluzione.],
  [TSR], [Test Summary Report – documento conclusivo che riepiloga gli esiti della campagna di V&V, le metriche di coverage, lo stato dei TIR e la valutazione dei criteri di uscita.],
  [MVP], [Minimum Viable Product – versione iniziale funzionante della piattaforma Pharos comprendente i flussi core `[F1]`–`[F4]` e i controlli di sicurezza essenziali.],
  [SoW], [Statement of Work (Scope Statement) – documento fondativo del progetto che definisce lo _scope_ contrattuale, gli obiettivi e le esclusioni iniziali.],
  [RAD], [Requirements Analysis Document – documento che formalizza i requisiti funzionali e non funzionali, gli scenari e i casi d'uso del sistema.],
  [SDD], [System Design Document – documento che descrive la progettazione architetturale e la decomposizione in sottosistemi della piattaforma.],
  [DPD], [Design Pattern Document – documento che raccoglie e motiva i design pattern e i vincoli strutturali adottati nella progettazione del sistema.],
  [ADR], [Architecture Decision Record – documento che registra le decisioni architetturali, tecnologiche, di sicurezza e di testing adottate per l'MVP e le deviazioni controllate rispetto a `SDD_Pharos`.],
  [Applicazione Web Utente (PWA)], [Interfaccia web installabile con supporto _offline-first_ (Service Worker e IndexedDB cifrato) dedicata agli utenti per la gestione del Diario delle evidenze, dei Servizi Territoriali e delle segnalazioni.],
  [Applicazione Web CDF], [Interfaccia web protetta da MFA (TOTP) e keystore dedicato, riservata al Consigliere di Fiducia per la lavorazione delle pratiche e la generazione dei report CUG.],
  [CDF], [Consigliere di Fiducia – figura istituzionale di riferimento che riceve, gestisce e chiude le segnalazioni protette relative a molestie o _mobbing_.],
  [CUG], [Comitato Unico di Garanzia – organo accademico preposto alla tutela delle pari opportunità e al benessere lavorativo, destinatario della reportistica statistica anonima.],
  [DPO], [Data Protection Officer – Responsabile della Protezione dei Dati, autorizzato alla consultazione in sola lettura dell'Audit Log tramite il ruolo `AUDIT_AUTORIZZATO`.],
  [Diario delle evidenze], [Spazio confidenziale cifrato lato client, accessibile anche _offline_, in cui l'utente può registrare, datare e raccogliere prove relative a episodi di _mobbing_ o molestie.],
  [_Safeguarding_ accademico], [Insieme delle misure preventive e di intervento progettate per tutelare la comunità universitaria contro abusi, discriminazioni e violenze.],
  [API / RPC], [Application Programming Interface / Remote Procedure Call – interfacce lato server realizzate nell'MVP tramite Edge Functions (Deno) e funzioni SQL PostgreSQL (`SECURITY DEFINER`).],
  [BaaS], [Backend-as-a-Service – piattaforma backend integrata (Supabase) che fornisce PostgreSQL, Auth, Storage, Realtime ed Edge Functions.],
  [`MO_GU` / `MO_GCDF`], [Moduli applicativi di Gestione Utente (`MO_GU`) e Gestione Consigliere di Fiducia (`MO_GCDF`) definiti nella decomposizione in sottosistemi di `SDD_Pharos`.],
  [E2EE], [End-to-End Encryption – modello di cifratura lato client (`AES-256-GCM` e `RSA-OAEP` SHA-256) che garantisce che backend e database trattino esclusivamente payload cifrati opachi.],
  [DEK], [Data Encryption Key – chiave simmetrica dedicata alla cifratura dei contenuti (`DEK_Diario` per il Diario delle evidenze, `DEK_Pratica` per la segnalazione, `DEK_Interna_Pratica` per le note interne del CDF).],
  [MFA/TOTP], [Multi-Factor Authentication / Time-based One-Time Password – meccanismo di autenticazione a due fattori obbligatorio per i ruoli privilegiati (`CDF`, `AUDIT_AUTORIZZATO`).],
  [JWT], [JSON Web Token – token crittografico utilizzato per autenticare e propagare identità e ruolo applicativo (`app_metadata`) nelle richieste verso database ed Edge Functions.],
  [RBAC], [Role-Based Access Control – modello di controllo degli accessi basato sui ruoli applicativi (`UTENTE`, `CDF`, `AUDIT_AUTORIZZATO`).],
  [RLS], [Row-Level Security – meccanismo nativo di PostgreSQL che applica policy di isolamento e controllo accessi direttamente a livello di singola riga del database.],
  [ACID], [Atomicity, Consistency, Isolation, Durability – proprietà transazionali garantite da PostgreSQL per assicurare l'aggiornamento atomico tra pratica e Audit Log.],
  [UUID], [Universally Unique Identifier – identificativo opaco impiegato per chiavi primarie e per nominare gli oggetti nello Storage cifrato evitando riferimenti parlanti.],
  [Audit Log (_append-only_)], [Registro di tracciamento delle operazioni critiche (`VoceAudit`) protetto da trigger SQL di sola aggiunta, lock transazionale e _hash-chaining_, inaccessibile al CDF.],
  [SSO / SAML 2.0], [Single Sign-On / Security Assertion Markup Language 2.0 – meccanismo federato di autenticazione istituzionale previsto per il rilascio a regime.],
  [HSM/KMS], [Hardware Security Module / Key Management Service – modulo hardware o servizio dedicato alla custodia delle chiavi crittografiche nella configurazione a regime (`IServizioHSM`).],
  [WORM], [Write Once Read Many – modalità di archiviazione immodificabile prevista a regime per la conservazione esterna dell'Audit Log.],
  [VPS / SMTP], [Virtual Private Server / Simple Mail Transfer Protocol – infrastruttura server e servizio di posta elettronica istituzionale previsti al rilascio a regime.],
  [WCAG 2.1 AA], [Web Content Accessibility Guidelines 2.1 (livello AA) – standard W3C di riferimento per la verifica dell'accessibilità dell'interfaccia web.],
  [GDPR], [General Data Protection Regulation – Regolamento (UE) 2016/679 sulla protezione dei dati personali e sulla riservatezza.],
  [Test Frame], [Combinazione di scelte (una per categoria) ricavata con il metodo Category-Partition, corredata dall'oracolo atteso e mappata sui Test Case di sistema (`TC-SYS-*`).],
  [Category-Partition], [Metodo di derivazione dei test che scompone input e stato di contesto in parametri, categorie e scelte, annotate con `[ERROR]`, `[PROPERTY]` e `[IF]`, per generare sistematicamente i Test Frame.],
  [`TF_*` / `TC-SYS-*`], [Codici dei Test Frame (`TF_<AREA>_<NN>`) e dei Test Case di sistema (`TC-SYS-<NNN>`) formalizzati nella sezione Casi di Test.],
)

#pagebreak()


== Riferimenti

- *Statement of Work (SoW / Scope Statement) – Progetto Pharos:* Documento fondativo del progetto; definisce _scope_, suddivisione modulare iniziale, vincoli, esclusioni originarie e obiettivi concordati.

- *Requirements Analysis Document (`RAD_Pharos`), v1.1:* Specifica dei requisiti funzionali e non funzionali, degli scenari e dei casi d'uso costituenti l'oracolo primario per i test di sistema e di accettazione.

- *System Design Document (`SDD_Pharos`), v1.0:* Documento di progettazione architetturale del sistema e dei sottosistemi, riferimento per la definizione dei test di integrazione.

- *Design Pattern Document (`DPD_Pharos`), v1.0:* Documento di sintesi dei design pattern e dei vincoli strutturali adottati, riferimento per i test di unità e la verifica del disaccoppiamento.

- *Minuta n. 7 (`C09_Minuta_2026-11-27`):* Verbale di riunione di progetto che formalizza la riduzione controllata dello _scope_ per l'MVP, rimuovendo il Modulo IA di Triage (e il relativo sottosistema Triage Guidato) per vincoli temporali.

- *`ADR-002` – Architettura Tecnologica, Sicurezza, Infrastruttura, UI e Strategia di Testing per l'MVP di Pharos:* Formalizza lo stack tecnologico definitivo dell'MVP, il modello crittografico e di autenticazione, le deviazioni controllate rispetto a `SDD_Pharos` e le cinque batterie di test automatizzati.

- *Object-Oriented Software Engineering: Using UML, Patterns, and Java:* Bruegge, B., & Dutoit, A. H. (2013). Pearson, 3ª Edizione. Testo accademico adottato come linea guida metodologica per la strategia di testing e la strutturazione del Test Plan. ISBN: 978-1292024011.

- *Linee Guida del CUG (Comitato Unico di Garanzia):* Regolamenti interni di Ateneo relativi alle procedure di supporto, segnalazione e tutela del benessere lavorativo e studentesco. Disponibili sul portale istituzionale: #link("https://cug.unisa.it/normativa-di-riferimento")[Sezione CUG di Ateneo].

- *GDPR – Regolamento (UE) 2016/679:* Regolamento Generale sulla Protezione dei Dati, riferimento normativo per i requisiti di riservatezza, cifratura, anonimato statistico e minimizzazione dei metadati. Testo ufficiale: #link("https://eur-lex.europa.eu/eli/reg/2016/679/oj")[EUR-Lex: Regolamento (UE) 2016/679].

- *WCAG 2.1 – Web Content Accessibility Guidelines (W3C Recommendation):* Standard di riferimento per i criteri di verifica dell'accessibilità di livello AA dell'interfaccia web. Specifiche ufficiali: #link("https://www.w3.org/TR/WCAG21/")[W3C WCAG 2.1].

#pagebreak()

== Panoramica del documento
Il presente Test Plan Document (TPD) ha lo scopo di definire la strategia, l’organizzazione, gli ambienti, gli strumenti e i criteri di accettazione per le attività di Verifica e Convalida (V&V) dell’MVP della piattaforma Pharos.

Il documento si rivolge al team di sviluppo e qualità, ai docenti del corso e agli stakeholder istituzionali, fornendo una guida operativa condivisa per l’esecuzione, il tracciamento e la valutazione dei risultati dei test.

Il testo è strutturato per accompagnare progressivamente il lettore dalla definizione del perimetro di verifica fino alla pianificazione operativa delle campagne di test. Le prime sezioni sono organizzate come segue:

- @introduzione *Introduzione:* Presenta gli obiettivi del piano, il perimetro e i moduli dell'MVP soggetti a verifica, le esclusioni formali, i ruoli coinvolti nella V&V, il glossario di testing e di dominio, i riferimenti documentali/tecnologici e la presente struttura.

- @relazione_documenti *Relazione con Altri Documenti:* Colloca il TPD nell'ecosistema documentale di progetto, esplicitando le dipendenze a monte (SoW, `RAD_Pharos`, `SDD_Pharos`, `DPD_Pharos`, Minuta n. 7, `ADR-002`) e gli artefatti prodotti a valle (TCS, TIR, TSR).

- @panoramica_sistema *Panoramica del Sistema:* Sintetizza l'architettura Client/Server a tre livelli del SUT, lo stack tecnologico, tutti i sottosistemi funzionali e di persistenza, i ruoli applicativi, i flussi `[F1]`–`[F4]` e i confini del sistema con le relative esclusioni.

- @feature_da_testare *Feature da Testare e da Non Testare:* Definisce il perimetro _risk-based_ della campagna di V&V, dettagliando le macro-feature ad alta priorità (`FT_01`–`FT_09`) e i requisiti non funzionali critici dell'MVP inclusi nei test, insieme alle esclusioni formali motivate rispetto a `RAD_Pharos`, `SDD_Pharos`, SoW, Minuta n. 7 e `ADR-002`.

- @criteri_pass_fail *Criteri di Pass/Fail:* Stabilisce i livelli di oracolo di test, gli esiti dei singoli Test Case (`PASS`, `FAIL`, `BLOCKED`), la classificazione delle severità dei difetti (`S1`–`S4`), le soglie minime di _line coverage_ (Vitest, Deno Test) e di sicurezza (pgTAP), nonché i criteri oggettivi di accettazione complessiva (`Global PASS`) per il rilascio dell'MVP.

- @approccio *Approccio:* Chiarisce revisione del codice (analisi statica e Pull Request su GitHub), strategie per unità, integrazione e sistema (functional e acceptance testing), strumenti e regressione.

- @criteri_sospensione_ripresa *Sospensione e rimessa in attività:* Condizioni misurabili di sospensione (`CS_01`–`CS_04`), gestione dei blocchi e modalità di ripresa post-risoluzione (`RR_01`–`RR_03`).

- @deliverable_test *Test Deliverables:* Formalizza i deliverable documentali IEEE Std 829-1998 (`TPD`, `TCS`, `TIR`, `TSR`).

- @materiale_testing *Materiale di Testing:*  Formalizza gli ambienti locale e condivisi (`CI`, Staging UE), requisiti hardware/software, configurazioni, isolamento/mock, dataset sintetici e procedura riproducibile.

-@casi_test *Casi di Test:* Formalizza la derivazione sistematica dei test di sistema tramite il metodo _Category-Partition_ (parametri, categorie, scelte e vincoli), la tracciabilità tra la documentazione e componenti MVP, nonché i _Test Frame_ con i relativi oracoli e la mappatura verso i casi di test eseguibili per le funzionalità critiche del sistema.
