#import "../../../templates/common.typ": table-style, palette-primary

== Area: Ricezione notifiche di stato
Questa sezione formalizza i parametri, le categorie, i vincoli e i Test Frame (`TF_NOT_01`--`TF_NOT_09`) per il recapito delle notifiche cieche/neutre all'utente a seguito di un aggiornamento di stato della pratica (`FT_06` / flusso `[F3]`), da cui derivano i casi di test `TC-SYS-400`--`TC-SYS-402`.

#v(0.5em)

=== Riferimenti architetturali e firma del metodo 

- *Tracciabilità documentale:* `RAD` (`RF_GU_07`, `RF_GCDF_03`--`RF_GCDF_06`, `RNF_A_01`, `SC_U_01`, `SC_U_03`, `UC_01`), `SDD_Pharos` V1.0 (`:NotificationService`), `DPD_Pharos` V1.0 (_Observer_), `ADR-002` (`FT_06`, notifiche cieche/neutre e semantica _opt-in_ e-mail).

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
  
- *Regola di emissione (`RF_GU_07`, `STD_01`):* `notificaUtente()` è eseguita a ogni cambio di stato della pratica (`PRESA_IN_CARICO`, `IN_LAVORAZIONE`, `IN_ATTESA_INTEGRAZIONI`, `CHIUSA`); il contenuto è sempre cieco/neutro.

- *Pre-condizioni:* transizione di stato della `Pratica` già validata ed eseguita da `GestorePratiche` (`MO_GCDF`); evento pubblicato verso gli observer composto esclusivamente da metadati operativi (`DPD`), senza esposizione di contenuti cifrati né di riferimenti parlanti a Pharos.

- *Post-condizioni:* creazione persistente dell'entità `Notifica` (notifica cieca in-app via Supabase Realtime); invio e-mail neutra tramite `:NotificationService` / Mailpit se e solo se l'utente ha attivato esplicitamente l'_opt-in_ e-mail (`ADR-002`); isolamento di eventuali errori del servizio di notifica rispetto alla transizione di stato principale (`DPD`).

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #table(
    columns: (20%, 25%, 36%, 21%),
    ..table-style(palette-primary),
    inset: 8pt,
    align: horizon,
    table.header(
      [*Parametro*],
      [*Categoria*],
      [*Scelte*],
      [*Vincoli / Annotazioni*],
    ),
    [*`nuovoStato` (`StatoPratica`)*],
    [Nuovo stato della pratica notificato all'utente],
    [
      - `PRESA_IN_CARICO`
      - `IN_LAVORAZIONE`
      - `IN_ATTESA_INTEGRAZIONI`
      - `CHIUSA`
    ],
    [
      - --
      - --
      - `[PROPERTY: con_richiesta]`
      - --
    ],
    [*`preferenzaEmail`*],
    [Impostazione canale e-mail dell'utente (`ADR-002`)],
    [
      - Attivata (`opt-in == true`)
      - Non attivata (`opt-in == false`, comportamento predefinito)
    ],
    [
      - --
      - --
    ],
    [*`IServizioNotifiche`*],
    [Disponibilità del `:NotificationService` esterno],
    [
      - Servizio operativo
      - Errore temporaneo del servizio
    ],
    [
      - --
      - `[ERROR]`
    ],
  )
]

Il prodotto cartesiano tra i quattro stati notificabili e le due impostazioni del canale e-mail genera 8 combinazioni nominali (`TF_NOT_01`--`TF_NOT_08`), tutte coerenti con il modello di recapito duale definito in `ADR-002` e `TP_Pharos`, integrate dal frame di guasto isolato `TF_NOT_09` (`DPD`).

#v(0.5em)

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #set table.cell(breakable: false)
  #table(
    columns: (11%, 22%, 14%, 14%, 33%, 11%),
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
    [*`TF_NOT_03`*], [`IN_LAVORAZIONE`], [Attivata (`opt-in`)], [Operativo], [Notifica in-app + e-mail neutra su Mailpit con soli metadati operativi.], [`TC-SYS-400`],
    [*`TF_NOT_04`*], [`IN_LAVORAZIONE`], [Non attivata], [Operativo], [Solo notifica in-app; nessuna e-mail inviata su Mailpit.], [`TC-SYS-401`],
    [*`TF_NOT_05`*], [`IN_ATTESA_INTEGRAZIONI`], [Attivata (`opt-in`)], [Operativo], [Notifica in-app + e-mail neutra; richiesta di integrazione visibile solo aprendo la segnalazione.], [`TC-SYS-400`],
    [*`TF_NOT_06`*], [`IN_ATTESA_INTEGRAZIONI`], [Non attivata], [Operativo], [Solo notifica in-app + richiesta visibile aprendo la segnalazione; nessuna e-mail.], [`TC-SYS-401`],
    [*`TF_NOT_07`*], [`CHIUSA`], [Attivata (`opt-in`)], [Operativo], [Notifica in-app + e-mail conclusiva neutra con soli metadati operativi.], [`TC-SYS-400`],
    [*`TF_NOT_08`*], [`CHIUSA`], [Non attivata], [Operativo], [Solo notifica in-app conclusiva; nessuna e-mail inviata su Mailpit.], [`TC-SYS-401`],
    [*`TF_NOT_09`*], [`IN_LAVORAZIONE`], [Attivata (`opt-in`)], [Errore temp. `[ERROR]`], [Stato pratica aggiornato regolarmente (`DPD` Sez. 2.3); errore di notifica loggato; nessuna e-mail recapitata.], [`TC-SYS-402`],
  )
]