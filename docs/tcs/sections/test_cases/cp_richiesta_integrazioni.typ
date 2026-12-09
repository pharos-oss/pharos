#import "../../../templates/common.typ": table-style, palette-primary

== Area: Richiesta integrazioni

Questa sezione formalizza i parametri, le categorie, i vincoli e i Test Frame (`TF_RIC_01`--`TF_RIC_11`) per la richiesta di integrazioni da parte del CDF (`FT_06` lato CDF, flusso `[F3]`), da cui derivano i casi di test `TC-SYS-200`--`TC-SYS-208`.

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD_Pharos` v1.3 (`RF_GCDF_05`, `RF_GU_07`, `RF_GU_08`, `RNF_A_02`, `RNF_L_02`, `UC_01`, `SC_U_03`), `SDD_Pharos` v1.5, `STD_01`, `DPD_Pharos` v1.0 (_State_, _Observer_), `TP_Pharos` v0.4, `ADR-002` (`FT_06`).

- *Firma SDD e componenti MVP:*

  - Sottosistema `Gestione CDF` (`MO_GCDF`): `GestorePratiche.richiediIntegrazioni(idPratica: String, richiestaCifrata: Byte[]): void` (delega a `Pratica.richiediIntegrazioni(richiesta: Byte[])`, controllata da `GestoreAccessiSicurezza.verificaAutorizzazione(sessione, RuoloSistema.CDF)`).

  - Edge Functions / RPC MVP: `pratica-richiedi-integrazioni`, `rpc_registra_voce_audit`, `notifica-invia-cieca`.

- *Pre-condizioni:* sessione valida su `:CDFWorkstation` con ruolo `RuoloSistema.CDF` (nell'MVP: e-mail istituzionale, password e MFA TOTP con sblocco del keystore `RSA-OAEP` tramite `cdf-recupera-keystore`, in sostituzione di `SSO + MFA` e `:HSM_KMS` previsti a regime in `SDD_Pharos` v1.5); pratica nello stato `IN_LAVORAZIONE` (unico stato da cui `STD_01` ammette la transizione `InLavorazione --> InAttesaDiIntegrazioni : richiediIntegrazioni [testo della richiesta presente]`; lo stato `BOZZA` non compare tra gli stati errati poiché è confinato lato client e inaccessibile al `CDF`); sottosistema `Audit Log Immodificabile` operativo per la scrittura sincrona e vincolante (`DPD_Pharos` v1.0, `RNF_L_02`).

- *Post-condizioni:* transizione atomica della `Pratica` allo stato `IN_ATTESA_INTEGRAZIONI` (`InAttesaDiIntegrazioni` in `STD_01`); salvataggio di `richiestaCifrata` (cifrata E2EE con `DEK_Pratica`) e registrazione su `StoricoTransizione` e `VoceAudit` (`GestoreAuditLog.registraOperazione`) nella stessa transazione ACID; emissione disaccoppiata della notifica cieca all'utente tramite `GestoreNotifiche.inviaNotificaStato` (`entry / notificaUtente()` in `STD_01`, `ConcreteObserver 1`).

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #table(
    columns: (19%, 26%, 35%, 20%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*Parametro / Ambiente*],
      [*Categoria*],
      [*Scelte*],
      [*Vincoli / Annotazioni*],
    ),
    [*`idPratica` (stato)* \ _(ambiente)_],
    [Stato corrente `StatoPratica` (`STD_01`, pattern _State_)],
    [
      - `IN_LAVORAZIONE`
      - `PRESA_IN_CARICO`
      - `INVIATA`
      - `IN_ATTESA_INTEGRAZIONI`
      - `CHIUSA` (terminale sola lettura)
      - `ARCHIVIATA` (terminale sola lettura)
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
      - Compilata (testo non vuoto cifrato E2EE)
      - Vuota o composta da soli spazi
      - In chiaro (non cifrata)
    ],
    [
      - --
      - `[ERROR]`
      - `[ERROR]`
    ],
    [*`sessione.ruolo`* \ _(ambiente)_],
    [Autorizzazione RBAC (`GestoreAccessiSicurezza`)],
    [
      - `RuoloSistema.CDF` autenticato (MFA TOTP)
      - Ruolo non `CDF` (`RuoloSistema.UTENTE` o token manomesso)
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`GestoreAuditLog`* \ _(ambiente)_],
    [Esito scrittura sincrona _append-only_ (`ConcreteObserver 2`)],
    [
      - Registrazione `VoceAudit` confermata
      - Errore simulato scrittura su Audit Log
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`GestoreNotifiche`* \ _(ambiente)_],
    [Recapito disaccoppiato (`ConcreteObserver 1`)],
    [
      - Recapito riuscito tramite `IServizioNotifiche`
      - Errore temporaneo del `:NotificationService`
    ],
    [
      - --
      - `[ERROR]` (guasto isolato)
    ],
  )
]

Il partizionamento genera 1 frame nominale (`TF_RIC_01`) e 10 frame `[ERROR]` esercitati singolarmente (_Single-Error partitioning_, `TF_RIC_02`--`TF_RIC_11`). In `TF_RIC_02` il guasto del servizio di notifica è verificato come `[ERROR]` isolato: in coerenza con il pattern _Observer_ (`DPD_Pharos` v1.0), l'errore viene registrato senza annullare la transizione già consolidata. Gli stati `CHIUSA` e `ARCHIVIATA` rappresentano i due stati operativi terminali di sola lettura di `STD_01` (`entry / rendiSolaLettura()`; la sola eliminazione a `termineRetention` è fuori perimetro MVP).

#v(0.5em)

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #set table.cell(breakable: false)
  #table(
    columns: (10%, 21%, 10%, 9%, 12%, 27%, 11%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Codice TF*],
      [*Stato pratica*],
      [*Richiesta*],
      [*Ruolo*],
      [*Servizi*],
      [*Oracolo atteso*],
      [*Test Case*],
    ),
    [*`TF_RIC_01`*], [`IN_LAVORAZIONE`], [Compilata], [`CDF`], [OK], [Stato `IN_ATTESA_INTEGRAZIONI`, richiesta cifrata visibile all'utente, `VoceAudit` e `StoricoTransizione` scritti nella stessa transazione ACID, notifica cieca recapitata senza dettagli riservati.], [`TC-SYS-200`],
    [*`TF_RIC_02`*], [`IN_LAVORAZIONE`], [Compilata], [`CDF`], [Err. notifica \ `[ERROR]`], [Stato `IN_ATTESA_INTEGRAZIONI`, richiesta e `VoceAudit` salvati; errore del canale notifica loggato senza rollback della transizione (isolamento _Observer_).], [`TC-SYS-201`],
    [*`TF_RIC_03`*], [`PRESA_IN_CARICO` \ `[ERROR]`], [Compilata], [`CDF`], [OK], [Richiesta rifiutata, stato invariato (`PRESA_IN_CARICO`), nessuna scrittura su `VoceAudit` né notifica (`STD_01`: transizione ammessa solo da `IN_LAVORAZIONE`).], [`TC-SYS-202`],
    [*`TF_RIC_04`*], [`INVIATA` \ `[ERROR]`], [Compilata], [`CDF`], [OK], [Richiesta rifiutata, stato invariato (`INVIATA`), nessuna scrittura su `VoceAudit` né notifica.], [`TC-SYS-202`],
    [*`TF_RIC_05`*], [`IN_ATTESA_INTEGRAZIONI` \ `[ERROR]`], [Compilata], [`CDF`], [OK], [Richiesta duplicata rifiutata, stato e richiesta precedente invariati, nessuna nuova notifica.], [`TC-SYS-203`],
    [*`TF_RIC_06`*], [`CHIUSA` \ `[ERROR]`], [Compilata], [`CDF`], [OK], [Richiesta rifiutata con informativa, stato terminale _State_ + blocco sola lettura DB attivi (`RNF_A_02`).], [`TC-SYS-204`],
    [*`TF_RIC_07`*], [`ARCHIVIATA` \ `[ERROR]`], [Compilata], [`CDF`], [OK], [Richiesta rifiutata con informativa, stato terminale _State_ + blocco sola lettura DB attivi (`RNF_A_02`).], [`TC-SYS-204`],
    [*`TF_RIC_08`*], [`IN_LAVORAZIONE`], [Vuota \ `[ERROR]`], [`CDF`], [OK], [Errore di validazione sul campo, stato invariato (`IN_LAVORAZIONE`), nessuna notifica.], [`TC-SYS-205`],
    [*`TF_RIC_09`*], [`IN_LAVORAZIONE`], [Compilata], [`UTENTE` \ `[ERROR]`], [OK], [Operazione negata (`403` / policy RLS), stato invariato, nessuna notifica.], [`TC-SYS-206`],
    [*`TF_RIC_10`*], [`IN_LAVORAZIONE`], [Compilata], [`CDF`], [Err. audit \ `[ERROR]`], [Rollback transazionale ACID (`DPD_Pharos` v1.0), stato invariato (`IN_LAVORAZIONE`), nessuna notifica, errore mostrato al CDF (`RNF_L_02`).], [`TC-SYS-207`],
    [*`TF_RIC_11`*], [`IN_LAVORAZIONE`], [In chiaro \ `[ERROR]`], [`CDF`], [OK], [Payload rifiutato da `GestoreAccessiSicurezza.verificaTransitoCifrato`, stato invariato, nessuna richiesta salvata, nessuna notifica.], [`TC-SYS-208`],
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
    [Stato pratica (ambiente)], [`IN_LAVORAZIONE`], [pratica portata in `IN_LAVORAZIONE` dal CDF (presa in carico e avvio lavorazione)],
    [Stato pratica (ambiente)], [`PRESA_IN_CARICO` `[ERROR]`], [pratica `PH-2026-DEMO01` presa in carico dal CDF, senza avvio lavorazione],
    [Stato pratica (ambiente)], [`INVIATA` `[ERROR]`], [pratica `PH-2026-DEMO01` come da seed (stato `INVIATA`)],
    [Stato pratica (ambiente)], [`IN_ATTESA_INTEGRAZIONI` `[ERROR]`], [pratica portata in `IN_ATTESA_INTEGRAZIONI` con una richiesta di integrazioni già registrata],
    [Stato pratica (ambiente)], [`CHIUSA` `[ERROR]`], [pratica chiusa dal CDF (stato terminale)],
    [Stato pratica (ambiente)], [`ARCHIVIATA` `[ERROR]`], [pratica in stato `ARCHIVIATA` predisposta da fixture SQL (stato terminale)],
    [Richiesta], [Compilata], [testo «Si prega di indicare data e luogo dell'episodio.»],
    [Richiesta], [Vuota `[ERROR]`], [campo vuoto (variante: soli spazi)],
    [Richiesta], [In chiaro `[ERROR]`], [payload della chiamata sostituito con testo in chiaro (non cifrato)],
    [Ruolo], [`CDF`], [`elena.bianchi@unisa.it` (CDF, MFA TOTP completata)],
    [Ruolo], [`UTENTE` `[ERROR]`], [chiamata con token di `giulia.rossi@studenti.unisa.it` (UTENTE) verso l'operazione riservata al CDF],
    [Servizi (ambiente)], [OK], [servizi di notifica e audit attivi],
    [Servizi (ambiente)], [Err. notifica `[ERROR]`], [`notifica-invia-cieca` simulata in errore (risposta `500` intercettata)],
    [Servizi (ambiente)], [Err. audit `[ERROR]`], [`rpc_registra_voce_audit` forzata in errore (fixture di test)],
  )
]
