#import "../../templates/common.typ": table-style, palette-primary

= Introduzione <introduzione>
Il presente *Test Case Specification (TCS)* formalizza in modo puntuale e riproducibile i singoli casi di test derivati dalla strategia definita nel Test Plan Document (TPD) per la piattaforma *Pharos*. Il documento fornisce al team di sviluppo e verifica gli elementi operativi necessari per eseguire i controlli in modo deterministico, valutandone l'esito rispetto a oracoli chiari e tracciabili verso i requisiti di progetto.

== Obiettivo del documento
L'obiettivo del TCS è tradurre il perimetro di Verifica e Convalida (V&V) stabilito nel TPD in specifiche eseguibili, definendo per ciascun caso di test identificativo univoco, finalità, precondizioni, dati di input, passi operativi, risultato atteso e collegamento ai requisiti del RAD, ai contratti progettuali di SDD/DPD e alle decisioni dell'ADR-002.

I casi di test qui raccolti coprono l'intero perimetro implementato per l'MVP di Pharos, articolato nei quattro flussi architetturali attivi:

+ `[F1]` Autenticazione tramite e-mail istituzionale (whitelist di dominio), password e MFA (TOTP) per i ruoli privilegiati, controllo accessi RBAC/RLS _default-deny_ e rate limiting;
+ `[F2]` Gestione del Diario delle evidenze cifrato lato client (_offline-first_ via PWA), Recovery Key, Panic Button e consultazione della rubrica dei Servizi Territoriali;
+ `[F3]` Inoltro cifrato End-to-End, lavorazione, richiesta integrazioni e chiusura immutabile delle Pratiche, notifiche cieche/neutre e registrazione atomica su Audit Log _append-only_ con _hash-chaining_;
+ `[F4]` Generazione ed esportazione di Report Statistici anonimizzati per il Comitato Unico di Garanzia (CUG) con applicazione delle soglie minime di anonimato.

La specifica include inoltre i casi di test dedicati ai requisiti non funzionali critici (assenza di dati sensibili in chiaro su rete e database, immutabilità delle pratiche chiuse, conformità di accessibilità WCAG 2.1 livello AA). Restano formalmente esclusi i casi di test relativi al Modulo IA di Triage (escluso dall'MVP come da Minuta n° 7 e ADR-002), agli iter esterni presso le Forze dell'Ordine e alle integrazioni rimandate al rilascio a regime (SSO SAML 2.0, HSM/KMS hardware, WORM esterno, VPS/SMTP di Ateneo).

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
  [TCS], [Test Case Specification — documento che specifica nel dettaglio i singoli casi di test, comprensivi di identificativo, precondizioni, input, passi di esecuzione e risultati attesi.],
  [TPD], [Test Plan Document — documento a monte che stabilisce strategia, perimetro, ambienti, strumenti e criteri di accettazione della campagna di V&V.],
  [TIR], [Test Incident Report — documento destinato alla registrazione delle anomalie e dei difetti rilevati in caso di esito negativo di un caso di test.],
  [TSR], [Test Summary Report — documento riepilogativo degli esiti della campagna di verifica e del soddisfacimento dei criteri di uscita.],
  [SUT], [System Under Test — il sistema software sottoposto a verifica nella campagna di testing, corrispondente nell'MVP all'ecosistema Pharos descritto nell'ADR-002.],
  [Caso di test], [Insieme strutturato di identificativo, precondizioni, input, azioni e risultati attesi progettato per verificare un requisito funzionale, non funzionale o di sicurezza.],
  [Test Frame (TF)], [Tupla astratta di scelte valide (una per categoria di ciascun parametro e condizione ambientale) derivata con metodologia _Category Partition_ nella sezione @casi_test (`TF_<AREA>_<NN>`); viene istanziata con dati concreti, passi e oracolo nella scheda del caso di test di sistema.],
  [Oracolo di test], [Risultato atteso e verificabile rispetto al quale viene giudicato l'esito (_Pass_ / _Fail_) dell'esecuzione di un caso di test.],
  [MVP], [Minimum Viable Product — versione iniziale della piattaforma Pharos oggetto della presente specifica di test.],
  [RAD], [Requirements Analysis Document — documento che formalizza i requisiti funzionali, non funzionali e i casi d'uso del sistema.],
  [SDD], [System Design Document — documento che descrive l'architettura software e la decomposizione in sottosistemi di Pharos.],
  [DPD], [Design Pattern Document — documento che raccoglie e motiva i design pattern (`Adapter`, `State`, `Observer`) e i vincoli strutturali adottati.],
  [ADR], [Architecture Decision Record — documento che registra le decisioni tecnologiche, di sicurezza e di testing effettivamente adottate per l'MVP.],
  [CDF], [Consigliere di Fiducia — ruolo privilegiato che prende in carico, gestisce e chiude le segnalazioni protette.],
  [CUG], [Comitato Unico di Garanzia — organo accademico destinatario dei report statistici anonimizzati.],
  [DPO], [Data Protection Officer — Responsabile della Protezione dei Dati, autorizzato alla consultazione in sola lettura dell'Audit Log tramite il ruolo `AUDIT_AUTORIZZATO`.],
  [E2EE / DEK], [End-to-End Encryption (`AES-256-GCM`, `RSA-OAEP`) e Data Encryption Key simmetriche dedicate (`DEK_Diario`, `DEK_Pratica`, `DEK_Interna_Pratica`) che garantiscono l'opacità dei payload sensibili su backend e database.],
  [RBAC / RLS], [Role-Based Access Control e Row-Level Security — meccanismi combinati di controllo accessi per ruolo applicativo (`UTENTE`, `CDF`, `AUDIT_AUTORIZZATO`) e isolamento a livello di riga su PostgreSQL.],
  [MFA / TOTP], [Autenticazione a due fattori basata su codice temporaneo, obbligatoria per i ruoli privilegiati.],
  [WCAG 2.1 AA], [Standard W3C di riferimento per la verifica dell'accessibilità dell'interfaccia PWA.],
)

== Riferimenti
- *Statement of Work (SoW / Scope Statement) - Progetto Pharos:* Documento fondativo che definisce lo _scope_ contrattuale, la suddivisione modulare iniziale e le esclusioni originarie (tra cui gli iter presso le Forze dell'Ordine).

- *Test Plan Document (TPD) - Progetto Pharos:* Documento di pianificazione primaria da cui derivano la strategia, i livelli di test, gli ambienti, le priorità di copertura; i 50 Test Frame (_Category Partition_) sono derivati nel presente TCS in @casi_test.

- *Requirements Analysis Document (RAD) - Progetto Pharos, v1.0 (23/11/2026):* Fonte primaria dei requisiti funzionali, non funzionali e dei casi d'uso utilizzati come oracolo per la definizione dei test.

- *System Design Document (SDD) - Progetto Pharos, v1.1:* Riferimento architetturale per la decomposizione in sottosistemi, le firme dei metodi e le interfacce coinvolte nei test di integrazione e sistema.

- *Design Pattern Document (DPD) - Progetto Pharos, v1.0:* Riferimento per la verifica del disaccoppiamento, del pattern `State` (transizioni e stati terminali), del pattern `Observer` (isolamento notifiche e atomicità Audit Log) e dell'`Adapter`.

- *Minuta n° 7 (`C09_Minuta_2026-11-27`, 27/11/2026):* Verbale di progetto che formalizza l'esclusione temporanea del Modulo IA di Triage dallo _scope_ dell'MVP.

- *ADR-002 - Architettura Tecnologica, Sicurezza, Infrastruttura, UI e Strategia di Testing per l'MVP di Pharos (29/11/2026):* Riferimento vincolante per lo stack implementativo dell'MVP e per le cinque suite automatizzate (`Vitest`, `pgTAP`, `Deno Test`, `Playwright`, `@axe-core/playwright`).

- *GDPR (Regolamento UE 2016/679):* Riferimento normativo per i controlli di riservatezza, cifratura, anonimato statistico e minimizzazione dei dati. Testo ufficiale: #link("https://eur-lex.europa.eu/eli/reg/2016/679/oj")[EUR-Lex: Regolamento (UE) 2016/679].

- *WCAG 2.1 - Web Content Accessibility Guidelines (W3C Recommendation):* Standard di riferimento per i test di accessibilità di livello AA. Specifiche ufficiali: #link("https://www.w3.org/TR/WCAG21/")[W3C WCAG 2.1].

- *Object-Oriented Software Engineering: Using UML, Patterns, and Java:* Bruegge, B., & Dutoit, A. H. (2013). Pearson, 3ª Edizione. Riferimento metodologico per la progettazione e la specifica dei casi di test. ISBN: 978-1292024011.

== Panoramica del documento
Il presente documento si rivolge al team di sviluppo e qualità, costituendo il riferimento operativo per l'esecuzione manuale e automatizzata delle verifiche sull'MVP di Pharos e per la successiva compilazione dei TIR e del TSR.

Il testo è strutturato come segue:
- @introduzione: *Introduzione*: Definisce l'obiettivo del TCS, il perimetro dell'MVP, la terminologia adottata, i riferimenti documentali e la struttura del documento.
- @template_convenzioni: *Template e convenzione nei casi di test*: Formalizza lo schema di nomenclatura a due livelli (`TC-<LIVELLO>-<NNN>[.<NN>]`), i criteri di allocazione e unicità, la mappatura con i Test Frame derivati in @casi_test, la scala delle priorità, la guida ai sette campi della scheda IEEE 829 e un esempio di compilazione.
- @casi_test: *Casi di Test*: Formalizza la derivazione dei test di sistema con il metodo _Category-Partition_ (parametri, categorie, scelte, vincoli), la tracciabilità verso RAD, SDD e DPD e i _Test Frame_ con i relativi oracoli.
- @identificativi_casi_di_test: *Identificativi dei casi di test (Catalogo e Tracciabilità)*: Assegna in modo univoco gli identificativi della baseline dell'MVP suddivisi per livello e fascia modulare (`TC-SYS`, `TC-UNIT`, `TC-INT-DB`, `TC-INT-API`, `TC-A11Y`) formalizza la mappatura integrale con i 50 Test Frame (_Category Partition_) derivati in @casi_test e riporta la tracciabilità dei test automatizzati implementati verso i casi di Livello 1.