#import "../../../templates/common.typ": table-style, palette-primary
#import "../../util/test_case.typ": test-case

== Area: Richiesta integrazioni <area_richiesta>

Questa sezione formalizza i parametri, le categorie, i codici di scelta, i vincoli, gli 11 Test Frame completi (`TF_RIC_01`--`TF_RIC_11`) e le corrispondenti 11 schede di caso di test di sistema (`TC-SYS-201`--`TC-SYS-211`) per la richiesta di integrazioni da parte del CDF (`FT_06` lato CDF, flusso `[F3]`).

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD_Pharos` v1.3 (`RF_GCDF_05`, `RF_GU_07`, `RF_GU_08`, `RNF_A_02`, `RNF_L_02`, `UC_01`, `SC_U_03`), `SDD_Pharos` v1.5, `STD_01`, `DPD_Pharos` v1.0 (_State_, _Observer_), `TP_Pharos` v0.4, `ADR-002` (`FT_06`).

- *Firma SDD e componenti MVP:*

  - Sottosistema `Gestione CDF` (`MO_GCDF`): `GestorePratiche.richiediIntegrazioni(idPratica: String, richiestaCifrata: Byte[]): void` (delega a `Pratica.richiediIntegrazioni(richiesta: Byte[])`, controllata da `GestoreAccessiSicurezza.verificaAutorizzazione(sessione, RuoloSistema.CDF)`).

  - Edge Functions / RPC MVP: `pratica-richiedi-integrazioni`, `rpc_registra_voce_audit`, `notifica-invia-cieca`.

- *Pre-condizioni generali:* sessione valida su `:CDFWorkstation` con ruolo `RuoloSistema.CDF` (`elena.bianchi@unisa.it`, seed `supabase/seed.sql`, con MFA TOTP e sblocco keystore `RSA-OAEP` tramite `cdf-recupera-keystore`); pratica nello stato `IN_LAVORAZIONE` (unico stato da cui `STD_01` ammette `InLavorazione --> InAttesaDiIntegrazioni : richiediIntegrazioni [testo della richiesta presente]`; lo stato `BOZZA` è confinato lato client e inaccessibile al `CDF`); sottosistema `Audit Log Immodificabile` operativo per scrittura sincrona e vincolante (`DPD_Pharos` v1.0, `RNF_L_02`).

- *Post-condizioni nominali:* transizione atomica della `Pratica` allo stato `IN_ATTESA_INTEGRAZIONI`; salvataggio di `richiestaCifrata` (cifrata E2EE con `DEK_Pratica`) e registrazione su `StoricoTransizione` e `VoceAudit` nella stessa transazione ACID; emissione disaccoppiata della notifica cieca all'utente (`entry / notificaUtente()` in `STD_01`, `ConcreteObserver 1`).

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
    [Contenuto della richiesta di integrazione],
    [
      - `RIC1`: Compilata (testo non vuoto cifrato E2EE)
      - `RIC2`: Vuota o composta da soli spazi
      - `RIC3`: In chiaro (non cifrata)
    ],
    [
      - --
      - `[ERROR]`
      - `[ERROR]`
    ],
    [*`sessione.ruolo`* \ _(ambiente)_],
    [Autorizzazione RBAC (`GestoreAccessiSicurezza`)],
    [
      - `RUO1`: `RuoloSistema.CDF` autenticato (MFA TOTP)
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
  precondizione: [Il `CDF` (`elena.bianchi@unisa.it`) è autenticato con MFA TOTP, ha sbloccato il keystore `RSA-OAEP` e visualizza il dettaglio di una pratica portata in stato `IN_LAVORAZIONE`. Servizi Audit Log e Notifiche attivi.],
  azione-input: [Il `CDF` compila il modulo di richiesta integrazioni:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE` (pratica presa in carico e avviata)"),
    ("Richiesta integrazioni (RIC1)", "«Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA TOTP completata)"),
    ("Gestore Audit Log (AUD1)", "Operativo (`rpc_registra_voce_audit` attivo)"),
    ("Gestore Notifiche (NOT1)", "Operativo (`notifica-invia-cieca` e Mailpit attivi)"),
  ),
  azione-finale: [Il `CDF` conferma e invia la richiesta di integrazioni.],
  oracolo: [La pratica transita in `IN_ATTESA_INTEGRAZIONI`; la richiesta cifrata è visibile all'utente autenticato (`giulia.rossi@studenti.unisa.it`), `VoceAudit` e `StoricoTransizione` sono scritti nella stessa transazione ACID e la notifica cieca è recapitata senza dettagli riservati.],
)

#test-case(
  id: "TC-SYS-202",
  titolo: "Richiesta integrazioni con errore temporaneo del servizio notifiche (guasto isolato)",
  test-frame: "TF_RIC_02: STP1, RIC1, RUO1, AUD1, NOT2",
  precondizione: [Il `CDF` è autenticato con MFA TOTP e visualizza una pratica in stato `IN_LAVORAZIONE`. L'endpoint `notifica-invia-cieca` è simulato in errore HTTP `500`.],
  azione-input: [Il `CDF` compila la richiesta con il servizio notifiche degradato:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Richiesta integrazioni (RIC1)", "«Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA TOTP)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT2)", "`notifica-invia-cieca` simulata in errore `500` (`[ERROR]` isolato)"),
  ),
  azione-finale: [Il `CDF` conferma e invia la richiesta di integrazioni.],
  oracolo: [La pratica transita regolarmente in `IN_ATTESA_INTEGRAZIONI` con richiesta cifrata e `VoceAudit` salvati; l'errore del canale notifiche è loggato senza causare rollback della transizione (isolamento _Observer_, `DPD_Pharos` v1.0).],
)

#test-case(
  id: "TC-SYS-203",
  titolo: "Transizione vietata: richiesta integrazioni da stato PRESA_IN_CARICO",
  test-frame: "TF_RIC_03: STP2, RIC1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP; la pratica `PH-2026-DEMO01` è stata presa in carico ma la lavorazione non è ancora stata avviata (`PRESA_IN_CARICO`).],
  azione-input: [Il `CDF` tenta di inviare una richiesta di integrazioni:],
  input-rows: (
    ("Stato pratica (STP2)", "`PRESA_IN_CARICO` (`[ERROR]`)"),
    ("Richiesta integrazioni (RIC1)", "«Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA TOTP)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Viene invocata l'operazione `richiediIntegrazioni` sulla pratica.],
  oracolo: [La richiesta è rifiutata (`STD_01`: transizione ammessa solo da `IN_LAVORAZIONE`); lo stato resta `PRESA_IN_CARICO`, non viene scritta alcuna voce di avanzamento su `VoceAudit` né emessa alcuna notifica.],
)

#test-case(
  id: "TC-SYS-204",
  titolo: "Transizione vietata: richiesta integrazioni da stato INVIATA",
  test-frame: "TF_RIC_04: STP3, RIC1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP; la pratica `PH-2026-DEMO01` è nello stato iniziale `INVIATA` (non ancora presa in carico).],
  azione-input: [Il `CDF` tenta di richiedere integrazioni su pratica non presa in carico:],
  input-rows: (
    ("Stato pratica (STP3)", "`INVIATA` (`[ERROR]`)"),
    ("Richiesta integrazioni (RIC1)", "«Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA TOTP)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Viene invocata l'operazione `richiediIntegrazioni` sulla pratica.],
  oracolo: [La richiesta è rifiutata; lo stato rimane `INVIATA`, non viene salvata alcuna richiesta né inviata alcuna notifica all'utente.],
)

#test-case(
  id: "TC-SYS-205",
  titolo: "Richiesta duplicata: pratica già in stato IN_ATTESA_INTEGRAZIONI",
  test-frame: "TF_RIC_05: STP4, RIC1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP; la pratica è già in stato `IN_ATTESA_INTEGRAZIONI` con una precedente richiesta registrata.],
  azione-input: [Il `CDF` tenta di inviare una seconda richiesta di integrazioni:],
  input-rows: (
    ("Stato pratica (STP4)", "`IN_ATTESA_INTEGRAZIONI` (`[ERROR]`)"),
    ("Richiesta integrazioni (RIC1)", "«Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA TOTP)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Viene invocata l'operazione `richiediIntegrazioni` sulla pratica.],
  oracolo: [La richiesta duplicata è rifiutata; stato e richiesta precedente restano invariati e non viene inviata alcuna nuova notifica.],
)

#test-case(
  id: "TC-SYS-206",
  titolo: "Blocco sola lettura: richiesta integrazioni su pratica terminale CHIUSA",
  test-frame: "TF_RIC_06: STP5, RIC1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP; la pratica è stata chiusa formalmente in stato terminale `CHIUSA` (`sola_lettura = true`).],
  azione-input: [Il `CDF` tenta di richiedere integrazioni sulla pratica chiusa:],
  input-rows: (
    ("Stato pratica (STP5)", "`CHIUSA` (`[ERROR]`, stato terminale sola lettura)"),
    ("Richiesta integrazioni (RIC1)", "«Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA TOTP)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Viene invocata l'operazione `richiediIntegrazioni` sulla pratica chiusa.],
  oracolo: [La richiesta è rifiutata con informativa esplicita; lo stato terminale (`State`) e il blocco sola lettura su database (`RNF_A_02`) impediscono qualsiasi mutazione e non viene inviata alcuna notifica.],
)

#test-case(
  id: "TC-SYS-207",
  titolo: "Blocco sola lettura: richiesta integrazioni su pratica terminale ARCHIVIATA",
  test-frame: "TF_RIC_07: STP6, RIC1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP; la pratica è in stato terminale `ARCHIVIATA` (predisposta tramite fixture SQL).],
  azione-input: [Il `CDF` tenta di richiedere integrazioni sulla pratica archiviata:],
  input-rows: (
    ("Stato pratica (STP6)", "`ARCHIVIATA` (`[ERROR]`, stato terminale sola lettura)"),
    ("Richiesta integrazioni (RIC1)", "«Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA TOTP)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Viene invocata l'operazione `richiediIntegrazioni` sulla pratica archiviata.],
  oracolo: [La richiesta è rifiutata con informativa esplicita; lo stato terminale (`State`) e il trigger di sola lettura DB (`RNF_A_02`) mantengono il record invariato e non viene emessa alcuna notifica.],
)

#test-case(
  id: "TC-SYS-208",
  titolo: "Errore validazione: testo della richiesta di integrazioni vuoto",
  test-frame: "TF_RIC_08: STP1, RIC2, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP e visualizza il dettaglio di una pratica in stato `IN_LAVORAZIONE`.],
  azione-input: [Il `CDF` lascia vuoto il campo della richiesta:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Richiesta integrazioni (RIC2)", "Campo vuoto oppure soli spazi (`[ERROR]`)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA TOTP)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` tenta di inviare la richiesta di integrazioni.],
  oracolo: [La guardia `[testo della richiesta presente]` (`STD_01`) blocca l'operazione con errore di validazione sul campo; la pratica resta in `IN_LAVORAZIONE` e non viene inviata alcuna notifica.],
)

#test-case(
  id: "TC-SYS-209",
  titolo: "Violazione RBAC/RLS: richiesta integrazioni invocata con ruolo UTENTE",
  test-frame: "TF_RIC_09: STP1, RIC1, RUO2, AUD1, NOT1",
  precondizione: [Esiste una pratica in stato `IN_LAVORAZIONE`. La chiamata viene effettuata con sessione/token JWT dell'utente `giulia.rossi@studenti.unisa.it` (ruolo `UTENTE`).],
  azione-input: [Viene inviata una richiesta verso `pratica-richiedi-integrazioni` con ruolo non autorizzato:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Richiesta integrazioni (RIC1)", "«Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO2)", "`giulia.rossi@studenti.unisa.it` (`UTENTE`, `[ERROR]`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Viene eseguita la chiamata HTTP verso `pratica-richiedi-integrazioni`.],
  oracolo: [L'operazione è negata (`403` / policy RLS `default-deny`); lo stato della pratica resta `IN_LAVORAZIONE`, non viene salvata alcuna richiesta né inviata alcuna notifica.],
)

#test-case(
  id: "TC-SYS-210",
  titolo: "Rollback ACID su errore simulato di scrittura dell'Audit Log",
  test-frame: "TF_RIC_10: STP1, RIC1, RUO1, AUD2, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP e visualizza una pratica in `IN_LAVORAZIONE`. Una fixture di test forza in errore `rpc_registra_voce_audit`.],
  azione-input: [Il `CDF` compila la richiesta di integrazioni con Audit Log in errore:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Richiesta integrazioni (RIC1)", "«Si prega di indicare data e luogo dell'episodio.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA TOTP)"),
    ("Gestore Audit Log (AUD2)", "`rpc_registra_voce_audit` forzata in errore (`[ERROR]`)"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` conferma e invia la richiesta di integrazioni.],
  oracolo: [Si verifica il rollback transazionale ACID (`DPD_Pharos` v1.0, `RNF_L_02`): la pratica resta in `IN_LAVORAZIONE`, nessuna richiesta viene persistita, nessuna notifica viene inviata e al `CDF` viene mostrato un errore.],
)

#test-case(
  id: "TC-SYS-211",
  titolo: "Errore sicurezza: rifiuto di richiesta integrazioni in chiaro (non cifrata E2EE)",
  test-frame: "TF_RIC_11: STP1, RIC3, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP e visualizza una pratica in `IN_LAVORAZIONE`. Il payload della chiamata verso `pratica-richiedi-integrazioni` è alterato in transito sostituendo il testo cifrato con testo in chiaro.],
  azione-input: [Viene trasmesso un payload non cifrato:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Richiesta integrazioni (RIC3)", "Payload sostituito con testo in chiaro non cifrato (`[ERROR]`)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA TOTP)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [La richiesta alterata viene inviata all'endpoint `pratica-richiedi-integrazioni`.],
  oracolo: [Il payload è rifiutato da `verificaTransitoCifrato` (`400`); lo stato della pratica resta `IN_LAVORAZIONE`, nessuna richiesta è salvata su DB e nessuna notifica è inviata.],
)
