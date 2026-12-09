#import "../../templates/common.typ": table-style, palette-primary

= Feature da Testare e da Non Testare <feature_da_testare>
Il perimetro funzionale e qualitativo della campagna di Verifica e Convalida (V&V) della piattaforma *Pharos* è definito secondo un approccio _risk-based_ e _priority-driven_. Le scelte di inclusione ed esclusione assicurano il pieno allineamento con i casi d'uso e i requisiti a priorità elevata formalizzati in `RAD_Pharos` (v1.3), con i criteri qualitativi stabiliti nello Statement of Work (SoW), con la decomposizione modulare di `SDD_Pharos` (v1.5) e con le decisioni architetturali e di _scope_ dell'MVP formalizzate nella Minuta n. 7 (`C09_Minuta_2026-11-27`) e nell'`ADR-002`.

Lo sforzo di testing è concentrato su tutte e sole le funzionalità e gli Use Case ad alta priorità critici per la tutela dell'utente, la riservatezza End-to-End, l'integrità probatoria, la disponibilità _offline-first_, l'immodificabilità dell'Audit Log e l'usabilità del sistema, integrati dai controlli di sicurezza trasversali e di anonimato statistico previsti per i quattro flussi architetturali attivi (`[F1]`–`[F4]`).

== Feature da testare
Le attività di verifica esercitano le macro-feature ad alta priorità dell'MVP e i requisiti non funzionali critici a esse associati, riconducibili in modo tracciabile ai casi d'uso del RAD, ai criteri qualitativi dello SoW, ai sottosistemi dell'SDD e ai componenti implementativi definiti nell'`ADR-002`.

=== Feature funzionali e Use Case ad alta priorità inclusi
La tabella seguente documenta le feature selezionate per i test di unità, integrazione, sistema e accettazione, esplicitandone il raccordo con i flussi `[F1]`–`[F4]`, gli Use Case e i requisiti del RAD.

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (11%, 18%, 14%, 14%, 17%, 26%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*ID / Flusso*],
      [*Feature / Modulo*],
      [*Use Case / Scenari (RAD)*],
      [*Requisiti (RAD)*],
      [*Sottosistemi e Componenti MVP*],
      [*Focus Principale di Verifica*],
    ),
    [*`FT_01`* \ (`[F1]`)],
    [*Autenticazione, MFA e Controllo Accessi RBAC/RLS*],
    [Prerequisito trasversale per `UC_01`, `UC_03`, `UC_04`, `UC_CDF_01`, `UC_CDF_02`],
    [`RNF_A_01`, `RNF_IF_01` (adattato MVP)],
    [*Gestione Accessi e Sicurezza*: Supabase Auth, `auth-guard`, `cdf-recupera-keystore`, policy RLS _default-deny_],
    [Registrazione e login con e-mail istituzionale (whitelist di dominio e verifica indirizzo); assegnazione esclusiva del ruolo `UTENTE` al self-service; MFA (TOTP) obbligatoria per `CDF` e `AUDIT_AUTORIZZATO`; sblocco keystore `RSA-OAEP` del `CDF`; rate limiting e isolamento RLS tra ruoli e utenti.],
    [*`FT_02`* \ (`[F2]`)],
    [*Diario delle Evidenze Cifrato (_Offline-First_) e Recovery Key*],
    [`UC_03` (`SC_U_02`, `SC_U_07`)],
    [`RF_GU_01`, `RF_GU_02`, `RNF_A_01`, `RNF_A_03`],
    [*Applicazione Web Utente (PWA)*, *Gestione Utente (`MO_GU`)*: `Archivio-OfflineLocale`, `sync_queue`, Web Crypto API (`DEK_Diario`)],
    [Inserimento cronologico di eventi e allegati (validazione formato e soglia massima 50 MB); cifratura client-side `AES-256-GCM` prima della persistenza su `IndexedDB`; operatività _offline-first_ e sincronizzazione coerente; generazione e ripristino tramite `Recovery Key`; inaccessibilità del Diario al `CDF`.],
    [*`FT_03`* \ (`[F2]`)],
    [*Panic Button e Rubrica Servizi Territoriali*],
    [`SC_U_04` (scenario trasversale di primo supporto ed emergenza)],
    [`RF_GU_11`, `RNF_U_04`, `RNF_A_03`],
    [*Applicazione Web Utente (PWA)*: modulo Panic Button, cache locale `Servizio-Territoriale`],
    [Attivazione del Panic Button (uscita inferiore a 200 ms) con azzeramento di `CryptoKey` e testi decifrati in RAM, chiusura dei canali Realtime, rimozione dei token di sessione e reindirizzamento neutro; consultazione completa, anche _offline_, della rubrica dei servizi territoriali e dei contatti di emergenza.],
    [*`FT_04`* \ (`[F3]`)],
    [*Composizione e Inoltro Segnalazione E2EE*],
    [`UC_03` (`SC_U_01`, `SC_U_06`)],
    [`RF_GU_05`, `RF_GU_04`\*, `RNF_A_01`],
    [*Gestione Utente (`MO_GU`)*, *Persistenza Dati*: `invia-segnalazione`, `rpc_invia_segnalazione`, Storage privato `allegati-segnalazioni` (UUID opachi)],
    [Creazione della segnalazione con allegazione di eventi dal Diario e upload cifrato su bucket privato (nomi UUID opachi); cifratura ibrida con `DEK_Pratica` cifrata via `RSA-OAEP` per `CDF` e `UTENTE`; separazione logica tra anagrafica e contenuto; rimozione di eventuali bozze cifrate; passaggio in stato `INVIATA` e creazione atomica di `MetadatoStatistico`.],
    [*`FT_05`* \ (`[F3]`)],
    [*Monitoraggio Stato e Interruzione dell'Iter*],
    [`UC_04` (`SC_U_05`, `SC_U_08`)],
    [`RF_GU_06`, `RF_GU_09`\*, `RNF_A_02`],
    [*Applicazione Web Utente (PWA)*, *Gestione Utente (`MO_GU`)*: `segnalazione-interrompi`, `Storico-Transizione`],
    [Consultazione dell'elenco pratiche, della cronologia stati e delle sole note condivise dal `CDF`; esecuzione del flusso alternativo di rinuncia con conferma esplicita, transizione irreversibile in stato `ARCHIVIATA` (sola lettura) e notifica cieca al `CDF`.],
    [*`FT_06`* \ (`[F3]`)],
    [*Richiesta e Invio Integrazioni Cifrate*],
    [`UC_01` (`SC_U_03`, `SC_U_07`)],
    [`RF_GU_08`, `RF_GCDF_05`\*, `RF_GU_07`\*],
    [*Gestione Utente (`MO_GU`)*, *Gestione CDF (`MO_GCDF`)*, *Gestione Notifiche*: `pratica-aggiorna-stato`, `segnalazione-integra`, `notifica-invia-cieca`],
    [Passaggio in stato `IN_ATTESA_INTEGRAZIONI` lato `CDF`; recapito di notifica cieca all'utente (Realtime in-app e, su _opt-in_, e-mail neutra); caricamento cifrato di nuovi eventi/allegati conformi ai limiti; ritorno automatico allo stato `IN_LAVORAZIONE` con notifica al `CDF`.],
    [*`FT_07`* \ (`[F3]`)],
    [*Presa in Carico e Avanzamento Pratica (Lato CDF)*],
    [`UC_CDF_01` (`SC_CDF_01`, `SC_CDF_02`)],
    [`RF_GCDF_01`, `RF_GCDF_03`, `RF_GCDF_04`],
    [*Applicazione Web CDF*, *Gestione CDF (`MO_GCDF`)*: `pratiche-cdf-lista`, `pratiche-cdf-dettaglio`, `pratica-prendi-in-carico`, `pratica-aggiorna-stato`],
    [Visualizzazione dashboard `CDF` con evidenziazione delle nuove segnalazioni; decifratura client-side dei fascicoli in ordine cronologico; transizioni controllate (`INVIATA` → `PRESA_IN_CARICO` → `IN_LAVORAZIONE`); separazione crittografica tra note condivise (`DEK_Pratica`) e note riservate (`DEK_Interna_Pratica`); blocco modifiche su pratiche archiviate.],
    [*`FT_08`* \ (`[F3]`)],
    [*Chiusura Formale, Immutabilità e Audit Log _Append-Only_*],
    [`UC_CDF_02` (`SC_CDF_03`)],
    [`RF_GCDF_06`, `RNF_A_02`, `RNF_L_02`, `RNF_S_01`],
    [*Gestione CDF (`MO_GCDF`)*, *Audit Log Immodificabile*: `pratica-chiudi`, `rpc_registra-_voce_audit`, `audit-consulta-log`, `VoceAudit`],
    [Selezione obbligatoria dell'esito formale (`RISOLTA_PROCEDURA_INFORMALE`, `AVVIATA_PROCEDURA_FORMALE`, `NON_PROCEDIBILE`) e nota conclusiva cifrata E2EE (obbligatoria per `NON_PROCEDIBILE`, facoltativa per gli altri esiti); attivazione del blocco permanente in sola lettura su `CHIUSA`/`ARCHIVIATA`; scrittura ACID atomica su `VoceAudit` con _hash-chaining_ (`hashPrecedente` → `hashCorrente`), interdizione al `CDF` e consultazione in sola lettura per `AUDIT_AUTORIZZATO`.],
    [*`FT_09`* \ (`[F4]`)],
    [*Reportistica Statistica Anonima per il CUG*],
    [`SC_CDF_04` (elevato a perimetro MVP per vincolo GDPR)],
    [`RF_GCDF_08`†, `RF_GCDF_09`†, `RNF_L_02`],
    [*Reportistica CUG*: `report-genera-cug`, `Metadato Statistico`, `VoceAudit`],
    [Aggregazione sui soli record anonimi di `MetadatoStatistico` (privi di riferimenti a utente o pratica); applicazione delle soglie minime di anonimato con soppressione automatica delle celle sotto soglia; esportazione dei report e tracciamento dell'operazione sull'Audit Log.],
  )
]

_Note sulla selezione dei requisiti:_
- I requisiti contrassegnati con asterisco (`RF_GU_04`\* salvataggio in bozza, `RF_GU_07`\* ricezione notifiche cieche, `RF_GCDF_05`\* richiesta integrazioni, `RF_GU_09`\* interruzione dell'iter) hanno priorità media o bassa nel RAD se considerati isolatamente, ma sono inclusi esclusivamente nel contesto degli Use Case ad alta priorità (`UC_01`, `UC_03`, `UC_04`, `UC_CDF_01`, `UC_CDF_02`) in quanto passi propedeutici o flussi alternativi critici per l'integrità del ciclo di vita della pratica.
- I requisiti contrassegnati con croce (`RF_GCDF_08`†, `RF_GCDF_09`†) hanno priorità funzionale bassa nel RAD, ma la feature `FT_09` è inclusa nel perimetro MVP (`[F4]` in `ADR-002`) per verificare i vincoli critici di anonimato statistico (GDPR) e la tracciabilità delle esportazioni sull'Audit Log.

#pagebreak()

=== Requisiti Non Funzionali e allineamento ai criteri qualitativi dello Statement of Work
In coerenza con gli obiettivi qualitativi dello Statement of Work (SoW), di `RAD_Pharos` e dell'`ADR-002`, la campagna di verifica include i seguenti attributi non funzionali critici, raggruppati secondo i pilastri qualitativi concordati nel SoW:

- *Sicurezza, Privacy by Design e conformità GDPR (SoW – Sicurezza e Riservatezza):*
  - _Riservatezza End-to-End e minimizzazione dei metadati (`RNF_A_01`, `RNF_S_01`):_ verifica tramite ispezione di traffico di rete, bucket Storage e tabelle PostgreSQL che nessun contenuto del Diario, delle segnalazioni, delle note o degli allegati transiti o risieda in chiaro sul backend, che le `CryptoKey` in RAM siano non esportabili e che `LogTecnico` sia privo di dati correlabili all'identità del segnalante.
  - _Audit Log immodificabile e hash-chaining (`RNF_L_02`):_ verifica dell'atomicità transazionale ACID tra aggiornamento della pratica e inserimento in `VoceAudit`, del blocco _append-only_ su `UPDATE`/`DELETE` e della validità della catena crittografica dei record.
  - _Hardening database e sicurezza applicativa (`ADR-002`):_ verifica delle policy RLS _default-deny_ su tutte le tabelle, della fissazione di `search_path` sulle funzioni SQL `SECURITY DEFINER`, della validazione rigorosa dei payload e del rate limiting sulle Edge Functions.

- *Affidabilità, Integrità Probatoria e Continuità Operativa (SoW – Affidabilità e Disponibilità):*
  - _Integrità e immutabilità dello storico (`RNF_A_02`):_ verifica a livello di motore PostgreSQL (`pgTAP`) ed Edge Functions che i trigger SQL impediscano qualsiasi modifica, integrazione o cancellazione su pratiche negli stati terminali `CHIUSA` e `ARCHIVIATA`.
  - _Disponibilità offline-first (`RNF_A_03`):_ verifica della piena operatività del Diario cifrato e della rubrica dei Servizi Territoriali in assenza di rete tramite Service Worker e `IndexedDB`, inclusa la sincronizzazione deterministica tramite `sync_queue` (Last-Write-Wins) al ripristino della connettività.

- *Usabilità, Tutela dell'Utente e Accessibilità (SoW – Usabilità e Inclusività):*
  - _Usabilità, validazione non distruttiva e accessibilità WCAG 2.1 AA (`RNF_U_02`, `RNF_U_03`, `RNF_U_04`):_ verifica del feedback immediato sui file non conformi (formato o dimensione superiore a 50 MB) con preservazione dei dati già compilati, della reattività del Panic Button (inferiore a 200 ms) e della conformità WCAG 2.1 livello AA tramite controlli automatizzati (`@axe-core/playwright`) e manuali.

- *Efficienza, Portabilità e Qualità Ingegneristica (SoW – Prestazioni e Qualità del Software):*
  - _Prestazioni e portabilità (`RNF_P_02`, `RNF_PK_01`):_ verifica dei tempi di caricamento lato CDF (inferiori o uguali a 2 secondi), della riproducibilità containerizzata dell'ambiente backend (`Supabase CLI`) con residenza primaria dei dati configurata in area UE, e del rispetto delle soglie di copertura strutturale del codice fissate in @criteri_pass_fail.

== Feature da non testare
Per allocare le risorse di verifica sui moduli critici ad alta priorità ed evitare sovrapposizioni con funzionalità rimosse dallo _scope_ dell'MVP o demandate all'infrastruttura di produzione a regime, le seguenti feature e componenti sono formalmente *esclusi* dalla campagna di testing.

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (23%, 20%, 13%, 44%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*Feature / Componente Escluso*],
      [*Riferimento Documentale*],
      [*Priorità RAD*],
      [*Motivazione dell'Esclusione*],
    ),
    [*Modulo IA di Triage e sottosistema Triage Guidato*],
    [Minuta n. 7, `ADR-002`, `RAD_Pharos` (`UC_02`, `RF_GU_10`, `RNF_P_01`, `RNF_IM_02`, `RNF_L_01`, `RNF_U_01`)],
    [Media (`UC_02`) / Bassa (`RF_GU_10`)],
    [Modulo opzionale rimosso formalmente dallo _scope_ dell'MVP con la Minuta n. 7 per vincoli temporali e confermato fuori perimetro in `ADR-002`. La sua natura probabilistica (LLM) esula inoltre dagli oracoli deterministici della campagna core e non blocca il percorso formale di segnalazione.],
    [*Modifica ed eliminazione avanzata di eventi del Diario*],
    [`RAD_Pharos` (`RF_GU_03`)],
    [Media],
    [Operazioni CRUD secondarie rispetto al flusso critico di acquisizione cifrata, persistenza _offline_ e allegazione probatoria (`RF_GU_01`, `RF_GU_02`); escluse dalla batteria ad alta priorità e rinviate a cicli di verifica incrementali.],
    [*Ricerca e filtri avanzati della dashboard CDF*],
    [`RAD_Pharos` (`RF_GCDF_02`)],
    [Media],
    [Funzionalità di ausilio alla consultazione non bloccante per la presa in carico; la visualizzazione dell'elenco pratiche e l'evidenziazione prioritaria delle nuove segnalazioni sono già verificate in `FT_07` (`RF_GCDF_01`).],
    [*Gestione dei periodi di assenza temporanea del CDF*],
    [`RAD_Pharos` (`RF_GCDF_07`, `STD_03`)],
    [Bassa (Scenario aggiuntivo)],
    [Funzionalità accessoria a carattere informativo (visualizzazione di un avviso sui tempi di risposta) priva di impatto sulla sicurezza, sulla ricezione delle segnalazioni o sull'integrità delle pratiche.],
    [*Autenticazione federata istituzionale SSO / SAML 2.0 (IDEM-GARR)*],
    [`ADR-002` (Deviazioni controllate), `RAD_Pharos` (`RNF_IF_01`)],
    [Elevata (a regime)],
    [L'integrazione con l'Identity Provider federato di Ateneo (SAML 2.0 / Shibboleth) è prevista esclusivamente per il rilascio istituzionale a regime. Nell'MVP è sostituita da e-mail istituzionale (whitelist di dominio), password e MFA (TOTP), verificati in `FT_01`.],
    [*Modulo hardware HSM / KMS (`IServizioHSM`) e Object Storage WORM esterno*],
    [`ADR-002` (Modello crittografico e Audit Log MVP), `SDD_Pharos`, `RAD_Pharos` (`RNF_L_02`)],
    [Elevata (a regime)],
    [Componenti infrastrutturali previsti solo a regime. Nell'MVP la custodia delle chiavi `CDF` è realizzata tramite keystore cifrato (`PBKDF2-SHA256`) e l'immodificabilità dell'Audit Log tramite trigger PostgreSQL _append-only_ e _hash-chaining_, verificati in `FT_01` e `FT_08`.],
    [*Infrastruttura di produzione su VPS, backup di esercizio e SMTP di Ateneo*],
    [`ADR-002`, `RAD_Pharos` (`RNF_O_01`, `RNF_PK_02`)],
    [Elevata (`RNF_O_01`) / Media (`RNF_PK_02`)],
    [Attività sistemistiche e di esercizio fuori dal perimetro del testing software dell'MVP. La verifica si svolge in ambiente locale containerizzato (`Supabase CLI` con Mailpit/Inbucket per le e-mail) e su istanza cloud Supabase in area UE.],
    [*Applicazioni mobile native dedicate (iOS / Android)*],
    [`ADR-002`, `RAD_Pharos` (`RNF_IM_01`)],
    [Bassa],
    [Nell'MVP l'esperienza mobile e _offline-first_ è erogata tramite PWA installabile (Vue 3 + Workbox + `IndexedDB`); non è previsto lo sviluppo né il testing di app native separate.],
    [*Iter esterni presso le Forze dell'Ordine e servizi territoriali terzi*],
    [SoW (Scope Statement), `RAD_Pharos` (`RF_GU_11`)],
    [—],
    [Esclusi fin dallo Statement of Work poiché esterni ai confini del sistema software Pharos; il testing si limita alla corretta consultazione interna della rubrica (`ServizioTerritoriale`).],
  )
]