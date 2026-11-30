#import "../../templates/common.typ": table-style, palette-primary

= Introduzione <introduzione>
Il presente Test Plan definisce l'organizzazione, la strategia, le risorse, i criteri di accettazione e la pianificazione temporale delle attività di Verifica e Convalida (V&V) della piattaforma Pharos. L'obiettivo è individuare in modo sistematico le discrepanze tra il comportamento osservato del sistema implementato e le specifiche definite nei documenti di analisi e progettazione, riducendo il rischio di difetti critici prima del rilascio operativo.

== Obiettivo del documento
La campagna di testing copre l'intero perimetro applicativo e di sicurezza effettivamente implementato per l'MVP di Pharos (PWA Vue.js/PrimeVue e backend Supabase/PostgreSQL configurato per la residenza primaria dei dati in area UE, con validazione in ambiente locale containerizzato), articolato nei quattro flussi architetturali attivi:

+ [F1] Autenticazione tramite e-mail istituzionale (whitelist di dominio), password e MFA (TOTP) per i ruoli privilegiati, controllo accessi RBAC/RLS _default-deny_ e rate limiting;
+ [F2] Gestione del Diario delle evidenze cifrato lato client (_offline-first_ via PWA), Recovery Key, Panic Button e consultazione della rubrica dei Servizi Territoriali;
+ [F3] Inoltro cifrato End-to-End, lavorazione e chiusura immutabile delle Pratiche, notifiche cieche/neutre (Realtime in-app e, su _opt-in_, e-mail) e registrazione atomica su Audit Log _append-only_ con _hash-chaining_;
+ [F4] Generazione ed esportazione di Report Statistici anonimizzati per il Comitato Unico di Garanzia (CUG) con applicazione delle soglie minime di anonimato.

La verifica include inoltre i requisiti non funzionali critici dell'MVP, tra cui l'assenza di dati sensibili in chiaro sul traffico di rete e sul database, l'integrità delle pratiche concluse e la conformità di accessibilità WCAG 2.1 livello AA.

Il Modulo IA di Triage (e il relativo sottosistema Triage Guidato) non viene realizzato nella presente versione della piattaforma ed è pertanto formalmente escluso dal perimetro di verifica, insieme agli iter esterni presso le Forze dell'Ordine e alle componenti infrastrutturali rimandate alla fase di rilascio a regime (integrazione SSO istituzionale SAML 2.0, HSM/KMS hardware, Object Storage WORM esterno e provisioning su VPS/SMTP di Ateneo).

== Definizioni, acronimi e abbreviazioni
#table(
  columns: 2,
  ..table-style(palette-primary),
  inset: 10pt,
  align: horizon,
  table.header(
   [*Nome*],
   [*Definizione*],
  ),
  [TPD], [Test Plan Document — documento che pianifica l'organizzazione, la strategia, gli ambienti, i criteri di accettazione e le attività di Verifica e Convalida del sistema.],
  [V&V], [Verifica e Convalida — insieme delle attività volte ad accertare rispettivamente la conformità del software alle specifiche progettuali e la rispondenza ai bisogni reali degli utenti.],
  [MVP], [Minimum Viable Product — versione iniziale funzionante della piattaforma Pharos comprendente i flussi core e i controlli di sicurezza essenziali.],
  [RAD], [Requirements Analysis Document — documento che formalizza i requisiti funzionali e non funzionali, gli scenari e i casi d'uso del sistema.],
  [SDD], [System Design Document — documento che descrive la progettazione tecnica del sistema, traducendo i requisiti del RAD in un'architettura software concreta.],
  [DPD], [Design Pattern Document — documento che raccoglie e motiva i design pattern adottati nella progettazione del sistema.],
  [ADR], [Architecture Decision Record — documento che registra le decisioni architetturali, tecnologiche, di sicurezza e di testing adottate per l'MVP e le eventuali deviazioni controllate rispetto all'SDD.],
  [API], [Application Programming Interface — interfaccia per la comunicazione tra componenti software, realizzata nell'MVP tramite Edge Functions e RPC PostgreSQL.],
  [CDF], [Consigliere di Fiducia — figura istituzionale di riferimento che riceve, gestisce e chiude le segnalazioni protette relative a molestie o _mobbing_.],
  [CUG], [Comitato Unico di Garanzia — organo accademico preposto alla tutela delle pari opportunità e al benessere lavorativo, destinatario della reportistica statistica anonima.],
  [Diario delle evidenze], [Spazio confidenziale cifrato lato client, accessibile anche _offline_, in cui l'utente può registrare, datare e raccogliere prove relative a episodi di _mobbing_ o molestie.],
  [_Safeguarding_ accademico], [Insieme delle misure preventive e di intervento progettate per tutelare la comunità universitaria contro abusi, discriminazioni e violenze.],
  [E2EE], [End-to-End Encryption — modello di cifratura lato client (`AES-256-GCM` e `RSA-OAEP`) che garantisce che backend e database trattino esclusivamente payload cifrati opachi.],
  [MFA / TOTP], [Multi-Factor Authentication / Time-based One-Time Password — meccanismo di autenticazione a due fattori obbligatorio per l'accesso dei ruoli privilegiati (`CDF`, `AUDIT_AUTORIZZATO`).],
  [RBAC], [Role-Based Access Control — modello di controllo degli accessi basato sui ruoli applicativi (`UTENTE`, `CDF`, `AUDIT_AUTORIZZATO`).],
  [RLS], [Row-Level Security — meccanismo nativo di PostgreSQL che applica policy di isolamento e controllo accessi direttamente a livello di singola riga del database.],
  [Audit Log (_append-only_)], [Registro di tracciamento delle operazioni del CDF protetto da trigger SQL di sola aggiunta e concatenazione crittografica (_hash-chaining_), inaccessibile al CDF stesso.],
  [PWA], [Progressive Web App — applicazione web installabile con supporto _offline-first_ tramite Service Worker e archiviazione locale cifrata su IndexedDB.],
  [WCAG 2.1 AA], [Web Content Accessibility Guidelines 2.1 (livello AA) — standard W3C di riferimento per la verifica dell'accessibilità dell'interfaccia web.],
  [GDPR], [General Data Protection Regulation — Regolamento (UE) 2016/679 sulla protezione dei dati personali e sulla riservatezza.],
  [TCS], [Test Case Specification — documento che dettaglia i singoli casi di test derivati dal TPD, includendo precondizioni, input, passi operativi e oracolo atteso.],
  [TIR], [Test Incident Report — documento che traccia ogni anomalia o discrepanza rilevata durante l'esecuzione dei test, con relativa severità e stato di risoluzione.],
  [TSR], [Test Summary Report — documento conclusivo che riepiloga gli esiti della campagna di V&V, le metriche di copertura e la valutazione dei criteri di uscita.],
)

== Riferimenti
- *Statement of Work (SoW) - Progetto Pharos:* Documento fondativo del progetto; definisce _scope_, vincoli, esclusioni e obiettivi concordati.

- *Requirements Analysis Document (RAD) - Progetto Pharos, v1.0 (23/11/2026):* Specifica dei requisiti funzionali e non funzionali, degli scenari e dei casi d'uso costituenti il riferimento primario per i test di accettazione.

- *System Design Document (SDD) - Progetto Pharos, v0.8:* Documento di progettazione architetturale del sistema e dei sottosistemi a regime.

- *Design Pattern Document (DPD) - Progetto Pharos, v0.2:* Documento di sintesi dei design pattern e dei vincoli strutturali adottati.

- *Minuta n° 7 (`C09_Minuta_2026-11-27`):* Verbale di riunione di progetto che formalizza la riduzione controllata dello _scope_ per l'MVP, stabilendo l'esclusione temporanea del Modulo IA di Triage Guidato per vincoli temporali.

- *ADR-002 - Architettura Tecnologica, Sicurezza, Infrastruttura, UI e Strategia di Testing per l'MVP di Pharos (29/11/2026):* Formalizza lo stack MVP, le deviazioni controllate rispetto all'SDD, il modello crittografico/autenticazione e le cinque batterie di test automatizzati (`Vitest`, `pgTAP`, `Deno Test`, `Playwright`, `@axe-core/playwright`).

- *Linee Guida del CUG (Comitato Unico di Garanzia):* Regolamenti interni di Ateneo relativi alle procedure di supporto, segnalazione e tutela del benessere lavorativo e studentesco. Disponibili sul portale istituzionale: #link("https://cug.unisa.it/normativa-di-riferimento")[Sezione CUG di Ateneo].

- *GDPR (Regolamento UE 2016/679):* Regolamento Generale sulla Protezione dei Dati, riferimento normativo per i requisiti di riservatezza, cifratura, anonimato statistico e minimizzazione dei metadati. Testo ufficiale: #link("https://eur-lex.europa.eu/eli/reg/2016/679/oj")[EUR-Lex: Regolamento (UE) 2016/679].

- *WCAG 2.1 - Web Content Accessibility Guidelines (W3C Recommendation):* Standard di riferimento per i criteri di verifica dell'accessibilità di livello AA dell'interfaccia PWA. Specifiche ufficiali: #link("https://www.w3.org/TR/WCAG21/")[W3C WCAG 2.1].

- *Object-Oriented Software Engineering: Using UML, Patterns, and Java:* Bruegge, B., & Dutoit, A. H. (2013). Pearson, 3ª Edizione. Testo accademico adottato come linea guida metodologica per la strategia di testing e la strutturazione della documentazione di V&V. ISBN: 978-1292024011.

== Panoramica del documento
Il presente Test Plan Document (TPD) ha lo scopo di definire la strategia, l'organizzazione, gli ambienti, gli strumenti e i criteri di accettazione per le attività di Verifica e Convalida (V&V) dell'MVP della piattaforma Pharos.

Il documento si rivolge al team di sviluppo e qualità, ai docenti del corso e agli stakeholder istituzionali, fornendo una guida operativa condivisa per l'esecuzione, il tracciamento e la valutazione dei risultati dei test.

Il testo è strutturato per accompagnare progressivamente il lettore dalla definizione del perimetro di verifica fino alla pianificazione operativa delle campagne di test. Le prime sezioni sono organizzate come segue:

- @introduzione: *Introduzione:* Introduce gli obiettivi del documento, il perimetro dell'MVP soggetto a verifica, le definizioni, i riferimenti documentali e la presente struttura.
- @relazione_documenti: *Relazione con Altri Documenti:* Colloca il Test Plan all'interno della documentazione di progetto, esplicitando le dipendenze e la tracciabilità rispetto a SoW, RAD, SDD, DPD e ADR-002.
- @panoramica_sistema: *Panoramica del Sistema:* Sintetizza l'architettura dell'MVP di Pharos, i componenti software coinvolti e i flussi funzionali e di sicurezza sottoposti a verifica.