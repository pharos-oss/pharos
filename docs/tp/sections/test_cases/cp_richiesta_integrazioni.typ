#import "../../../templates/common.typ": table-style, palette-primary

== Area: Richiesta integrazioni
Questa sezione formalizza i parametri, le categorie, i vincoli e i Test Frame (`TF_RIC_01`--`TF_RIC_11`) per la richiesta di integrazioni da parte del CDF (`FT_06` lato CDF, flusso `[F3]`), da cui derivano i casi di test `TC-SYS-200`--`TC-SYS-208`.

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD` (`RF_GCDF_05`, `RF_GU_07`, `RF_GU_08`, `RNF_A_02`, `RNF_L_02`, `UC_01`, `SC_U_03`), `SDD_Pharos` V1.0, `STD_01`, `DPD_Pharos` V1.0, `ADR-002` (`FT_06`).

- *Firma SDD e componenti MVP:*

  - Sottosistema `Gestione CDF` (`MO_GCDF`): `GestorePratiche.richiediIntegrazioni(idPratica: String, richiestaCifrata: Byte[]): void` (delega a `Pratica.richiediIntegrazioni(richiesta: Byte[])`, controllata da `GestoreAccessiSicurezza.verificaAutorizzazione(sessione, RuoloSistema.CDF)`).
  
  - Edge Functions / RPC MVP: `pratica-richiedi-integrazioni`, `rpc_registra_voce_audit`, `notifica-invia-cieca`.
  
- *Pre-condizioni:* sessione valida su `:CDFWorkstation` con ruolo `RuoloSistema.CDF` (`SSO + MFA` verso `:UniversityIdP`) e chiave privata CDF sbloccata tramite `:HSM_KMS` (`cdf-recupera-keystore`); pratica nello stato `IN_LAVORAZIONE` (`[esito definito]` in `STD_01`, unico stato da cui è ammessa la transizione verso `IN_ATTESA_INTEGRAZIONI`); sottosistema `Audit Log Immodificabile` (`:AuditBackupStorage`) operativo per la scrittura sincrona e vincolante (`DPD`, `RNF_L_02`).

- *Post-condizioni:* transizione atomica della `Pratica` allo stato `IN_ATTESA_INTEGRAZIONI`; salvataggio di `richiestaCifrata` (cifrata E2EE con `DEK_Pratica`) e registrazione su `StoricoTransizione` e `VoceAudit` (`GestoreAuditLog.registraOperazione`) nella stessa transazione ACID; emissione disaccoppiata della notifica cieca all'utente tramite `GestoreNotifiche.inviaNotificaStato` (`ConcreteObserver 1`).

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #table(
    columns: (19%, 27%, 36%, 21%),
    ..table-style(palette-primary),
    inset: 8pt,
    align: horizon,
    table.header(
      [*Parametro*],
      [*Categoria*],
      [*Scelte*],
      [*Vincoli / Annotazioni*],
    ),
    [*`idPratica` (stato)*],
    [Stato corrente `StatoPratica` (`STD_01`, pattern _State_)],
    [
      - `IN_LAVORAZIONE`
      - `PRESA_IN_CARICO`
      - `INVIATA`
      - `IN_ATTESA_INTEGRAZIONI`
      - `CHIUSA`
      - `ARCHIVIATA`
    ],
    [
      - `[PROPERTY: stato_attivo]`
      - `[ERROR]`
      - `[ERROR]`
      - `[ERROR]`
      - `[ERROR]`
      - `[ERROR]`
    ],
    [*`richiestaCifrata`*],
    [Contenuto della richiesta di integrazione],
    [
      - Compilata (testo non vuoto cifrato E2EE)
      - Vuota o composta da soli spazi
      - In chiaro (non cifrata)
    ],
    [
      - --
      - `[ERROR]`
      - `[ERROR]`
    ],
    [*`sessione.ruolo`*],
    [Autorizzazione RBAC (`GestoreAccessiSicurezza`)],
    [
      - `RuoloSistema.CDF` autenticato (`SSO + MFA`)
      - Ruolo non `CDF` (`RuoloSistema.UTENTE` o token manomesso)
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`GestoreAuditLog`*],
    [Esito scrittura sincrona WORM (`ConcreteObserver 2`)],
    [
      - Registrazione `VoceAudit` confermata
      - Errore simulato scrittura su Audit Log
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`GestoreNotifiche`*],
    [Recapito disaccoppiato (`ConcreteObserver 1`)],
    [
      - Recapito riuscito tramite `IServizioNotifiche`
      - Errore temporaneo del `:NotificationService`
    ],
    [
      - `[IF: stato_attivo]`
      - `[IF: stato_attivo]`
    ],
  )
]

Il vincolo `[IF: stato_attivo]` limita la variazione dell'esito di `GestoreNotifiche` ai soli stati in cui la transizione verso `IN_ATTESA_INTEGRAZIONI` è ammessa dal pattern _State_ (`DPD`); negli stati vietati (`INVIATA`, `PRESA_IN_CARICO`, `IN_ATTESA_INTEGRAZIONI`, `CHIUSA`, `ARCHIVIATA`; la richiesta è ammessa solo da `IN_LAVORAZIONE`, `STD_01`) l'operazione è rifiutata prima di notificare gli observer.

#v(0.5em)

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #table(
    columns: (11%, 21%, 10%, 10%, 10%, 11%, 23%, 11%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Codice TF*],
      [*Stato pratica*],
      [*Richiesta*],
      [*Ruolo*],
      [*Audit Log*],
      [*Notifiche*],
      [*Oracolo atteso*],
      [*Test Case*],
    ),
    [*`TF_RIC_01`*], [`IN_LAVORAZIONE`], [Compilata], [`CDF`], [OK], [Recapitata], [Stato `IN_ATTESA_INTEGRAZIONI`, richiesta cifrata visibile all'utente, `VoceAudit` scritta, notifica cieca recapitata senza dettagli riservati.], [`TC-SYS-200`],
    [*`TF_RIC_02`*], [`IN_LAVORAZIONE`], [Compilata], [`CDF`], [OK], [Errore canale], [Stato `IN_ATTESA_INTEGRAZIONI`, richiesta e `VoceAudit` salvati, errore notifica loggato senza annullare l'operazione (isolamento _Observer_).], [`TC-SYS-201`],
    [*`TF_RIC_03`*], [`PRESA_IN_CARICO` `[ERROR]`], [Compilata], [`CDF`], [OK], [--], [Richiesta rifiutata, stato invariato (`PRESA_IN_CARICO`), nessuna notifica (`STD_01`: ammessa solo da `IN_LAVORAZIONE`).], [`TC-SYS-202`],
    [*`TF_RIC_04`*], [`INVIATA` `[ERROR]`], [Compilata], [`CDF`], [OK], [--], [Richiesta rifiutata, stato invariato (`INVIATA`), nessuna notifica.], [`TC-SYS-202`],
    [*`TF_RIC_05`*], [`IN_ATTESA_INTEGRAZIONI` `[ERROR]`], [Compilata], [`CDF`], [OK], [--], [Richiesta duplicata rifiutata, stato e richiesta precedente invariati.], [`TC-SYS-203`],
    [*`TF_RIC_06`*], [`CHIUSA` `[ERROR]`], [Compilata], [`CDF`], [OK], [--], [Richiesta rifiutata con informativa, blocco sola lettura applicativo e DB attivo (`RNF_A_02`).], [`TC-SYS-204`],
    [*`TF_RIC_07`*], [`ARCHIVIATA` `[ERROR]`], [Compilata], [`CDF`], [OK], [--], [Richiesta rifiutata con informativa, blocco sola lettura applicativo e DB attivo (`RNF_A_02`).], [`TC-SYS-204`],
    [*`TF_RIC_08`*], [`IN_LAVORAZIONE`], [Vuota `[ERROR]`], [`CDF`], [OK], [--], [Errore di validazione sul campo, stato invariato, nessuna notifica.], [`TC-SYS-205`],
    [*`TF_RIC_09`*], [`IN_LAVORAZIONE`], [Compilata], [`UTENTE` `[ERROR]`], [OK], [--], [Operazione negata (`403` / policy RLS), stato invariato, nessuna notifica.], [`TC-SYS-206`],
    [*`TF_RIC_10`*], [`IN_LAVORAZIONE`], [Compilata], [`CDF`], [Errore `[ERROR]`], [--], [Rollback transazionale ACID (`DPD`), stato invariato, nessuna notifica, errore mostrato al CDF (`RNF_L_02`).], [`TC-SYS-207`],
    [*`TF_RIC_11`*], [`IN_LAVORAZIONE`], [In chiaro `[ERROR]`], [`CDF`], [OK], [--], [Payload rifiutato da `GestoreAccessiSicurezza.- verificaTransitoCifrato`, stato invariato, nessuna richiesta salvata, nessuna notifica.], [`TC-SYS-208`],
  )
]