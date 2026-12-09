#import "../../../templates/common.typ": table-style, palette-primary

== Area: Ricezione notifiche di stato

Questa sezione formalizza i parametri, le categorie, i vincoli e i Test Frame (`TF_NOT_01`--`TF_NOT_09`) per il recapito delle notifiche cieche/neutre all'utente a seguito di un aggiornamento di stato della pratica (`FT_06`--`FT_08`, flusso `[F3]`), da cui derivano i casi di test `TC-SYS-400`--`TC-SYS-402`.

#v(0.5em)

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
    Legge i soli dati di contatto tramite `AccountIstituzionale.ottieniContatto()` e invoca:
    ```ts
    IServizioNotifiche.inviaPushInApp(
      idUtente: String,
      testo: String
    ): Boolean

    // Su opt-in esplicito dell'utente:
    IServizioNotifiche.inviaEmail(
      destinatario: String,
      oggetto: String,
      testo: String
    ): Boolean
    ```

  - Edge Function / Canali MVP: `notifica-invia-cieca`, Supabase Realtime (in-app predefinito) e server SMTP locale Mailpit/Inbucket (e-mail su _opt-in_ esplicito dell'utente).

- *Regola di emissione (`RF_GU_07`, `STD_01`):* la presente specifica copre esattamente le quattro transizioni di `STD_01` che invocano `notificaUtente()`: ingresso in `PRESA_IN_CARICO` (`entry`), transizione `PresaInCarico --> InLavorazione` (`avviaLavorazione`, escluso il rientro da `inviaIntegrazioni`), ingresso in `IN_ATTESA_INTEGRAZIONI` (`entry`) e ingresso in `CHIUSA` (`entry`). Restano invece verificati nei rispettivi flussi lo stato `INVIATA` (che in `STD_01` invoca `notificaCDF()`, coperto in `FT_04`) e lo stato terminale `ARCHIVIATA` (privo di `notificaUtente()` in `STD_01`, con eventuale notifica cieca al `CDF` coperta in `FT_05`). Il contenuto di ogni notifica è sempre cieco/neutro.

- *Pre-condizioni:* transizione di stato della `Pratica` già validata ed eseguita da `GestorePratiche` (`MO_GCDF`); evento pubblicato verso gli observer composto esclusivamente da metadati operativi (`DPD_Pharos` v1.0), senza esposizione di contenuti cifrati né di riferimenti parlanti a Pharos.

- *Post-condizioni:* creazione persistente dell'entità `Notifica` (notifica cieca in-app via Supabase Realtime); invio e-mail neutra tramite `:NotificationService` / Mailpit se e solo se l'utente ha attivato esplicitamente l'_opt-in_ e-mail (`ADR-002`); isolamento di eventuali errori del servizio di notifica rispetto alla transizione di stato principale (`DPD_Pharos` v1.0).

#pagebreak()

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #table(
    columns: (20%, 26%, 36%, 20%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*Parametro / Ambiente*],
      [*Categoria*],
      [*Scelte*],
      [*Vincoli / Annotazioni*],
    ),
    [*`nuovoStato` (`StatoPratica`)*],
    [Nuovo stato notificato all'utente (`notificaUtente()` in `STD_01`)],
    [
      - `PRESA_IN_CARICO`
      - `IN_LAVORAZIONE` (da `avviaLavorazione`)
      - `IN_ATTESA_INTEGRAZIONI`
      - `CHIUSA`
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
      - Attivata (`opt-in == true`)
      - Non attivata (`opt-in == false`, comportamento predefinito)
    ],
    [
      - --
      - --
    ],
    [*`IServizioNotifiche`* \ _(ambiente)_],
    [Disponibilità del `:NotificationService` esterno],
    [
      - Servizio operativo
      - Errore temporaneo del servizio
    ],
    [
      - --
      - `[ERROR]` (guasto isolato)
    ],
  )
]

Il prodotto cartesiano tra i quattro stati che invocano `notificaUtente()` in `STD_01` e le due impostazioni del canale e-mail genera esattamente 8 combinazioni nominali (`TF_NOT_01`--`TF_NOT_08`), tutte coerenti con il modello di recapito duale definito in `ADR-002` e `TP_Pharos` v0.4, integrate dal frame di guasto isolato `TF_NOT_09` (`DPD_Pharos` v1.0).

#pagebreak()

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #set table.cell(breakable: false)
  #table(
    columns: (10%, 21%, 14%, 13%, 31%, 11%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Codice TF*],
      [*Nuovo stato*],
      [*Preferenza e-mail*],
      [*Servizio notifiche*],
      [*Oracolo atteso*],
      [*Test Case*],
    ),
    [*`TF_NOT_01`*], [`PRESA_IN_CARICO`], [Attivata (`opt-in`)], [Operativo], [Notifica in-app + e-mail neutra su Mailpit con soli metadati operativi, senza riferimenti a Pharos né dettagli riservati.], [`TC-SYS-400`],
    [*`TF_NOT_02`*], [`PRESA_IN_CARICO`], [Non attivata], [Operativo], [Solo notifica in-app (`Notifica` creata); nessuna e-mail inviata su Mailpit.], [`TC-SYS-401`],
    [*`TF_NOT_03`*], [`IN_LAVORAZIONE` \ (da `avviaLavorazione`)], [Attivata (`opt-in`)], [Operativo], [Notifica in-app + e-mail neutra su Mailpit con soli metadati operativi.], [`TC-SYS-400`],
    [*`TF_NOT_04`*], [`IN_LAVORAZIONE` \ (da `avviaLavorazione`)], [Non attivata], [Operativo], [Solo notifica in-app; nessuna e-mail inviata su Mailpit.], [`TC-SYS-401`],
    [*`TF_NOT_05`*], [`IN_ATTESA_INTEGRAZIONI`], [Attivata (`opt-in`)], [Operativo], [Notifica in-app + e-mail neutra; richiesta di integrazione cifrata visibile solo aprendo la segnalazione.], [`TC-SYS-400`],
    [*`TF_NOT_06`*], [`IN_ATTESA_INTEGRAZIONI`], [Non attivata], [Operativo], [Solo notifica in-app + richiesta visibile aprendo la segnalazione; nessuna e-mail su Mailpit.], [`TC-SYS-401`],
    [*`TF_NOT_07`*], [`CHIUSA`], [Attivata (`opt-in`)], [Operativo], [Notifica in-app + e-mail conclusiva neutra con soli metadati operativi.], [`TC-SYS-400`],
    [*`TF_NOT_08`*], [`CHIUSA`], [Non attivata], [Operativo], [Solo notifica in-app conclusiva; nessuna e-mail inviata su Mailpit.], [`TC-SYS-401`],
    [*`TF_NOT_09`*], [`IN_LAVORAZIONE` \ (da `avviaLavorazione`)], [Attivata (`opt-in`)], [Errore temp. \ `[ERROR]`], [Stato pratica aggiornato regolarmente (`DPD_Pharos` v1.0 Sez. 2.3); errore sul canale esterno loggato senza rollback; nessuna e-mail recapitata su Mailpit (notifica in-app persistita se il guasto riguarda il solo canale SMTP).], [`TC-SYS-402`],
  )
]

#v(0.5em)

=== Istanziazione dei Test Frame

Ogni scelta astratta delle tuple della tabella precedente è sostituita nella scheda del caso di test dal dato concreto seguente; l'oracolo resta quello della tabella dei Test Frame. L'utenza `UTENTE` è `giulia.rossi@studenti.unisa.it`, l'utenza `CDF` è `elena.bianchi@unisa.it`, entrambe presenti nei dati di seed (`supabase/seed.sql`), che contengono anche la pratica `PH-2026-DEMO01` in stato `INVIATA`.

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #set table.cell(breakable: false)
  #table(
    columns: (24%, 26%, 50%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header([*Parametro / Ambiente*], [*Scelta astratta*], [*Dato concreto di test*]),
    [Nuovo stato], [`PRESA_IN_CARICO`], [il CDF prende in carico la pratica dell'utente],
    [Nuovo stato], [`IN_LAVORAZIONE`], [il CDF avvia la lavorazione (`avviaLavorazione`)],
    [Nuovo stato], [`IN_ATTESA_INTEGRAZIONI`], [il CDF registra una richiesta di integrazioni],
    [Nuovo stato], [`CHIUSA`], [il CDF chiude la pratica con esito e nota],
    [Preferenza e-mail (ambiente)], [Attivata (`opt-in`)], [`preferenze_notifiche.email_attiva = true` per giulia.rossi],
    [Preferenza e-mail (ambiente)], [Non attivata], [`preferenze_notifiche.email_attiva = false` (valore predefinito)],
    [Servizio notifiche (ambiente)], [Operativo], [Mailpit raggiungibile (`http://localhost:54324`)],
    [Servizio notifiche (ambiente)], [Errore temp. `[ERROR]`], [servizio di recapito simulato in errore temporaneo],
  )
]
