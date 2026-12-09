#import "../../../templates/common.typ": table-style, palette-primary
#import "../../util/test_case.typ": test-case

== Area: Ricezione notifiche di stato <area_notifiche>

Questa sezione formalizza i parametri, le categorie, i codici di scelta, i vincoli, i 9 Test Frame completi (`TF_NOT_01`--`TF_NOT_09`) e le corrispondenti 9 schede di caso di test di sistema (`TC-SYS-401`--`TC-SYS-409`) con le relative *Input e Output specifications* per il recapito delle notifiche cieche/neutre all'utente a seguito di un aggiornamento di stato della pratica (`FT_06`--`FT_08`, flusso `[F3]`).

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

  - Edge Function / Canali MVP: `notifica-invia-cieca` (`POST` server-to-server con chiave secret), tabella `notifica` (con deduplica su `chiave_deduplica`), tabella `errore_notifica`, Supabase Realtime (in-app predefinito) e server SMTP locale Mailpit (`http://localhost:54324`, e-mail su _opt-in_).

- *Regola di emissione (`RF_GU_07`, `STD_01`):* la presente specifica copre le quattro transizioni di `STD_01` che invocano `notificaUtente()`: ingresso in `PRESA_IN_CARICO`, transizione `PresaInCarico --> InLavorazione` (`avviaLavorazione`), ingresso in `IN_ATTESA_INTEGRAZIONI` e ingresso in `CHIUSA`. L'e-mail è sempre neutra (oggetto: «Hai un nuovo messaggio»; corpo: «Ci sono novità per te. Accedi all'applicazione per leggerle.»), priva di riferimenti parlanti a Pharos, codice pratica o dettagli riservati.

- *Pre-condizioni generali:* database inizializzato tramite `supabase db reset` (`supabase/seed.sql`, cfr. @specifiche_input); pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) di `giulia.rossi@studenti.unisa.it` (`10000000-0000-4000-8000-000000000001`) predisposta nello stato di partenza della transizione; `CDF` `elena.bianchi@unisa.it` (`20000000-0000-4000-8000-000000000001`, MFA `aal2`, keystore sbloccato) pronto a eseguire la transizione; inbox Mailpit (`http://localhost:54324`) azzerata prima di ciascun caso.

- *Post-condizioni nominali:* creazione persistente dell'entità `notifica` (recapitata in-app via Supabase Realtime); invio e-mail neutra su Mailpit se e solo se `preferenze_notifiche.email_attiva = true` (`ADR-002`); isolamento di eventuali errori del servizio di notifica rispetto alla transizione di stato principale (`DPD_Pharos` v1.0) con registrazione in `errore_notifica`.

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
    [Impostazione canale e-mail (`preferenze_notifiche.email_attiva`)],
    [
      - `EML1`: Attivata (`boolean`: `true`, `opt-in`)
      - `EML2`: Non attivata (`boolean`: `false`, predefinito)
    ],
    [
      - --
      - --
    ],
    [*`IServizioNotifiche`* \ _(ambiente)_],
    [Disponibilità del `:NotificationService` esterno (SMTP Mailpit)],
    [
      - `SRV1`: Servizio operativo (Mailpit raggiungibile)
      - `SRV2`: Errore temporaneo del servizio SMTP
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
  precondizione: [DB inizializzato (`supabase db reset`); pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) di `giulia.rossi@studenti.unisa.it` (`10000000-0000-4000-8000-000000000001`) in stato DB `INVIATA`; `preferenze_notifiche.email_attiva = true`; `CDF` `elena.bianchi@unisa.it` autenticato (`aal2`) e sessione `UTENTE` aperta con campanella visibile; inbox Mailpit (`http://localhost:54324`) azzerata.],
  azione-input: [Parametri della transizione `INVIATA → PRESA_IN_CARICO`:],
  input-rows: (
    ("Nuovo stato (NST1)", "`ENUM`: `PRESA_IN_CARICO` (su `idPratica = 60000000-0000-4000-8000-000000000001`, da `INVIATA`)"),
    ("Preferenza e-mail (EML1)", "`boolean`: `preferenze_notifiche.email_attiva = true` per `id_utente = 10000000-0000-4000-8000-000000000001`"),
    ("Servizio notifiche (SRV1)", "Supabase Realtime attivo + SMTP Mailpit raggiungibile (`http://localhost:54324`)"),
  ),
  azione-finale: [Il `CDF` clicca su «Prendi in carico» (`POST /functions/v1/pratica-prendi-in-carico`).],
  passi-extra: ("Si ispezionano la campanella dell'`UTENTE` (`CampanellaNotifiche`), la tabella `notifica` e l'inbox Mailpit.",),
  oracolo: [
    - *UI:* nella campanella dell'utente (`CampanellaNotifiche`) compare in tempo reale la notifica non letta: «La tua segnalazione è stata presa in carico.» (contatore non lette incrementato di 1).
    - *API:* `POST notifica-invia-cieca` restituisce HTTP `200` `{ esiti: [{ idDestinatario, tipo: "PRESA_IN_CARICO", inApp: "OK", email: "OK" }] }`.
    - *Postcondizioni:* 1 riga in `notifica` (`destinatario_ruolo = 'UTENTE'`, `tipo = 'PRESA_IN_CARICO'`, `letta = false`, `chiave_deduplica` univoca); 1 e-mail su Mailpit verso `giulia.rossi@studenti.unisa.it` con oggetto «Hai un nuovo messaggio» e corpo «Ci sono novità per te. Accedi all'applicazione per leggerle.» (assenza di «Pharos», codice pratica o dettagli sensibili).
    - *Criterio Pass/Fail:* `PASS` se entrambi i canali consegnano testi ciechi/neutri conformi; `FAIL` (`S1` se l'e-mail espone dettagli sensibili o riferimenti a Pharos, `S2` se manca uno dei due recapiti).
  ],
)

#test-case(
  id: "TC-SYS-402",
  titolo: "Sola notifica in-app su ingresso in PRESA_IN_CARICO (opt-in disattivato)",
  test-frame: "TF_NOT_02: NST1, EML2, SRV1",
  precondizione: [DB inizializzato (`supabase db reset`); pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) in stato DB `INVIATA`; `preferenze_notifiche.email_attiva` impostato a `false` per `10000000-0000-4000-8000-000000000001`; `CDF` autenticato (`aal2`); inbox Mailpit azzerata.],
  azione-input: [Parametri della transizione `INVIATA → PRESA_IN_CARICO` senza _opt-in_:],
  input-rows: (
    ("Nuovo stato (NST1)", "`ENUM`: `PRESA_IN_CARICO` (su `idPratica = 60000000-0000-4000-8000-000000000001`, da `INVIATA`)"),
    ("Preferenza e-mail (EML2)", "`boolean`: `preferenze_notifiche.email_attiva = false` (valore predefinito)"),
    ("Servizio notifiche (SRV1)", "Supabase Realtime attivo + SMTP Mailpit raggiungibile (`http://localhost:54324`)"),
  ),
  azione-finale: [Il `CDF` clicca su «Prendi in carico» (`POST /functions/v1/pratica-prendi-in-carico`).],
  passi-extra: ("Si verificano la campanella dell'`UTENTE` e l'assenza di messaggi in Mailpit.",),
  oracolo: [
    - *UI:* nella campanella dell'utente compare in tempo reale la notifica «La tua segnalazione è stata presa in carico.».
    - *API:* `POST notifica-invia-cieca` restituisce HTTP `200` `{ esiti: [{ idDestinatario, tipo: "PRESA_IN_CARICO", inApp: "OK", email: "SALTATA" }] }`.
    - *Postcondizioni:* 1 riga in `notifica` (`tipo = 'PRESA_IN_CARICO'`, `letta = false`); 0 e-mail presenti nell'inbox Mailpit per `giulia.rossi@studenti.unisa.it` (`ADR-002`).
    - *Criterio Pass/Fail:* `PASS` se la notifica in-app è creata e nessuna e-mail viene inviata; `FAIL` (`S2` se viene inviata un'e-mail senza _opt-in_ o manca l'in-app).
  ],
)

#test-case(
  id: "TC-SYS-403",
  titolo: "Notifica in-app ed e-mail neutra su avvio lavorazione IN_LAVORAZIONE (opt-in attivo)",
  test-frame: "TF_NOT_03: NST2, EML1, SRV1",
  precondizione: [DB inizializzato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) portata in stato DB `PRESA_IN_CARICO`; `preferenze_notifiche.email_attiva = true`; `CDF` autenticato (`aal2`) con keystore sbloccato; inbox Mailpit azzerata.],
  azione-input: [Parametri della transizione `PRESA_IN_CARICO → IN_LAVORAZIONE` (`avviaLavorazione`):],
  input-rows: (
    ("Nuovo stato (NST2)", "`ENUM`: `IN_LAVORAZIONE` (`POST pratica-aggiorna-stato`, `nuovoStato = \"IN_LAVORAZIONE\"`, `nota = null`)"),
    ("Preferenza e-mail (EML1)", "`boolean`: `preferenze_notifiche.email_attiva = true` (`opt-in` attivo)"),
    ("Servizio notifiche (SRV1)", "Supabase Realtime + SMTP Mailpit operativi"),
  ),
  azione-finale: [Il `CDF` seleziona «In lavorazione» in `PannelloAvanzamentoIterCdf` e clicca su «Salva aggiornamento».],
  passi-extra: ("Si verificano la campanella dell'`UTENTE` e l'e-mail recapitata in Mailpit.",),
  oracolo: [
    - *UI:* nella campanella dell'utente compare in tempo reale la notifica «Lo stato della tua segnalazione è stato aggiornato.».
    - *API:* `POST notifica-invia-cieca` restituisce HTTP `200` `{ esiti: [{ idDestinatario, tipo: "AGGIORNAMENTO", inApp: "OK", email: "OK" }] }`.
    - *Postcondizioni:* 1 riga in `notifica` (`tipo = 'AGGIORNAMENTO'`, `letta = false`); 1 e-mail neutra su Mailpit («Hai un nuovo messaggio» / «Ci sono novità per te. Accedi all'applicazione per leggerle.») senza dati riservati.
    - *Criterio Pass/Fail:* `PASS` se entrambi i canali consegnano testi ciechi conformi; `FAIL` (`S1` su leak di dati sensibili, `S2` su mancato recapito).
  ],
)

#test-case(
  id: "TC-SYS-404",
  titolo: "Sola notifica in-app su avvio lavorazione IN_LAVORAZIONE (opt-in disattivato)",
  test-frame: "TF_NOT_04: NST2, EML2, SRV1",
  precondizione: [DB inizializzato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) in stato DB `PRESA_IN_CARICO`; `preferenze_notifiche.email_attiva = false`; `CDF` autenticato (`aal2`) con keystore sbloccato; inbox Mailpit azzerata.],
  azione-input: [Parametri della transizione `PRESA_IN_CARICO → IN_LAVORAZIONE` senza _opt-in_:],
  input-rows: (
    ("Nuovo stato (NST2)", "`ENUM`: `IN_LAVORAZIONE` (`nuovoStato = \"IN_LAVORAZIONE\"`, `nota = null`)"),
    ("Preferenza e-mail (EML2)", "`boolean`: `preferenze_notifiche.email_attiva = false`"),
    ("Servizio notifiche (SRV1)", "Supabase Realtime + SMTP Mailpit operativi"),
  ),
  azione-finale: [Il `CDF` seleziona «In lavorazione» e clicca su «Salva aggiornamento».],
  passi-extra: ("Si verificano la campanella dell'`UTENTE` e l'inbox Mailpit vuota.",),
  oracolo: [
    - *UI:* nella campanella dell'utente compare «Lo stato della tua segnalazione è stato aggiornato.».
    - *API:* `POST notifica-invia-cieca` restituisce HTTP `200` `{ esiti: [{ idDestinatario, tipo: "AGGIORNAMENTO", inApp: "OK", email: "SALTATA" }] }`.
    - *Postcondizioni:* 1 riga in `notifica` (`tipo = 'AGGIORNAMENTO'`, `letta = false`); 0 e-mail recapitate su Mailpit.
    - *Criterio Pass/Fail:* `PASS` se viene creata la sola notifica in-app con 0 e-mail; `FAIL` (`S2` se parte un'e-mail indesiderata o manca l'in-app).
  ],
)

#test-case(
  id: "TC-SYS-405",
  titolo: "Notifica in-app ed e-mail neutra su ingresso in IN_ATTESA_INTEGRAZIONI (opt-in attivo)",
  test-frame: "TF_NOT_05: NST3, EML1, SRV1",
  precondizione: [DB inizializzato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) in stato DB `IN_LAVORAZIONE`; `preferenze_notifiche.email_attiva = true`; `CDF` autenticato (`aal2`) con keystore sbloccato (`PharosSblocco2026-Demo`); inbox Mailpit azzerata.],
  azione-input: [Parametri della transizione `IN_LAVORAZIONE → IN_ATTESA_INTEGRAZIONI`:],
  input-rows: (
    ("Nuovo stato (NST3)", "`ENUM`: `IN_ATTESA_INTEGRAZIONI` con nota cifrata «Si prega di indicare data e luogo dell'episodio.» (`visibileUtente = true`)"),
    ("Preferenza e-mail (EML1)", "`boolean`: `preferenze_notifiche.email_attiva = true` (`opt-in` attivo)"),
    ("Servizio notifiche (SRV1)", "Supabase Realtime + SMTP Mailpit operativi"),
  ),
  azione-finale: [Il `CDF` compila la richiesta di integrazioni e clicca su «Salva aggiornamento».],
  passi-extra: ("Si ispezionano la campanella dell'`UTENTE`, il dettaglio segnalazione e l'e-mail in Mailpit.",),
  oracolo: [
    - *UI:* nella campanella dell'utente compare «Per la tua segnalazione sono richieste integrazioni.» (senza il testo della richiesta, visibile solo aprendo il dettaglio autenticato).
    - *API:* `POST notifica-invia-cieca` restituisce HTTP `200` `{ esiti: [{ idDestinatario, tipo: "INTEGRAZIONI_RICHIESTE", inApp: "OK", email: "OK" }] }`.
    - *Postcondizioni:* 1 riga in `notifica` (`tipo = 'INTEGRAZIONI_RICHIESTE'`, `messaggio_generico` privo del testo della richiesta); 1 e-mail neutra su Mailpit («Hai un nuovo messaggio» / «Ci sono novità per te. Accedi all'applicazione per leggerle.»).
    - *Criterio Pass/Fail:* `PASS` se in-app ed e-mail sono cieche e la richiesta cifrata è leggibile solo nel dettaglio; `FAIL` (`S1` se il testo della richiesta appare in notifica o e-mail, `S2` su mancato recapito).
  ],
)

#test-case(
  id: "TC-SYS-406",
  titolo: "Sola notifica in-app su ingresso in IN_ATTESA_INTEGRAZIONI (opt-in disattivato)",
  test-frame: "TF_NOT_06: NST3, EML2, SRV1",
  precondizione: [DB inizializzato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) in stato DB `IN_LAVORAZIONE`; `preferenze_notifiche.email_attiva = false`; `CDF` autenticato (`aal2`) con keystore sbloccato; inbox Mailpit azzerata.],
  azione-input: [Parametri della transizione `IN_LAVORAZIONE → IN_ATTESA_INTEGRAZIONI` senza _opt-in_:],
  input-rows: (
    ("Nuovo stato (NST3)", "`ENUM`: `IN_ATTESA_INTEGRAZIONI` con nota cifrata «Si prega di indicare data e luogo dell'episodio.» (`visibileUtente = true`)"),
    ("Preferenza e-mail (EML2)", "`boolean`: `preferenze_notifiche.email_attiva = false`"),
    ("Servizio notifiche (SRV1)", "Supabase Realtime + SMTP Mailpit operativi"),
  ),
  azione-finale: [Il `CDF` compila la richiesta di integrazioni e clicca su «Salva aggiornamento».],
  passi-extra: ("Si ispezionano la campanella dell'`UTENTE`, il dettaglio segnalazione e l'inbox Mailpit vuota.",),
  oracolo: [
    - *UI:* nella campanella dell'utente compare «Per la tua segnalazione sono richieste integrazioni.»; aprendo la segnalazione l'utente legge la richiesta decifrata.
    - *API:* `POST notifica-invia-cieca` restituisce HTTP `200` `{ esiti: [{ idDestinatario, tipo: "INTEGRAZIONI_RICHIESTE", inApp: "OK", email: "SALTATA" }] }`.
    - *Postcondizioni:* 1 riga in `notifica` (`tipo = 'INTEGRAZIONI_RICHIESTE'`, `letta = false`); 0 e-mail inviate su Mailpit.
    - *Criterio Pass/Fail:* `PASS` se la sola notifica in-app è recapitata con 0 e-mail; `FAIL` (`S2` su invio e-mail senza _opt-in_, `S1` su testo richiesta in chiaro nella notifica).
  ],
)

#test-case(
  id: "TC-SYS-407",
  titolo: "Notifica in-app ed e-mail neutra su chiusura formale CHIUSA (opt-in attivo)",
  test-frame: "TF_NOT_07: NST4, EML1, SRV1",
  precondizione: [DB inizializzato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) in stato DB `IN_LAVORAZIONE`; `preferenze_notifiche.email_attiva = true`; `CDF` autenticato (`aal2`) con keystore sbloccato; inbox Mailpit azzerata.],
  azione-input: [Parametri della transizione `IN_LAVORAZIONE → CHIUSA`:],
  input-rows: (
    ("Nuovo stato (NST4)", "`ENUM`: `CHIUSA` (`esito = \"RISOLTA_PROCEDURA_INFORMALE\"`, nota cifrata «Segnalazione risolta.»)"),
    ("Preferenza e-mail (EML1)", "`boolean`: `preferenze_notifiche.email_attiva = true` (`opt-in` attivo)"),
    ("Servizio notifiche (SRV1)", "Supabase Realtime + SMTP Mailpit operativi"),
  ),
  azione-finale: [Il `CDF` apre il modale di chiusura, seleziona l'esito e clicca su «Conferma chiusura».],
  passi-extra: ("Si verificano la campanella dell'`UTENTE` e l'e-mail conclusiva in Mailpit.",),
  oracolo: [
    - *UI:* nella campanella dell'utente compare «La tua segnalazione è stata chiusa.» (senza esporre esito né nota conclusiva).
    - *API:* `POST notifica-invia-cieca` restituisce HTTP `200` `{ esiti: [{ idDestinatario, tipo: "CHIUSURA", inApp: "OK", email: "OK" }] }`.
    - *Postcondizioni:* 1 riga in `notifica` (`tipo = 'CHIUSURA'`, `letta = false`); 1 e-mail neutra su Mailpit («Hai un nuovo messaggio» / «Ci sono novità per te. Accedi all'applicazione per leggerle.») priva di esito, nota conclusiva o riferimenti a Pharos.
    - *Criterio Pass/Fail:* `PASS` se entrambi i canali consegnano testi ciechi conformi; `FAIL` (`S1` se esito o nota conclusiva compaiono in chiaro in notifica/e-mail, `S2` su mancato recapito).
  ],
)

#test-case(
  id: "TC-SYS-408",
  titolo: "Sola notifica in-app su chiusura formale CHIUSA (opt-in disattivato)",
  test-frame: "TF_NOT_08: NST4, EML2, SRV1",
  precondizione: [DB inizializzato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) in stato DB `IN_LAVORAZIONE`; `preferenze_notifiche.email_attiva = false`; `CDF` autenticato (`aal2`) con keystore sbloccato; inbox Mailpit azzerata.],
  azione-input: [Parametri della transizione `IN_LAVORAZIONE → CHIUSA` senza _opt-in_:],
  input-rows: (
    ("Nuovo stato (NST4)", "`ENUM`: `CHIUSA` (`esito = \"RISOLTA_PROCEDURA_INFORMALE\"`, nota cifrata «Segnalazione risolta.»)"),
    ("Preferenza e-mail (EML2)", "`boolean`: `preferenze_notifiche.email_attiva = false`"),
    ("Servizio notifiche (SRV1)", "Supabase Realtime + SMTP Mailpit operativi"),
  ),
  azione-finale: [Il `CDF` apre il modale di chiusura, seleziona l'esito e clicca su «Conferma chiusura».],
  passi-extra: ("Si verificano la campanella dell'`UTENTE` e l'assenza di e-mail in Mailpit.",),
  oracolo: [
    - *UI:* nella campanella dell'utente compare «La tua segnalazione è stata chiusa.».
    - *API:* `POST notifica-invia-cieca` restituisce HTTP `200` `{ esiti: [{ idDestinatario, tipo: "CHIUSURA", inApp: "OK", email: "SALTATA" }] }`.
    - *Postcondizioni:* 1 riga in `notifica` (`tipo = 'CHIUSURA'`, `letta = false`); 0 e-mail inviate su Mailpit.
    - *Criterio Pass/Fail:* `PASS` se viene creata la sola notifica in-app conclusiva con 0 e-mail; `FAIL` (`S2` se parte un'e-mail senza _opt-in_ o manca l'in-app).
  ],
)

#test-case(
  id: "TC-SYS-409",
  titolo: "Guasto temporaneo del servizio di notifica esterno (isolamento Observer)",
  test-frame: "TF_NOT_09: NST2, EML1, SRV2",
  precondizione: [DB inizializzato; pratica `PH-2026-DEMO01` (`60000000-0000-4000-8000-000000000001`) in stato DB `PRESA_IN_CARICO`; `preferenze_notifiche.email_attiva = true`; `CDF` autenticato (`aal2`); servizio SMTP simulato in errore temporaneo (`SMTP_HOST` non raggiungibile o disabilitato nella configurazione della Edge Function `notifica-invia-cieca`); inbox Mailpit azzerata.],
  azione-input: [Parametri della transizione `PRESA_IN_CARICO → IN_LAVORAZIONE` con SMTP in guasto:],
  input-rows: (
    ("Nuovo stato (NST2)", "`ENUM`: `IN_LAVORAZIONE` (`POST pratica-aggiorna-stato`, `nuovoStato = \"IN_LAVORAZIONE\"`, `nota = null`)"),
    ("Preferenza e-mail (EML1)", "`boolean`: `preferenze_notifiche.email_attiva = true` (`opt-in` attivo)"),
    ("Servizio notifiche (SRV2)", "SMTP irraggiungibile / timeout simulato (`[ERROR]` isolato su canale `EMAIL`)"),
  ),
  azione-finale: [Il `CDF` seleziona «In lavorazione» e clicca su «Salva aggiornamento».],
  passi-extra: ("Si verificano lo stato `pratica`, la tabella `notifica`, la tabella `errore_notifica` e l'inbox Mailpit.",),
  oracolo: [
    - *UI:* la transizione lato `CDF` si completa senza errore bloccante; nella campanella dell'utente compare comunque la notifica in-app «Lo stato della tua segnalazione è stato aggiornato.».
    - *API:* `POST notifica-invia-cieca` restituisce HTTP `200` `{ esiti: [{ idDestinatario, tipo: "AGGIORNAMENTO", inApp: "OK", email: "ERRORE" }] }` (non propaga eccezioni).
    - *Postcondizioni:* `pratica.stato_corrente = 'IN_LAVORAZIONE'` confermato senza rollback (`DPD_Pharos` v1.0 Sez. 2.3); 1 riga in `notifica` (`inApp = OK`); 1 riga diagnostica in `errore_notifica` (`canale = 'EMAIL'`, `tipo = 'AGGIORNAMENTO'`, `motivo = 'SERVIZIO_NON_DISPONIBILE'`, priva di indirizzi e-mail o testi); 0 e-mail su Mailpit.
    - *Criterio Pass/Fail:* `PASS` se la pratica avanza, l'in-app è salvata e l'errore SMTP è registrato senza PII né rollback; `FAIL` (`S2` se la transizione subisce rollback o restituisce `500`, `S1` se `errore_notifica` contiene indirizzi/PII).
  ],
)
