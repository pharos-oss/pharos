#import "../../templates/common.typ": table-style, palette-primary

= Identificativi dei casi di test (Catalogo e Tracciabilità) <identificativi_casi_di_test>

La presente sezione assegna formalmente gli identificativi univoci di Livello 1 (`TC-<LIVELLO>-<NNN>`) a tutti i casi di test logici previsti nella baseline dell'MVP di Pharos. L'assegnazione è priva di collisioni, riflette la mappatura integrale con i 51 Test Frame (_Category Partition_) formalizzati nella Sezione 4 del Test Plan Document (`TPD_Pharos`) e garantisce la coerenza trasversale con `RAD` v1.0, `SDD` v1.0, `DPD` v1.0 e `ADR-002`.

Ogni identificativo censito in questo catalogo funge da contenitore logico stabile per i relativi sotto-casi automatizzati di Livello 2 (`TC-<LIVELLO>-<NNN>.<NN>`) sviluppati nelle suite CI; le fasce numeriche a centinaia mantengono un ampio margine di crescita controllata per eventuali nuovi contratti senza alterare gli identificativi già assegnati.

== Allocazione delle fasce numeriche per livello e modulo
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7.5pt,
  align: left + horizon,
  table.header(
    [*Prefisso*],
    [*Fascia `<NNN>`*],
    [*Modulo / Area Funzionale*],
    [*Flusso / Fonte*],
  ),
  [`TC-SYS`], [`001–099`], [Flussi E2E trasversali: autenticazione/MFA (`[F1]`), Diario offline/Panic Button/Rubrica (`[F2]`), operazioni workflow residue (`[F3]`), Report CUG e Audit (`[F4]`)], [`[F1]`–`[F4]`, ADR-002],
  [`TC-SYS`], [`100–199`], [Area _Category Partition_: *Invio segnalazione* (`FT_04`) — `TF_INV_01`–`TF_INV_14`], [`[F3]`, TPD Sez. 4.3],
  [`TC-SYS`], [`200–299`], [Area _Category Partition_: *Richiesta integrazioni* (`FT_06`) — `TF_RIC_01`–`TF_RIC_11`], [`[F3]`, TPD Sez. 4.4],
  [`TC-SYS`], [`300–399`], [Area _Category Partition_: *Chiusura formale della pratica* (`FT_08`) — `TF_CHI_01`–`TF_CHI_17`], [`[F3]`, TPD Sez. 4.5],
  [`TC-SYS`], [`400–499`], [Area _Category Partition_: *Ricezione notifiche di stato* (`FT_06`) — `TF_NOT_01`–`TF_NOT_09`], [`[F3]`, TPD Sez. 4.6],
  [`TC-UNIT`], [`100–199`], [Crittografia client Web Crypto (`AES-256-GCM`, `RSA-OAEP`, `PBKDF2`), _Recovery Key_ e igiene chiavi in RAM], [`[F1]`–`[F3]`, ADR-002],
  [`TC-UNIT`], [`200–299`], [Gestore dello Stato (pattern `State` DPD): transizioni lecite, divieti, stati terminali e gestione errori], [`[F3]`, SDD/DPD],
  [`TC-UNIT`], [`300–399`], [PWA _offline-first_ e `ArchivioOfflineLocale` (`Dexie.js`, `sync_queue` FIFO, _backoff_, LWW)], [`[F2]`, ADR-002],
  [`TC-UNIT`], [`400–499`], [Sicurezza client, _Panic Button_ e timeout sessione], [`[F2]`, ADR-002],
  [`TC-UNIT`], [`500–599`], [Validatori input, allegati, DTO e filtri client non sensibili], [`[F1]`–`[F3]`, RAD],
  [`TC-INT-DB`], [`100–199`], [Policy RLS _default-deny_, isolamento orizzontale/verticale e permessi per ruolo (`UTENTE`, `CDF`, `AUDIT_AUTORIZZATO`)], [`[F1]`–`[F4]`, ADR-002],
  [`TC-INT-DB`], [`200–299`], [Trigger di immutabilità pratiche, `VoceAudit` _append-only_, rollback ACID e integrità _hash-chaining_], [`[F3]`, DPD/ADR-002],
  [`TC-INT-DB`], [`300–399`], [Hardening SQL: privilegi `EXECUTE`, `search_path` su RPC `SECURITY DEFINER` e vincoli `CHECK`], [`[F1]`–`[F4]`, ADR-002],
  [`TC-INT-API`], [`100–199`], [Sicurezza API: `auth-guard` (JWT, ruolo, MFA `aal2`), `cdf-recupera-keystore`, rate limiting e `log-tecnico`], [`[F1]`, ADR-002],
  [`TC-INT-API`], [`200–299`], [Endpoint `MO_GU`: `allegati-prepara-upload`, `segnalazione-invia`, `segnalazione-integra`, `segnalazione-interrompi`], [`[F3]`, SDD/ADR-002],
  [`TC-INT-API`], [`300–399`], [Endpoint `MO_GCDF` e Notifiche: `pratica-*`, `cdf-gestisci-assenza`, `notifica-invia-cieca`], [`[F3]`, SDD/ADR-002],
  [`TC-INT-API`], [`400–499`], [Reportistica CUG e Audit: `report-genera-cug` (soglie anonimato) e `audit-consulta-log`], [`[F4]`, SDD/ADR-002],
  [`TC-A11Y`], [`001–099`], [Conformità WCAG 2.1 livello AA sulle viste PWA Utente e Applicazione Web CDF], [Trasversale, ADR-002],
)

== Registro dei casi di test di Sistema (`TC-SYS` — Playwright)

=== Fascia `001–099`: Flussi E2E trasversali `[F1]`, `[F2]`, `[F3]` residui e `[F4]`
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Titolo sintetico*],
    [*Flusso*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-SYS-001`], [Rifiuto registrazione self-service con dominio e-mail non istituzionale e blocco escalation ruolo], [`[F1]`], [P1], [`RNF_S_01`, ADR-002 Sez. 4.2],
  [`TC-SYS-002`], [Registrazione e accesso nominale `UTENTE` con dominio istituzionale autorizzato], [`[F1]`], [P2], [RAD, ADR-002 Sez. 4.2],
  [`TC-SYS-003`], [Accesso `CDF` con MFA (TOTP) obbligatoria e sblocco keystore con passphrase dedicata], [`[F1]`], [P1], [`RNF_A_01`, ADR-002 Sez. 4.2],
  [`TC-SYS-004`], [Blocco accesso area `CDF` senza completamento MFA e verifica rate limiting], [`[F1]`], [P1], [`RNF_S_01`, ADR-002 Sez. 7],
  [`TC-SYS-005`], [Creazione, modifica e lettura evento nel Diario cifrato lato client (ispezione rete assenza chiaro)], [`[F2]`], [P1], [`RNF_A_01`, ADR-002 Sez. 7],
  [`TC-SYS-006`], [Operatività PWA _offline-first_ (`setOffline(true)`): consultazione Rubrica, modifica Diario e sincronizzazione `sync_queue` al ripristino], [`[F2]`], [P2], [`RNF_A_03`, ADR-002 Sez. 4.6],
  [`TC-SYS-007`], [Recupero accesso al Diario cifrato tramite _Recovery Key_ su contesto browser pulito], [`[F2]`], [P1], [`RNF_A_01`, ADR-002 Sez. 4.1],
  [`TC-SYS-008`], [Attivazione _Panic Button_ (click e scorciatoia tastiera): azzeramento RAM/token, redirect < 200 ms e blocco tasto _Indietro_], [`[F2]`], [P1], [RAD, ADR-002 Sez. 4.6],
  [`TC-SYS-009`], [Presa in carico della pratica da parte del `CDF` (`INVIATA → PRESA_IN_CARICO`), scrittura `VoceAudit` e notifica cieca], [`[F3]`], [P2], [`RF_GCDF_03`, `RNF_L_02`],
  [`TC-SYS-010`], [Invio integrazioni e allegati cifrati da parte dell'`UTENTE` su pratica `IN_ATTESA_INTEGRAZIONI`], [`[F3]`], [P2], [`RF_GU_08`, `RNF_A_01`],
  [`TC-SYS-011`], [Inserimento `NotaCDF` interna vs visibile all'utente e verifica isolamento visibilità], [`[F3]`], [P1], [`RNF_A_01`, ADR-002 Sez. 4.5],
  [`TC-SYS-012`], [Interruzione volontaria dell'iter della segnalazione da parte dell'`UTENTE` e notifica al `CDF`], [`[F3]`], [P2], [ADR-002 Sez. 4.5 (`segnalazione-interrompi`)],
  [`TC-SYS-013`], [Registrazione e chiusura `PeriodoAssenza` del `CDF` con aggiornamento avviso pubblico e `VoceAudit`], [`[F3]`], [P3], [ADR-002 Sez. 4.5 (`cdf-gestisci-assenza`)],
  [`TC-SYS-014`], [Generazione ed esportazione Report Statistico CUG con soppressione celle sotto soglia minima di anonimato], [`[F4]`], [P1], [`RF_GCDF_08`, `RNF_A_01`],
  [`TC-SYS-015`], [Consultazione in sola lettura dell'Audit Log e verifica integrità catena hash tramite ruolo `AUDIT_AUTORIZZATO`], [`[F4]`], [P1], [`RNF_L_02`, ADR-002 Sez. 4.5],
)

=== Fascia `100–199`: Area Invio segnalazione (`FT_04`, flusso `[F3]`) — TPD Sez. 4.3
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Test Frame TPD*],
    [*Scenario verificato e oracolo sintetico*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-SYS-100`], [`TF_INV_01`], [Invio segnalazione nuova con 0 eventi e nessun allegato: stato `INVIATA`, payload cifrato, `MetadatoStatistico` anonimo e notifica cieca al CDF], [P1], [`RF_GU_05`, `RNF_A_01`, `UC_03`],
  [`TC-SYS-101`], [`TF_INV_03`, `TF_INV_05`], [Invio segnalazione nuova con 1 evento (senza e con allegati): evento cifrato e allegati su bucket Storage privato con nomi UUID opachi], [P1], [`RF_GU_05`, `RNF_A_01`],
  [`TC-SYS-102`], [`TF_INV_07`, `TF_INV_09`], [Invio segnalazione nuova con > 1 eventi (senza e con allegati): associazione e cifratura integrale di tutti gli eventi e allegati], [P2], [`RF_GU_05`, `RNF_A_01`],
  [`TC-SYS-103`], [`TF_INV_02`, `TF_INV_04`, `TF_INV_06`, `TF_INV_08`, `TF_INV_10`], [Invio segnalazione a partire da bozza cifrata (0, 1 o > 1 eventi, con/senza allegati) con eliminazione della bozza post-invio], [P2], [`RF_GU_04`, `RF_GU_05`, `SC_U_06`],
  [`TC-SYS-104`], [`TF_INV_11`], [Errore validazione: tipologia non selezionata (`[ERROR]`) — invio bloccato, nessuna riga su DB, messaggio accessibile e dati preservati], [P2], [`RF_GU_05`, `RNF_U_02`],
  [`TC-SYS-105`], [`TF_INV_12`], [Errore validazione: descrizione vuota (`[ERROR]`) — invio bloccato, nessuna riga su DB, messaggio accessibile e dati preservati], [P2], [`RF_GU_05`, `RNF_U_02`],
  [`TC-SYS-106`], [`TF_INV_13`], [Errore integrità: selezione di evento già associato a pratica esistente (`[ERROR]`) — evento rifiutato, pratica esistente invariata], [P2], [`RF_GU_03`, `RF_GU_05`],
  [`TC-SYS-107`], [`TF_INV_14`], [Errore server HTTP `5xx` durante l'invio (`[ERROR]`) — errore mostrato all'utente, dati preservati in bozza cifrata su IndexedDB, nessuna notifica al CDF], [P1], [`RF_GU_04`, `RNF_A_03`],
)

=== Fascia `200–299`: Area Richiesta integrazioni (`FT_06`, flusso `[F3]`) — TPD Sez. 4.4
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Test Frame TPD*],
    [*Scenario verificato e oracolo sintetico*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-SYS-200`], [`TF_RIC_01`, `TF_RIC_03`], [Richiesta integrazioni valida da `IN_LAVORAZIONE` o `PRESA_IN_CARICO`: transizione a `IN_ATTESA_INTEGRAZIONI`, richiesta cifrata, `VoceAudit` e notifica cieca], [P1], [`RF_GCDF_05`, `RF_GU_07`, `RNF_L_02`],
  [`TC-SYS-201`], [`TF_RIC_02`, `TF_RIC_04`], [Richiesta integrazioni con errore temporaneo canale notifiche: stato aggiornato e `VoceAudit` salvata, errore notifica loggato senza rollback (isolamento _Observer_)], [P2], [`RF_GCDF_05`, DPD Sez. 2.3],
  [`TC-SYS-202`], [`TF_RIC_05`], [Transizione vietata da stato `INVIATA` (`[ERROR]`) — richiesta rifiutata dal pattern _State_, stato invariato, nessuna notifica], [P2], [SDD `STD_01`, DPD _State_],
  [`TC-SYS-203`], [`TF_RIC_06`], [Richiesta duplicata su pratica già in `IN_ATTESA_INTEGRAZIONI` (`[ERROR]`) — operazione rifiutata, richiesta precedente invariata], [P2], [SDD `STD_01`, DPD _State_],
  [`TC-SYS-204`], [`TF_RIC_07`, `TF_RIC_08`], [Tentativo di richiesta integrazioni su pratica terminale `CHIUSA` o `ARCHIVIATA` (`[ERROR]`) — blocco applicativo e trigger DB read-only attivi], [P1], [`RNF_A_02`, DPD _State_],
  [`TC-SYS-205`], [`TF_RIC_09`], [Errore validazione: testo richiesta vuoto (`[ERROR]`) — errore sul campo, stato invariato, nessuna notifica], [P3], [`RF_GCDF_05`],
  [`TC-SYS-206`], [`TF_RIC_10`], [Violazione RBAC/RLS: invocazione con ruolo `UTENTE` (`[ERROR]`) — risposta HTTP `403`, stato invariato, nessuna notifica], [P1], [`RNF_S_01`, ADR-002 Sez. 4.5],
  [`TC-SYS-207`], [`TF_RIC_11`], [Errore simulato su `rpc_registra_voce_audit` (`[ERROR]`) — rollback transazionale ACID integrale, stato invariato, nessuna notifica], [P1], [`RNF_L_02`, DPD Sez. 2.3],
)

=== Fascia `300–399`: Area Chiusura formale della pratica (`FT_08`, flusso `[F3]`) — TPD Sez. 4.5
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Test Frame TPD*],
    [*Scenario verificato e oracolo sintetico*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-SYS-300`], [`TF_CHI_01`, `TF_CHI_02`, `TF_CHI_03`], [Chiusura formale da `PRESA_IN_CARICO` con i tre esiti ammessi (`RISOLTA_INFORMALE`, `AVVIATA_FORMALE`, `NON_PROCEDIBILE`): stato `CHIUSA`, blocco read-only DB, `VoceAudit` e notifica], [P1], [`RF_GCDF_06`, `RNF_A_02`, `UC_CDF_02`],
  [`TC-SYS-301`], [`TF_CHI_04`, `TF_CHI_05`, `TF_CHI_06`], [Chiusura formale da `IN_LAVORAZIONE` con i tre esiti ammessi: stato `CHIUSA`, blocco read-only DB, `VoceAudit` e notifica], [P1], [`RF_GCDF_06`, `RNF_A_02`, `RNF_L_02`],
  [`TC-SYS-302`], [`TF_CHI_07`, `TF_CHI_08`, `TF_CHI_09`], [Chiusura formale da \ `IN_ATTESA_INTEGRAZIONI` con i tre esiti ammessi: stato `CHIUSA`, blocco read-only DB, `VoceAudit` e notifica], [P2], [`RF_GCDF_06`, `RNF_A_02`, `STD_01`],
  [`TC-SYS-303`], [`TF_CHI_10`], [Chiusura vietata da stato `INVIATA` (`[ERROR]`) — operazione rifiutata, stato invariato (`INVIATA`), nessuna notifica], [P2], [DPD _State_, `STD_01`],
  [`TC-SYS-304`], [`TF_CHI_11`, `TF_CHI_12`], [Tentativo di chiusura o modifica su pratica in stato terminale `CHIUSA` o `ARCHIVIATA` (`[ERROR]`) — blocco _State_ e trigger DB attivi, record invariato], [P1], [`RNF_A_02`, DPD _State_],
  [`TC-SYS-305`], [`TF_CHI_13`], [Errore validazione: esito non selezionato (`[ERROR]`) — errore di validazione, pratica resta aperta], [P2], [`RF_GCDF_06`],
  [`TC-SYS-306`], [`TF_CHI_14`], [Errore validazione: nota conclusiva vuota (`[ERROR]`) — chiusura rifiutata per nota obbligatoria (`FT_08`), pratica resta aperta], [P2], [`RF_GCDF_06`, `FT_08`],
  [`TC-SYS-307`], [`TF_CHI_15`], [Violazione RBAC/RLS: tentativo di chiusura con ruolo `UTENTE` (`[ERROR]`) — operazione negata (`403` / RLS), stato invariato], [P1], [`RNF_S_01`, ADR-002 Sez. 4.5],
  [`TC-SYS-308`], [`TF_CHI_16`], [Errore temporaneo canale notifiche durante la chiusura (`[ERROR]`) — pratica chiusa e `VoceAudit` scritta, errore notifica loggato senza rollback], [P2], [`RF_GCDF_06`, DPD Sez. 2.3],
  [`TC-SYS-309`], [`TF_CHI_17`], [Errore simulato sull'Audit Log durante la chiusura (`[ERROR]`) — rollback transazionale ACID integrale, pratica resta aperta, errore mostrato al CDF], [P1], [`RNF_L_02`, DPD Sez. 2.3],
)

=== Fascia `400–499`: Area Ricezione notifiche di stato (`FT_06`, flusso `[F3]`) — TPD Sez. 4.6
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Test Frame TPD*],
    [*Scenario verificato e oracolo sintetico*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-SYS-400`], [`TF_NOT_01`, `TF_NOT_03`, `TF_NOT_05`, `TF_NOT_07`], [Notifica in-app Realtime + e-mail _opt-in_ su Mailpit per i quattro stati notificabili (`PRESA_IN_CARICO`, `IN_LAVORAZIONE`, \ `IN_ATTESA_INTEGRAZIONI`, `CHIUSA`), con mittente/oggetto/corpo neutri privi di riferimenti a Pharos o dettagli riservati], [P1], [`RF_GU_07`, `RNF_A_01`, ADR-002 Sez. 4.7],
  [`TC-SYS-401`], [`TF_NOT_02`, `TF_NOT_04`, `TF_NOT_06`, `TF_NOT_08`], [Preferenza e-mail non attivata (default sicuro) sui quattro stati notificabili: recapito della sola notifica in-app e assenza di e-mail in uscita su Mailpit], [P1], [`RF_GU_07`, `RNF_A_01`, ADR-002 Sez. 4.7],
  [`TC-SYS-402`], [`TF_NOT_09`], [Guasto temporaneo del servizio notifiche (`[ERROR]`) — stato pratica comunque aggiornato, errore registrato su log tecnico, nessuna e-mail recapitata], [P2], [`RF_GU_07`, DPD Sez. 2.3],
)

== Registro dei casi di test di Unità (`TC-UNIT` — Vitest)
I casi seguenti costituiscono le specifiche logiche di Livello 1; ciascuna voce raggruppa i relativi sotto-casi implementativi `TC-UNIT-<NNN>.<NN>` nelle suite Vitest.

#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Modulo*],
    [*Contratto / Comportamento logico verificato*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-UNIT-100`], [Crittografia], [`GestoreCifraturaClient`: round-trip simmetrico `AES-256-GCM`, generazione `IV` univoco e gestione payload (testo, binari, casi limite)], [P1], [`RNF_A_01`, ADR-002 Sez. 7],
  [`TC-UNIT-101`], [Crittografia], [`GestoreCifraturaClient`: integrità autenticata GCM — rilevamento manomissione di singolo byte su `payload_cifrato`, `iv` o tag e gestione chiave errata], [P1], [`RNF_A_01`, ADR-002 Sez. 7],
  [`TC-UNIT-102`], [Crittografia], [_Envelope Encryption_: generazione/wrapping/unwrapping `DEK` con `RSA-OAEP` SHA-256 e separazione `DEK_Diario`, `DEK_Pratica`, `DEK_Interna_Pratica`], [P1], [`RNF_A_01`, ADR-002 Sez. 4.1],
  [`TC-UNIT-103`], [Crittografia], [Derivazione chiavi `PBKDF2-SHA256` (≥ 600.000 iterazioni), salt casuale e validazione policy passphrase keystore CDF (≥ 20 caratteri)], [P1], [`RNF_A_01`, ADR-002 Sez. 6],
  [`TC-UNIT-104`], [Crittografia], [Generazione, formattazione, verifica e ripristino `DEK`/keystore tramite _Recovery Key_ (scenari validi, chiavi corrotte e mancanti)], [P1], [`RNF_A_01`, ADR-002 Sez. 7],
  [`TC-UNIT-105`], [Crittografia], [Igiene delle chiavi in RAM: `CryptoKey` importate con `extractable: false`, azzeramento su logout e assenza di persistenza su `localStorage`/`sessionStorage`/cookie], [P1], [`RNF_A_01`, ADR-002 Sez. 4.6],
  [`TC-UNIT-200`], [Gestore Stato], [Pattern `State` (`STD_01`): esecuzione delle transizioni lecite lungo il ciclo di vita della pratica (`INVIATA → PRESA_IN_CARICO → IN_LAVORAZIONE ↔ IN_ATTESA_INTEGRAZIONI → CHIUSA`)], [P1], [SDD `STD_01`, DPD _State_],
  [`TC-UNIT-201`], [Gestore Stato], [Pattern `State`: rifiuto sistematico delle transizioni non ammesse da stati iniziali e intermedi (es. chiusura o richiesta integrazioni da `INVIATA`, richieste duplicate)], [P1], [SDD `STD_01`, DPD _State_],
  [`TC-UNIT-202`], [Gestore Stato], [Invarianti stati terminali (`CHIUSA`, `ARCHIVIATA`): blocco assoluto di transizioni, aggiunta note o mutazioni lato dominio client], [P1], [`RNF_A_02`, DPD _State_],
  [`TC-UNIT-203`], [Gestore Stato], [Integrità dello stato client in caso di errori di validazione, comandi malformati o eccezioni asincrone (nessuna corruzione dello stato corrente)], [P2], [DPD _State_, `RNF_L_02`],
  [`TC-UNIT-300`], [PWA Offline], [`ArchivioOfflineLocale` (`Dexie.js`/`fake-indexeddb`): persistenza di soli record cifrati e assenza di campi sensibili in chiaro], [P1], [`RNF_A_01`, `RNF_A_03`],
  [`TC-UNIT-301`], [PWA Offline], [Coda FIFO `sync_queue`: accodamento mutazioni offline, ordine di invio e politica di retry con _backoff_ esponenziale], [P2], [`RNF_A_03`, ADR-002 Sez. 4.6],
  [`TC-UNIT-302`], [PWA Offline], [Risoluzione conflitti _Last-Write-Wins (LWW)_ sul Diario personale alla riconnessione], [P2], [ADR-002 Sez. 4.6, Sez. 6],
  [`TC-UNIT-400`], [Sicurezza Client], [Servizio _Panic Button_: sequenza sincrona di azzeramento store RAM, chiusura canali Realtime, pulizia token Supabase Auth e `window.location.replace`], [P1], [ADR-002 Sez. 4.6],
  [`TC-UNIT-401`], [Sicurezza Client], [Preservazione integrità record cifrati su IndexedDB dopo _Panic Button_ e scadenza automatica chiavi in RAM per inattività], [P1], [`RNF_A_01`, ADR-002 Sez. 4.6],
  [`TC-UNIT-500`], [Validatori], [Validatori form client: whitelist domini istituzionali, campi obbligatori segnalazione/richiesta integrazioni/chiusura], [P2], [`RF_GU_05`, `RF_GCDF_06`],
  [`TC-UNIT-501`], [Validatori], [Validazione allegati client: limiti di dimensione massima, tipologia MIME e rimozione metadati/nomi file originali], [P2], [`RNF_A_01`, ADR-002 Sez. 8],
  [`TC-UNIT-502`], [Validatori], [Filtri e ordinamento lato client sui metadati strutturati non sensibili della dashboard CDF], [P3], [`RF_GCDF_02`, ADR-002 Sez. 6],
)

== Registro dei casi di test di Integrazione Database (`TC-INT-DB` — pgTAP)
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Area DB*],
    [*Vincolo DB / Policy RLS verificata*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-INT-DB-100`], [RLS & Ruoli], [RLS _default-deny_: rifiuto di accesso anonimo (`anon`) su tutte le tabelle applicative sensibili], [P1], [`RNF_S_01`, ADR-002 Sez. 4.1],
  [`TC-INT-DB-101`], [RLS & Ruoli], [Isolamento orizzontale tra `UTENTE` A e `UTENTE` B su Diario, bozze, segnalazioni, pratiche e allegati], [P1], [`RNF_A_01`, ADR-002 Sez. 7],
  [`TC-INT-DB-102`], [RLS & Ruoli], [Blocco assoluto del ruolo `CDF` su Diario delle evidenze, bozze non inviate e tabella `VoceAudit`], [P1], [`RNF_A_01`, `RNF_L_02`, ADR-002 Sez. 7],
  [`TC-INT-DB-103`], [RLS & Ruoli], [Visibilità `NotaCDF` per il ruolo `UTENTE` limitata esclusivamente ai record con `visibileUtente = true`], [P1], [`RNF_A_01`, ADR-002 Sez. 7],
  [`TC-INT-DB-104`], [RLS & Ruoli], [Blocco scritture dirette PostgREST (`INSERT`/`UPDATE`/`DELETE`) sulle tabelle di workflow e sul keystore CDF], [P1], [ADR-002 Sez. 4.5, Sez. 7],
  [`TC-INT-DB-105`], [RLS & Ruoli], [Permessi ruolo `AUDIT_AUTORIZZATO`: sola lettura su `VoceAudit` e blocco su contenuti cifrati del Diario/segnalazioni], [P1], [`RNF_L_02`, ADR-002 Sez. 4.5],
  [`TC-INT-DB-200`], [Audit & ACID], [Trigger nativo di immutabilità: rifiuto `UPDATE` e `DELETE` su pratiche in stato `CHIUSA` o `ARCHIVIATA`], [P1], [`RNF_A_02`, ADR-002 Sez. 7],
  [`TC-INT-DB-201`], [Audit & ACID], [Trigger _append-only_ su `VoceAudit` e `StoricoTransizione`: rifiuto di qualsiasi `UPDATE` o `DELETE`], [P1], [`RNF_L_02`, ADR-002 Sez. 7],
  [`TC-INT-DB-202`], [Audit & ACID], [Atomicità ACID: rollback integrale della transazione CDF in caso di errore simulato in `rpc_registra_voce_audit`], [P1], [`RNF_L_02`, DPD Sez. 2.3],
  [`TC-INT-DB-203`], [Audit & ACID], [Integrità _hash-chaining_ (`hashPrecedente → hashCorrente`) e assenza di biforcazioni sotto scritture concorrenti], [P1], [`RNF_L_02`, ADR-002 Sez. 7],
  [`TC-INT-DB-300`], [Hardening SQL], [Verifica privilegi `EXECUTE` revocati a `PUBLIC`/`authenticated` e `search_path` fissato sulle RPC `SECURITY DEFINER`], [P1], [ADR-002 Sez. 4.5, Sez. 7],
  [`TC-INT-DB-301`], [Hardening SQL], [Verifica vincoli SQL `CHECK` strutturali su payload cifrati, `IV`, stati `StatoPratica` e chiavi esterne], [P2], [ADR-002 Sez. 4.8],
)

== Registro dei casi di test di Integrazione API (`TC-INT-API` — Deno Test)
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Modulo API*],
    [*Edge Function e contratto verificato*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-INT-API-100`], [Sicurezza], [`auth-guard`: validazione JWT, verifica ruolo da `app_metadata`, rifiuto token mancanti/scaduti (`401`) e blocco escalation ruolo (`403`)], [P1], [`RNF_S_01`, ADR-002 Sez. 4.5],
  [`TC-INT-API-101`], [Sicurezza], [`auth-guard`: enforcement sessione MFA (`aal2`) obbligatoria per tutti gli endpoint `CDF` e `AUDIT_AUTORIZZATO`], [P1], [ADR-002 Sez. 4.5, Sez. 7],
  [`TC-INT-API-102`], [Sicurezza], [`auth-guard` + `cdf-recupera-keystore`: enforcement rate limiting (`429`) e scrittura `log-tecnico` senza PII], [P1], [ADR-002 Sez. 4.5, Sez. 6],
  [`TC-INT-API-200`], [MO\_GU], [`allegati-prepara-upload`: verifica permessi, dimensione massima, quota allegati e rilascio URL firmato temporaneo con nome UUID opaco], [P2], [`RNF_A_01`, ADR-002 Sez. 4.5],
  [`TC-INT-API-201`], [MO\_GU], [`segnalazione-invia`: validazione strutturale payload cifrato opaco, promozione bozza, creazione `MetadatoStatistico` e invocazione `notifica-invia-cieca`], [P1], [`RF_GU_05`, ADR-002 Sez. 4.5],
  [`TC-INT-API-202`], [MO\_GU], [`segnalazione-integra` e `segnalazione-interrompi`: verifica stato pratica ammissibile, aggiornamento storico e notifica al CDF], [P2], [`RF_GU_08`, ADR-002 Sez. 4.5],
  [`TC-INT-API-300`], [MO\_GCDF], [`pratica-prendi-in-carico`, `pratica-aggiorna-stato`, `pratica-aggiungi-nota`: transizioni ammesse, rifiuto su `CHIUSA`/`ARCHIVIATA` e scrittura `VoceAudit`], [P1], [`RF_GCDF_03`, `RNF_A_02`],
  [`TC-INT-API-301`], [MO\_GCDF], [`pratica-richiedi-integrazioni` e `pratica-chiudi`: validazione campi obbligatori, isolamento errori notifica e rollback su errore audit], [P1], [`RF_GCDF_05`, `RF_GCDF_06`, DPD Sez. 2.3],
  [`TC-INT-API-302`], [MO\_GCDF], [`cdf-gestisci-assenza`: registrazione/chiusura `PeriodoAssenza`, aggiornamento avviso pubblico e scrittura `VoceAudit`], [P3], [ADR-002 Sez. 4.5],
  [`TC-INT-API-303`], [Notifiche], [`notifica-invia-cieca`: creazione record `Notifica` generico, invio SMTP solo con `opt-in` attivo e assenza di termini sensibili in oggetto/corpo], [P1], [`RF_GU_07`, ADR-002 Sez. 4.7],
  [`TC-INT-API-400`], [CUG & Audit], [`report-genera-cug`: aggregazione su `MetadatoStatistico` con soppressione automatica delle celle sotto soglia minima di anonimato e assenza di PII], [P1], [`RF_GCDF_08`, ADR-002 Sez. 7],
  [`TC-INT-API-401`], [CUG & Audit], [`audit-consulta-log`: accesso riservato a `AUDIT_AUTORIZZATO`, verifica integrità della catena di hash e tracciamento della consultazione], [P1], [`RNF_L_02`, ADR-002 Sez. 4.5],
)

== Registro dei casi di test di Accessibilità (`TC-A11Y` — `@axe-core/playwright`)
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Vista / Interazione verificata (WCAG 2.1 livello AA)*],
    [*Flusso*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-A11Y-001`], [Viste pubbliche di autenticazione, registrazione e setup MFA: zero violazioni critiche/serie, etichette form e messaggi d'errore accessibili], [`[F1]`], [P2], [WCAG 2.1 AA, ADR-002 Sez. 4.6],
  [`TC-A11Y-002`], [Vista Diario delle evidenze e _Panic Button_: zero violazioni critiche/serie, raggiungibilità da tastiera e contrasto minimo ≥ 4.5:1], [`[F2]`], [P2], [WCAG 2.1 AA, ADR-002 Sez. 7],
  [`TC-A11Y-003`], [Vista Rubrica Servizi Territoriali (anche in modalità _offline_): struttura semantica, landmark ARIA e leggibilità responsive], [`[F2]`], [P2], [WCAG 2.1 AA, ADR-002 Sez. 7],
  [`TC-A11Y-004`], [Modulo di composizione e invio segnalazione (inclusi stati di errore validazione e allegati): associazione `aria-describedby` e annunci screen reader], [`[F3]`], [P2], [WCAG 2.1 AA, `RNF_U_02`],
  [`TC-A11Y-005`], [Dashboard `CDF`, data-table filtri (`RF_GCDF_02`), modali richiesta integrazioni/chiusura e generazione Report CUG: focus management e navigazione completa da tastiera], [`[F3]`–`[F4]`], [P2], [WCAG 2.1 AA, `RF_GCDF_02`],
)

== Riepilogo quantitativo e verifica di unicità
La tabella seguente consolida la baseline degli identificativi di Livello 1 definiti nel TCS, confermando l'assenza di collisioni, la disponibilità di margini aperti per future estensioni e la copertura integrale dei Test Frame pianificati nel TPD:

#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 8pt,
  align: left + horizon,
  table.header(
    [*Prefisso*],
    [*Intervalli assegnati (Baseline)*],
    [*N. TC (Liv. 1)*],
    [*Test Frame TPD*],
    [*Estendibilità e unicità*],
  ),
  [`TC-SYS`], [`001–015`, `100–107`, `200–207`, `300–309`, `400–402`], [44], [51 / 51 (100%)], [Univoci (`000` riservato a esempio); estendibili via `.NN` e margini liberi],
  [`TC-UNIT`], [`100–105`, `200–203`, `300–302`, `400–401`, `500–502`], [18], [— (Unit / White-box)], [Univoci; mappati `1:N` ai sotto-casi `.01–.NN` in `Vitest`],
  [`TC-INT-DB`], [`100–105`, `200–203`, `300–301`], [12], [— (DB / RLS / ACID)], [Univoci; mappati `1:N` ai sotto-casi `.01–.NN` in `pgTAP`],
  [`TC-INT-API`], [`100–102`, `200–202`, `300–303`, `400–401`], [12], [— (Contratti Edge)], [Univoci; mappati `1:N` ai sotto-casi `.01–.NN` in `Deno Test`],
  [`TC-A11Y`], [`001–005`], [5], [— (Audit WCAG 2.1 AA)], [Univoci; estendibili su `006–099` e sotto-casi `.NN`],
  [*Totale*], [*5 suite automatizzate ADR-002*], [*91*], [*51 / 51 (100%)*], [*100% univoci, verificati a compilazione e tracciati verso TPD/RAD/SDD/DPD*],
)