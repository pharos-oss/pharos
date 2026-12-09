#import "../../../templates/common.typ": table-style, palette-primary
#import "../../util/test_case.typ": test-case

== Area: Chiusura formale della pratica <area_chiusura>

Questa sezione formalizza i parametri, le categorie, i codici di scelta, i vincoli, i 16 Test Frame completi (`TF_CHI_01`--`TF_CHI_16`) e le corrispondenti 16 schede di caso di test di sistema (`TC-SYS-301`--`TC-SYS-316`) con relative *Output specifications* per la chiusura formale della pratica da parte del CDF (`FT_08`, flusso `[F3]`).

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD_Pharos` v1.3 (`RF_GCDF_06`, `RF_GU_07`, `RNF_A_02`, `RNF_L_02`, `RNF_S_01`, `UC_CDF_02`, `SC_CDF_03`), `SDD_Pharos` v1.5 (`CD_02_01`, `CD_02_02`), `STD_01`, `DPD_Pharos` v1.0 (_State_, _Observer_), `TP_Pharos` v0.4, `ADR-002` (`FT_08`).

- *Firma SDD e componenti MVP:*

  - Sottosistema `Gestione CDF` (`MO_GCDF`): `GestorePratiche.chiudiPratica(richiesta: RichiestaChiusuraPratica): RispostaChiusuraPraticaDTO` (delega a `Pratica.chiudi(...)` e persiste `EsitoPratica` con `notaConclusivaCifrata: Base64`, `iv: Base64`, `versioneAlgoritmo: String`; `esito` ∈ {`RISOLTA_PROCEDURA_INFORMALE`, `AVVIATA_PROCEDURA_FORMALE`, `NON_PROCEDIBILE`}).

  - Edge Functions / RPC MVP: `pratica-chiudi` (`POST`), `rpc_cdf_chiudi_pratica`, `rpc_registra_voce_audit`, `notifica-invia-cieca`.

- *Pre-condizioni generali:* sessione valida su `:CDFWorkstation` con ruolo `RuoloSistema.CDF` (`elena.bianchi@unisa.it`, seed `supabase/seed.sql`, MFA TOTP `aal2` e sblocco keystore `RSA-OAEP` tramite `cdf-recupera-keystore`); pratica in uno stato attivo post-presa in carico (`PRESA_IN_CARICO`, `IN_LAVORAZIONE` o `IN_ATTESA_INTEGRAZIONI`) assegnata al CDF chiamante, con guardia `[esito definito]` soddisfatta (`STD_01`; lo stato `BOZZA` è escluso lato client); sottosistema `Audit Log Immodificabile` operativo (`DPD_Pharos` v1.0, `RNF_L_02`).

- *Post-condizioni nominali:* transizione atomica della `Pratica` allo stato operativo terminale `CHIUSA` (`sola_lettura = true`, distinto da `ARCHIVIATA` in `STD_01`, entrambi con `entry / rendiSolaLettura()`); persistenza immutabile di `EsitoPratica` (`esito` e eventuale `notaConclusivaCifrata`, obbligatoria per `NON_PROCEDIBILE`); attivazione del vincolo di sola lettura applicativo (pattern _State_) e di database (trigger PostgreSQL `RNF_A_02`); registrazione sincrona su `storico_transizione` e `voce_audit` (`CHIUSURA_PRATICA`) con _hash-chaining_; invio disaccoppiato di notifica cieca conclusiva `CHIUSURA` (`entry / notificaUtente()`, `RF_GU_07`).

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #table(
    columns: (16%, 22%, 41%, 21%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Parametro / Ambiente*],
      [*Categoria*],
      [*Scelte (con codice)*],
      [*Vincoli*],
    ),
    [*`idPratica` (stato)* \ _(ambiente)_],
    [Stato corrente `StatoPratica` (`STD_01`, _State_)],
    [
      - `STP1`: `IN_LAVORAZIONE`
      - `STP2`: `PRESA_IN_CARICO`
      - `STP3`: `IN_ATTESA_INTEGRAZIONI`
      - `STP4`: `INVIATA`
      - `STP5`: `CHIUSA` (terminale sola lettura)
      - `STP6`: `ARCHIVIATA` (terminale sola lettura)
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
    [Valore di `EsitoPratica` (`FT_08`, guardia `[esito definito]`)],
    [
      - `ESI1`: `RISOLTA_PROCEDURA_INFORMALE`
      - `ESI2`: `AVVIATA_PROCEDURA_FORMALE`
      - `ESI3`: `NON_PROCEDIBILE`
      - `ESI4`: Non selezionato (`null`)
    ],
    [
      - `[PROPERTY: esito_facoltativo]`
      - `[PROPERTY: esito_facoltativo]`
      - `[PROPERTY: esito_non_procedibile]`
      - `[ERROR]`
    ],
    [*`notaConclusiva`*],
    [Nota conclusiva cifrata E2EE (`notaConclusivaCifrata`, `iv`)],
    [
      - `NTA1`: Compilata (cifrata E2EE con `DEK_Pratica` e IV a 96 bit)
      - `NTA2`: Assente o vuota (esito con nota facoltativa)
      - `NTA3`: Assente o vuota con `NON_PROCEDIBILE`
      - `NTA4`: In chiaro o con IV non valido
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
      - `RUO1`: `RuoloSistema.CDF` autenticato (MFA TOTP `aal2`)
      - `RUO2`: Ruolo non `CDF` (`RuoloSistema.UTENTE`)
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`GestoreAuditLog`* \ _(ambiente)_],
    [Esito scrittura sincrona _append-only_ (`ConcreteObserver 2`)],
    [
      - `AUD1`: Registrazione `VoceAudit` confermata
      - `AUD2`: Errore simulato scrittura su Audit Log
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`GestoreNotifiche`* \ _(ambiente)_],
    [Recapito disaccoppiato (`ConcreteObserver 1`)],
    [
      - `NOT1`: Recapito riuscito tramite `IServizioNotifiche`
      - `NOT2`: Errore simulato `:NotificationService`
    ],
    [
      - --
      - `[ERROR]` (isolato)
    ],
  )
]

Il vincolo `[PROPERTY: esito_facoltativo]` / `[IF: esito_facoltativo]` consente la chiusura senza nota per i soli esiti `ESI1` e `ESI2`, generando 5 frame nominali da `IN_LAVORAZIONE` (`TF_CHI_01`--`TF_CHI_05`). Gli stati attivi secondari `STP2` e `STP3` sono marcati `[SINGLE]` (`TF_CHI_06`--`TF_CHI_07`); ciascuna delle 9 scelte `[ERROR]` è esercitata singolarmente (_Single-Error partitioning_, `TF_CHI_08`--`TF_CHI_16`, con `ESI3` in `TF_CHI_12` per soddisfare `[IF: esito_non_procedibile]`). Ogni Test Frame elenca *tutte e 6 le scelte*, una per categoria.

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #set table.cell(breakable: false)
  #table(
    columns: (14%, 44%, 26%, 16%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Codice TF*],
      [*Test Frame (tutte le 6 scelte)*],
      [*Tipologia / Vincolo*],
      [*Test Case*],
    ),
    [*`TF_CHI_01`*], [`STP1, ESI1, NTA1, RUO1, AUD1, NOT1`], [Nominale (informale + nota)], [`TC-SYS-301`],
    [*`TF_CHI_02`*], [`STP1, ESI2, NTA1, RUO1, AUD1, NOT1`], [Nominale (formale + nota)], [`TC-SYS-302`],
    [*`TF_CHI_03`*], [`STP1, ESI3, NTA1, RUO1, AUD1, NOT1`], [Nominale (non procedibile + nota)], [`TC-SYS-303`],
    [*`TF_CHI_04`*], [`STP1, ESI1, NTA2, RUO1, AUD1, NOT1`], [Nominale (informale, no nota)], [`TC-SYS-304`],
    [*`TF_CHI_05`*], [`STP1, ESI2, NTA2, RUO1, AUD1, NOT1`], [Nominale (formale, no nota)], [`TC-SYS-305`],
    [*`TF_CHI_06`*], [`STP2, ESI1, NTA2, RUO1, AUD1, NOT1`], [Nominale (`[SINGLE]` presa in carico)], [`TC-SYS-306`],
    [*`TF_CHI_07`*], [`STP3, ESI2, NTA1, RUO1, AUD1, NOT1`], [Nominale (`[SINGLE]` attesa integrazioni)], [`TC-SYS-307`],
    [*`TF_CHI_08`*], [`STP4, ESI1, NTA1, RUO1, AUD1, NOT1`], [Errore (`STP4 [ERROR]`)], [`TC-SYS-308`],
    [*`TF_CHI_09`*], [`STP5, ESI1, NTA1, RUO1, AUD1, NOT1`], [Errore (`STP5 [ERROR]`)], [`TC-SYS-309`],
    [*`TF_CHI_10`*], [`STP6, ESI1, NTA1, RUO1, AUD1, NOT1`], [Errore (`STP6 [ERROR]`)], [`TC-SYS-310`],
    [*`TF_CHI_11`*], [`STP1, ESI4, NTA1, RUO1, AUD1, NOT1`], [Errore (`ESI4 [ERROR]`)], [`TC-SYS-311`],
    [*`TF_CHI_12`*], [`STP1, ESI3, NTA3, RUO1, AUD1, NOT1`], [Errore (`NTA3 [ERROR]`)], [`TC-SYS-312`],
    [*`TF_CHI_13`*], [`STP1, ESI1, NTA1, RUO2, AUD1, NOT1`], [Errore (`RUO2 [ERROR]`)], [`TC-SYS-313`],
    [*`TF_CHI_14`*], [`STP1, ESI1, NTA4, RUO1, AUD1, NOT1`], [Errore (`NTA4 [ERROR]`)], [`TC-SYS-314`],
    [*`TF_CHI_15`*], [`STP1, ESI1, NTA1, RUO1, AUD2, NOT1`], [Errore (`AUD2 [ERROR]`)], [`TC-SYS-315`],
    [*`TF_CHI_16`*], [`STP1, ESI1, NTA1, RUO1, AUD1, NOT2`], [Errore isolato (`NOT2 [ERROR]`)], [`TC-SYS-316`],
  )
]

=== Schede dei casi di test di sistema (`TC-SYS-301`--`TC-SYS-316`)

#test-case(
  id: "TC-SYS-301",
  titolo: "Chiusura formale da IN_LAVORAZIONE con esito RISOLTA_PROCEDURA_INFORMALE e nota cifrata",
  test-frame: "TF_CHI_01: STP1, ESI1, NTA1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` (`elena.bianchi@unisa.it`) è autenticato con MFA TOTP `aal2`, ha sbloccato il keystore `RSA-OAEP` e apre il modale di chiusura su una pratica in stato `IN_LAVORAZIONE`.],
  azione-input: [Il `CDF` compila il modulo di chiusura:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Esito (ESI1)", "`RISOLTA_PROCEDURA_INFORMALE` («Risolta con procedura informale»)"),
    ("Nota conclusiva (NTA1)", "«Segnalazione risolta con colloquio tra le parti.» (cifrata E2EE, IV 96 bit)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` clicca su «Conferma chiusura».],
  oracolo: [
    - *UI:* modale chiuso; messaggio di conferma «Pratica chiusa formalmente in sola lettura. L’utente è stato notificato in forma riservata.»; stato `CHIUSA`, controlli di modifica/chiusura disabilitati.
    - *API:* `POST pratica-chiudi` restituisce HTTP `200` `{ idPratica, codicePratica, statoPrecedente: "IN_LAVORAZIONE", statoCorrente: "CHIUSA", solaLettura: true, idEsito, esitoPratica: "RISOLTA_PROCEDURA_INFORMALE", dataChiusura, idTransizione, auditId, notificaInviata: true }` (senza `owner_id`).
    - *Postcondizioni:* `pratica` in `CHIUSA` (`sola_lettura = true`); 1 riga in `esito_pratica` con nota cifrata E2EE e IV a 96 bit; trigger DB rifiutano `UPDATE`/`DELETE` su `pratica`/`esito_pratica` (`RNF_A_02`); `storico_transizione` e `voce_audit` (`CHIUSURA_PRATICA`, `OK`) scritti in ACID; notifica cieca `CHIUSURA` inviata.
    - *Criterio Pass/Fail:* `PASS` se UI, HTTP `200`, immutabilità DB, E2EE, audit ACID e notifica coincidono integralmente; `FAIL` (`S1` su mutabilità post-chiusura, testo in chiaro o audit mancante).
  ],
)

#test-case(
  id: "TC-SYS-302",
  titolo: "Chiusura formale da IN_LAVORAZIONE con esito AVVIATA_PROCEDURA_FORMALE e nota cifrata",
  test-frame: "TF_CHI_02: STP1, ESI2, NTA1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2`, ha sbloccato il keystore e apre il modale di chiusura su una pratica in stato `IN_LAVORAZIONE`.],
  azione-input: [Il `CDF` compila il modulo di chiusura:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Esito (ESI2)", "`AVVIATA_PROCEDURA_FORMALE` («Avviata procedura formale»)"),
    ("Nota conclusiva (NTA1)", "«Avviata procedura formale presso gli organi competenti.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` clicca su «Conferma chiusura».],
  oracolo: [
    - *UI:* conferma «Pratica chiusa formalmente in sola lettura. L’utente è stato notificato in forma riservata.»; esito «Avviata procedura formale» visibile in sola lettura.
    - *API:* HTTP `200` `RispostaChiusuraDto` con `statoCorrente: "CHIUSA"`, `solaLettura: true`, `esitoPratica: "AVVIATA_PROCEDURA_FORMALE"`, `notificaInviata: true`.
    - *Postcondizioni:* come `TC-SYS-301` con `esito_pratica.esito = 'AVVIATA_PROCEDURA_FORMALE'` e `nota_conclusiva_cifrata` opaca, trigger di sola lettura attivi, `voce_audit` ACID e notifica cieca `CHIUSURA`.
    - *Criterio Pass/Fail:* `PASS` su verifica integrale di UI, API e DB; `FAIL` (`S1` su violazione immutabilità/E2EE/audit).
  ],
)

#test-case(
  id: "TC-SYS-303",
  titolo: "Chiusura formale da IN_LAVORAZIONE con esito NON_PROCEDIBILE e motivazione cifrata",
  test-frame: "TF_CHI_03: STP1, ESI3, NTA1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2`, ha sbloccato il keystore e apre il modale di chiusura su una pratica in stato `IN_LAVORAZIONE`.],
  azione-input: [Il `CDF` compila il modulo di chiusura con esito `NON_PROCEDIBILE` e motivazione:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Esito (ESI3)", "`NON_PROCEDIBILE` («Non procedibile»)"),
    ("Nota conclusiva (NTA1)", "«Segnalazione non rientrante nell'ambito del Codice di Condotta.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` clicca su «Conferma chiusura».],
  oracolo: [
    - *UI:* conferma «Pratica chiusa formalmente in sola lettura. L’utente è stato notificato in forma riservata.»; pratica in sola lettura con esito «Non procedibile» e motivazione decifrabile dall'utente.
    - *API:* HTTP `200` `RispostaChiusuraDto` con `statoCorrente: "CHIUSA"`, `solaLettura: true`, `esitoPratica: "NON_PROCEDIBILE"`, `notificaInviata: true`.
    - *Postcondizioni:* come `TC-SYS-301` con `esito_pratica.esito = 'NON_PROCEDIBILE'` e `nota_conclusiva_cifrata` non nulla (cifrata E2EE), `voce_audit` ACID e notifica cieca `CHIUSURA` priva di dettagli.
    - *Criterio Pass/Fail:* `PASS` su verifica integrale; `FAIL` (`S1` su violazione immutabilità/E2EE/audit, `S2` su esito errato).
  ],
)

#test-case(
  id: "TC-SYS-304",
  titolo: "Chiusura formale da IN_LAVORAZIONE con esito RISOLTA_PROCEDURA_INFORMALE senza nota",
  test-frame: "TF_CHI_04: STP1, ESI1, NTA2, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2`, ha sbloccato il keystore e apre il modale di chiusura su una pratica in stato `IN_LAVORAZIONE`.],
  azione-input: [Il `CDF` seleziona l'esito informale lasciando vuota la nota facoltativa:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Esito (ESI1)", "`RISOLTA_PROCEDURA_INFORMALE` (`[PROPERTY: esito_facoltativo]`)"),
    ("Nota conclusiva (NTA2)", "Campo lasciato vuoto (`null`, `[IF: esito_facoltativo]`)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` clicca su «Conferma chiusura».],
  oracolo: [
    - *UI:* conferma «Pratica chiusa formalmente in sola lettura. L’utente è stato notificato in forma riservata.»; pratica in sola lettura senza errori di validazione sulla nota facoltativa.
    - *API:* HTTP `200` `RispostaChiusuraDto` con `statoCorrente: "CHIUSA"`, `solaLettura: true`, `esitoPratica: "RISOLTA_PROCEDURA_INFORMALE"`, `notificaInviata: true`.
    - *Postcondizioni:* `pratica` in `CHIUSA` (`sola_lettura = true`), `esito_pratica` salvato con `nota_conclusiva_cifrata = NULL` e `iv = NULL`, `storico_transizione` e `voce_audit` (`OK`) in ACID, notifica cieca `CHIUSURA`.
    - *Criterio Pass/Fail:* `PASS` se la chiusura senza nota facoltativa riesce integralmente; `FAIL` (`S2` se la nota viene erroneamente richiesta come obbligatoria, `S1` su violazioni sicurezza/audit).
  ],
)

#test-case(
  id: "TC-SYS-305",
  titolo: "Chiusura formale da IN_LAVORAZIONE con esito AVVIATA_PROCEDURA_FORMALE senza nota",
  test-frame: "TF_CHI_05: STP1, ESI2, NTA2, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2`, ha sbloccato il keystore e apre il modale di chiusura su una pratica in stato `IN_LAVORAZIONE`.],
  azione-input: [Il `CDF` seleziona l'esito formale lasciando vuota la nota facoltativa:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Esito (ESI2)", "`AVVIATA_PROCEDURA_FORMALE` (`[PROPERTY: esito_facoltativo]`)"),
    ("Nota conclusiva (NTA2)", "Campo lasciato vuoto (`null`, `[IF: esito_facoltativo]`)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` clicca su «Conferma chiusura».],
  oracolo: [
    - *UI:* conferma «Pratica chiusa formalmente in sola lettura. L’utente è stato notificato in forma riservata.»; vista in sola lettura.
    - *API:* HTTP `200` `RispostaChiusuraDto` con `statoCorrente: "CHIUSA"`, `solaLettura: true`, `esitoPratica: "AVVIATA_PROCEDURA_FORMALE"`, `notificaInviata: true`.
    - *Postcondizioni:* `pratica` in `CHIUSA` (`sola_lettura = true`), `esito_pratica` con `nota_conclusiva_cifrata = NULL`, `voce_audit` (`OK`) in ACID e notifica cieca `CHIUSURA`.
    - *Criterio Pass/Fail:* `PASS` se tutte le postcondizioni sono verificate; `FAIL` (`S2` su blocco indebito della nota facoltativa, `S1` su violazione audit/immutabilità).
  ],
)

#test-case(
  id: "TC-SYS-306",
  titolo: "Chiusura formale ammessa direttamente da stato PRESA_IN_CARICO",
  test-frame: "TF_CHI_06: STP2, ESI1, NTA2, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2`; la pratica `PH-2026-DEMO01` è stata presa in carico ma non è ancora stata avviata la lavorazione (`PRESA_IN_CARICO`).],
  azione-input: [Il `CDF` compila il modulo di chiusura dallo stato `PRESA_IN_CARICO`:],
  input-rows: (
    ("Stato pratica (STP2)", "`PRESA_IN_CARICO` (`[SINGLE]`, ammesso da `STD_01`)"),
    ("Esito (ESI1)", "`RISOLTA_PROCEDURA_INFORMALE`"),
    ("Nota conclusiva (NTA2)", "Campo lasciato vuoto (`null`)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` clicca su «Conferma chiusura».],
  oracolo: [
    - *UI:* conferma «Pratica chiusa formalmente in sola lettura. L’utente è stato notificato in forma riservata.»; vista in sola lettura.
    - *API:* HTTP `200` `RispostaChiusuraDto` con `statoPrecedente: "PRESA_IN_CARICO"`, `statoCorrente: "CHIUSA"`, `solaLettura: true`, `notificaInviata: true`.
    - *Postcondizioni:* transizione `PRESA_IN_CARICO → CHIUSA` registrata in `storico_transizione`, `pratica.sola_lettura = true`, `esito_pratica` e `voce_audit` (`OK`) in ACID, notifica cieca `CHIUSURA`.
    - *Criterio Pass/Fail:* `PASS` se la chiusura da `PRESA_IN_CARICO` è consentita secondo `STD_01` con tutte le postcondizioni; `FAIL` (`S2` se rifiutata indebitamente, `S1` su violazione audit/immutabilità).
  ],
)

#test-case(
  id: "TC-SYS-307",
  titolo: "Chiusura formale ammessa da stato IN_ATTESA_INTEGRAZIONI",
  test-frame: "TF_CHI_07: STP3, ESI2, NTA1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2`; la pratica è in stato `IN_ATTESA_INTEGRAZIONI` con richiesta di integrazioni aperta.],
  azione-input: [Il `CDF` compila il modulo di chiusura dallo stato `IN_ATTESA_INTEGRAZIONI`:],
  input-rows: (
    ("Stato pratica (STP3)", "`IN_ATTESA_INTEGRAZIONI` (`[SINGLE]`, ammesso da `STD_01`)"),
    ("Esito (ESI2)", "`AVVIATA_PROCEDURA_FORMALE`"),
    ("Nota conclusiva (NTA1)", "«Procedura formale avviata nonostante assenza di ulteriori integrazioni.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` clicca su «Conferma chiusura».],
  oracolo: [
    - *UI:* conferma «Pratica chiusa formalmente in sola lettura. L’utente è stato notificato in forma riservata.»; vista in sola lettura.
    - *API:* HTTP `200` `RispostaChiusuraDto` con `statoPrecedente: "IN_ATTESA_INTEGRAZIONI"`, `statoCorrente: "CHIUSA"`, `solaLettura: true`, `notificaInviata: true`.
    - *Postcondizioni:* transizione `IN_ATTESA_INTEGRAZIONI → CHIUSA` su `storico_transizione`, `esito_pratica` cifrato, `voce_audit` (`OK`) in ACID, trigger sola lettura attivi, notifica cieca `CHIUSURA`.
    - *Criterio Pass/Fail:* `PASS` se la chiusura da `IN_ATTESA_INTEGRAZIONI` riesce con tutte le postcondizioni; `FAIL` (`S2` se rifiutata indebitamente, `S1` su violazione audit/E2EE).
  ],
)

#test-case(
  id: "TC-SYS-308",
  titolo: "Transizione vietata: chiusura su pratica in stato INVIATA (non presa in carico)",
  test-frame: "TF_CHI_08: STP4, ESI1, NTA1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2`; la pratica `PH-2026-DEMO01` si trova nello stato iniziale `INVIATA`.],
  azione-input: [Viene tentata la chiusura su una pratica non ancora presa in carico:],
  input-rows: (
    ("Stato pratica (STP4)", "`INVIATA` (`[ERROR]`)"),
    ("Esito (ESI1)", "`RISOLTA_PROCEDURA_INFORMALE`"),
    ("Nota conclusiva (NTA1)", "«Segnalazione risolta.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Viene verificata la vista dettaglio e invocata `POST pratica-chiudi` sulla pratica in `INVIATA`.],
  oracolo: [
    - *UI:* il pulsante di chiusura non è attivo sullo stato `INVIATA` (su conflitto di stato: avviso «Operazione non consentita: la pratica deve essere presa in carico prima della chiusura.»).
    - *API:* `POST pratica-chiudi` risponde HTTP `409` `{ error: { codice: "PRATICA_NON_PRESA_IN_CARICO", messaggio: "Operazione non consentita: la pratica deve essere presa in carico prima della chiusura." } }`.
    - *Postcondizioni:* `pratica.stato_corrente` resta `INVIATA` (`sola_lettura = false`), 0 righe in `esito_pratica`, `storico_transizione` e `notifica`; `voce_audit` registrata con `esito = 'NEGATO'` (`RNF_L_02`).
    - *Criterio Pass/Fail:* `PASS` se il tentativo è bloccato con `409`, audit `NEGATO` e stato immutato; `FAIL` (`S2` se consente la chiusura diretta da `INVIATA`).
  ],
)

#test-case(
  id: "TC-SYS-309",
  titolo: "Blocco sola lettura: tentativo di chiusura su pratica già CHIUSA",
  test-frame: "TF_CHI_09: STP5, ESI1, NTA1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2`; la pratica è già in stato terminale `CHIUSA` (`sola_lettura = true`).],
  azione-input: [Viene tentata una nuova chiusura su una pratica già chiusa:],
  input-rows: (
    ("Stato pratica (STP5)", "`CHIUSA` (`[ERROR]`, stato terminale sola lettura)"),
    ("Esito (ESI1)", "`RISOLTA_PROCEDURA_INFORMALE`"),
    ("Nota conclusiva (NTA1)", "«Tentativo modifica esito.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Viene verificata la vista dettaglio e invocata `POST pratica-chiudi` sulla pratica già chiusa.],
  oracolo: [
    - *UI:* pulsante chiusura nascosto/disabilitato; vista in sola lettura (su conflitto API: avviso «Operazione non consentita: la pratica è già chiusa o archiviata (sola lettura).»).
    - *API:* `POST pratica-chiudi` risponde HTTP `409` `{ error: { codice: "PRATICA_SOLA_LETTURA", messaggio: "Operazione non consentita: la pratica è già chiusa o archiviata (sola lettura)." } }`.
    - *Postcondizioni:* `pratica` ed `esito_pratica` originari restano immutati (pattern _State_ + trigger DB `RNF_A_02`); `voce_audit` registrata con `esito = 'NEGATO'`; nessuna nuova notifica.
    - *Criterio Pass/Fail:* `PASS` se immutabilità, `409` e audit `NEGATO` sono rispettati; `FAIL` (`S1` critico/bloccante se `esito_pratica` o `pratica` subiscono modifiche).
  ],
)

#test-case(
  id: "TC-SYS-310",
  titolo: "Blocco sola lettura: tentativo di chiusura su pratica terminale ARCHIVIATA",
  test-frame: "TF_CHI_10: STP6, ESI1, NTA1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2`; la pratica è in stato terminale `ARCHIVIATA` (predisposta tramite fixture SQL).],
  azione-input: [Viene tentata la chiusura su una pratica archiviata:],
  input-rows: (
    ("Stato pratica (STP6)", "`ARCHIVIATA` (`[ERROR]`, stato terminale sola lettura)"),
    ("Esito (ESI1)", "`RISOLTA_PROCEDURA_INFORMALE`"),
    ("Nota conclusiva (NTA1)", "«Tentativo chiusura su archiviata.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Viene verificata la vista dettaglio e invocata `POST pratica-chiudi` sulla pratica archiviata.],
  oracolo: [
    - *UI:* controlli di chiusura non disponibili; informativa di pratica archiviata in sola lettura.
    - *API:* `POST pratica-chiudi` risponde HTTP `409` `{ error: { codice: "PRATICA_SOLA_LETTURA", messaggio: "Operazione non consentita: la pratica è già chiusa o archiviata (sola lettura)." } }`.
    - *Postcondizioni:* `pratica` resta `ARCHIVIATA` (immutabile per _State_ + trigger DB `RNF_A_02`), 0 righe in `esito_pratica` e `notifica`; `voce_audit` registrata con `esito = 'NEGATO'`.
    - *Criterio Pass/Fail:* `PASS` se immutabilità, `409` e audit `NEGATO` sono verificati; `FAIL` (`S1` critico/bloccante su qualsiasi mutazione della pratica archiviata).
  ],
)

#test-case(
  id: "TC-SYS-311",
  titolo: "Errore validazione: chiusura senza esito selezionato",
  test-frame: "TF_CHI_11: STP1, ESI4, NTA1, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2` e apre il modale di chiusura su una pratica in `IN_LAVORAZIONE`.],
  azione-input: [Il `CDF` omette la selezione dell'esito:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Esito (ESI4)", "Nessun esito selezionato (`null`, `[ERROR]`)"),
    ("Nota conclusiva (NTA1)", "«Segnalazione risolta con colloquio tra le parti.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` clicca su «Conferma chiusura» (e viene verificata la chiamata diretta API).],
  oracolo: [
    - *UI:* alert `[data-testid="errore-validazione-chiusura"]` (`role="alert"`): «Seleziona un esito finale prima di procedere alla chiusura.»; modale aperto e nota inserita preservata.
    - *API:* nessuna chiamata dal form; su chiamata diretta `POST pratica-chiudi` con `esito` mancante: HTTP `400` `{ error: { codice: "ESITO_NON_SELEZIONATO", messaggio: "Selezionare un esito finale prima di chiudere la pratica." } }`.
    - *Postcondizioni:* `pratica.stato_corrente` resta `IN_LAVORAZIONE` (`sola_lettura = false`), 0 righe in `esito_pratica`, `storico_transizione` e `notifica`.
    - *Criterio Pass/Fail:* `PASS` se la guardia `[esito definito]` (`STD_01`) blocca UI e API senza modifiche DB; `FAIL` (`S2` se consente chiusura senza esito).
  ],
)

#test-case(
  id: "TC-SYS-312",
  titolo: "Errore validazione: esito NON_PROCEDIBILE privo di nota motivata obbligatoria",
  test-frame: "TF_CHI_12: STP1, ESI3, NTA3, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2` e apre il modale di chiusura su una pratica in `IN_LAVORAZIONE`.],
  azione-input: [Il `CDF` seleziona `NON_PROCEDIBILE` senza compilare la nota motivata:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Esito (ESI3)", "`NON_PROCEDIBILE` (`[PROPERTY: esito_non_procedibile]`)"),
    ("Nota conclusiva (NTA3)", "Campo vuoto o soli spazi (`[IF: esito_non_procedibile]`, `[ERROR]`)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` clicca su «Conferma chiusura» (e viene verificata la chiamata diretta API).],
  oracolo: [
    - *UI:* alert `[data-testid="errore-validazione-chiusura"]` (`role="alert"`): «Per l'esito "Non procedibile" è obbligatorio inserire una nota conclusiva motivata.»; modale aperto e selezione esito preservata.
    - *API:* nessuna chiamata dal form; su chiamata diretta `POST pratica-chiudi`: HTTP `400` `{ error: { codice: "NOTA_OBBLIGATORIA_NON_PROCEDIBILE", messaggio: "Per l’esito \"Non procedibile\" è obbligatorio inserire una nota conclusiva motivata." } }`.
    - *Postcondizioni:* `pratica.stato_corrente` resta `IN_LAVORAZIONE`, 0 righe in `esito_pratica`, `storico_transizione` e `notifica`.
    - *Criterio Pass/Fail:* `PASS` se il vincolo `SC_CDF_03` blocca sia UI sia API senza effetti collaterali; `FAIL` (`S2` se chiude `NON_PROCEDIBILE` senza motivazione).
  ],
)

#test-case(
  id: "TC-SYS-313",
  titolo: "Violazione RBAC/RLS: tentativo di chiusura con ruolo UTENTE",
  test-frame: "TF_CHI_13: STP1, ESI1, NTA1, RUO2, AUD1, NOT1",
  precondizione: [Esiste una pratica in `IN_LAVORAZIONE`. La richiesta verso `pratica-chiudi` viene eseguita con il token JWT dell'utente `giulia.rossi@studenti.unisa.it` (`UTENTE`).],
  azione-input: [Viene inviata una richiesta di chiusura con ruolo non autorizzato:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Esito (ESI1)", "`RISOLTA_PROCEDURA_INFORMALE`"),
    ("Nota conclusiva (NTA1)", "«Segnalazione risolta.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO2)", "`giulia.rossi@studenti.unisa.it` (`UTENTE`, `[ERROR]`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Viene inviata la chiamata HTTP `POST pratica-chiudi` con il JWT `UTENTE`.],
  oracolo: [
    - *UI:* l'area CDF e il modale di chiusura non sono accessibili al ruolo `UTENTE`.
    - *API:* `POST pratica-chiudi` risponde HTTP `403` `{ error: { codice: "RUOLO_NON_AUTORIZZATO", ... } }`.
    - *Postcondizioni:* `pratica` resta `IN_LAVORAZIONE` (`sola_lettura = false`), 0 righe in `esito_pratica`, `storico_transizione` e `notifica`; policy RLS _default-deny_ intatte (`RNF_S_01`).
    - *Criterio Pass/Fail:* `PASS` se la richiesta viene negata con `403` senza mutazioni; `FAIL` (`S1` critico/bloccante su qualsiasi bypass RBAC/RLS).
  ],
)

#test-case(
  id: "TC-SYS-314",
  titolo: "Errore sicurezza: nota conclusiva in chiaro o con IV non valido",
  test-frame: "TF_CHI_14: STP1, ESI1, NTA4, RUO1, AUD1, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2`; la pratica è in `IN_LAVORAZIONE`. Il payload inviato a `pratica-chiudi` è alterato con nota priva di IV valido a 96 bit (lunghezza ≠ 16 Base64) o versione algoritmo non conforme.],
  azione-input: [Viene trasmesso un payload con nota non conforme al formato cifrato:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Esito (ESI1)", "`RISOLTA_PROCEDURA_INFORMALE`"),
    ("Nota conclusiva (NTA4)", "Nota in chiaro oppure priva di IV valido a 96 bit (`[ERROR]`)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [La richiesta alterata viene inviata all'endpoint `pratica-chiudi`.],
  oracolo: [
    - *UI:* alert `[data-testid="errore-server-chiusura"]` (`role="alert"`) nel modale senza chiudere la pratica.
    - *API:* `POST pratica-chiudi` risponde HTTP `400` `{ error: { codice: "PAYLOAD_NOTA_NON_VALIDO", messaggio: "La nota conclusiva cifrata deve includere payload e IV valido a 96 bit." } }`.
    - *Postcondizioni:* `pratica` resta `IN_LAVORAZIONE`, 0 righe in `esito_pratica`, `storico_transizione` e `notifica`; nessun testo in chiaro persistito (`RNF_A_01`).
    - *Criterio Pass/Fail:* `PASS` se il server risponde `400` senza salvare la nota; `FAIL` (`S1` critico/bloccante se accetta nota non conforme o in chiaro).
  ],
)

#test-case(
  id: "TC-SYS-315",
  titolo: "Rollback ACID su errore simulato di scrittura dell'Audit Log durante la chiusura",
  test-frame: "TF_CHI_15: STP1, ESI1, NTA1, RUO1, AUD2, NOT1",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2`; la pratica è in `IN_LAVORAZIONE`. Una fixture forza in errore `rpc_registra_voce_audit`.],
  azione-input: [Il `CDF` compila la chiusura con Audit Log in errore:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Esito (ESI1)", "`RISOLTA_PROCEDURA_INFORMALE`"),
    ("Nota conclusiva (NTA1)", "«Segnalazione risolta con colloquio tra le parti.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD2)", "`rpc_registra_voce_audit` forzata in errore (`[ERROR]`)"),
    ("Gestore Notifiche (NOT1)", "Operativo"),
  ),
  azione-finale: [Il `CDF` clicca su «Conferma chiusura».],
  oracolo: [
    - *UI:* alert `[data-testid="errore-server-chiusura"]` (`role="alert"`): «Impossibile completare la chiusura auditata della pratica.»; pratica ancora aperta.
    - *API:* `POST pratica-chiudi` risponde HTTP `500` `{ error: { codice: "ERRORE_AUDIT_O_PERSISTENZA", messaggio: "Impossibile completare la chiusura auditata della pratica." } }`.
    - *Postcondizioni:* *rollback transazionale ACID completo* (`DPD_Pharos` v1.0, `RNF_L_02`): `pratica.stato_corrente` resta `IN_LAVORAZIONE` (`sola_lettura = false`), 0 righe in `esito_pratica`, `storico_transizione`, `voce_audit` e `notifica`.
    - *Criterio Pass/Fail:* `PASS` se HTTP `500` e rollback integrale sono verificati; `FAIL` (`S1` critico/bloccante se la pratica risulta `CHIUSA` senza voce audit).
  ],
)

#test-case(
  id: "TC-SYS-316",
  titolo: "Chiusura formale con errore temporaneo del servizio notifiche (guasto isolato)",
  test-frame: "TF_CHI_16: STP1, ESI1, NTA1, RUO1, AUD1, NOT2",
  precondizione: [Il `CDF` è autenticato con MFA TOTP `aal2`; la pratica è in `IN_LAVORAZIONE`. L'endpoint `notifica-invia-cieca` è simulato in errore HTTP `500`.],
  azione-input: [Il `CDF` compila la chiusura con il servizio notifiche degradato:],
  input-rows: (
    ("Stato pratica (STP1)", "`IN_LAVORAZIONE`"),
    ("Esito (ESI1)", "`RISOLTA_PROCEDURA_INFORMALE`"),
    ("Nota conclusiva (NTA1)", "«Segnalazione risolta con colloquio tra le parti.» (cifrata E2EE)"),
    ("Ruolo sessione (RUO1)", "`elena.bianchi@unisa.it` (`CDF`, MFA `aal2`)"),
    ("Gestore Audit Log (AUD1)", "Operativo"),
    ("Gestore Notifiche (NOT2)", "`notifica-invia-cieca` simulata in errore `500` (`[ERROR]` isolato)"),
  ),
  azione-finale: [Il `CDF` clicca su «Conferma chiusura».],
  oracolo: [
    - *UI:* modale chiuso; conferma «Pratica chiusa formalmente in sola lettura. L’invio della notifica all’utente non è al momento disponibile.» (oppure conferma notifica riservata se riesce il fallback DB in-app).
    - *API:* `POST pratica-chiudi` risponde comunque HTTP `200` `RispostaChiusuraDto` con `statoCorrente: "CHIUSA"`, `solaLettura: true`, `auditId` valorizzato e `notificaInviata: false` (o `true` su fallback DB riuscito).
    - *Postcondizioni:* chiusura, `esito_pratica`, `storico_transizione` e `voce_audit` (`OK`) consolidati senza rollback (`DPD_Pharos` v1.0, isolamento _Observer_); errore gestito con fallback/log privo di PII.
    - *Criterio Pass/Fail:* `PASS` se la pratica è chiusa in sola lettura con audit integro nonostante il guasto notifiche; `FAIL` (`S2` se il guasto provoca rollback o `500` bloccante).
  ],
)
