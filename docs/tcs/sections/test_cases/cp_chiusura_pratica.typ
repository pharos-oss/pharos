#import "../../../templates/common.typ": table-style, palette-primary

== Area: Chiusura formale della pratica

Questa sezione formalizza i parametri, le categorie, i vincoli e i Test Frame (`TF_CHI_01`--`TF_CHI_16`) per la chiusura formale della pratica da parte del CDF (`FT_08`, flusso `[F3]`), da cui derivano i casi di test `TC-SYS-300`--`TC-SYS-310`.

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD_Pharos` v1.3 (`RF_GCDF_06`, `RF_GU_07`, `RNF_A_02`, `RNF_L_02`, `RNF_S_01`, `UC_CDF_02`, `SC_CDF_03`), `SDD_Pharos` v1.5 (`CD_02_01`, `CD_02_02`), `STD_01`, `DPD_Pharos` v1.0 (_State_, _Observer_), `TP_Pharos` v0.4, `ADR-002` (`FT_08`).

- *Firma SDD e componenti MVP:*

  - Sottosistema `Gestione CDF` (`MO_GCDF`): `GestorePratiche.chiudiPratica(richiesta: RichiestaChiusuraPratica): RispostaChiusuraPraticaDTO` (delega a `Pratica.chiudi(...)` e persiste `EsitoPratica` con `notaConclusivaCifrata: Base64`, `iv: Base64`, `versioneAlgoritmo: String`; `esito` ∈ {`RISOLTA_PROCEDURA_INFORMALE`, `AVVIATA_PROCEDURA_FORMALE`, `NON_PROCEDIBILE`}).

  - Edge Functions / RPC MVP: `pratica-chiudi`, `rpc_cdf_chiudi_pratica`, `rpc_registra_voce_audit`, `notifica-invia-cieca`.

- *Pre-condizioni:* sessione valida su `:CDFWorkstation` con ruolo `RuoloSistema.CDF` (nell'MVP: e-mail istituzionale, password e MFA TOTP `aal2` con sblocco del keystore `RSA-OAEP` tramite `cdf-recupera-keystore`, in sostituzione di `SSO + MFA` e `:HSM_KMS` previsti a regime in `SDD_Pharos` v1.5); pratica in uno stato attivo post-presa in carico (`PRESA_IN_CARICO`, `IN_LAVORAZIONE` o `IN_ATTESA_INTEGRAZIONI`) assegnata al CDF chiamante, con guardia `[esito definito]` soddisfatta (`STD_01`; lo stato `BOZZA` è escluso lato client); sottosistema `Audit Log Immodificabile` operativo per la registrazione sincrona e vincolante (`DPD_Pharos` v1.0, `RNF_L_02`).

- *Post-condizioni:* transizione atomica della `Pratica` allo stato operativo terminale `CHIUSA` (`sola_lettura = true`, distinto dal parallelo stato terminale `ARCHIVIATA` prodotto da rinuncia utente `FT_05` o decadenza termini in `STD_01`, entrambi con `entry / rendiSolaLettura()`); persistenza immutabile di `EsitoPratica` (`esito` e eventuale `notaConclusivaCifrata`, obbligatoria per `NON_PROCEDIBILE`); attivazione del vincolo di sola lettura applicativo (pattern _State_, `DPD_Pharos` v1.0) e di database (trigger PostgreSQL `RNF_A_02` che blocca `UPDATE`/`DELETE` su `pratica` ed `esito_pratica` e `INSERT` su `nota_cdf`); registrazione sincrona su `StoricoTransizione` e `VoceAudit` (`CHIUSURA_PRATICA`) con _hash-chaining_ (`hashPrecedente` → `hashCorrente`); invio disaccoppiato di notifica cieca conclusiva tramite `GestoreNotifiche.inviaNotificaStato` (`entry / notificaUtente()` in `STD_01`, `RF_GU_07`).

#pagebreak()

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #table(
    columns: (19%, 26%, 34%, 21%),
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
      - `[SINGLE]`
      - `[SINGLE]`
      - `[ERROR]`
      - `[ERROR]`
      - `[ERROR]`
    ],
    [*`esito`*],
    [Valore di `EsitoPratica` (`TP_Pharos` v0.4 `FT_08`, guardia `[esito definito]`)],
    [
      - `RISOLTA_PROCEDURA_INFORMALE` («Risolta con procedura informale»)
      - `AVVIATA_PROCEDURA_FORMALE` («Avviata procedura formale»)
      - `NON_PROCEDIBILE` («Non procedibile»)
      - Non selezionato (`null`)
    ],
    [
      - `[PROPERTY: esito_facoltativo]`
      - `[PROPERTY: esito_facoltativo]`
      - `[PROPERTY: esito_non_procedibile]`
      - `[ERROR]`
    ],
    [*`notaConclusiva`*],
    [Nota conclusiva cifrata E2EE (`EsitoPratica.notaConclusivaCifrata`, `iv`)],
    [
      - Compilata (cifrata E2EE con `DEK_Pratica` e IV a 96 bit)
      - Assente o vuota (esito con nota facoltativa)
      - Assente o vuota con `NON_PROCEDIBILE`
      - In chiaro o con IV non valido
    ],
    [
      - --
      - `[IF: esito_facoltativo]`
      - `[IF: esito_non_procedibile]`, `[ERROR]`
      - `[ERROR]`
    ],
    [*`sessione.ruolo`* \ _(ambiente)_],
    [Autorizzazione RBAC (`GestoreAccessiSicurezza`)],
    [
      - `RuoloSistema.CDF` autenticato (MFA TOTP `aal2`)
      - Ruolo non `CDF` (`RuoloSistema.UTENTE`)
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
      - Errore simulato `:NotificationService`
    ],
    [
      - --
      - `[ERROR]` (guasto isolato)
    ],
  )
]

Il vincolo `[PROPERTY: esito_facoltativo]` / `[IF: esito_facoltativo]` consente la chiusura senza nota per i soli esiti `RISOLTA_PROCEDURA_INFORMALE` e `AVVIATA_PROCEDURA_FORMALE`, generando 5 frame nominali da `IN_LAVORAZIONE` (`TF_CHI_01`--`TF_CHI_05`). I due stati attivi alternativi `PRESA_IN_CARICO` e `IN_ATTESA_INTEGRAZIONI` sono marcati `[SINGLE]` (`TF_CHI_06`--`TF_CHI_07`) per verificarne la liceità secondo `STD_01` senza moltiplicarli in modo ridondante per tutti gli esiti e le varianti di nota. Infine, ciascuna delle 9 scelte `[ERROR]` è esercitata singolarmente (_Single-Error partitioning_, `TF_CHI_08`--`TF_CHI_16`, con `NON_PROCEDIBILE` in `TF_CHI_12` per soddisfare `[IF: esito_non_procedibile]`).

#v(0.5em)

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 7.8pt)
  #set table.cell(breakable: false)
  #table(
    columns: (9%, 17%, 18%, 10%, 7%, 10%, 20%, 9%),
    ..table-style(palette-primary),
    inset: 4.5pt,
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
    [*`TF_CHI_01`*], [`IN_LAVORAZIONE`], [`RISOLTA_PROCEDURA_INFORMALE`], [Compilata], [`CDF`], [OK], [Stato `CHIUSA` (`sola_lettura = true`), esito e nota cifrata salvati, sola lettura DB (`UPDATE`/`DELETE` rifiutati), `VoceAudit` e `StoricoTransizione` nella stessa transazione ACID, notifica cieca conclusiva.], [`TC-SYS-300`],
    [*`TF_CHI_02`*], [`IN_LAVORAZIONE`], [`AVVIATA_PROCEDURA_FORMALE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_01` con esito `AVVIATA_PROCEDURA_FORMALE`.], [`TC-SYS-300`],
    [*`TF_CHI_03`*], [`IN_LAVORAZIONE`], [`NON_PROCEDIBILE`], [Compilata], [`CDF`], [OK], [Come `TF_CHI_01` con esito `NON_PROCEDIBILE` e motivazione cifrata.], [`TC-SYS-300`],
    [*`TF_CHI_04`*], [`IN_LAVORAZIONE`], [`RISOLTA_PROCEDURA_INFORMALE`], [Assente], [`CDF`], [OK], [Come `TF_CHI_01` con `nota_conclusiva_cifrata = null` (facoltativa per esito risolto).], [`TC-SYS-300`],
    [*`TF_CHI_05`*], [`IN_LAVORAZIONE`], [`AVVIATA_PROCEDURA_FORMALE`], [Assente], [`CDF`], [OK], [Come `TF_CHI_01` con `nota_conclusiva_cifrata = null` (facoltativa per procedura formale).], [`TC-SYS-300`],
    [*`TF_CHI_06`*], [`PRESA_IN_CARICO` \ `[SINGLE]`], [`RISOLTA_PROCEDURA_INFORMALE`], [Assente], [`CDF`], [OK], [Chiusura ammessa da `PRESA_IN_CARICO` (`STD_01`): stato `CHIUSA`, `sola_lettura = true`, `VoceAudit` e notifica cieca.], [`TC-SYS-301`],
    [*`TF_CHI_07`*], [`IN_ATTESA_INTEGRAZIONI` \ `[SINGLE]`], [`AVVIATA_PROCEDURA_FORMALE`], [Compilata], [`CDF`], [OK], [Chiusura ammessa da `IN_ATTESA_INTEGRAZIONI` (`STD_01`): stato `CHIUSA`, `sola_lettura = true`, `VoceAudit` e notifica cieca.], [`TC-SYS-302`],
    [*`TF_CHI_08`*], [`INVIATA` \ `[ERROR]`], [`RISOLTA_PROCEDURA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata (`409 PRATICA_NON_PRESA_IN_CARICO`), stato invariato (`INVIATA`), audit `NEGATO`, nessuna notifica.], [`TC-SYS-303`],
    [*`TF_CHI_09`*], [`CHIUSA` \ `[ERROR]`], [`RISOLTA_PROCEDURA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata (`409 PRATICA_SOLA_LETTURA`), stato terminale _State_ + trigger DB attivi (`RNF_A_02`), esito invariato.], [`TC-SYS-304`],
    [*`TF_CHI_10`*], [`ARCHIVIATA` \ `[ERROR]`], [`RISOLTA_PROCEDURA_INFORMALE`], [Compilata], [`CDF`], [OK], [Chiusura rifiutata (`409 PRATICA_SOLA_LETTURA`), stato terminale _State_ + trigger DB attivi (`RNF_A_02`), record invariato.], [`TC-SYS-304`],
    [*`TF_CHI_11`*], [`IN_LAVORAZIONE`], [Non selez. \ `[ERROR]`], [Compilata], [`CDF`], [OK], [Guardia `[esito definito]` non soddisfatta (`400 ESITO_NON_SELEZIONATO`), pratica ancora `IN_LAVORAZIONE`, nessuna notifica.], [`TC-SYS-305`],
    [*`TF_CHI_12`*], [`IN_LAVORAZIONE`], [`NON_PROCEDIBILE`], [Assente \ `[ERROR]`], [`CDF`], [OK], [Chiusura rifiutata (`400 NOTA_OBBLIGATORIA_NON_PROCEDIBILE`), errore accessibile sulla nota motivata obbligatoria, pratica aperta, nessuna notifica.], [`TC-SYS-306`],
    [*`TF_CHI_13`*], [`IN_LAVORAZIONE`], [`RISOLTA_PROCEDURA_INFORMALE`], [Compilata], [`UTENTE` \ `[ERROR]`], [OK], [Operazione negata (`403 RUOLO_NON_AUTORIZZATO` / RLS), stato invariato, nessuna notifica.], [`TC-SYS-307`],
    [*`TF_CHI_14`*], [`IN_LAVORAZIONE`], [`RISOLTA_PROCEDURA_INFORMALE`], [In chiaro / IV err. \ `[ERROR]`], [`CDF`], [OK], [Payload rifiutato (`400 PAYLOAD_NOTA_NON_VALIDO`), pratica aperta, nessun `EsitoPratica` salvato, nessuna notifica.], [`TC-SYS-308`],
    [*`TF_CHI_15`*], [`IN_LAVORAZIONE`], [`RISOLTA_PROCEDURA_INFORMALE`], [Compilata], [`CDF`], [Err. audit \ `[ERROR]`], [Rollback transazionale ACID (`DPD_Pharos` v1.0), pratica ancora `IN_LAVORAZIONE`, nessuna notifica, errore `500` mostrato al CDF (`RNF_L_02`).], [`TC-SYS-309`],
    [*`TF_CHI_16`*], [`IN_LAVORAZIONE`], [`RISOLTA_PROCEDURA_INFORMALE`], [Compilata], [`CDF`], [Err. notifica \ `[ERROR]`], [Pratica comunque `CHIUSA` e `VoceAudit` scritta; errore di notifica gestito con fallback/log senza rollback (`DPD_Pharos` v1.0).], [`TC-SYS-310`],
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
    [Stato pratica (ambiente)], [`PRESA_IN_CARICO` `[SINGLE]`], [pratica `PH-2026-DEMO01` presa in carico dal CDF, senza avvio lavorazione],
    [Stato pratica (ambiente)], [`IN_ATTESA_INTEGRAZIONI` `[SINGLE]`], [pratica portata in `IN_ATTESA_INTEGRAZIONI` con richiesta di integrazioni aperta],
    [Stato pratica (ambiente)], [`INVIATA` `[ERROR]`], [pratica `PH-2026-DEMO01` come da seed (stato `INVIATA`)],
    [Stato pratica (ambiente)], [`CHIUSA` `[ERROR]`], [pratica già chiusa dal CDF (stato terminale `sola_lettura = true`)],
    [Stato pratica (ambiente)], [`ARCHIVIATA` `[ERROR]`], [pratica in stato `ARCHIVIATA` predisposta da fixture SQL (stato terminale)],
    [Esito], [`RISOLTA_PROCEDURA_INFORMALE`], [opzione radio «Risolta con procedura informale»],
    [Esito], [`AVVIATA_PROCEDURA_FORMALE`], [opzione radio «Avviata procedura formale»],
    [Esito], [`NON_PROCEDIBILE`], [opzione radio «Non procedibile»],
    [Esito], [Non selez. `[ERROR]`], [nessun esito selezionato (`null`)],
    [Nota conclusiva], [Compilata], [testo «Segnalazione risolta con colloquio tra le parti.» cifrato con `DEK_Pratica` e IV a 96 bit],
    [Nota conclusiva], [Assente (facoltativa)], [campo nota lasciato vuoto (`null`) con esito informale o formale],
    [Nota conclusiva], [Assente `[ERROR]`], [campo vuoto (o soli spazi) con esito `NON_PROCEDIBILE`],
    [Nota conclusiva], [In chiaro / IV err. `[ERROR]`], [chiamata a `pratica-chiudi` con nota senza IV valido a 96 bit o payload in chiaro],
    [Ruolo (ambiente)], [`CDF`], [`elena.bianchi@unisa.it` (CDF, MFA TOTP `aal2` completata, keystore sbloccato)],
    [Ruolo (ambiente)], [`UTENTE` `[ERROR]`], [chiamata con token di `giulia.rossi@studenti.unisa.it` (`UTENTE`) verso `pratica-chiudi`],
    [Servizi (ambiente)], [OK], [servizi di notifica e audit attivi],
    [Servizi (ambiente)], [Err. audit `[ERROR]`], [`rpc_registra_voce_audit` forzata in errore (fixture di test)],
    [Servizi (ambiente)], [Err. notifica `[ERROR]`], [`notifica-invia-cieca` simulata in errore (risposta `500` intercettata)],
  )
]
