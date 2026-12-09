#import "../../templates/common.typ": table-style, palette-primary

= Identificativi dei casi di test (Catalogo e Tracciabilità) <identificativi_casi_di_test>

La presente sezione assegna formalmente gli identificativi univoci di Livello 1 (`TC-<LIVELLO>-<NNN>`) a tutti i casi di test logici previsti nella baseline dell'MVP di Pharos. L'assegnazione è priva di collisioni, riflette la mappatura integrale con i 48 Test Frame (_Category Partition_) derivati nella sezione @casi_test del presente documento e garantisce la coerenza trasversale con `RAD` v1.2, `SDD` v1.5, `DPD` v1.0 e `ADR-002`.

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
  [`TC-SYS`], [`100–199`], [Area _Category Partition_: *Invio segnalazione* (`FT_04`) — `TF_INV_01`–`TF_INV_12`], [`[F3]`, Sez. Casi di Test],
  [`TC-SYS`], [`200–299`], [Area _Category Partition_: *Richiesta integrazioni* (`FT_06`) — `TF_RIC_01`–`TF_RIC_11`], [`[F3]`, Sez. Casi di Test],
  [`TC-SYS`], [`300–399`], [Area _Category Partition_: *Chiusura formale della pratica* (`FT_08`) — `TF_CHI_01`–`TF_CHI_16`], [`[F3]`, Sez. Casi di Test],
  [`TC-SYS`], [`400–499`], [Area _Category Partition_: *Ricezione notifiche di stato* (`FT_06`) — `TF_NOT_01`–`TF_NOT_09`], [`[F3]`, Sez. Casi di Test],
  [`TC-UNIT`], [`100–199`], [Crittografia client Web Crypto (`AES-256-GCM`, `RSA-OAEP`, `PBKDF2`), _Recovery Key_ e igiene chiavi in RAM], [`[F1]`–`[F3]`, ADR-002],
  [`TC-UNIT`], [`200–299`], [Gestore dello Stato (pattern `State` DPD): transizioni lecite, divieti, stati terminali e gestione errori], [`[F3]`, SDD/DPD],
  [`TC-UNIT`], [`300–399`], [PWA _offline-first_ e `ArchivioOfflineLocale` (`Dexie.js`, `sync_queue` FIFO, _backoff_, LWW)], [`[F2]`, ADR-002],
  [`TC-UNIT`], [`400–499`], [Sicurezza client, _Panic Button_, timeout sessione, accesso/MFA e sblocco del Diario], [`[F2]`, ADR-002],
  [`TC-UNIT`], [`500–599`], [Validatori input, allegati, DTO, filtri client e gestori applicativi delle feature (segnalazione, consultazione, integrazioni, rubrica, pratiche `CDF`, notifiche)], [`[F1]`–`[F3]`, RAD],
  [`TC-UNIT`], [`600–699`], [Viste e componenti Vue 3/PrimeVue (test di sistema `Vitest` con `@vue/test-utils`): rendering, interazione e stati di errore], [`[F1]`–`[F3]`, RAD, ADR-002],
  [`TC-INT-DB`], [`100–199`], [Policy RLS _default-deny_, isolamento orizzontale/verticale e permessi per ruolo (`UTENTE`, `CDF`, `AUDIT_AUTORIZZATO`)], [`[F1]`–`[F4]`, ADR-002],
  [`TC-INT-DB`], [`200–299`], [Trigger di immutabilità pratiche, `VoceAudit` _append-only_, rollback ACID e integrità _hash-chaining_], [`[F3]`, DPD/ADR-002],
  [`TC-INT-DB`], [`300–399`], [Hardening SQL: privilegi `EXECUTE`, `search_path` su RPC `SECURITY DEFINER` e vincoli `CHECK`], [`[F1]`–`[F4]`, ADR-002],
  [`TC-INT-API`], [`100–199`], [Sicurezza API: `auth-guard` (JWT, ruolo, MFA `aal2`), `cdf-recupera-keystore`, rate limiting e `log-tecnico`], [`[F1]`, ADR-002],
  [`TC-INT-API`], [`200–299`], [Endpoint `MO_GU`: `allegati-prepara-upload`, `invia-segnalazione`, `segnalazione-integra`, `segnalazione-interrompi`], [`[F3]`, SDD/ADR-002],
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

=== Fascia `100–199`: Area Invio segnalazione (`FT_04`, flusso `[F3]`) — Sez. Casi di Test
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Test Frame*],
    [*Scenario verificato e oracolo sintetico*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-SYS-100`], [`TF_INV_01`], [Invio segnalazione nuova con 0 eventi e nessun allegato], [P1], [`RF_GU_05`, `RNF_A_01`, `UC_03`],
  [`TC-SYS-101`], [`TF_INV_02`, `TF_INV_03`], [Invio segnalazione nuova con 1 evento (senza e con allegati)], [P1], [`RF_GU_05`, `RNF_A_01`],
  [`TC-SYS-102`], [`TF_INV_04`, `TF_INV_05`], [Invio segnalazione nuova con > 1 eventi (senza e con allegati)], [P2], [`RF_GU_05`, `RNF_A_01`],
  [`TC-SYS-103`], [`TF_INV_06`], [Invio segnalazione da bozza cifrata riaperta (`[SINGLE]`) con eliminazione della bozza post-invio], [P2], [`RF_GU_04`, `RF_GU_05`, `STD_01`],
  [`TC-SYS-104`], [`TF_INV_07`], [Errore validazione: tipologia non selezionata (`[ERROR]`)], [P2], [`RF_GU_05`, `RNF_U_02`],
  [`TC-SYS-105`], [`TF_INV_08`], [Errore validazione: descrizione vuota (`[ERROR]`)], [P2], [`RF_GU_05`, `RNF_U_02`],
  [`TC-SYS-106`], [`TF_INV_09`], [Errore integrità: selezione di evento già associato a pratica esistente (`[ERROR]`)], [P2], [`RF_GU_03`, `RF_GU_05`],
  [`TC-SYS-107`], [`TF_INV_10`], [Errore server HTTP 5xx durante l'invio (`[ERROR]`)], [P1], [`RF_GU_04`, `RNF_A_03`],
  [`TC-SYS-108`], [`TF_INV_11`], [Errore sicurezza: payload in chiaro rifiutato dal server (`[ERROR]`)], [P1], [`RNF_A_01`, `RNF_S_01`],
  [`TC-SYS-109`], [`TF_INV_12`], [Errore allegato non conforme: formato/MIME vietato o dimensione > 50 MB (`[ERROR]`)], [P2], [`RNF_U_02`, `RF_GU_05`],
)

=== Fascia `200–299`: Area Richiesta integrazioni (`FT_06`, flusso `[F3]`) — Sez. Casi di Test
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Test Frame*],
    [*Scenario verificato e oracolo sintetico*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-SYS-200`], [`TF_RIC_01`], [Richiesta integrazioni valida da `IN_LAVORAZIONE`], [P1], [`RF_GCDF_05`, `RNF_L_02`, `STD_01`],
  [`TC-SYS-201`], [`TF_RIC_02`], [Richiesta integrazioni con errore temporaneo del canale notifiche (`[ERROR]`)], [P2], [`RF_GCDF_05`, DPD Sez. 2.3],
  [`TC-SYS-202`], [`TF_RIC_03`, `TF_RIC_04`], [Transizione vietata da `PRESA_IN_CARICO` o `INVIATA` (`[ERROR]`)], [P2], [`STD_01`, DPD _State_],
  [`TC-SYS-203`], [`TF_RIC_05`], [Richiesta duplicata su pratica già in `IN_ATTESA_INTEGRAZIONI` (`[ERROR]`)], [P2], [`STD_01`, DPD _State_],
  [`TC-SYS-204`], [`TF_RIC_06`, `TF_RIC_07`], [Richiesta su pratica terminale `CHIUSA` o `ARCHIVIATA` (`[ERROR]`)], [P1], [`RNF_A_02`, DPD _State_],
  [`TC-SYS-205`], [`TF_RIC_08`], [Errore validazione: testo della richiesta vuoto (`[ERROR]`)], [P3], [`RF_GCDF_05`],
  [`TC-SYS-206`], [`TF_RIC_09`], [Violazione RBAC/RLS: invocazione con ruolo `UTENTE` (`[ERROR]`)], [P1], [`RNF_S_01`, ADR-002 Sez. 4.5],
  [`TC-SYS-207`], [`TF_RIC_10`], [Errore simulato su `rpc_registra_voce_audit`: rollback ACID (`[ERROR]`)], [P1], [`RNF_L_02`, DPD Sez. 2.3],
  [`TC-SYS-208`], [`TF_RIC_11`], [Richiesta in chiaro rifiutata da `verificaTransitoCifrato` (`[ERROR]`)], [P1], [`RNF_A_01`, `RF_GCDF_05`],
)

=== Fascia `300–399`: Area Chiusura formale della pratica (`FT_08`, flusso `[F3]`) — Sez. Casi di Test
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Test Frame*],
    [*Scenario verificato e oracolo sintetico*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-SYS-300`], [`TF_CHI_01`–`TF_CHI_05`], [Chiusura formale da `IN_LAVORAZIONE` con i tre esiti ammessi (con nota e senza nota facoltativa)], [P1], [`RF_GCDF_06`, `RNF_A_02`, `RNF_L_02`],
  [`TC-SYS-301`], [`TF_CHI_06`], [Chiusura formale valida da `PRESA_IN_CARICO` (`[SINGLE]`)], [P2], [`RF_GCDF_06`, `STD_01`, DPD _State_],
  [`TC-SYS-302`], [`TF_CHI_07`], [Chiusura formale valida da `IN_ATTESA_INTEGRAZIONI` (`[SINGLE]`)], [P2], [`RF_GCDF_06`, `STD_01`, DPD _State_],
  [`TC-SYS-303`], [`TF_CHI_08`], [Chiusura vietata da `INVIATA` (`[ERROR]`)], [P2], [`STD_01`, DPD _State_],
  [`TC-SYS-304`], [`TF_CHI_09`, `TF_CHI_10`], [Chiusura su pratica terminale `CHIUSA` o `ARCHIVIATA` (`[ERROR]`)], [P1], [`RNF_A_02`, DPD _State_],
  [`TC-SYS-305`], [`TF_CHI_11`], [Errore validazione: esito non selezionato (`[ERROR]`)], [P2], [`RF_GCDF_06`],
  [`TC-SYS-306`], [`TF_CHI_12`], [Errore validazione: nota conclusiva assente con `NON_PROCEDIBILE` (`[ERROR]`)], [P2], [`RF_GCDF_06`, `FT_08`],
  [`TC-SYS-307`], [`TF_CHI_13`], [Violazione RBAC/RLS: tentativo di chiusura con ruolo `UTENTE` (`[ERROR]`)], [P1], [`RNF_S_01`, ADR-002 Sez. 4.5],
  [`TC-SYS-308`], [`TF_CHI_14`], [Nota conclusiva in chiaro o IV non valido rifiutati dal server (`[ERROR]`)], [P1], [`RNF_A_01`, `RF_GCDF_06`],
  [`TC-SYS-309`], [`TF_CHI_15`], [Errore simulato sull'Audit Log: rollback ACID (`[ERROR]`)], [P1], [`RNF_L_02`, DPD Sez. 2.3],
  [`TC-SYS-310`], [`TF_CHI_16`], [Errore temporaneo canale notifiche durante la chiusura (`[ERROR]`)], [P2], [`RF_GCDF_06`, DPD Sez. 2.3],
)

=== Fascia `400–499`: Area Ricezione notifiche di stato (`FT_06`, flusso `[F3]`) — Sez. Casi di Test
#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Test Case*],
    [*Test Frame*],
    [*Scenario verificato e oracolo sintetico*],
    [*Priorità*],
    [*Riferimenti*],
  ),
  [`TC-SYS-400`], [`TF_NOT_01`, `TF_NOT_03`, `TF_NOT_05`, `TF_NOT_07`], [Notifica in-app + e-mail con opt-in per i quattro stati notificabili], [P1], [`RF_GU_07`, `RNF_A_01`, ADR-002 Sez. 4.7],
  [`TC-SYS-401`], [`TF_NOT_02`, `TF_NOT_04`, `TF_NOT_06`, `TF_NOT_08`], [Preferenza e-mail non attivata: sola notifica in-app sui quattro stati], [P1], [`RF_GU_07`, `RNF_A_01`, ADR-002 Sez. 4.7],
  [`TC-SYS-402`], [`TF_NOT_09`], [Guasto temporaneo del servizio notifiche (`[ERROR]`)], [P2], [`RF_GU_07`, DPD Sez. 2.3],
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
  [`TC-UNIT-106`], [Crittografia], [`GestoreCifraturaClient.decifraE2EEUtente`: decifratura lato utente delle note del `CDF` visibili con la copia utente della `DEK_Pratica`; richiede il Diario sbloccato e rileva manomissioni e `IV` non validi], [P1], [`RF_GU_06`, `RNF_A_01`, ADR-002 Sez. 4.5],
  [`TC-UNIT-200`], [Gestore Stato], [Pattern `State` (`STD_01`): esecuzione delle transizioni lecite lungo il ciclo di vita della pratica (`INVIATA → PRESA_IN_CARICO → IN_LAVORAZIONE ↔ IN_ATTESA_INTEGRAZIONI → CHIUSA`)], [P1], [SDD `STD_01`, DPD _State_],
  [`TC-UNIT-201`], [Gestore Stato], [Pattern `State`: rifiuto sistematico delle transizioni non ammesse da stati iniziali e intermedi (es. chiusura o richiesta integrazioni da `INVIATA`, richieste duplicate)], [P1], [SDD `STD_01`, DPD _State_],
  [`TC-UNIT-202`], [Gestore Stato], [Invarianti stati terminali (`CHIUSA`, `ARCHIVIATA`): blocco assoluto di transizioni, aggiunta note o mutazioni lato dominio client], [P1], [`RNF_A_02`, DPD _State_],
  [`TC-UNIT-203`], [Gestore Stato], [Integrità dello stato client in caso di errori di validazione, comandi malformati o eccezioni asincrone (nessuna corruzione dello stato corrente)], [P2], [DPD _State_, `RNF_L_02`],
  [`TC-UNIT-204`], [Gestore Stato], [Avanzamento dell'iter lato `CDF` (`gestoreAvanzamentoIter`, `avanzamentoIter`): stati successivi selezionabili, note e modifiche ammesse solo in lavorazione, validazione del testo della nota e gestione dei conflitti], [P1], [`RF_GCDF_04`, SDD `STD_01`],
  [`TC-UNIT-205`], [Gestore Stato], [Stato della pratica visto dall'`UTENTE` (`statoPraticaUtente`, `esitoChiusuraUtente`): decifratura della nota conclusiva, distinzione `DIARIO_BLOCCATO` / `DECIFRATURA_FALLITA` ed esito senza nota], [P1], [`RF_GU_06`, `RNF_A_01`, SDD `STD_01`],
  [`TC-UNIT-300`], [PWA Offline], [`ArchivioOfflineLocale` (`Dexie.js`/`fake-indexeddb`): persistenza di soli record cifrati e assenza di campi sensibili in chiaro], [P1], [`RNF_A_01`, `RNF_A_03`],
  [`TC-UNIT-301`], [PWA Offline], [Coda FIFO `sync_queue`: accodamento mutazioni offline, ordine di invio e politica di retry con _backoff_ esponenziale], [P2], [`RNF_A_03`, ADR-002 Sez. 4.6],
  [`TC-UNIT-302`], [PWA Offline], [Risoluzione conflitti _Last-Write-Wins (LWW)_ sul Diario personale alla riconnessione], [P2], [ADR-002 Sez. 4.6, Sez. 6],
  [`TC-UNIT-303`], [PWA Offline], [Copia locale della Rubrica Servizi Territoriali (`archivioRubricaOffline`) e pulizia dei dati dell'utente: sostituzione della copia, elenco vuoto e isolamento tra utenti], [P2], [`RNF_A_03`, ADR-002 Sez. 4.6],
  [`TC-UNIT-400`], [Sicurezza Client], [Servizio _Panic Button_: sequenza sincrona di azzeramento store RAM, chiusura canali Realtime, pulizia token Supabase Auth e `window.location.replace`], [P1], [ADR-002 Sez. 4.6],
  [`TC-UNIT-401`], [Sicurezza Client], [Preservazione integrità record cifrati su IndexedDB dopo _Panic Button_ e scadenza automatica chiavi in RAM per inattività], [P1], [`RNF_A_01`, ADR-002 Sez. 4.6],
  [`TC-UNIT-402`], [Sicurezza Client], [`GestoreAccesso`: accesso, ruolo valido, ripristino sessione, destinazioni consentite per ruolo e secondo fattore `TOTP` del `CDF` (`aal2`, attivazione, verifica codice)], [P1], [`RNF_S_01`, `RNF_A_01`, ADR-002 Sez. 4.2],
  [`TC-UNIT-403`], [Sicurezza Client], [`GestoreSbloccoDiario`: creazione del Diario con _Recovery Key_, sblocco con passphrase e notifica alla sessione, errori su passphrase errata o troppo corta], [P1], [`RNF_A_01`, ADR-002 Sez. 4.1],
  [`TC-UNIT-500`], [Validatori], [Validatori form client: whitelist domini istituzionali, campi obbligatori segnalazione/richiesta integrazioni/chiusura], [P2], [`RF_GU_05`, `RF_GCDF_06`],
  [`TC-UNIT-501`], [Validatori], [Validazione allegati client: limiti di dimensione massima, tipologia MIME e rimozione metadati/nomi file originali], [P2], [`RNF_A_01`, ADR-002 Sez. 8],
  [`TC-UNIT-502`], [Validatori], [Filtri e ordinamento lato client sui metadati strutturati non sensibili della dashboard CDF], [P3], [`RF_GCDF_02`, ADR-002 Sez. 6],
  [`TC-UNIT-503`], [Gestori], [`GestoreSegnalazione`: riepilogo pre-invio, cifratura e caricamento allegati, eliminazione della bozza dopo l'invio e salvataggio locale di ripiego su errore di trasporto], [P1], [`RF_GU_04`, `RF_GU_05`, `RNF_A_03`],
  [`TC-UNIT-504`], [Gestori], [`GestoreConsultazioneSegnalazioni`: unione ordinata di pratiche e bozze, errori di lettura e di trasporto, decifratura di note ed esito con distinzione dei casi `DIARIO_BLOCCATO` e `DECIFRATURA_FALLITA`], [P1], [`RF_GU_06`, `RF_GU_07`, `RNF_A_01`],
  [`TC-UNIT-505`], [Gestori], [`registrazioneEventoDiario`: validazione e cifratura degli allegati (vuoti, oltre 50 MiB, `MIME` vietati), salvataggio con `IV` distinti e ordinamento cronologico inverso degli eventi], [P2], [`RF_GU_01`, `RF_GU_02`, `RNF_A_01`, `RNF_U_02`],
  [`TC-UNIT-506`], [Gestori], [`invioIntegrazioni`: validazione degli allegati e rifiuto dell'invio se la pratica non è più in `IN_ATTESA_INTEGRAZIONI`], [P2], [`RF_GU_08`, `RNF_U_02`],
  [`TC-UNIT-507`], [Gestori], [Rubrica Servizi Territoriali: adattatori di riga, lettura dei soli servizi attivi, ricerca per categoria con ripiego sui contatti nazionali e scarto dei siti non `http(s)`], [P3], [`RF_GU_11`, `RNF_A_03`],
  [`TC-UNIT-508`], [Gestori], [Lato `CDF` (`GestorePratiche`, `ChiusuraPratica`, `noteCdf`): ordinamento dell'elenco, decifratura E2EE, keystore e passphrase, presa in carico, chiusura con nota cifrata e note interne], [P1], [`RF_GCDF_01`, `RF_GCDF_03`, `RF_GCDF_04`, `RF_GCDF_06`],
  [`TC-UNIT-509`], [Gestori], [Notifiche client: caricamento dello storico, ricezione _Realtime_ senza duplicati e preferenza e-mail disattivata di default], [P1], [`RF_GU_07`, ADR-002 Sez. 4.7],
  [`TC-UNIT-600`], [Viste], [Vista del secondo fattore (`MfaView`): primo accesso con QR e chiave, accesso con solo codice ed errore su codice sbagliato], [P2], [`RNF_S_01`, `RNF_U_02`],
  [`TC-UNIT-601`], [Viste], [Vista di sblocco del Diario (`SbloccoDiario`): sblocco con passphrase, errore su passphrase errata e conferma delle passphrase al primo uso], [P2], [`RNF_A_01`, `RNF_U_02`],
  [`TC-UNIT-602`], [Viste], [Vista Rubrica Servizi Territoriali: schede, avviso _privacy_, ricerca, filtro per categoria e modalità _offline_], [P3], [`RF_GU_11`, `RNF_A_03`],
  [`TC-UNIT-603`], [Viste], [Viste dell'`UTENTE` su elenco e dettaglio segnalazioni: stato, cronologia, note del `CDF`, sblocco del Diario per le note illeggibili], [P2], [`RF_GU_06`, `RF_GU_07`],
  [`TC-UNIT-604`], [Viste], [Dashboard `CDF` e layout dell'area `CDF`: stato vuoto, evidenza delle nuove segnalazioni senza contenuti riservati e uscita dalla sessione], [P2], [`RF_GCDF_01`, `RF_GCDF_02`],
  [`TC-UNIT-605`], [Viste], [Vista di dettaglio della pratica per il `CDF`: contenuto decifrato, eventi, allegati, integrazioni e indicazione di attesa della presa in carico], [P2], [`RF_GCDF_01`, `RF_GCDF_03`],
  [`TC-UNIT-606`], [Viste], [Vista di chiusura della pratica per il `CDF`: pulsante ammesso solo negli stati attivi, validazione `SC_CDF_03` e blocco delle modifiche dopo `CHIUSA`], [P1], [`RF_GCDF_06`, `RNF_A_02`],
  [`TC-UNIT-607`], [Viste], [Pannello di avanzamento dell'iter nel dettaglio pratica `CDF`: stati selezionabili, note, conflitti e sola lettura su pratiche chiuse o archiviate], [P2], [`RF_GCDF_04`],
  [`TC-UNIT-608`], [Viste], [Campanella notifiche: conteggio delle non lette, stato vuoto e navigazione verso il dettaglio per `UTENTE` e `CDF`], [P2], [`RF_GU_07`, `RF_GCDF_01`],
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
  [`TC-INT-API-201`], [MO\_GU], [`invia-segnalazione`: validazione strutturale payload cifrato opaco, promozione bozza, creazione `MetadatoStatistico` e invocazione `notifica-invia-cieca`], [P1], [`RF_GU_05`, ADR-002 Sez. 4.5],
  [`TC-INT-API-202`], [MO\_GU], [`segnalazione-integra` e `segnalazione-interrompi`: verifica stato pratica ammissibile, aggiornamento storico e notifica al CDF], [P2], [`RF_GU_08`, ADR-002 Sez. 4.5],
  [`TC-INT-API-203`], [MO\_GU], [`segnalazioni-utente-lista` e `segnalazione-utente-dettaglio`: consultazione riservata all'`UTENTE` proprietario, `401`/`403` su token o ruolo non validi e assenza di campi in chiaro], [P1], [`RF_GU_06`, `RNF_S_01`, ADR-002 Sez. 4.5],
  [`TC-INT-API-300`], [MO\_GCDF], [`pratica-prendi-in-carico`, `pratica-aggiorna-stato`, `pratica-aggiungi-nota`: transizioni ammesse, rifiuto su `CHIUSA`/`ARCHIVIATA` e scrittura `VoceAudit`], [P1], [`RF_GCDF_03`, `RNF_A_02`],
  [`TC-INT-API-301`], [MO\_GCDF], [`pratica-richiedi-integrazioni` e `pratica-chiudi`: validazione campi obbligatori, isolamento errori notifica e rollback su errore audit], [P1], [`RF_GCDF_05`, `RF_GCDF_06`, DPD Sez. 2.3],
  [`TC-INT-API-302`], [MO\_GCDF], [`cdf-gestisci-assenza`: registrazione/chiusura `PeriodoAssenza`, aggiornamento avviso pubblico e scrittura `VoceAudit`], [P3], [ADR-002 Sez. 4.5],
  [`TC-INT-API-303`], [Notifiche], [`notifica-invia-cieca`: creazione record `Notifica` generico, invio SMTP solo con `opt-in` attivo e assenza di termini sensibili in oggetto/corpo], [P1], [`RF_GU_07`, ADR-002 Sez. 4.7],
  [`TC-INT-API-304`], [MO\_GCDF], [`pratiche-cdf-lista` e `pratiche-cdf-dettaglio`: elenco e fascicolo riservati al `CDF` con `aal2`, scrittura della consultazione su `VoceAudit` e assenza di contenuti riservati nell'elenco], [P1], [`RF_GCDF_01`, `RNF_L_02`, ADR-002 Sez. 4.5],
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
La tabella seguente consolida la baseline degli identificativi di Livello 1 definiti nel TCS, confermando l'assenza di collisioni, la disponibilità di margini aperti per future estensioni e la copertura integrale dei Test Frame derivati nella sezione @casi_test:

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
    [*Test Frame*],
    [*Estendibilità e unicità*],
  ),
  [`TC-SYS`], [`001–015`, `100–109`, `200–208`, `300–310`, `400–402`], [48], [50 / 50 (100%)], [Univoci (`000` riservato a esempio); estendibili via `.NN` e margini liberi],
  [`TC-UNIT`], [`100–106`, `200–205`, `300–303`, `400–403`, `500–509`, `600–608`], [40], [— (Unit / White-box)], [Univoci; mappati `1:N` ai sotto-casi `.01–.NN` in `Vitest`],
  [`TC-INT-DB`], [`100–105`, `200–203`, `300–301`], [12], [— (DB / RLS / ACID)], [Univoci; mappati `1:N` ai sotto-casi `.01–.NN` in `pgTAP`],
  [`TC-INT-API`], [`100–102`, `200–203`, `300–304`, `400–401`], [14], [— (Contratti Edge)], [Univoci; mappati `1:N` ai sotto-casi `.01–.NN` in `Deno Test`],
  [`TC-A11Y`], [`001–005`], [5], [— (Audit WCAG 2.1 AA)], [Univoci; estendibili su `006–099` e sotto-casi `.NN`],
  [*Totale*], [*5 suite automatizzate ADR-002*], [*119*], [*50 / 50 (100%)*], [*100% univoci, verificati a compilazione e tracciati verso RAD/SDD/DPD e verso i Test Frame*],
)

== Tracciabilità dei test automatizzati implementati (Livello 2)
Ogni test automatizzato di `Vitest` e `Deno Test` riporta nel proprio titolo l'identificativo di Livello 2 `TC-<LIVELLO>-<NNN>.<NN>`, dove `TC-<LIVELLO>-<NNN>` è il caso logico del catalogo che lo contiene. La tabella seguente riassume, per ciascun caso di Livello 1, il numero di sotto-casi implementati e i file che li contengono. I casi di Livello 1 non elencati (suite `pgTAP`, `Playwright`, `@axe-core/playwright` e i casi `TC-UNIT`/`TC-INT-API` non ancora automatizzati) non hanno ancora sotto-casi nel codice: restano specifiche da implementare e non vanno considerati come eseguiti.

Alcuni test parametrici di `Deno Test` generati da cicli (matrice delle transizioni di stato, casi di validazione, notifiche con e senza _opt-in_) mantengono il riferimento ai `Test Frame` nel titolo e non portano un sotto-indice `.NN` univoco.

#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, 1fr),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*ID Livello 1*],
    [*Suite*],
    [*N. sotto-casi*],
    [*File di test*],
  ),
  [`TC-INT-API-100`], [Deno Test], [2], [`shared_infra.test.ts`],
  [`TC-INT-API-101`], [Deno Test], [2], [`shared_infra.test.ts`],
  [`TC-INT-API-102`], [Deno Test], [1], [`shared_infra.test.ts`],
  [`TC-INT-API-201`], [Deno Test], [5], [`inviaSegnalazione.test.ts`],
  [`TC-INT-API-202`], [Deno Test], [6], [`segnalazione_integra.test.ts`],
  [`TC-INT-API-203`], [Deno Test], [12], [`utente_handler.test.ts`],
  [`TC-INT-API-300`], [Deno Test], [26], [`pratica_aggiorna_stato.test.ts`, `pratica_prendi_in_carico.test.ts`, `shared_infra.test.ts`],
  [`TC-INT-API-301`], [Deno Test], [10], [`pratica_chiudi.test.ts`, `shared_infra.test.ts`],
  [`TC-INT-API-303`], [Deno Test], [10], [`notifica_invia_cieca_richiesta.test.ts`, `notifiche.test.ts`, `shared_infra.test.ts`],
  [`TC-INT-API-304`], [Deno Test], [8], [`pratiche_cdf_lista_dettaglio.test.ts`],
  [`TC-UNIT-101`], [Vitest], [5], [`gestoreCifraturaClient.spec.ts`],
  [`TC-UNIT-102`], [Vitest], [2], [`gestoreCifraturaClient.spec.ts`],
  [`TC-UNIT-103`], [Vitest], [2], [`gestoreCifraturaClient.spec.ts`],
  [`TC-UNIT-104`], [Vitest], [3], [`gestoreCifraturaClient.spec.ts`],
  [`TC-UNIT-105`], [Vitest], [2], [`gestoreCifraturaClient.spec.ts`],
  [`TC-UNIT-106`], [Vitest], [5], [`gestoreCifraturaClient.decifraUtente.spec.ts`],
  [`TC-UNIT-200`], [Vitest], [5], [`gestoreStatoSegnalazione.spec.ts`],
  [`TC-UNIT-204`], [Vitest], [13], [`avanzamentoIter.spec.ts`, `gestoreAvanzamentoIter.spec.ts`],
  [`TC-UNIT-205`], [Vitest], [13], [`esitoChiusuraUtente.spec.ts`, `statoPraticaUtente.spec.ts`],
  [`TC-UNIT-300`], [Vitest], [5], [`archivioOfflineLocale.spec.ts`],
  [`TC-UNIT-301`], [Vitest], [3], [`archivioOfflineLocale.spec.ts`],
  [`TC-UNIT-302`], [Vitest], [1], [`archivioOfflineLocale.spec.ts`],
  [`TC-UNIT-303`], [Vitest], [5], [`archivioOfflineLocale.spec.ts`, `archivioRubricaOffline.spec.ts`],
  [`TC-UNIT-400`], [Vitest], [2], [`sessione.spec.ts`],
  [`TC-UNIT-401`], [Vitest], [1], [`sessione.spec.ts`],
  [`TC-UNIT-402`], [Vitest], [10], [`gestoreAccesso.spec.ts`],
  [`TC-UNIT-403`], [Vitest], [5], [`gestoreSbloccoDiario.spec.ts`],
  [`TC-UNIT-500`], [Vitest], [1], [`gestoreStatoSegnalazione.spec.ts`],
  [`TC-UNIT-501`], [Vitest], [2], [`gestoreStatoSegnalazione.spec.ts`],
  [`TC-UNIT-503`], [Vitest], [8], [`gestoreSegnalazione.spec.ts`],
  [`TC-UNIT-504`], [Vitest], [14], [`gestoreConsultazioneSegnalazioni.spec.ts`],
  [`TC-UNIT-505`], [Vitest], [5], [`registrazioneEventoDiario.spec.ts`],
  [`TC-UNIT-506`], [Vitest], [8], [`invioIntegrazioni.spec.ts`],
  [`TC-UNIT-507`], [Vitest], [18], [`adattatoriRubrica.spec.ts`, `gestoreRubrica.spec.ts`, `rubrica.spec.ts`],
  [`TC-UNIT-508`], [Vitest], [20], [`ChiusuraPratica.spec.ts`, `GestorePratiche.spec.ts`, `noteCdf.spec.ts`],
  [`TC-UNIT-509`], [Vitest], [11], [`clientNotifiche.spec.ts`, `preferenzeNotifiche.spec.ts`, `trasportoSupabase.spec.ts`],
  [`TC-UNIT-600`], [Vitest], [3], [`MfaView.spec.ts`],
  [`TC-UNIT-601`], [Vitest], [3], [`SbloccoDiario.spec.ts`],
  [`TC-UNIT-602`], [Vitest], [7], [`rubricaServiziView.spec.ts`],
  [`TC-UNIT-603`], [Vitest], [17], [`dettaglioSegnalazioneView.spec.ts`, `elencoSegnalazioniView.spec.ts`],
  [`TC-UNIT-604`], [Vitest], [5], [`DashboardCdfView.spec.ts`, `LayoutAreaCdf.spec.ts`],
  [`TC-UNIT-605`], [Vitest], [3], [`DettaglioPraticaCdfView.spec.ts`],
  [`TC-UNIT-606`], [Vitest], [3], [`ChiusuraPraticaCdfView.spec.ts`],
  [`TC-UNIT-607`], [Vitest], [13], [`DettaglioPraticaAvanzamento.spec.ts`, `PannelloAvanzamentoIterCdf.spec.ts`],
  [`TC-UNIT-608`], [Vitest], [3], [`CampanellaNotifiche.spec.ts`],
  [*Totale*], [*`Vitest` / `Deno Test`*], [*226 / 82*], [],
)

La baseline misurata il 09/12/2026 sul codice dell'MVP, in ambiente locale, è la seguente: `Vitest` esegue 226 test con _line coverage_ dell'83,34% sui moduli `TypeScript` (`core` e `features`); `Deno Test` esegue 107 casi (87 funzioni di test) con _line coverage_ dell'89,27% sulle Edge Functions. Entrambe le misure rispettano la soglia minima dell'80% fissata nel `TPD`; il valore di riferimento ufficiale per la `Deno Test` è quello calcolato dalla pipeline CI, che applica la stessa soglia. I componenti `.vue` non rientrano nella misura di _line coverage_ e sono verificati dai test di vista `TC-UNIT-600`–`608`.
