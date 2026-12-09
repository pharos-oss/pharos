#import "../../../templates/common.typ": table-style, palette-primary
#import "../../util/test_case.typ": test-case

== Area: Ricezione notifiche di stato <area_notifiche>

Questa sezione formalizza i parametri, le categorie, i codici di scelta, i vincoli, i 9 Test Frame completi (`TF_NOT_01`--`TF_NOT_09`) e le corrispondenti 9 schede di caso di test di sistema (`TC-SYS-401`--`TC-SYS-409`) per il recapito delle notifiche cieche/neutre all'utente a seguito di un aggiornamento di stato della pratica (`FT_06`--`FT_08`, flusso `[F3]`).

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD_Pharos` v1.3 (`RF_GU_07`, `RF_GCDF_03`--`RF_GCDF_06`, `RNF_A_01`, `SC_U_03`, `UC_01`, `UC_CDF_01`, `UC_CDF_02`), `SDD_Pharos` v1.5 (`:NotificationService`), `STD_01`, `DPD_Pharos` v1.0 (_Observer_), `TP_Pharos` v0.4, `ADR-002` (`FT_06`, notifiche cieche/neutre e semantica _opt-in_ e-mail).

- *Firma SDD e componenti MVP:*

  - *Sottosistema (`Gestione Notifiche` - `ConcreteObserver 1`):*
    ```ts
    GestoreNotifiche.inviaNotificaStato(
      idDestinatario: String,
      tipo: String,
      messaggioGenerico: String
    ): Notifica
    ```
    Legge i soli dati di contatto tramite `AccountIstituzionale.ottieniContatto()` e invoca `IServizioNotifiche.inviaPushInApp(idUtente, testo)` e, su _opt-in_ esplicito dell'utente, `IServizioNotifiche.inviaEmail(destinatario, oggetto, testo)`.

  - Edge Function / Canali MVP: `notifica-invia-cieca`, Supabase Realtime (in-app predefinito) e server SMTP locale Mailpit (`http://localhost:54324`, e-mail su _opt-in_).

- *Regola di emissione (`RF_GU_07`, `STD_01`):* la presente specifica copre le quattro transizioni di `STD_01` che invocano `notificaUtente()`: ingresso in `PRESA_IN_CARICO`, transizione `PresaInCarico --> InLavorazione` (`avviaLavorazione`), ingresso in `IN_ATTESA_INTEGRAZIONI` e ingresso in `CHIUSA`. Il contenuto di ogni notifica è sempre cieco/neutro, privo di riferimenti parlanti a Pharos o dettagli riservati.

- *Pre-condizioni generali:* transizione di stato della `Pratica` (proprietà di `giulia.rossi@studenti.unisa.it`) eseguita dal `CDF` (`elena.bianchi@unisa.it`); evento pubblicato verso gli observer composto esclusivamente da metadati operativi (`DPD_Pharos` v1.0).

- *Post-condizioni nominali:* creazione persistente dell'entità `Notifica` (notifica cieca in-app via Supabase Realtime); invio e-mail neutra su Mailpit se e solo se `preferenze_notifiche.email_attiva = true` (`ADR-002`); isolamento di eventuali errori del servizio di notifica rispetto alla transizione di stato principale (`DPD_Pharos` v1.0).

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #table(
    columns: (18%, 24%, 42%, 16%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Parametro / Ambiente*],
      [*Categoria*],
      [*Scelte (con codice)*],
      [*Vincoli*],
    ),
    [*`nuovoStato`* \ _(`StatoPratica`)_],
    [Nuovo stato notificato all'utente (`notificaUtente()` in `STD_01`)],
    [
      - `NST1`: `PRESA_IN_CARICO`
      - `NST2`: `IN_LAVORAZIONE` (da `avviaLavorazione`)
      - `NST3`: `IN_ATTESA_INTEGRAZIONI`
      - `NST4`: `CHIUSA`
    ],
    [
      - --
      - --
      - --
      - --
    ],
    [*`preferenzaEmail`* \ _(ambiente)_],
    [Impostazione canale e-mail dell'utente (`ADR-002`)],
    [
      - `EML1`: Attivata (`opt-in == true`)
      - `EML2`: Non attivata (`opt-in == false`, predefinito)
    ],
    [
      - --
      - --
    ],
    [*`IServizioNotifiche`* \ _(ambiente)_],
    [Disponibilità del `:NotificationService` esterno],
    [
      - `SRV1`: Servizio operativo (Mailpit raggiungibile)
      - `SRV2`: Errore temporaneo del servizio
    ],
    [
      - --
      - `[ERROR]` (isolato)
    ],
  )
]

Il prodotto cartesiano tra i quattro stati che invocano `notificaUtente()` in `STD_01` e le due impostazioni del canale e-mail genera 8 combinazioni nominali (`TF_NOT_01`--`TF_NOT_08`), integrate dal frame di guasto isolato `TF_NOT_09` (`DPD_Pharos` v1.0). Ogni Test Frame elenca *tutte e 3 le scelte*, una per categoria.

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #set table.cell(breakable: false)
  #table(
    columns: (14%, 32%, 38%, 16%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Codice TF*],
      [*Test Frame (tutte le 3 scelte)*],
      [*Tipologia / Vincolo*],
      [*Test Case*],
    ),
    [*`TF_NOT_01`*], [`NST1, EML1, SRV1`], [Nominale (`PRESA_IN_CARICO` + opt-in)], [`TC-SYS-401`],
    [*`TF_NOT_02`*], [`NST1, EML2, SRV1`], [Nominale (`PRESA_IN_CARICO`, solo in-app)], [`TC-SYS-402`],
    [*`TF_NOT_03`*], [`NST2, EML1, SRV1`], [Nominale (`IN_LAVORAZIONE` + opt-in)], [`TC-SYS-403`],
    [*`TF_NOT_04`*], [`NST2, EML2, SRV1`], [Nominale (`IN_LAVORAZIONE`, solo in-app)], [`TC-SYS-404`],
    [*`TF_NOT_05`*], [`NST3, EML1, SRV1`], [Nominale (`IN_ATTESA_INTEGRAZIONI` + opt-in)], [`TC-SYS-405`],
    [*`TF_NOT_06`*], [`NST3, EML2, SRV1`], [Nominale (`IN_ATTESA_INTEGRAZIONI`, solo in-app)], [`TC-SYS-406`],
    [*`TF_NOT_07`*], [`NST4, EML1, SRV1`], [Nominale (`CHIUSA` + opt-in)], [`TC-SYS-407`],
    [*`TF_NOT_08`*], [`NST4, EML2, SRV1`], [Nominale (`CHIUSA`, solo in-app)], [`TC-SYS-408`],
    [*`TF_NOT_09`*], [`NST2, EML1, SRV2`], [Errore isolato (`SRV2 [ERROR]`)], [`TC-SYS-409`],
  )
]

=== Schede dei casi di test di sistema (`TC-SYS-401`--`TC-SYS-409`)

#test-case(
  id: "TC-SYS-401",
  titolo: "Notifica in-app ed e-mail neutra su ingresso in PRESA_IN_CARICO (opt-in attivo)",
  test-frame: "TF_NOT_01: NST1, EML1, SRV1",
  precondizione: [Esiste la pratica `PH-2026-DEMO01` di `giulia.rossi@studenti.unisa.it` in stato `INVIATA`. L'utente ha abilitato l'_opt-in_ e-mail (`preferenze_notifiche.email_attiva = true`). Mailpit (`http://localhost:54324`) è raggiungibile.],
  azione-input: [Contesto della transizione di presa in carico:],
  input-rows: (
    ("Nuovo stato (NST1)", "`PRESA_IN_CARICO` (il CDF prende in carico la pratica)"),
    ("Preferenza e-mail (EML1)", "`preferenze_notifiche.email_attiva = true` (`opt-in` attivo)"),
    ("Servizio notifiche (SRV1)", "Operativo (Supabase Realtime + Mailpit attivi)"),
  ),
  azione-finale: [Il `CDF` esegue l'azione «Prendi in carico» sulla pratica.],
  oracolo: [Viene creata la notifica in-app cieca (visibile nella campanella dell'utente via Realtime) e viene recapitata su Mailpit un'e-mail neutra contenente soli metadati operativi, senza riferimenti a Pharos né dettagli riservati.],
)

#test-case(
  id: "TC-SYS-402",
  titolo: "Sola notifica in-app su ingresso in PRESA_IN_CARICO (opt-in disattivato)",
  test-frame: "TF_NOT_02: NST1, EML2, SRV1",
  precondizione: [Esiste la pratica `PH-2026-DEMO01` di `giulia.rossi@studenti.unisa.it` in stato `INVIATA`. La preferenza e-mail dell'utente è al valore predefinito (`email_attiva = false`). Mailpit è attivo.],
  azione-input: [Contesto della transizione di presa in carico:],
  input-rows: (
    ("Nuovo stato (NST1)", "`PRESA_IN_CARICO` (il CDF prende in carico la pratica)"),
    ("Preferenza e-mail (EML2)", "`preferenze_notifiche.email_attiva = false` (predefinito)"),
    ("Servizio notifiche (SRV1)", "Operativo (Supabase Realtime + Mailpit attivi)"),
  ),
  azione-finale: [Il `CDF` esegue l'azione «Prendi in carico» sulla pratica.],
  oracolo: [Viene creata esclusivamente la notifica cieca in-app (`Notifica` persistita e recapitata via Realtime); nessuna e-mail viene inviata su Mailpit.],
)

#test-case(
  id: "TC-SYS-403",
  titolo: "Notifica in-app ed e-mail neutra su avvio lavorazione IN_LAVORAZIONE (opt-in attivo)",
  test-frame: "TF_NOT_03: NST2, EML1, SRV1",
  precondizione: [La pratica dell'utente è in stato `PRESA_IN_CARICO`. L'utente ha attivato l'_opt-in_ e-mail (`email_attiva = true`). Mailpit è attivo.],
  azione-input: [Contesto della transizione `avviaLavorazione`:],
  input-rows: (
    ("Nuovo stato (NST2)", "`IN_LAVORAZIONE` (il CDF avvia la lavorazione)"),
    ("Preferenza e-mail (EML1)", "`preferenze_notifiche.email_attiva = true` (`opt-in` attivo)"),
    ("Servizio notifiche (SRV1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` avvia la lavorazione della pratica (`PresaInCarico --> InLavorazione`).],
  oracolo: [Viene creata la notifica cieca in-app e viene recapitata su Mailpit un'e-mail neutra con soli metadati operativi, priva di dettagli riservati o riferimenti parlanti.],
)

#test-case(
  id: "TC-SYS-404",
  titolo: "Sola notifica in-app su avvio lavorazione IN_LAVORAZIONE (opt-in disattivato)",
  test-frame: "TF_NOT_04: NST2, EML2, SRV1",
  precondizione: [La pratica dell'utente è in stato `PRESA_IN_CARICO`. La preferenza e-mail dell'utente è disattivata (`email_attiva = false`). Mailpit è attivo.],
  azione-input: [Contesto della transizione `avviaLavorazione`:],
  input-rows: (
    ("Nuovo stato (NST2)", "`IN_LAVORAZIONE` (il CDF avvia la lavorazione)"),
    ("Preferenza e-mail (EML2)", "`preferenze_notifiche.email_attiva = false`"),
    ("Servizio notifiche (SRV1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` avvia la lavorazione della pratica.],
  oracolo: [Viene creata la sola notifica cieca in-app; nessuna e-mail viene recapitata su Mailpit.],
)

#test-case(
  id: "TC-SYS-405",
  titolo: "Notifica in-app ed e-mail neutra su ingresso in IN_ATTESA_INTEGRAZIONI (opt-in attivo)",
  test-frame: "TF_NOT_05: NST3, EML1, SRV1",
  precondizione: [La pratica dell'utente è in stato `IN_LAVORAZIONE`. L'utente ha attivato l'_opt-in_ e-mail (`email_attiva = true`). Mailpit è attivo.],
  azione-input: [Contesto della richiesta di integrazioni:],
  input-rows: (
    ("Nuovo stato (NST3)", "`IN_ATTESA_INTEGRAZIONI` (il CDF registra una richiesta di integrazioni)"),
    ("Preferenza e-mail (EML1)", "`preferenze_notifiche.email_attiva = true` (`opt-in` attivo)"),
    ("Servizio notifiche (SRV1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` invia la richiesta di integrazioni cifrata.],
  oracolo: [Vengono recapitate la notifica cieca in-app e l'e-mail neutra su Mailpit prive del testo della richiesta; il contenuto cifrato della richiesta è leggibile solo dall'utente dopo l'apertura autenticata della segnalazione.],
)

#test-case(
  id: "TC-SYS-406",
  titolo: "Sola notifica in-app su ingresso in IN_ATTESA_INTEGRAZIONI (opt-in disattivato)",
  test-frame: "TF_NOT_06: NST3, EML2, SRV1",
  precondizione: [La pratica dell'utente è in stato `IN_LAVORAZIONE`. La preferenza e-mail dell'utente è disattivata (`email_attiva = false`). Mailpit è attivo.],
  azione-input: [Contesto della richiesta di integrazioni:],
  input-rows: (
    ("Nuovo stato (NST3)", "`IN_ATTESA_INTEGRAZIONI` (il CDF registra una richiesta di integrazioni)"),
    ("Preferenza e-mail (EML2)", "`preferenze_notifiche.email_attiva = false`"),
    ("Servizio notifiche (SRV1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` invia la richiesta di integrazioni cifrata.],
  oracolo: [Viene recapitata la sola notifica cieca in-app e la richiesta cifrata è visibile aprendo la segnalazione; nessuna e-mail viene inviata su Mailpit.],
)

#test-case(
  id: "TC-SYS-407",
  titolo: "Notifica in-app ed e-mail neutra su chiusura formale CHIUSA (opt-in attivo)",
  test-frame: "TF_NOT_07: NST4, EML1, SRV1",
  precondizione: [La pratica dell'utente è in stato `IN_LAVORAZIONE`. L'utente ha attivato l'_opt-in_ e-mail (`email_attiva = true`). Mailpit è attivo.],
  azione-input: [Contesto della chiusura formale:],
  input-rows: (
    ("Nuovo stato (NST4)", "`CHIUSA` (il CDF chiude formalmente la pratica con esito e nota)"),
    ("Preferenza e-mail (EML1)", "`preferenze_notifiche.email_attiva = true` (`opt-in` attivo)"),
    ("Servizio notifiche (SRV1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` conferma la chiusura formale della pratica.],
  oracolo: [Vengono recapitate la notifica conclusiva cieca in-app e l'e-mail conclusiva neutra su Mailpit con soli metadati operativi, senza esporre esito né nota conclusiva.],
)

#test-case(
  id: "TC-SYS-408",
  titolo: "Sola notifica in-app su chiusura formale CHIUSA (opt-in disattivato)",
  test-frame: "TF_NOT_08: NST4, EML2, SRV1",
  precondizione: [La pratica dell'utente è in stato `IN_LAVORAZIONE`. La preferenza e-mail dell'utente è disattivata (`email_attiva = false`). Mailpit è attivo.],
  azione-input: [Contesto della chiusura formale:],
  input-rows: (
    ("Nuovo stato (NST4)", "`CHIUSA` (il CDF chiude formalmente la pratica con esito e nota)"),
    ("Preferenza e-mail (EML2)", "`preferenze_notifiche.email_attiva = false`"),
    ("Servizio notifiche (SRV1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` conferma la chiusura formale della pratica.],
  oracolo: [Viene recapitata la sola notifica cieca conclusiva in-app; nessuna e-mail viene inviata su Mailpit.],
)

#test-case(
  id: "TC-SYS-409",
  titolo: "Guasto temporaneo del servizio di notifica esterno (isolamento Observer)",
  test-frame: "TF_NOT_09: NST2, EML1, SRV2",
  precondizione: [La pratica dell'utente è in stato `PRESA_IN_CARICO` con _opt-in_ e-mail attivo (`email_attiva = true`). Il servizio di recapito esterno (`:NotificationService` / SMTP) è simulato in errore temporaneo.],
  azione-input: [Contesto della transizione con canale notifiche degradato:],
  input-rows: (
    ("Nuovo stato (NST2)", "`IN_LAVORAZIONE` (il CDF avvia la lavorazione)"),
    ("Preferenza e-mail (EML1)", "`preferenze_notifiche.email_attiva = true` (`opt-in` attivo)"),
    ("Servizio notifiche (SRV2)", "Errore temporaneo simulato sul servizio di recapito (`[ERROR]` isolato)"),
  ),
  azione-finale: [Il `CDF` avvia la lavorazione della pratica.],
  oracolo: [Lo stato della pratica si aggiorna regolarmente a `IN_LAVORAZIONE` (`DPD_Pharos` v1.0 Sez. 2.3); l'errore sul canale esterno è loggato senza causare rollback, nessuna e-mail viene recapitata su Mailpit e la notifica in-app resta persistita se il guasto riguarda il solo canale SMTP.],
)
