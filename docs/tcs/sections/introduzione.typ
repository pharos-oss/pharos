#import "../../templates/common.typ": table-style, palette-primary

= Introduzione <introduzione>
Il presente *Test Case Specification (TCS)* formalizza in modo puntuale e riproducibile i casi di test di sistema derivati tramite la metodologia *Category-Partition* dalla strategia definita nel Test Plan Document (TPD) per la piattaforma *Pharos*. Il documento fornisce al team di sviluppo e verifica gli elementi operativi necessari per eseguire i controlli in modo deterministico, valutandone l'esito rispetto a oracoli chiari e tracciabili verso i requisiti di progetto.

== Obiettivo e perimetro del documento
L'obiettivo del TCS è tradurre le quattro aree funzionali critiche del flusso `[F3]` dell'MVP di Pharos in specifiche eseguibili di test di sistema (`TC-SYS-*`), derivando a monte parametri, categorie, codici di scelta, vincoli e *Test Frame* completi (`TF_*`), e concretizzando ciascun Test Frame 1:1 nella relativa scheda operativa con pre-condizione, flusso di eventi (`INPUT | VALORE`) e oracolo:

+ *Invio segnalazione* (`FT_04`): composizione e inoltro cifrato End-to-End con gestione eventi del Diario, allegati, bozze e canale di persistenza (`TF_INV_01`--`TF_INV_12` → `TC-SYS-101`--`TC-SYS-112`);
+ *Richiesta integrazioni* (`FT_06`): richiesta cifrata di integrazioni da parte del CDF con controllo stati (`STD_01`), autorizzazione RBAC, atomicità Audit Log e isolamento notifiche (`TF_RIC_01`--`TF_RIC_11` → `TC-SYS-201`--`TC-SYS-211`);
+ *Chiusura formale della pratica* (`FT_08`): chiusura immutabile con definizione dell'esito, nota conclusiva cifrata, blocco di sola lettura, Audit Log ACID e notifiche (`TF_CHI_01`--`TF_CHI_16` → `TC-SYS-301`--`TC-SYS-316`);
+ *Ricezione notifiche di stato* (`FT_06`--`FT_08`): recapito di notifiche cieche/neutre in-app ed e-mail _opt-in_ sulle transizioni notificabili di `STD_01` e isolamento guasti (`TF_NOT_01`--`TF_NOT_09` → `TC-SYS-401`--`TC-SYS-409`).

In coerenza con la strategia di verifica del `TPD` e dell'`ADR-002`, la piattaforma include anche test di unità (`Vitest`) eseguiti automaticamente in CI a copertura della logica applicativa isolata; tali verifiche non sono tuttavia oggetto del presente TCS, che è dedicato esclusivamente alla specifica dei *48 casi di test di sistema con Category-Partition*. Restano inoltre formalmente esclusi dall'MVP il Modulo IA di Triage (Minuta n° 7 e `ADR-002`), gli iter esterni presso le Forze dell'Ordine e le integrazioni rimandate al rilascio a regime (SSO SAML 2.0, HSM/KMS hardware, WORM esterno, VPS/SMTP di Ateneo).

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
  [TCS], [Test Case Specification — documento che specifica nel dettaglio i casi di test di sistema, comprensivi di identificativo, Test Frame completo, pre-condizioni, input concreti, flusso di eventi e oracolo.],
  [TPD], [Test Plan Document — documento a monte che stabilisce strategia, perimetro, ambienti, strumenti e criteri di accettazione della campagna di V&V.],
  [TIR], [Test Incident Report — documento destinato alla registrazione delle anomalie e dei difetti rilevati in caso di esito negativo di un caso di test.],
  [TSR], [Test Summary Report — documento riepilogativo degli esiti della campagna di verifica e del soddisfacimento dei criteri di uscita.],
  [SUT], [System Under Test — il sistema software sottoposto a verifica nella campagna di testing, corrispondente nell'MVP all'ecosistema Pharos descritto nell'`ADR-002`.],
  [Caso di test], [Insieme strutturato di identificativo (`TC-SYS-<NNN>`), Test Frame completo, pre-condizioni, input concreti, flusso di eventi e oracolo progettato per verificare uno scenario di sistema.],
  [Test Frame (TF)], [Tupla astratta completa di scelte valide/errate — una scelta esplicita per ogni categoria di parametro e condizione ambientale, senza omissioni — derivata con metodologia _Category-Partition_ in @casi_test (`TF_<AREA>_<NN>`).],
  [Oracolo di test], [Risultato atteso e verificabile rispetto al quale viene giudicato l'esito (_Pass_ / _Fail_) dell'esecuzione di un caso di test.],
  [MVP], [Minimum Viable Product — versione iniziale della piattaforma Pharos oggetto della presente specifica di test.],
  [RAD], [Requirements Analysis Document — documento che formalizza i requisiti funzionali, non funzionali e i casi d'uso del sistema.],
  [SDD], [System Design Document — documento che descrive l'architettura software e la decomposizione in sottosistemi di Pharos.],
  [DPD], [Design Pattern Document — documento che raccoglie e motiva i design pattern (`Adapter`, `State`, `Observer`) e i vincoli strutturali adottati.],
  [ADR], [Architecture Decision Record — documento che registra le decisioni tecnologiche, di sicurezza e di testing adottate per l'MVP.],
  [CDF], [Consigliere di Fiducia — ruolo privilegiato che prende in carico, gestisce e chiude le segnalazioni protette.],
  [E2EE / DEK], [End-to-End Encryption (`AES-256-GCM`, `RSA-OAEP`) e Data Encryption Key simmetriche dedicate (`DEK_Diario`, `DEK_Pratica`, `DEK_Interna_Pratica`) che garantiscono l'opacità dei payload sensibili su backend e database.],
  [RBAC / RLS], [Role-Based Access Control e Row-Level Security — meccanismi combinati di controllo accessi per ruolo applicativo (`UTENTE`, `CDF`, `AUDIT_AUTORIZZATO`) e isolamento a livello di riga su PostgreSQL.],
  [MFA / TOTP], [Autenticazione a due fattori basata su codice temporaneo, obbligatoria per i ruoli privilegiati.],
)

== Riferimenti
- *Statement of Work (SoW / Scope Statement) - Progetto Pharos:* Documento fondativo che definisce lo _scope_ contrattuale, la suddivisione modulare iniziale e le esclusioni originarie (tra cui gli iter presso le Forze dell'Ordine).

- *Test Plan Document (TPD) - Progetto Pharos, v0.4:* Documento di pianificazione primaria da cui derivano la strategia, gli ambienti, le priorità di copertura e le quattro aree critiche sottoposte a _Category-Partition_.

- *Requirements Analysis Document (RAD) - Progetto Pharos, v1.3:* Fonte primaria dei requisiti funzionali, non funzionali e dei casi d'uso utilizzati come oracolo per la definizione dei test.

- *System Design Document (SDD) - Progetto Pharos, v1.5:* Riferimento architetturale per la decomposizione in sottosistemi, le firme dei metodi e il diagramma degli stati `STD_01`.

- *Design Pattern Document (DPD) - Progetto Pharos, v1.0:* Riferimento per la verifica del pattern `State` (transizioni e stati terminali) e del pattern `Observer` (isolamento notifiche e atomicità Audit Log).

- *Minuta n° 7 (`C09_Minuta_2026-11-27`, 27/11/2026):* Verbale di progetto che formalizza l'esclusione temporanea del Modulo IA di Triage dallo _scope_ dell'MVP.

- *ADR-002 - Architettura Tecnologica, Sicurezza, Infrastruttura, UI e Strategia di Testing per l'MVP di Pharos (29/11/2026):* Riferimento vincolante per lo stack implementativo dell'MVP e per gli strumenti di test.

- *GDPR (Regolamento UE 2016/679):* Riferimento normativo per i controlli di riservatezza, cifratura, anonimato statistico e minimizzazione dei dati. Testo ufficiale: #link("https://eur-lex.europa.eu/eli/reg/2016/679/oj")[EUR-Lex: Regolamento (UE) 2016/679].

- *Object-Oriented Software Engineering: Using UML, Patterns, and Java:* Bruegge, B., & Dutoit, A. H. (2013). Pearson, 3ª Edizione. Riferimento metodologico per la progettazione e la specifica dei casi di test. ISBN: 978-1292024011.

== Panoramica del documento
Il presente documento si rivolge al team di sviluppo e qualità, costituendo il riferimento operativo per l'esecuzione delle verifiche di sistema sull'MVP di Pharos e per la successiva compilazione dei TIR e del TSR.

Il testo è strutturato come segue:
- @introduzione: *Introduzione*: Definisce l'obiettivo del TCS, il perimetro dedicato ai test di sistema con _Category-Partition_, la terminologia adottata e i riferimenti documentali.
- @template_convenzioni: *Template e convenzione nei casi di test*: Formalizza lo schema di nomenclatura (`TC-SYS-<NNN>`), le regole di costruzione completa dei Test Frame (tutte le scelte per ogni entry), le specifiche di input e i dati iniziali di seed (@specifiche_input), il formato della scheda, le *Output specifications* con i criteri oggettivi `PASS`/`FAIL` (@specifiche_output) e un esempio compilato.
- @esigenze_ambientali: *Esigenze ambientali*: Descrive requisiti hardware e software, servizi e porte, dati di popolamento, strumenti e simulazioni per area e scostamenti dal Test Plan.
- @casi_test: *Casi di Test*: Formalizza, per ciascuna delle quattro aree critiche, la tracciabilità architetturale, il partizionamento in parametri/categorie/scelte/vincoli, la tabella dei Test Frame completi e le 48 schede operative dei casi di test di sistema (`TC-SYS-101`--`TC-SYS-409`).
- @identificativi_casi_di_test: *Identificativi dei casi di test (Catalogo e Tracciabilità)*: Riepiloga in modo univoco tutti i 48 identificativi `TC-SYS-*` mappati 1:1 con i rispettivi Test Frame completi e i requisiti di riferimento.
- @dipendenze_casi_di_test: *Dipendenze tra casi di test*: Formalizza le dipendenze propedeutiche tra i 48 casi di sistema, i criteri di dipendenza, l'ordine di esecuzione per livelli e la verifica di assenza di dipendenze circolari.
