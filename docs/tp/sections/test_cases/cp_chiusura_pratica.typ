#import "../../../templates/common.typ": table-style, palette-primary

== Area: Chiusura formale della pratica

Questa sezione formalizza i parametri, le categorie, i vincoli e i Test Frame (`TF_CHI_01`--`TF_CHI_14`) per la chiusura formale della pratica da parte del CDF (`FT_08`, flusso `[F3]`), da cui derivano i casi di test `TC-SYS-300`--`TC-SYS-310`.

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD` (`RF_GCDF_06`, `RF_GU_07`, `RNF_A_02`, `RNF_L_02`, `RNF_S_01`, `UC_CDF_02`, `SC_CDF_03`), `SDD_Pharos` V1.0, `STD_01`, `DPD_Pharos` V1.0, `TP_Pharos`, `ADR-002` (`FT_08`).

- *Firma SDD e componenti MVP:*

  - Sottosistema `Gestione CDF` (`MO_GCDF`): `GestorePratiche.chiudiPratica(idPratica: String, esito: String, notaCifrata: Byte[]): void` (delega a `Pratica.chiudi(...)` e persiste `EsitoPratica` con `notaConclusivaCifrata: Byte[]`; `esito` ∈ `RISOLTA_INFORMALE`, `AVVIATA_FORMALE`, `NON_PROCEDIBILE`).
  
  - Edge Functions / RPC MVP: `pratica-chiudi`, `rpc_registra_voce_audit`, `notifica-invia-cieca`.
  
- *Pre-condizioni:* sessione valida su `:CDFWorkstation` con ruolo `RuoloSistema.CDF` (`SSO + MFA`) e chiave privata CDF sbloccata tramite `:HSM_KMS`; pratica nello stato `IN_LAVORAZIONE` (`[esito definito]` in `STD_01`, unico stato da cui è ammessa la chiusura); sottosistema `Audit Log Immodificabile` (`:AuditBackupStorage`) operativo per la registrazione sincrona e vincolante (`DPD`, `RNF_L_02`).

- *Post-condizioni:* transizione atomica della `Pratica` allo stato terminale `CHIUSA`; persistenza obbligatoria di `EsitoPratica` (`esito` e `notaConclusivaCifrata`); attivazione del vincolo di sola lettura applicativo (pattern _State_, `DPD`) e di database (`solaLetturaDB == true` + trigger PostgreSQL `RNF_A_02`); registrazione sincrona su `StoricoTransizione` e `VoceAudit` (`GestoreAuditLog.registraOperazione`) con hash-chaining (`hashPrecedente` -> `hashCorrente`); invio disaccoppiato di notifica cieca conclusiva tramite `GestoreNotifiche.inviaNotificaStato` (`RF_GU_07`, `STD_01`).

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #table(
    columns: (19%, 30%, 30%, 21%),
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
      - `IN_ATTESA_INTEGRAZIONI`
      - `INVIATA`
      - `CHIUSA`
      - `ARCHIVIATA`
    ],
    [
      - `[PROPERTY: chiudibile]`
      - `[ERROR]`
      - `[ERROR]`
      - `[ERROR]`
      - `[ERROR]`
      - `[ERROR]`
    ],
    [*`esito`*],
    [Valore di `EsitoPratica` (`SDD` Sez. 7, `FT_08`)],
    [
      - `RISOLTA_INFORMALE` («Risolta con procedura informale»)
      - `AVVIATA_FORMALE` («Avviata procedura formale»)
      - `NON_PROCEDIBILE` («Non procedibile»)
      - Non selezionato (`null`)
    ],
    [
      - `[IF: chiudibile]`
      - `[IF: chiudibile]`
      - `[IF: chiudibile]`
      - `[ERROR]`
    ],
    [*`notaCifrata`*],
    [Testo della nota conclusiva cifrata (`EsitoPratica
     .notaConclusivaCifrata`)],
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
      - Ruolo non `CDF` (`RuoloSistema.UTENTE`)
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`GestoreNotifiche`*],
    [Recapito disaccoppiato (`ConcreteObserver 1`)],
    [
      - Recapito riuscito tramite `IServizioNotifiche`
      - Errore simulato `:NotificationService`
    ],
    [
      - --
      - `[ERROR]` (guasto isolato)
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
  )
]

Il vincolo `[IF: chiudibile]` evita la generazione ridondante del prodotto cartesiano dei tre esiti validi sugli stati terminali o non presi in carico, ciascuno già verificato dal corrispondente frame d'errore (`TF_CHI_04`--`TF_CHI_08`).

#v(0.5em)

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #table(
    columns: (10%, 22%, 18%, 10%, 9%, 9%, 22%, 11%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Codice TF*],
      [*Stato pratica*],
      [*Esito*],
      [*Nota*],
      [*Ruolo*],
      [*Servizi*],
      [*Oracolo atteso*],
      [*Test Case*],
    ),
    [*`TF_CHI_01`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Stato `CHIUSA`, esito e nota cifrata salvati, sola lettura DB (`UPDATE` rifiutato), `VoceAudit` e `StoricoTransizione` registrati nella stessa transazione, notifica cieca conclusiva recapitata.], [`TC-SYS-300`],
    [*`TF_CHI_02`*], [`IN_LAVORAZIONE`], [`AVVIATA_FORMALE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_01` con esito `AVVIATA_FORMALE`.], [`TC-SYS-300`],
    [*`TF_CHI_03`*], [`IN_LAVORAZIONE`], [`NON_PROCEDIBILE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_01` con esito `NON_PROCEDIBILE`.], [`TC-SYS-300`],
    [*`TF_CHI_04`*], [`PRESA_IN_CARICO` `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata, stato invariato (`PRESA_IN_CARICO`), nessuna notifica: ammessa solo da `IN_LAVORAZIONE` (`STD_01`).], [`TC-SYS-301`],
    [*`TF_CHI_05`*], [`IN_ATTESA_INTEGRAZIONI` `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata, stato invariato (`IN_ATTESA_INTEGRAZIONI`), nessuna notifica, in attesa di `inviaIntegrazioni` (`STD_01`).], [`TC-SYS-302`],
    [*`TF_CHI_06`*], [`INVIATA` `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata, stato invariato (`INVIATA`), nessuna notifica.], [`TC-SYS-303`],
    [*`TF_CHI_07`*], [`CHIUSA` `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata con informativa, stato terminale _State_ + trigger DB attivi, esito invariato.], [`TC-SYS-304`],
    [*`TF_CHI_08`*], [`ARCHIVIATA` `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata con informativa, stato terminale _State_ + trigger DB attivi, record invariato.], [`TC-SYS-304`],
    [*`TF_CHI_09`*], [`IN_LAVORAZIONE`], [Non selez. `[ERROR]`], [Compilata], [`CDF`], [OK], [Errore di validazione sull'esito, pratica ancora `IN_LAVORAZIONE`, nessuna notifica.], [`TC-SYS-305`],
    [*`TF_CHI_10`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Vuota `[ERROR]`], [`CDF`], [OK], [Chiusura rifiutata, errore sulla nota conclusiva obbligatoria (`FT_08`), pratica aperta, nessuna notifica.], [`TC-SYS-306`],
    [*`TF_CHI_11`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Compilata], [`UTENTE` `[ERROR]`], [OK], [Operazione negata (`403` / RLS), stato invariato, nessuna notifica.], [`TC-SYS-307`],
    [*`TF_CHI_12`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [In chiaro `[ERROR]`], [`CDF`], [OK], [Nota rifiutata da `verificaTransitoCifrato`, pratica aperta, nessun `EsitoPratica` salvato, nessuna notifica.], [`TC-SYS-308`],
    [*`TF_CHI_13`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [Err. audit `[ERROR]`], [Rollback transazionale ACID (`DPD` Sez. 2.3), pratica ancora `IN_LAVORAZIONE`, nessuna notifica, errore mostrato al CDF (`RNF_L_02`).], [`TC-SYS-309`],
    [*`TF_CHI_14`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [Err. notifica `[ERROR]`], [Pratica comunque `CHIUSA` e `VoceAudit` scritta; errore di notifica loggato senza rollback (`DPD` Sez. 2.3).], [`TC-SYS-310`],
  )
]