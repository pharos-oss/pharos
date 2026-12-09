#import "../../../templates/common.typ": table-style, palette-primary

== Area: Chiusura formale della pratica

Questa sezione formalizza i parametri, le categorie, i vincoli e i Test Frame (`TF_CHI_01`--`TF_CHI_14`) per la chiusura formale della pratica da parte del CDF (`FT_08`, flusso `[F3]`), da cui derivano i casi di test `TC-SYS-300`--`TC-SYS-310`.

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD_Pharos` v1.1 (`RF_GCDF_06`, `RF_GU_07`, `RNF_A_02`, `RNF_L_02`, `RNF_S_01`, `UC_CDF_02`, `SC_CDF_03`), `SDD_Pharos` v1.0, `STD_01`, `DPD_Pharos` v1.0 (_State_, _Observer_), `TP_Pharos`, `ADR-002` (`FT_08`).

- *Firma SDD e componenti MVP:*

  - Sottosistema `Gestione CDF` (`MO_GCDF`): `GestorePratiche.chiudiPratica(idPratica: String, esito: String, notaCifrata: Byte[]): void` (delega a `Pratica.chiudi(...)` e persiste `EsitoPratica` con `notaConclusivaCifrata: Byte[]`; `esito` ∈ {`RISOLTA_INFORMALE`, `AVVIATA_FORMALE`, `NON_PROCEDIBILE`}).

  - Edge Functions / RPC MVP: `pratica-chiudi`, `rpc_registra_voce_audit`, `notifica-invia-cieca`.

- *Pre-condizioni:* sessione valida su `:CDFWorkstation` con ruolo `RuoloSistema.CDF` (nell'MVP: e-mail istituzionale, password e MFA TOTP con sblocco del keystore `RSA-OAEP` tramite `cdf-recupera-keystore`, in sostituzione di `SSO + MFA` e `:HSM_KMS` previsti a regime in `SDD_Pharos` v1.0); pratica nello stato `IN_LAVORAZIONE` con guardia `[esito definito]` soddisfatta (`InLavorazione --> Chiusa : chiudiPratica [esito definito] / registraEsito()` in `STD_01`, unico stato da cui è ammessa la chiusura; lo stato `BOZZA` è escluso lato client); sottosistema `Audit Log Immodificabile` operativo per la registrazione sincrona e vincolante (`DPD_Pharos` v1.0, `RNF_L_02`).

- *Post-condizioni:* transizione atomica della `Pratica` allo stato operativo terminale `CHIUSA` (distinto dal parallelo stato terminale `ARCHIVIATA` prodotto da rinuncia utente `FT_05` o decadenza termini in `STD_01`, entrambi con `entry / rendiSolaLettura()` e sola eliminazione finale a `termineRetention`, fuori perimetro MVP); persistenza obbligatoria di `EsitoPratica` (`esito` e `notaConclusivaCifrata`); attivazione del vincolo di sola lettura applicativo (pattern _State_, `DPD_Pharos` v1.0) e di database (trigger PostgreSQL `RNF_A_02` che blocca `UPDATE`/`DELETE`); registrazione sincrona su `StoricoTransizione` e `VoceAudit` (`GestoreAuditLog.registraOperazione`) con _hash-chaining_ (`hashPrecedente` → `hashCorrente`); invio disaccoppiato di notifica cieca conclusiva tramite `GestoreNotifiche.inviaNotificaStato` (`entry / notificaUtente()` in `STD_01`, `RF_GU_07`).

#pagebreak()

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #table(
    columns: (19%, 28%, 33%, 20%),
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
      - `IN_ATTESA_INTEGRAZIONI`
      - `INVIATA`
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
    [*`esito`*],
    [Valore di `EsitoPratica` (`SDD_Pharos` v1.0 Sez. 7, `FT_08`, guardia `[esito definito]`)],
    [
      - `RISOLTA_INFORMALE` («Risolta con procedura informale»)
      - `AVVIATA_FORMALE` («Avviata procedura formale»)
      - `NON_PROCEDIBILE` («Non procedibile»)
      - Non selezionato (`null`)
    ],
    [
      - --
      - --
      - --
      - `[ERROR]`
    ],
    [*`notaCifrata`*],
    [Testo della nota conclusiva cifrata (`EsitoPratica.
    notaConclusivaCifrata`)],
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
      - `RuoloSistema.CDF` autenticato (MFA TOTP)
      - Ruolo non `CDF` (`RuoloSistema.UTENTE`)
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`GestoreNotifiche`* \ _(ambiente)_],
    [Recapito disaccoppiato (`ConcreteObserver 1`)],
    [
      - Recapito riuscito tramite `IServizioNotifiche`
      - Errore simulato `:NotificationService`
    ],
    [
      - --
      - `[ERROR]` (guasto isolato)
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
  )
]

Il prodotto cartesiano delle scelte valide genera esattamente 3 frame nominali corrispondenti ai tre valori di `EsitoPratica` (`TF_CHI_01`--`TF_CHI_03`). In base alla regola di _Single-Error partitioning_, ciascuna delle 11 scelte marcate `[ERROR]` produce un singolo frame dedicato mantenendo validi i restanti parametri (`TF_CHI_04`--`TF_CHI_14`), evitando ogni moltiplicazione ridondante degli esiti sugli stati vietati.

#v(0.5em)

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8pt)
  #set table.cell(breakable: false)
  #table(
    columns: (9%, 19%, 16%, 10%, 7%, 10%, 22%, 10%),
    ..table-style(palette-primary),
    inset: 5pt,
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
    [*`TF_CHI_01`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Stato `CHIUSA`, esito e nota cifrata salvati, sola lettura DB (`UPDATE`/`DELETE` rifiutati), `VoceAudit` e `StoricoTransizione` registrati nella stessa transazione ACID, notifica cieca conclusiva recapitata.], [`TC-SYS-300`],
    [*`TF_CHI_02`*], [`IN_LAVORAZIONE`], [`AVVIATA_FORMALE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_01` con esito `AVVIATA_FORMALE`.], [`TC-SYS-300`],
    [*`TF_CHI_03`*], [`IN_LAVORAZIONE`], [`NON_PROCEDIBILE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_01` con esito `NON_PROCEDIBILE`.], [`TC-SYS-300`],
    [*`TF_CHI_04`*], [`PRESA_IN_CARICO` \ `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata, stato invariato (`PRESA_IN_CARICO`), nessuna notifica: ammessa solo da `IN_LAVORAZIONE` (`STD_01`).], [`TC-SYS-301`],
    [*`TF_CHI_05`*], [`IN_ATTESA_INTEGRAZIONI` \ `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata, stato invariato (`IN_ATTESA_INTEGRAZIONI`), nessuna notifica, in attesa di `inviaIntegrazioni` (`STD_01`).], [`TC-SYS-302`],
    [*`TF_CHI_06`*], [`INVIATA` \ `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata, stato invariato (`INVIATA`), nessuna notifica.], [`TC-SYS-303`],
    [*`TF_CHI_07`*], [`CHIUSA` \ `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata con informativa, stato terminale _State_ + trigger DB attivi (`RNF_A_02`), esito invariato.], [`TC-SYS-304`],
    [*`TF_CHI_08`*], [`ARCHIVIATA` \ `[ERROR]`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata con informativa, stato terminale _State_ + trigger DB attivi (`RNF_A_02`), record invariato.], [`TC-SYS-304`],
    [*`TF_CHI_09`*], [`IN_LAVORAZIONE`], [Non selez. \ `[ERROR]`], [Compilata], [`CDF`], [OK], [Guardia `[esito definito]` non soddisfatta: errore di validazione sull'esito, pratica ancora `IN_LAVORAZIONE`, nessuna notifica.], [`TC-SYS-305`],
    [*`TF_CHI_10`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Vuota \ `[ERROR]`], [`CDF`], [OK], [Chiusura rifiutata, errore sulla nota conclusiva obbligatoria (`FT_08`), pratica aperta, nessuna notifica.], [`TC-SYS-306`],
    [*`TF_CHI_11`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Compilata], [`UTENTE` \ `[ERROR]`], [OK], [Operazione negata (`403` / RLS), stato invariato, nessuna notifica.], [`TC-SYS-307`],
    [*`TF_CHI_12`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [In chiaro \ `[ERROR]`], [`CDF`], [OK], [Nota rifiutata da `verificaTransitoCifrato`, pratica aperta, nessun `EsitoPratica` salvato, nessuna notifica.], [`TC-SYS-308`],
    [*`TF_CHI_13`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [Err. audit \ `[ERROR]`], [Rollback transazionale ACID (`DPD_Pharos` v1.0), pratica ancora `IN_LAVORAZIONE`, nessuna notifica, errore mostrato al CDF (`RNF_L_02`).], [`TC-SYS-309`],
    [*`TF_CHI_14`*], [`IN_LAVORAZIONE`], [`RISOLTA_INFORMALE`], [Compilata], [`CDF`], [Err. notifica \ `[ERROR]`], [Pratica comunque `CHIUSA` e `VoceAudit` scritta; errore di notifica loggato senza rollback (`DPD_Pharos` v1.0).], [`TC-SYS-310`],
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
    [Stato pratica (ambiente)], [`IN_ATTESA_INTEGRAZIONI` `[ERROR]`], [pratica portata in `IN_ATTESA_INTEGRAZIONI` con una richiesta di integrazioni già registrata],
    [Stato pratica (ambiente)], [`INVIATA` `[ERROR]`], [pratica `PH-2026-DEMO01` come da seed (stato `INVIATA`)],
    [Stato pratica (ambiente)], [`CHIUSA` `[ERROR]`], [pratica chiusa dal CDF (stato terminale)],
    [Stato pratica (ambiente)], [`ARCHIVIATA` `[ERROR]`], [pratica in stato `ARCHIVIATA` predisposta da fixture SQL (stato terminale)],
    [Esito], [`RISOLTA_INFORMALE`], [esito «Risolta con procedura informale»],
    [Esito], [`AVVIATA_FORMALE`], [esito «Avviata procedura formale»],
    [Esito], [`NON_PROCEDIBILE`], [esito «Non procedibile»],
    [Esito], [Non selez. `[ERROR]`], [nessun esito selezionato (`null`)],
    [Nota conclusiva], [Compilata], [testo «Segnalazione risolta con colloquio tra le parti.»],
    [Nota conclusiva], [Vuota `[ERROR]`], [campo vuoto (variante: soli spazi)],
    [Nota conclusiva], [In chiaro `[ERROR]`], [payload della chiamata sostituito con testo in chiaro (non cifrato)],
    [Ruolo], [`CDF`], [`elena.bianchi@unisa.it` (CDF, MFA TOTP completata)],
    [Ruolo], [`UTENTE` `[ERROR]`], [chiamata con token di `giulia.rossi@studenti.unisa.it` (UTENTE) verso l'operazione riservata al CDF],
    [Servizi (ambiente)], [OK], [servizi di notifica e audit attivi],
    [Servizi (ambiente)], [Err. audit `[ERROR]`], [`rpc_registra_voce_audit` forzata in errore (fixture di test)],
    [Servizi (ambiente)], [Err. notifica `[ERROR]`], [`notifica-invia-cieca` simulata in errore (risposta `500` intercettata)],
  )
]
