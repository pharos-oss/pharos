#import "../../../templates/common.typ": table-style, palette-primary
#import "../../util/test_case.typ": test-case

== Area: Richiesta integrazioni <area_richiesta>

Questa sezione formalizza i parametri, le categorie, i codici di scelta, i vincoli, gli 11 Test Frame completi (`TF_RIC_01`--`TF_RIC_11`) e le corrispondenti 11 schede di caso di test di sistema (`TC-SYS-201`--`TC-SYS-211`) con le relative *Input e Output specifications* per la richiesta di integrazioni da parte del CDF (`FT_06` lato CDF, flusso `[F3]`).

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD_Pharos` v1.3 (`RF_GCDF_05`, `RF_GU_07`, `RF_GU_08`, `RNF_A_02`, `RNF_L_02`, `UC_01`, `SC_U_03`), `SDD_Pharos` v1.5, `STD_01`, `DPD_Pharos` v1.0 (_State_, _Observer_), `TP_Pharos` v0.4, `ADR-002` (`FT_06`).

- *Firma SDD e componenti MVP:*

  - Sottosistema `Gestione CDF` (`MO_GCDF`): `GestorePratiche.richiediIntegrazioni(idPratica: String, richiestaCifrata: Byte[]): void` (delega a `Pratica.richiediIntegrazioni(richiesta: Byte[])`, controllata da `GestoreAccessiSicurezza.verificaAutorizzazione(sessione, RuoloSistema.CDF)`).

  - Componenti implementativi MVP: Edge Function `pratica-aggiorna-stato` (`POST` con `nuovoStato: "IN_ATTESA_INTEGRAZIONI"` e `nota: { payloadCifrato, iv, visibileUtente: true }`, che nell'MVP accorpa le transizioni CDF sostituendo l'endpoint separato `pratica-richiedi-integrazioni` originariamente ipotizzato in `ADR-002`/`TPD`), RPC `rpc_cdf_aggiorna_pratica`, `rpc_registra_voce_audit`, `notifica-invia-cieca`.

- *Pre-condizioni generali:* database inizializzato tramite `supabase db reset` (`supabase/seed.sql`, cfr. @specifiche_input); sessione `CDF` autenticata (`elena.bianchi@unisa.it`, UUID `20000000-0000-4000-8000-000000000001`, password `PharosTest2026!`, MFA TOTP `aal2`) con keystore `cdf-key-2026-v1` sbloccato (`PharosSblocco2026-Demo`); pratica demo `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) predisposta nello stato iniziale previsto dal caso (`IN_LAVORAZIONE` nei casi nominali; `STD_01`); sottosistema `Audit Log Immodificabile` operativo (`DPD_Pharos` v1.0, `RNF_L_02`).

- *Post-condizioni nominali:* transizione atomica della `Pratica` allo stato `IN_ATTESA_INTEGRAZIONI`; salvataggio di `richiestaCifrata` in `nota_cdf` (`visibile_utente = true`, cifrata E2EE con `DEK_Pratica`) e registrazione su `storico_transizione` e `voce_audit` nella stessa transazione ACID; emissione disaccoppiata della notifica cieca `INTEGRAZIONI_RICHIESTE` all'utente (`entry / notificaUtente()` in `STD_01`, `ConcreteObserver 1`).

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #table(
    columns: (17%, 24%, 43%, 16%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Parametro / Ambiente*],
      [*Categoria*],
      [*Scelte (con codice)*],
      [*Vincoli*],
    ),
    [*`idPratica` (stato)* \ _(ambiente)_],
    [Stato corrente `StatoPratica` (`STD_01`, pattern _State_)],
    [
      - `STP1`: `IN_LAVORAZIONE`
      - `STP2`: `PRESA_IN_CARICO`
      - `STP3`: `INVIATA`
      - `STP4`: `IN_ATTESA_INTEGRAZIONI`
      - `STP5`: `CHIUSA` (terminale sola lettura)
      - `STP6`: `ARCHIVIATA` (terminale sola lettura)
    ],
    [
      - --
      - `[ERROR]`
      - `[ERROR]`
      - `[ERROR]`
      - `[ERROR]`
      - `[ERROR]`
    ],
    [*`richiestaCifrata`*],
    [Contenuto della richiesta di integrazione (1–2000 char)],
    [
      - `RIC1`: Compilata (1–2000 char, cifrata E2EE, `iv` 16 char Base64)
      - `RIC2`: Vuota (`""`) o composta da soli spazi (`"   "`)
      - `RIC3`: In chiaro (non Base64) o `iv` ≠ 16 char
    ],
    [
      - --
      - `[ERROR]`
      - `[ERROR]`
    ],
    [*`sessione.ruolo`* \ _(ambiente)_],
    [Autorizzazione RBAC (`GestoreAccessiSicurezza`)],
    [
      - `RUO1`: `RuoloSistema.CDF` autenticato (MFA TOTP `aal2`)
      - `RUO2`: Ruolo non `CDF` (`UTENTE` o token manomesso)
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`GestoreAuditLog`* \ _(ambiente)_],
    [Esito scrittura sincrona _append-only_ (`ConcreteObserver 2`)],
    [
      - `AUD1`: Registrazione `VoceAudit` confermata
      - `AUD2`: Errore simulato scrittura su Audit Log
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`GestoreNotifiche`* \ _(ambiente)_],
    [Recapito disaccoppiato (`ConcreteObserver 1`)],
    [
      - `NOT1`: Recapito riuscito tramite `IServizioNotifiche`
      - `NOT2`: Errore temporaneo del `:NotificationService`
    ],
    [
      - --
      - `[ERROR]` (isolato)
    ],
  )
]

Il partizionamento genera 1 frame nominale (`TF_RIC_01`) e 10 frame `[ERROR]` esercitati singolarmente (_Single-Error partitioning_, `TF_RIC_02`--`TF_RIC_11`). In `TF_RIC_02` il guasto del servizio di notifica è verificato come `[ERROR]` isolato: in coerenza con il pattern _Observer_ (`DPD_Pharos` v1.0), l'errore viene registrato senza annullare la transizione consolidata. Ogni Test Frame elenca *tutte e 5 le scelte*, una per categoria.

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #set table.cell(breakable: false)
  #table(
    columns: (14%, 42%, 28%, 16%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Codice TF*],
      [*Test Frame (tutte le 5 scelte)*],
      [*Tipologia / Vincolo*],
      [*Test Case*],
    ),
    [*`TF_RIC_01`*], [`STP1, RIC1, RUO1, AUD1, NOT1`], [Nominale], [`TC-SYS-201`],
    [*`TF_RIC_02`*], [`STP1, RIC1, RUO1, AUD1, NOT2`], [Errore isolato (`NOT2 [ERROR]`)], [`TC-SYS-202`],
    [*`TF_RIC_03`*], [`STP2, RIC1, RUO1, AUD1, NOT1`], [Errore (`STP2 [ERROR]`)], [`TC-SYS-203`],
    [*`TF_RIC_04`*], [`STP3, RIC1, RUO1, AUD1, NOT1`], [Errore (`STP3 [ERROR]`)], [`TC-SYS-204`],
    [*`TF_RIC_05`*], [`STP4, RIC1, RUO1, AUD1, NOT1`], [Errore (`STP4 [ERROR]`)], [`TC-SYS-205`],
    [*`TF_RIC_06`*], [`STP5, RIC1, RUO1, AUD1, NOT1`], [Errore (`STP5 [ERROR]`)], [`TC-SYS-206`],
    [*`TF_RIC_07`*], [`STP6, RIC1, RUO1, AUD1, NOT1`], [Errore (`STP6 [ERROR]`)], [`TC-SYS-207`],
    [*`TF_RIC_08`*], [`STP1, RIC2, RUO1, AUD1, NOT1`], [Errore (`RIC2 [ERROR]`)], [`TC-SYS-208`],
    [*`TF_RIC_09`*], [`STP1, RIC1, RUO2, AUD1, NOT1`], [Errore (`RUO2 [ERROR]`)], [`TC-SYS-209`],
    [*`TF_RIC_10`*], [`STP1, RIC1, RUO1, AUD2, NOT1`], [Errore (`AUD2 [ERROR]`)], [`TC-SYS-210`],
    [*`TF_RIC_11`*], [`STP1, RIC3, RUO1, AUD1, NOT1`], [Errore (`RIC3 [ERROR]`)], [`TC-SYS-211`],
  )
]

=== Schede dei casi di test di sistema (`TC-SYS-201`--`TC-SYS-211`)

#test-case(
  id: "TC-SYS-201",
  titolo: "Richiesta integrazioni valida da stato IN_LAVORAZIONE",
  test-frame: "TF_RIC_01: STP1, RIC1, RUO1, AUD1, NOT1",
  precondizione: [DB inizializzato (`supabase db reset`); `CDF` `elena.bianchi@unisa.it` (UUID `20000000-0000-4000-8000-000000000001`, password `PharosTest2026!`) autenticato con MFA TOTP `aal2` e keystore `cdf-key-2026-v1` sbloccato (`PharosSblocco2026-Demo`); pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) portata in `IN_LAVORAZIONE` e aperta nella vista dettaglio. Audit Log e Notifiche attivi.],
  azione-input: [Nel pannello «Avanzamento dell’iter e note» il `CDF` inserisce i seguenti input:],
  input-rows: (
    ("Stato pratica (STP1)", "`idPratica = 60000000-0000-4000-8000-000000000001`, stato DB `IN_LAVORAZIONE`; `nuovoStato = \"IN_ATTESA_INTEGRAZIONI\"`"),
    ("Richiesta integrazioni (RIC1)", "`string` (48 char, 1–2000): «Si prega di indicare data e luogo dell'episodio.» (`visibileUtente = true`, cifrata E2EE, `iv` 16 char Base64)"),
    ("Ruolo sessione (RUO1)", "JWT `elena.bianchi@unisa.it` (`app_metadata.ruolo = \"CDF\"`, `aal2`)"),
    ("Gestore Audit Log (AUD1)", "`rpc_registra_voce_audit` attivo (nessun guasto simulato)"),
    ("Gestore Notifiche (NOT1)", "`notifica-invia-cieca` e Mailpit (`http://localhost:54324`) attivi"),
  ),
  azione-finale: [Il `CDF` seleziona «In attesa di integrazioni» in `[data-testid="select-stato"]` e compila `[data-testid="testo-nota"]`.],
  passi-extra: ("Il `CDF` clicca su «Salva aggiornamento» (`POST /functions/v1/pratica-aggiorna-stato`).",),
  oracolo: [
    - *UI:* conferma `[data-testid="conferma-avanzamento"]`: «Stato aggiornato a «In attesa di integrazioni». L’utente è stato avvisato in forma riservata.»; la nota compare in «Note registrate» con etichetta «Visibile all’utente» ed è leggibile lato utente dopo decifratura client-side.
    - *API:* `POST pratica-aggiorna-stato` restituisce HTTP `200` `{ idPratica, codicePratica, statoPrecedente: "IN_LAVORAZIONE", statoCorrente: "IN_ATTESA_INTEGRAZIONI", idTransizione, idNota, auditId, dataAggiornamento, notificaInviata: true }` (assenza di `owner_id` nel DTO).
    - *Postcondizioni:* `pratica.stato_corrente = 'IN_ATTESA_INTEGRAZIONI'`; 1 riga cifrata in `nota_cdf` (`visibile_utente = true`, `iv` a 96 bit), 1 riga in `storico_transizione` e 1 riga in `voce_audit` (`esito = 'OK'`, _hash-chaining_ coerente) nella stessa transazione ACID; notifica cieca `INTEGRAZIONI_RICHIESTE` creata senza esporre il testo della richiesta.
    - *Criterio Pass/Fail:* `PASS` se UI, HTTP `200`, stato DB, cifratura E2EE, audit ACID e notifica cieca coincidono integralmente; `FAIL` (`S1` su testo in chiaro, audit mancante o `owner_id` esposto, `S2` su mancata notifica/stato).
  ],
)

#test-case(
  id: "TC-SYS-202",
  titolo: "Richiesta integrazioni con errore temporaneo del servizio notifiche (guasto isolato)",
  test-frame: "TF_RIC_02: STP1, RIC1, RUO1, AUD1, NOT2",
  precondizione: [DB inizializzato; `CDF` `elena.bianchi@unisa.it` autenticato (`aal2`) con keystore sbloccato (`PharosSblocco2026-Demo`); pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) in stato `IN_LAVORAZIONE`; servizio `notifica-invia-cieca` configurato/intercettato in errore HTTP `500`.],
  azione-input: [Il `CDF` predispone la richiesta con il servizio notifiche in stato di errore:],
  input-rows: (
    ("Stato pratica (STP1)", "`idPratica = 60000000-0000-4000-8000-000000000001`, stato DB `IN_LAVORAZIONE`; `nuovoStato = \"IN_ATTESA_INTEGRAZIONI\"`"),
    ("Richiesta integrazioni (RIC1)", "`string` (48 char): «Si prega di indicare data e luogo dell'episodio.» (`visibileUtente = true`, cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "JWT `elena.bianchi@unisa.it` (`CDF`, `aal2`)"),
    ("Gestore Audit Log (AUD1)", "`rpc_registra_voce_audit` attivo"),
    ("Gestore Notifiche (NOT2)", "`notifica-invia-cieca` restituisce HTTP `500` (`[ERROR]` isolato)"),
  ),
  azione-finale: [Il `CDF` seleziona «In attesa di integrazioni», compila la nota e clicca su «Salva aggiornamento».],
  oracolo: [
    - *UI:* conferma `[data-testid="conferma-avanzamento"]`: «Stato aggiornato a «In attesa di integrazioni». L’avviso all’utente non è al momento disponibile.» (oppure conferma avviso riservato se riesce il ripiego in-app).
    - *API:* `POST pratica-aggiorna-stato` restituisce comunque HTTP `200` con `statoCorrente: "IN_ATTESA_INTEGRAZIONI"`, `idTransizione`, `idNota`, `auditId` e `notificaInviata: false` (o `true` su fallback in-app riuscito).
    - *Postcondizioni:* nessun rollback della transizione (`DPD_Pharos` v1.0, isolamento _Observer_): `pratica.stato_corrente = 'IN_ATTESA_INTEGRAZIONI'`, `nota_cdf`, `storico_transizione` e `voce_audit` (`OK`) consolidati; guasto registrato nei log tecnici (`ERRORE_NOTIFICA_AVANZAMENTO`, soli ID senza testo/PII).
    - *Criterio Pass/Fail:* `PASS` se la pratica transita e l'errore notifiche resta isolato; `FAIL` (`S2` se il guasto provoca rollback o risposta `500`, `S1` se trapelano dati sensibili nel log).
  ],
)

#test-case(
  id: "TC-SYS-203",
  titolo: "Transizione vietata: richiesta integrazioni da stato PRESA_IN_CARICO",
  test-frame: "TF_RIC_03: STP2, RIC1, RUO1, AUD1, NOT1",
  precondizione: [DB inizializzato; `CDF` `elena.bianchi@unisa.it` autenticato (`aal2`) con keystore sbloccato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) presa in carico dal `CDF` ma non avviata (stato DB `PRESA_IN_CARICO`).],
  azione-input: [Viene predisposto il tentativo di richiesta integrazioni dallo stato `PRESA_IN_CARICO`:],
  input-rows: (
    ("Stato pratica (STP2)", "`idPratica = 60000000-0000-4000-8000-000000000001`, stato DB `PRESA_IN_CARICO` (`[ERROR]` secondo `STD_01`)"),
    ("Richiesta integrazioni (RIC1)", "`string` (48 char): «Si prega di indicare data e luogo dell'episodio.» (`visibileUtente = true`, cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "JWT `elena.bianchi@unisa.it` (`CDF`, `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Si verifica il selettore UI in `PannelloAvanzamentoIterCdf` e si invoca `POST /functions/v1/pratica-aggiorna-stato` con `nuovoStato: "IN_ATTESA_INTEGRAZIONI"`.],
  oracolo: [
    - *UI:* l'opzione «In attesa di integrazioni» non è consentita da `PRESA_IN_CARICO` oppure viene mostrato l'avviso di conflitto `[data-testid="conflitto-avanzamento"]` (`role="alert"`): «Transizione di stato non ammessa dallo stato attuale della pratica.».
    - *API:* `POST pratica-aggiorna-stato` risponde HTTP `409` `{ error: { codice: "TRANSIZIONE_NON_AMMESSA", messaggio: "Transizione di stato non ammessa dallo stato attuale della pratica." } }`.
    - *Postcondizioni:* `pratica.stato_corrente` rimane `PRESA_IN_CARICO`; nessuna riga inserita in `nota_cdf`, `storico_transizione` o `notifica`; registrata `voce_audit` con `azione = 'AGGIORNAMENTO_PRATICA'` ed `esito = 'NEGATO'` (`RNF_L_02`).
    - *Criterio Pass/Fail:* `PASS` se la transizione da `PRESA_IN_CARICO` è rifiutata in coerenza con `STD_01`; `FAIL` (`S2`, da documentare in `TIR` qualora l'implementazione SQL consenta `PRESA_IN_CARICO → IN_ATTESA_INTEGRAZIONI`).
  ],
)

#test-case(
  id: "TC-SYS-204",
  titolo: "Transizione vietata: richiesta integrazioni da stato INVIATA",
  test-frame: "TF_RIC_04: STP3, RIC1, RUO1, AUD1, NOT1",
  precondizione: [DB inizializzato (`supabase db reset`); `CDF` `elena.bianchi@unisa.it` autenticato (`aal2`) con keystore sbloccato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) nello stato iniziale di seed `INVIATA` (non presa in carico).],
  azione-input: [Viene predisposto il tentativo di richiesta integrazioni su pratica in stato `INVIATA`:],
  input-rows: (
    ("Stato pratica (STP3)", "`idPratica = 60000000-0000-4000-8000-000000000001`, stato DB `INVIATA` (`[ERROR]`)"),
    ("Richiesta integrazioni (RIC1)", "`string` (48 char): «Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE, `iv` 16 char Base64)"),
    ("Ruolo sessione (RUO1)", "JWT `elena.bianchi@unisa.it` (`CDF`, `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Si verifica il pannello dettaglio in UI e si invoca `POST /functions/v1/pratica-aggiorna-stato` con `nuovoStato: "IN_ATTESA_INTEGRAZIONI"`.],
  oracolo: [
    - *UI:* il form di avanzamento è nascosto e `[data-testid="avanzamento-non-disponibile"]` mostra: «Prendi in carico la segnalazione per poterne gestire l’avanzamento.».
    - *API:* `POST pratica-aggiorna-stato` risponde HTTP `409` `{ error: { codice: "PRATICA_NON_PRESA_IN_CARICO", messaggio: "Operazione non consentita: la pratica deve prima essere presa in carico." } }`.
    - *Postcondizioni:* `pratica.stato_corrente` resta `INVIATA`; 0 righe in `nota_cdf`, `storico_transizione` e `notifica`; `voce_audit` registrata con `esito = 'NEGATO'` (`RNF_L_02`).
    - *Criterio Pass/Fail:* `PASS` se blocco UI, HTTP `409`, audit `NEGATO` e stato immutato sono verificati; `FAIL` (`S2` se la transizione viene eseguita, `S1` se manca la tracciatura audit).
  ],
)

#test-case(
  id: "TC-SYS-205",
  titolo: "Richiesta duplicata: pratica già in stato IN_ATTESA_INTEGRAZIONI",
  test-frame: "TF_RIC_05: STP4, RIC1, RUO1, AUD1, NOT1",
  precondizione: [DB inizializzato; `CDF` `elena.bianchi@unisa.it` autenticato (`aal2`) con keystore sbloccato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) già portata in stato `IN_ATTESA_INTEGRAZIONI` con una precedente nota di richiesta registrata.],
  azione-input: [Viene predisposto un secondo invio verso `IN_ATTESA_INTEGRAZIONI`:],
  input-rows: (
    ("Stato pratica (STP4)", "`idPratica = 60000000-0000-4000-8000-000000000001`, stato DB `IN_ATTESA_INTEGRAZIONI` (`[ERROR]`)"),
    ("Richiesta integrazioni (RIC1)", "`string` (48 char): «Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "JWT `elena.bianchi@unisa.it` (`CDF`, `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Si verifica l'assenza di stati selezionabili in UI e si invoca `POST /functions/v1/pratica-aggiorna-stato` con `nuovoStato: "IN_ATTESA_INTEGRAZIONI"`.],
  oracolo: [
    - *UI:* il selettore di cambio stato non è presente e `[data-testid="attesa-integrazioni"]` informa: «La pratica è in attesa delle integrazioni dell’utente: lo stato cambierà quando le invierà.».
    - *API:* `POST pratica-aggiorna-stato` risponde HTTP `409` `{ error: { codice: "TRANSIZIONE_NON_AMMESSA", messaggio: "Transizione di stato non ammessa dallo stato attuale della pratica." } }`.
    - *Postcondizioni:* stato `IN_ATTESA_INTEGRAZIONI` e richiesta precedente invariati; 0 nuove righe in `storico_transizione` e `notifica`; `voce_audit` registrata con `esito = 'NEGATO'` (`RNF_L_02`).
    - *Criterio Pass/Fail:* `PASS` se la transizione duplicata è bloccata con `409` e nessuna notifica duplicata viene emessa; `FAIL` (`S2` se genera una seconda transizione o notifica).
  ],
)

#test-case(
  id: "TC-SYS-206",
  titolo: "Blocco sola lettura: richiesta integrazioni su pratica terminale CHIUSA",
  test-frame: "TF_RIC_06: STP5, RIC1, RUO1, AUD1, NOT1",
  precondizione: [DB inizializzato; `CDF` `elena.bianchi@unisa.it` autenticato (`aal2`) con keystore sbloccato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) chiusa formalmente in stato terminale `CHIUSA` (`sola_lettura = true`).],
  azione-input: [Viene predisposto il tentativo di modifica su pratica terminale `CHIUSA`:],
  input-rows: (
    ("Stato pratica (STP5)", "`idPratica = 60000000-0000-4000-8000-000000000001`, stato DB `CHIUSA`, `sola_lettura = true` (`[ERROR]`)"),
    ("Richiesta integrazioni (RIC1)", "`string` (48 char): «Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "JWT `elena.bianchi@unisa.it` (`CDF`, `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Si verifica il blocco sola lettura in UI e si invoca `POST /functions/v1/pratica-aggiorna-stato` sulla pratica chiusa.],
  oracolo: [
    - *UI:* form non renderizzato e `[data-testid="avanzamento-sola-lettura"]` mostra: «Pratica chiusa: è in sola lettura e non è consentita alcuna modifica.».
    - *API:* `POST pratica-aggiorna-stato` risponde HTTP `409` `{ error: { codice: "PRATICA_SOLA_LETTURA", messaggio: "Operazione non consentita: la pratica è chiusa o archiviata (sola lettura), nessuna modifica è ammessa." } }`.
    - *Postcondizioni:* `pratica` (`CHIUSA`, `sola_lettura = true`), `nota_cdf` e `storico_transizione` immutati (pattern _State_ + trigger DB `RNF_A_02`); `voce_audit` registrata con `esito = 'NEGATO'`; nessuna notifica.
    - *Criterio Pass/Fail:* `PASS` se immutabilità, `409` e audit `NEGATO` sono rispettati; `FAIL` (`S1` critico/bloccante se è consentita qualsiasi mutazione su pratica chiusa).
  ],
)

#test-case(
  id: "TC-SYS-207",
  titolo: "Blocco sola lettura: richiesta integrazioni su pratica terminale ARCHIVIATA",
  test-frame: "TF_RIC_07: STP6, RIC1, RUO1, AUD1, NOT1",
  precondizione: [DB inizializzato; `CDF` `elena.bianchi@unisa.it` autenticato (`aal2`) con keystore sbloccato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) impostata in stato terminale `ARCHIVIATA` (`sola_lettura = true`) tramite fixture SQL.],
  azione-input: [Viene predisposto il tentativo di richiesta integrazioni su pratica `ARCHIVIATA`:],
  input-rows: (
    ("Stato pratica (STP6)", "`idPratica = 60000000-0000-4000-8000-000000000001`, stato DB `ARCHIVIATA`, `sola_lettura = true` (`[ERROR]`)"),
    ("Richiesta integrazioni (RIC1)", "`string` (48 char): «Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "JWT `elena.bianchi@unisa.it` (`CDF`, `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Si verifica il blocco sola lettura in UI e si invoca `POST /functions/v1/pratica-aggiorna-stato` sulla pratica archiviata.],
  oracolo: [
    - *UI:* form non renderizzato e `[data-testid="avanzamento-sola-lettura"]` mostra: «Pratica archiviata: è in sola lettura e non è consentita alcuna modifica.».
    - *API:* `POST pratica-aggiorna-stato` risponde HTTP `409` `{ error: { codice: "PRATICA_SOLA_LETTURA", messaggio: "Operazione non consentita: la pratica è chiusa o archiviata (sola lettura), nessuna modifica è ammessa." } }`.
    - *Postcondizioni:* `pratica` (`ARCHIVIATA`), `nota_cdf` e `storico_transizione` immutati (`RNF_A_02`); `voce_audit` registrata con `esito = 'NEGATO'`; nessuna notifica.
    - *Criterio Pass/Fail:* `PASS` se immutabilità, `409` e audit `NEGATO` sono verificati; `FAIL` (`S1` critico/bloccante se la pratica archiviata viene alterata).
  ],
)

#test-case(
  id: "TC-SYS-208",
  titolo: "Errore validazione: testo della richiesta di integrazioni vuoto",
  test-frame: "TF_RIC_08: STP1, RIC2, RUO1, AUD1, NOT1",
  precondizione: [DB inizializzato; `CDF` `elena.bianchi@unisa.it` autenticato (`aal2`) con keystore sbloccato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) in stato `IN_LAVORAZIONE` aperta nella vista dettaglio.],
  azione-input: [Il `CDF` seleziona «In attesa di integrazioni» lasciando il testo vuoto o di soli spazi:],
  input-rows: (
    ("Stato pratica (STP1)", "`idPratica = 60000000-0000-4000-8000-000000000001`, stato DB `IN_LAVORAZIONE`; `nuovoStato = \"IN_ATTESA_INTEGRAZIONI\"`"),
    ("Richiesta integrazioni (RIC2)", "`\"\"` (0 char) o `\"     \"` (soli spazi); su API diretta: `nota = null` (`[ERROR]`)"),
    ("Ruolo sessione (RUO1)", "JWT `elena.bianchi@unisa.it` (`CDF`, `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` tenta di inviare il form (pulsante disabilitato) e si verifica la chiamata diretta `POST /functions/v1/pratica-aggiorna-stato` con `nota: null`.],
  oracolo: [
    - *UI:* alert `[data-testid="errore-richiesta-integrazioni"]` (`role="alert"`): «Indica quali informazioni o documenti servono: l’utente li leggerà aprendo la segnalazione.»; pulsante «Salva aggiornamento» disabilitato (`disabled`).
    - *API:* nessuna chiamata inviata dal form; su chiamata diretta `POST pratica-aggiorna-stato` priva di nota visibile: HTTP `400` `{ error: { codice: "RICHIESTA_NON_VALIDA", messaggio: "Per richiedere integrazioni indica cosa serve all’utente con una nota visibile all’utente." } }`.
    - *Postcondizioni:* `pratica.stato_corrente` resta `IN_LAVORAZIONE`; 0 nuove righe in `nota_cdf`, `storico_transizione` e `notifica`.
    - *Criterio Pass/Fail:* `PASS` se la guardia `[testo della richiesta presente]` (`STD_01`) blocca sia UI sia API senza modifiche DB; `FAIL` (`S2` se consente la transizione senza testo).
  ],
)

#test-case(
  id: "TC-SYS-209",
  titolo: "Violazione RBAC/RLS: richiesta integrazioni invocata con ruolo UTENTE",
  test-frame: "TF_RIC_09: STP1, RIC1, RUO2, AUD1, NOT1",
  precondizione: [DB inizializzato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) in stato `IN_LAVORAZIONE`; sessione autenticata come `giulia.rossi@studenti.unisa.it` (`UTENTE`, UUID `10000000-0000-4000-8000-000000000001`, password `PharosTest2026!`) con relativo Bearer JWT.],
  azione-input: [Viene preparata la chiamata HTTP verso `pratica-aggiorna-stato` con token `UTENTE`:],
  input-rows: (
    ("Stato pratica (STP1)", "`idPratica = 60000000-0000-4000-8000-000000000001`, stato DB `IN_LAVORAZIONE`; `nuovoStato = \"IN_ATTESA_INTEGRAZIONI\"`"),
    ("Richiesta integrazioni (RIC1)", "`nota = { payloadCifrato: <Base64>, iv: <16 char Base64>, visibileUtente: true }`"),
    ("Ruolo sessione (RUO2)", "Bearer JWT di `giulia.rossi@studenti.unisa.it` (`app_metadata.ruolo = \"UTENTE\"`, `[ERROR]`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Viene eseguita la richiesta `POST /functions/v1/pratica-aggiorna-stato` con il JWT `UTENTE`.],
  oracolo: [
    - *UI:* le rotte `/cdf/*` sono inaccessibili all'utente `UTENTE` (guardia di navigazione/ruolo).
    - *API:* `POST pratica-aggiorna-stato` nega l'operazione con HTTP `403` `{ error: { codice: "RUOLO_NON_AUTORIZZATO", ... } }`.
    - *Postcondizioni:* `pratica.stato_corrente` rimane `IN_LAVORAZIONE`; 0 righe aggiunte in `nota_cdf`, `storico_transizione` o `notifica`; policy RLS _default-deny_ intatte (`RNF_S_01`).
    - *Criterio Pass/Fail:* `PASS` se l'endpoint risponde `403` senza mutazioni; `FAIL` (`S1` critico/bloccante su qualsiasi bypass RBAC/RLS).
  ],
)

#test-case(
  id: "TC-SYS-210",
  titolo: "Rollback ACID su errore simulato di scrittura dell'Audit Log",
  test-frame: "TF_RIC_10: STP1, RIC1, RUO1, AUD2, NOT1",
  precondizione: [DB inizializzato; `CDF` `elena.bianchi@unisa.it` autenticato (`aal2`) con keystore sbloccato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) in stato `IN_LAVORAZIONE`; fixture SQL di test attiva che forza un'eccezione in `rpc_registra_voce_audit`.],
  azione-input: [Il `CDF` compila la richiesta di integrazioni con Audit Log configurato in errore:],
  input-rows: (
    ("Stato pratica (STP1)", "`idPratica = 60000000-0000-4000-8000-000000000001`, stato DB `IN_LAVORAZIONE`; `nuovoStato = \"IN_ATTESA_INTEGRAZIONI\"`"),
    ("Richiesta integrazioni (RIC1)", "`string` (48 char): «Si prega di indicare data e luogo dell'episodio.» (`visibileUtente = true`, cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "JWT `elena.bianchi@unisa.it` (`CDF`, `aal2`)"),
    ("Gestore Audit Log (AUD2)", "`rpc_registra_voce_audit` forzata in errore SQL (`[ERROR]`)"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` seleziona «In attesa di integrazioni», compila la nota e clicca su «Salva aggiornamento».],
  oracolo: [
    - *UI:* alert `[data-testid="errore-avanzamento"]` (`role="alert"`): «Salvataggio non riuscito: lo stato della pratica è rimasto invariato.».
    - *API:* `POST pratica-aggiorna-stato` risponde HTTP `500` `{ error: { codice: "ERRORE_AUDIT_O_PERSISTENZA", messaggio: "Salvataggio non riuscito: lo stato della pratica è rimasto invariato." } }`.
    - *Postcondizioni:* *rollback transazionale ACID completo* (`DPD_Pharos` v1.0, `RNF_L_02`): `pratica.stato_corrente` resta `IN_LAVORAZIONE`, nessuna riga persistita in `nota_cdf`, `storico_transizione`, `voce_audit` e `notifica`.
    - *Criterio Pass/Fail:* `PASS` se HTTP `500`, messaggio e rollback integrale sono verificati; `FAIL` (`S1` critico/bloccante se la pratica avanza o invia notifiche senza voce audit).
  ],
)

#test-case(
  id: "TC-SYS-211",
  titolo: "Errore sicurezza: rifiuto di richiesta integrazioni in chiaro (non cifrata E2EE)",
  test-frame: "TF_RIC_11: STP1, RIC3, RUO1, AUD1, NOT1",
  precondizione: [DB inizializzato; `CDF` `elena.bianchi@unisa.it` autenticato (`aal2`) con keystore sbloccato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) in stato `IN_LAVORAZIONE`; intercettazione Playwright su `**/functions/v1/pratica-aggiorna-stato` che sostituisce `nota.payloadCifrato` con testo in chiaro non Base64 o `nota.iv` con stringa ≠ 16 char.],
  azione-input: [Viene trasmesso un payload con campo `nota` non cifrato / malformato:],
  input-rows: (
    ("Stato pratica (STP1)", "`idPratica = 60000000-0000-4000-8000-000000000001`, stato DB `IN_LAVORAZIONE`; `nuovoStato = \"IN_ATTESA_INTEGRAZIONI\"`"),
    ("Richiesta integrazioni (RIC3)", "`nota = { payloadCifrato: \"testo in chiaro!\", iv: \"corto\", visibileUtente: true }` (`[ERROR]`)"),
    ("Ruolo sessione (RUO1)", "JWT `elena.bianchi@unisa.it` (`CDF`, `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [La richiesta alterata viene inviata all'endpoint `POST /functions/v1/pratica-aggiorna-stato`.],
  oracolo: [
    - *UI:* alert `[data-testid="errore-avanzamento"]` (`role="alert"`) che segnala il rifiuto e conferma che lo stato è rimasto invariato.
    - *API:* `POST pratica-aggiorna-stato` rifiuta il payload con HTTP `400` `{ error: { codice: "RICHIESTA_NON_VALIDA", messaggio: "Contenuto cifrato della nota non valido." | "IV della nota non valido." } }`.
    - *Postcondizioni:* `pratica.stato_corrente` resta `IN_LAVORAZIONE`, 0 righe create in `nota_cdf`, `storico_transizione` e `notifica`; nessun testo in chiaro su DB o log (`RNF_A_01`).
    - *Criterio Pass/Fail:* `PASS` se il server risponde `400` senza persistere il testo in chiaro; `FAIL` (`S1` critico/bloccante se il payload non cifrato viene accettato o salvato).
  ],
)
