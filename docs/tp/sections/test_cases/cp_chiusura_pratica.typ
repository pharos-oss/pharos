#import "../../../templates/common.typ": table-style, palette-primary

== Area: Chiusura formale della pratica
Questa sezione formalizza i parametri, le categorie, i vincoli e i Test Frame (`TF_CHI_01`--`TF_CHI_17`) per la chiusura formale della pratica da parte del CDF (`FT_08`, flusso `[F3]`), da cui derivano i casi di test `TC-SYS-300`--`TC-SYS-309`.

#v(0.5em)

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD` (`RF_GCDF_06`, `RF_GU_07`, `RNF_A_02`, `RNF_L_02`, `RNF_S_01`, `UC_CDF_02`, `SC_CDF_03`), `SDD_Pharos` V1.0, `STD_01`, `DPD_Pharos` V1.0, `ADR-002` (`FT_08`).
- *Firma SDD e componenti MVP:*
  - Sottosistema `Gestione CDF` (`MO_GCDF`): `GestorePratiche.chiudiPratica(idPratica: String, esito: EsitoPratica, notaCifrata: Byte[]): void` (delega a `Pratica.chiudi(esito: EsitoPratica)` e istanzia `EsitoPratica` con `notaConclusivaCifrata: Byte[]`).
  - Edge Functions / RPC MVP: `pratica-chiudi`, `rpc_registra_voce_audit`, `notifica-invia-cieca`.
- *Pre-condizioni:* sessione valida su `:CDFWorkstation` con ruolo `RuoloSistema.CDF` (`SSO + MFA`) e chiave privata CDF sbloccata tramite `:HSM_KMS`; pratica in stato attivo successivo alla presa in carico (`PRESA_IN_CARICO`, `IN_LAVORAZIONE`, `IN_ATTESA_INTEGRAZIONI`); sottosistema `Audit Log Immodificabile` (`:AuditBackupStorage`) operativo per la registrazione sincrona e vincolante (`DPD`, `RNF_L_02`).
- *Post-condizioni:* transizione atomica della `Pratica` allo stato terminale `CHIUSA`; persistenza obbligatoria di `EsitoPratica` (`esito` e `notaConclusivaCifrata`); attivazione del vincolo di sola lettura applicativo (pattern _State_, `DPD`) e di database (`solaLetturaDB == true` + trigger PostgreSQL `RNF_A_02`); registrazione sincrona su `StoricoTransizione` e `VoceAudit` (`GestoreAuditLog.registraOperazione`) con hash-chaining (`hashPrecedente` -> `hashCorrente`); invio disaccoppiato di notifica cieca conclusiva tramite `GestoreNotifiche.inviaNotificaStato`.

#v(0.5em)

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
      - `PRESA_IN_CARICO`
      - `IN_LAVORAZIONE`
      - `IN_ATTESA_INTEGRAZIONI`
      - `INVIATA`
      - `CHIUSA`
      - `ARCHIVIATA`
    ],
    [
      - `[PROPERTY: chiudibile]`
      - `[PROPERTY: chiudibile]`
      - `[PROPERTY: chiudibile]`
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
    ],
    [
      - --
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

Il vincolo `[IF: chiudibile]` evita la generazione ridondante del prodotto cartesiano dei tre esiti validi sugli stati terminali o non presi in carico, ciascuno già verificato dal corrispondente frame d'errore (`TF_CHI_10`--`TF_CHI_12`).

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
      [*Canali*],
      [*Oracolo atteso*],
      [*Test Case*],
    ),
    [*`TF_CHI_01`*], [`PRESA_IN_CARICO`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Stato `CHIUSA`, esito e nota salvati, sola lettura DB (`UPDATE` rifiutato), notifica e `VoceAudit` registrati.], [`TC-SYS-300`],
    [*`TF_CHI_02`*], [`PRESA_IN_CARICO`], [`AVVIATA_FORMALE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_01` con esito `AVVIATA_FORMALE`.], [`TC-SYS-300`],
    [*`TF_CHI_03`*], [`PRESA_IN_CARICO`], [`NON_PROCEDIBILE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_01` con esito `NON_PROCEDIBILE`.], [`TC-SYS-300`],
    [*`TF_CHI_04`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_01` da stato `IN_LAVORAZIONE`.], [`TC-SYS-301`],
    [*`TF_CHI_05`*], [`IN_LAVORAZIONE`], [`AVVIATA_FORMALE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_02` da stato `IN_LAVORAZIONE`.], [`TC-SYS-301`],
    [*`TF_CHI_06`*], [`IN_LAVORAZIONE`], [`NON_PROCEDIBILE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_03` da stato `IN_LAVORAZIONE`.], [`TC-SYS-301`],
    [*`TF_CHI_07`*], [`IN_ATTESA_INTEGRAZIONI`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_01` da `IN_ATTESA_INTEGRAZIONI` (da confermare con `STD_01`).], [`TC-SYS-302`],
    [*`TF_CHI_08`*], [`IN_ATTESA_INTEGRAZIONI`], [`AVVIATA_FORMALE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_02` da `IN_ATTESA_INTEGRAZIONI` (da confermare con `STD_01`).], [`TC-SYS-302`],
    [*`TF_CHI_09`*], [`IN_ATTESA_INTEGRAZIONI`], [`NON_PROCEDIBILE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_03` da `IN_ATTESA_INTEGRAZIONI` (da confermare con `STD_01`).], [`TC-SYS-302`],
    [*`TF_CHI_10`*], [`INVIATA` `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata, stato invariato (`INVIATA`), nessuna notifica.], [`TC-SYS-303`],
    [*`TF_CHI_11`*], [`CHIUSA` `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata con informativa, stato terminale _State_ + trigger DB attivi, esito invariato.], [`TC-SYS-304`],
    [*`TF_CHI_12`*], [`ARCHIVIATA` `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata con informativa, stato terminale _State_ + trigger DB attivi, record invariato.], [`TC-SYS-304`],
    [*`TF_CHI_13`*], [`IN_LAVORAZIONE`], [Non selez. `[ERROR]`], [Compilata], [`CDF`], [OK], [Errore di validazione sull'esito, pratica aperta.], [`TC-SYS-305`],
    [*`TF_CHI_14`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Vuota `[ERROR]`], [`CDF`], [OK], [Chiusura rifiutata, errore sulla nota conclusiva obbligatoria (`FT_08`), pratica aperta.], [`TC-SYS-306`],
    [*`TF_CHI_15`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Compilata], [`UTENTE` `[ERROR]`], [OK], [Operazione negata (`403` / RLS), stato invariato, nessuna notifica.], [`TC-SYS-307`],
    [*`TF_CHI_16`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [Err. notifica `[ERROR]`], [Pratica comunque `CHIUSA` e `VoceAudit` scritta; errore di notifica loggato senza rollback (`DPD` Sez. 2.3).], [`TC-SYS-308`],
    [*`TF_CHI_17`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [Err. audit `[ERROR]`], [Rollback transazionale ACID (`DPD` Sez. 2.3), pratica aperta, errore mostrato al CDF (`RNF_L_02`).], [`TC-SYS-309`],
  )
]