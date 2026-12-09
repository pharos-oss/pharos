#import "../../../templates/common.typ": table-style, palette-primary
#import "../../util/test_case.typ": test-case

== Area: Invio segnalazione <area_invio>

Questa sezione formalizza i parametri, le categorie, i codici di scelta, i vincoli, i 12 Test Frame completi (`TF_INV_01`--`TF_INV_12`) e le corrispondenti 12 schede di caso di test di sistema (`TC-SYS-101`--`TC-SYS-112`) con le relative *Input e Output specifications* per la composizione e l'inoltro cifrato End-to-End di una segnalazione al CDF (`FT_04`, flusso `[F3]`).

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD_Pharos` v1.3 (`RF_GU_05`, `RF_GU_04`, `RNF_A_01`, `RNF_U_02`, `UC_03`, `SC_U_01`, `SC_U_06`), `SDD_Pharos` v1.5 (`CD_02_01`), `STD_01`, `DPD_Pharos` v1.0 (_Observer_), `TP_Pharos` v0.4, `ADR-002` (`FT_04`).

- *Firma SDD e componenti MVP:*

  - Classe (`MO_GU` - `GestoreSegnalazione`):
    ```ts
    inviaSegnalazione(
      datiCifrati: Byte[],
      metadati: MetadatoStatistico,
      allegati: List<Allegato>
    ): Segnalazione
    ```
    Il payload `datiCifrati` è prodotto lato client da `GestoreCifraturaClient.cifraE2EE` e comprende descrizione ed eventi del diario selezionati; `tipologia` e `componenteAccademica` viaggiano in `metadati`. `eventiIds` e `bozzaId` descrivono il contesto di composizione lato client (`ArchivioOfflineLocale`) e non sono argomenti del metodo.

  - Componenti implementativi MVP: caricamento diretto dei blob cifrati sul bucket privato Supabase Storage `allegati-segnalazioni` con percorso opaco `<owner_id>/<uuid>.enc` (`CaricatoreAllegatiSupabase`, in sostituzione della Edge Function `allegati-prepara-upload` originariamente ipotizzata in `ADR-002`/`TPD`), Edge Function `invia-segnalazione` (`POST`) e RPC atomica `rpc_invia_segnalazione` (che inserisce anche la notifica cieca `NUOVA_SEGNALAZIONE` per ogni `CDF` attivo).

- *Pre-condizioni generali:* database inizializzato tramite `supabase db reset` (`supabase/seed.sql`, cfr. @specifiche_input); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`, UUID `10000000-0000-4000-8000-000000000001`, password `PharosTest2026!`) autenticato con Diario cifrato sbloccato (`DiarioDemo2026!`); chiave pubblica `CDF` attiva `cdf-key-2026-v1` caricata nel client (`VITE_CDF_PUBLIC_KEY_SPKI`); segnalazione avviata da stato `[*]` o da bozza cifrata `BOZZA` (`STD_01`, `RF_GU_04`).

- *Post-condizioni nominali:* transizione atomica alla creazione della pratica in stato `INVIATA` (`[*] --> Inviata` o `Bozza --> Inviata` in `STD_01`, con `entry / assegnaCodice()` e `entry / notificaCDF()`); persistenza del payload cifrato e associazione degli eventi e degli allegati cifrati su bucket privato `allegati-segnalazioni` con nomi UUID opachi; creazione atomica del record anonimo `MetadatoStatistico` privo di chiavi esterne verso utente o pratica; eliminazione dell'eventuale bozza (`bozzaId`); emissione di notifica cieca `NUOVA_SEGNALAZIONE` verso i `CDF` attivi.

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #table(
    columns: (16%, 24%, 44%, 16%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Parametro / Ambiente*],
      [*Categoria*],
      [*Scelte (con codice)*],
      [*Vincoli*],
    ),
    [*`tipologia`* \ _(in `metadati`)_],
    [Selezione della tipologia di segnalazione (`ENUM`)],
    [
      - `TIP1`: Valida (selezionata tra le 8 tipologie `ENUM` ammesse)
      - `TIP2`: Non selezionata (`null`)
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`descrizione`* \ _(in `datiCifrati`)_],
    [Contenuto testuale della descrizione (`trim().length >= 10`)],
    [
      - `DES1`: Compilata (≥ 10 caratteri, cifrata con `DEK_Pratica`)
      - `DES2`: Vuota, soli spazi o inferiore a 10 caratteri
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`eventiIds`*],
    [Cardinalità e stato degli eventi del diario allegati (`UUID[]`)],
    [
      - `EVE1`: Nessun evento (`0` elementi, `[]`)
      - `EVE2`: Un solo evento valido (`1` elemento)
      - `EVE3`: Più eventi validi (`> 1` elementi)
      - `EVE4`: Almeno un evento già associato a un'altra segnalazione
    ],
    [
      - --
      - `[PROPERTY: ha_eventi]`
      - `[PROPERTY: ha_eventi]`
      - `[ERROR]`
    ],
    [*Allegati degli eventi*],
    [Presenza e conformità dei file allegati (`RNF_U_02`, 1 B – 50 MiB)],
    [
      - `ALL1`: Nessun allegato (`[]`)
      - `ALL2`: Almeno un allegato valido (MIME ammesso, ≤ `52_428_800` B)
      - `ALL3`: Almeno un allegato non conforme (MIME vietato, 0 B o > 50 MiB)
    ],
    [
      - --
      - `[IF: ha_eventi]`
      - `[IF: ha_eventi]`, `[ERROR]`
    ],
    [*Cifratura payload*],
    [Forma di `datiCifrati` ricevuto dal server (`verificaTransitoCifrato`)],
    [
      - `CIF1`: Payload cifrato E2EE (`AES-256-GCM`, `iv` 16 char Base64)
      - `CIF2`: Payload in chiaro o non conforme al formato cifrato
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`bozzaId`*],
    [Origine della compilazione (`STD_01`, `UUID v4 | null`)],
    [
      - `ORI1`: Nuova segnalazione (`bozzaId == null`, da `[*]`)
      - `ORI2`: Bozza salvata riaperta (`bozzaId != null`, da `Bozza`)
    ],
    [
      - --
      - `[SINGLE]`
    ],
    [*Canale di persistenza* \ _(ambiente)_],
    [Esito della chiamata verso backend / database],
    [
      - `CAN1`: Persistenza completata (`2xx`)
      - `CAN2`: Errore di rete o server (`5xx`)
    ],
    [
      - --
      - `[ERROR]`
    ],
  )
]

Il vincolo `[IF: ha_eventi]` impedisce combinazioni inconsistenti prive di eventi ma con allegati, mentre `[SINGLE]` su `ORI2` evita di moltiplicare la riapertura della bozza per tutte le combinazioni di `eventi × allegati`. Il prodotto cartesiano filtrato delle scelte valide genera 5 frame nominali da segnalazione nuova (`TF_INV_01`--`TF_INV_05`) più 1 frame `[SINGLE]` da bozza (`TF_INV_06`); ciascuna delle 6 scelte `[ERROR]` è esercitata singolarmente mantenendo valide tutte le altre scelte (_Single-Error partitioning_, `TF_INV_07`--`TF_INV_12`, con `EVE2` in `TF_INV_12` per soddisfare `[IF: ha_eventi]`). Ogni Test Frame elenca *tutte e 7 le scelte*, una per categoria.

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #set table.cell(breakable: false)
  #table(
    columns: (14%, 46%, 24%, 16%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Codice TF*],
      [*Test Frame (tutte le 7 scelte)*],
      [*Tipologia / Vincolo*],
      [*Test Case*],
    ),
    [*`TF_INV_01`*], [`TIP1, DES1, EVE1, ALL1, CIF1, ORI1, CAN1`], [Nominale (0 eventi)], [`TC-SYS-101`],
    [*`TF_INV_02`*], [`TIP1, DES1, EVE2, ALL1, CIF1, ORI1, CAN1`], [Nominale (1 evento, no allegati)], [`TC-SYS-102`],
    [*`TF_INV_03`*], [`TIP1, DES1, EVE2, ALL2, CIF1, ORI1, CAN1`], [Nominale (1 evento + allegati)], [`TC-SYS-103`],
    [*`TF_INV_04`*], [`TIP1, DES1, EVE3, ALL1, CIF1, ORI1, CAN1`], [Nominale (>1 eventi, no allegati)], [`TC-SYS-104`],
    [*`TF_INV_05`*], [`TIP1, DES1, EVE3, ALL2, CIF1, ORI1, CAN1`], [Nominale (>1 eventi + allegati)], [`TC-SYS-105`],
    [*`TF_INV_06`*], [`TIP1, DES1, EVE2, ALL2, CIF1, ORI2, CAN1`], [Nominale (`[SINGLE]` bozza)], [`TC-SYS-106`],
    [*`TF_INV_07`*], [`TIP2, DES1, EVE1, ALL1, CIF1, ORI1, CAN1`], [Errore (`TIP2 [ERROR]`)], [`TC-SYS-107`],
    [*`TF_INV_08`*], [`TIP1, DES2, EVE1, ALL1, CIF1, ORI1, CAN1`], [Errore (`DES2 [ERROR]`)], [`TC-SYS-108`],
    [*`TF_INV_09`*], [`TIP1, DES1, EVE4, ALL1, CIF1, ORI1, CAN1`], [Errore (`EVE4 [ERROR]`)], [`TC-SYS-109`],
    [*`TF_INV_10`*], [`TIP1, DES1, EVE1, ALL1, CIF1, ORI1, CAN2`], [Errore (`CAN2 [ERROR]`)], [`TC-SYS-110`],
    [*`TF_INV_11`*], [`TIP1, DES1, EVE1, ALL1, CIF2, ORI1, CAN1`], [Errore (`CIF2 [ERROR]`)], [`TC-SYS-111`],
    [*`TF_INV_12`*], [`TIP1, DES1, EVE2, ALL3, CIF1, ORI1, CAN1`], [Errore (`ALL3 [ERROR]`)], [`TC-SYS-112`],
  )
]

=== Schede dei casi di test di sistema (`TC-SYS-101`--`TC-SYS-112`)

#test-case(
  id: "TC-SYS-101",
  titolo: "Invio segnalazione nuova con 0 eventi e nessun allegato",
  test-frame: "TF_INV_01: TIP1, DES1, EVE1, ALL1, CIF1, ORI1, CAN1",
  precondizione: [DB inizializzato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`, UUID `10000000-0000-4000-8000-000000000001`, password `PharosTest2026!`) autenticato con Diario sbloccato (`DiarioDemo2026!`), chiave pubblica CDF `cdf-key-2026-v1` attiva, `IndexedDB` privo di bozze aperte e vista «Nuova segnalazione» attiva. Stack Supabase e Mailpit operativi.],
  azione-input: [L'utente compila il modulo di segnalazione con i seguenti valori tipizzati:],
  input-rows: (
    ("Tipologia (TIP1)", "`ENUM`: `MOLESTIE_MORALI_MOBBING`; componente accademica: `STUDENTE`"),
    ("Descrizione (DES1)", "`string` (66 char ≥ 10): «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE1)", "`eventiSelezionatiIds = []` (`UUID[]`, `0` elementi)"),
    ("Allegati (ALL1)", "`allegatiAggiuntivi = []` (nessun `File` selezionato)"),
    ("Cifratura payload (CIF1)", "Web Crypto attivo (`E2EE-AES256GCM-RSAOAEP-SHA256-v1`, `iv` 16 char Base64)"),
    ("Origine (ORI1)", "`idBozza = null` (avvio da «Nuova segnalazione»)"),
    ("Canale di persistenza (CAN1)", "Nessun mock: `POST /functions/v1/invia-segnalazione` reale (`2xx`)"),
  ),
  azione-finale: [L'utente clicca su «Rivedi e invia segnalazione» per aprire il riepilogo pre-invio.],
  passi-extra: ("Nel dialog di riepilogo l'utente conferma l'invio definitivo della segnalazione.",),
  oracolo: [
    - *UI:* schermata «Segnalazione inoltrata con successo», badge «Inviata» e codice pratica univoco `PH-YYYY-XXXXXX` (`[data-testid="codice-pratica"]`).
    - *API:* `POST invia-segnalazione` restituisce HTTP `201` `{ idSegnalazione, idPratica, codicePratica, stato: "INVIATA", dataInvio }`; il corpo della richiesta HTTP non contiene testo in chiaro.
    - *Postcondizioni:* 1 riga in `segnalazione` (`stato = 'INVIATA'`, `payload_cifrato` opaco, `iv` a 96 bit, `eventi_diario_ids = {}`, `numero_allegati = 0`), 1 riga in `pratica` (`stato_corrente = 'INVIATA'`, `sola_lettura = false`), 1 riga in `storico_transizione` (`NULL → INVIATA`), 1 riga anonima in `metadato_statistico` priva di FK verso utente/pratica, 1 notifica cieca `NUOVA_SEGNALAZIONE` per ogni `CDF` attivo (assunzione di test: invio ammesso con `0` eventi, `SC_U_01`).
    - *Criterio Pass/Fail:* `PASS` se UI, HTTP `201`, record DB, cifratura E2EE (`RNF_A_01`) e notifica al `CDF` coincidono integralmente; `FAIL` (`S1` su perdita dati, testo in chiaro o fallimento invio).
  ],
)

#test-case(
  id: "TC-SYS-102",
  titolo: "Invio segnalazione nuova con 1 evento del Diario senza allegati",
  test-frame: "TF_INV_02: TIP1, DES1, EVE2, ALL1, CIF1, ORI1, CAN1",
  precondizione: [DB inizializzato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) autenticato con Diario sbloccato (`DiarioDemo2026!`) contenente l'evento libero `E1` (`eeeeeeee-eeee-4eee-8eee-000000000001`, privo di allegati e non associato ad altre segnalazioni); vista «Nuova segnalazione» attiva.],
  azione-input: [L'utente compila il modulo e seleziona l'evento `E1`:],
  input-rows: (
    ("Tipologia (TIP1)", "`ENUM`: `MOLESTIE_MORALI_MOBBING`; componente accademica: `STUDENTE`"),
    ("Descrizione (DES1)", "`string` (66 char ≥ 10): «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE2)", "`UUID[]` (`1` elemento): `[eeeeeeee-eeee-4eee-8eee-000000000001]` (`E1`)"),
    ("Allegati (ALL1)", "`allegatiAggiuntivi = []` (nessun `File` selezionato)"),
    ("Cifratura payload (CIF1)", "Web Crypto attivo (`E2EE-AES256GCM-RSAOAEP-SHA256-v1`, `iv` 16 char Base64)"),
    ("Origine (ORI1)", "`idBozza = null` (nuova segnalazione)"),
    ("Canale di persistenza (CAN1)", "Chiamata reale `POST /functions/v1/invia-segnalazione` (`2xx`)"),
  ),
  azione-finale: [L'utente clicca su «Rivedi e invia segnalazione».],
  passi-extra: ("Nel riepilogo verifica `numeroEventiDiario = 1` e conferma l'invio definitivo.",),
  oracolo: [
    - *UI:* conferma «Segnalazione inoltrata con successo», badge «Inviata» e codice pratica `PH-YYYY-XXXXXX`.
    - *API:* HTTP `201` con `stato: "INVIATA"` e `codicePratica`; corpo richiesta privo di contenuti dell'evento «E1» in chiaro.
    - *Postcondizioni:* come `TC-SYS-101`, con `segnalazione.eventi_diario_ids = [id_E1]` e contenuto di «E1» incluso esclusivamente nel `payload_cifrato` E2EE; `metadato_statistico` anonimo e notifica `NUOVA_SEGNALAZIONE` ai `CDF` attivi.
    - *Criterio Pass/Fail:* `PASS` se la pratica è creata, «E1» è associato e nessun dato in chiaro transita su rete/DB; `FAIL` (`S1` su esposizione in chiaro o mancata associazione evento).
  ],
)

#test-case(
  id: "TC-SYS-103",
  titolo: "Invio segnalazione nuova con 1 evento e allegati conformi",
  test-frame: "TF_INV_03: TIP1, DES1, EVE2, ALL2, CIF1, ORI1, CAN1",
  precondizione: [DB inizializzato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) autenticato con Diario sbloccato contenente l'evento libero `E1` (`eeeeeeee-eeee-4eee-8eee-000000000001`); fixture locali pronte (`testimonianza.pdf` e `screenshot.png`); vista «Nuova segnalazione» attiva.],
  azione-input: [L'utente compila il modulo, seleziona `E1` e allega due file conformi (`RNF_U_02`):],
  input-rows: (
    ("Tipologia (TIP1)", "`ENUM`: `MOLESTIE_MORALI_MOBBING`; componente accademica: `STUDENTE`"),
    ("Descrizione (DES1)", "`string` (66 char ≥ 10): «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE2)", "`UUID[]` (`1` elemento): `[eeeeeeee-eeee-4eee-8eee-000000000001]` (`E1`)"),
    ("Allegati (ALL2)", "`testimonianza.pdf` (`application/pdf`, `204_800` B) + `screenshot.png` (`image/png`, `1_048_576` B), entrambi ≤ `52_428_800` B"),
    ("Cifratura payload (CIF1)", "Web Crypto attivo (`AES-256-GCM` + `RSA-OAEP` su payload e binari allegati)"),
    ("Origine (ORI1)", "`idBozza = null` (nuova segnalazione)"),
    ("Canale di persistenza (CAN1)", "Upload reale su Storage privato `allegati-segnalazioni` + `POST invia-segnalazione` (`2xx`)"),
  ),
  azione-finale: [L'utente clicca su «Rivedi e invia segnalazione».],
  passi-extra: ("Nel riepilogo verifica `numeroEventiDiario = 1` e `numeroAllegatiTotali = 2`, poi conferma l'invio.",),
  oracolo: [
    - *UI:* conferma «Segnalazione inoltrata con successo», badge «Inviata» e codice pratica `PH-YYYY-XXXXXX`.
    - *API:* upload cifrati `200` su bucket privato `allegati-segnalazioni` (`application/octet-stream`) + `POST invia-segnalazione` HTTP `201` (`stato: "INVIATA"`).
    - *Postcondizioni:* come `TC-SYS-102`; su bucket `allegati-segnalazioni` sono presenti 2 oggetti `<owner_id>/<uuid>.enc` cifrati (byte opachi) e in `allegato_segnalazione` risultano 2 righe con `iv`, `dek_cifrata_cdf` e `storage_path` UUID opaco (nessun `nomeFile` né `mimeType` originale nei metadati indicizzati); `numero_allegati = 2`.
    - *Criterio Pass/Fail:* `PASS` se tutti i file sono cifrati con nomi UUID opachi e collegati alla segnalazione; `FAIL` (`S1` se file o nomi originali risultano in chiaro su Storage/DB, `S2` se `numero_allegati` o riferimenti sono errati).
  ],
)

#test-case(
  id: "TC-SYS-104",
  titolo: "Invio segnalazione nuova con più eventi del Diario senza allegati",
  test-frame: "TF_INV_04: TIP1, DES1, EVE3, ALL1, CIF1, ORI1, CAN1",
  precondizione: [DB inizializzato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) autenticato con Diario sbloccato contenente gli eventi liberi `E1`, `E2` (da seed) e `E3` (`eeeeeeee-eeee-4eee-8eee-000000000003`, inserito tramite fixture/UI Diario), tutti privi di allegati; vista «Nuova segnalazione» attiva.],
  azione-input: [L'utente compila il modulo e seleziona i 3 eventi del Diario:],
  input-rows: (
    ("Tipologia (TIP1)", "`ENUM`: `MOLESTIE_MORALI_MOBBING`; componente accademica: `STUDENTE`"),
    ("Descrizione (DES1)", "`string` (66 char ≥ 10): «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE3)", "`UUID[]` (`3` elementi): `E1`, `E2`, `E3` (`eeeeeeee-eeee-4eee-8eee-000000000001..03`)"),
    ("Allegati (ALL1)", "`allegatiAggiuntivi = []` (nessun `File` selezionato)"),
    ("Cifratura payload (CIF1)", "Web Crypto attivo (`E2EE-AES256GCM-RSAOAEP-SHA256-v1`, `iv` 16 char Base64)"),
    ("Origine (ORI1)", "`idBozza = null` (nuova segnalazione)"),
    ("Canale di persistenza (CAN1)", "Chiamata reale `POST /functions/v1/invia-segnalazione` (`2xx`)"),
  ),
  azione-finale: [L'utente clicca su «Rivedi e invia segnalazione».],
  passi-extra: ("Nel riepilogo verifica i 3 eventi elencati e conferma l'invio definitivo.",),
  oracolo: [
    - *UI:* conferma «Segnalazione inoltrata con successo», badge «Inviata» e codice pratica `PH-YYYY-XXXXXX`.
    - *API:* HTTP `201` con `stato: "INVIATA"`; nessuna esposizione in chiaro dei testi degli eventi nella richiesta.
    - *Postcondizioni:* come `TC-SYS-101`, con `segnalazione.eventi_diario_ids` contenente tutti e 3 gli UUID (`[id_E1, id_E2, id_E3]`), `numero_allegati = 0`, `metadato_statistico` anonimo e notifica `NUOVA_SEGNALAZIONE` ai `CDF` attivi.
    - *Criterio Pass/Fail:* `PASS` se tutti e 3 gli eventi risultano associati e cifrati nel fascicolo; `FAIL` (`S1` su perdita parziale di eventi o testo in chiaro).
  ],
)

#test-case(
  id: "TC-SYS-105",
  titolo: "Invio segnalazione nuova con più eventi e allegati conformi",
  test-frame: "TF_INV_05: TIP1, DES1, EVE3, ALL2, CIF1, ORI1, CAN1",
  precondizione: [DB inizializzato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) autenticato con Diario sbloccato contenente gli eventi liberi `E1`, `E2` ed `E3`; fixture locali `testimonianza.pdf` e `screenshot.png` disponibili; vista «Nuova segnalazione» attiva.],
  azione-input: [L'utente compila il modulo, seleziona `E1`, `E2`, `E3` e allega i file conformi:],
  input-rows: (
    ("Tipologia (TIP1)", "`ENUM`: `MOLESTIE_MORALI_MOBBING`; componente accademica: `STUDENTE`"),
    ("Descrizione (DES1)", "`string` (66 char ≥ 10): «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE3)", "`UUID[]` (`3` elementi): `E1`, `E2`, `E3` (`eeeeeeee-eeee-4eee-8eee-000000000001..03`)"),
    ("Allegati (ALL2)", "`testimonianza.pdf` (`application/pdf`, `204_800` B) + `screenshot.png` (`image/png`, `1_048_576` B)"),
    ("Cifratura payload (CIF1)", "Web Crypto attivo (`AES-256-GCM` + `RSA-OAEP` su payload e allegati)"),
    ("Origine (ORI1)", "`idBozza = null` (nuova segnalazione)"),
    ("Canale di persistenza (CAN1)", "Upload su Storage `allegati-segnalazioni` + `POST invia-segnalazione` (`2xx`)"),
  ),
  azione-finale: [L'utente clicca su «Rivedi e invia segnalazione».],
  passi-extra: ("Nel riepilogo verifica 3 eventi e 2 allegati, poi conferma l'invio definitivo.",),
  oracolo: [
    - *UI:* conferma «Segnalazione inoltrata con successo», badge «Inviata» e codice pratica `PH-YYYY-XXXXXX`.
    - *API:* upload cifrati `200` su Storage privato + `POST invia-segnalazione` HTTP `201` (`stato: "INVIATA"`).
    - *Postcondizioni:* `segnalazione.eventi_diario_ids` contiene tutti e 3 gli UUID, tutti gli allegati risultano cifrati su `allegati-segnalazioni/<owner_id>/<uuid>.enc` e registrati in `allegato_segnalazione` senza metadati in chiaro, `metadato_statistico` anonimo creato e notifica `NUOVA_SEGNALAZIONE` emessa.
    - *Criterio Pass/Fail:* `PASS` se eventi, allegati cifrati, metadati anonimi e notifica coincidono integralmente; `FAIL` (`S1` su perdita evidenze o esposizione in chiaro).
  ],
)

#test-case(
  id: "TC-SYS-106",
  titolo: "Invio segnalazione da bozza cifrata riaperta",
  test-frame: "TF_INV_06: TIP1, DES1, EVE2, ALL2, CIF1, ORI2, CAN1",
  precondizione: [DB inizializzato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) autenticato con Diario sbloccato; in `IndexedDB` (`ArchivioOfflineLocale`) esiste una bozza cifrata in stato `BOZZA` (`idBozza = bbbbbbbb-bbbb-4bbb-8bbb-000000000001`, `RF_GU_04`) con tipologia `MOLESTIE_MORALI_MOBBING`, componente `STUDENTE`, descrizione valida ed evento `E1`; l'utente la riapre dall'elenco bozze e riseleziona i binari allegati.],
  azione-input: [L'utente verifica i dati caricati dalla bozza riaperta e allega i binari conformi:],
  input-rows: (
    ("Tipologia (TIP1)", "`ENUM`: `MOLESTIE_MORALI_MOBBING`; componente: `STUDENTE` (caricati da bozza)"),
    ("Descrizione (DES1)", "`string` (66 char ≥ 10): «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE2)", "`UUID[]` (`1` elemento): `[eeeeeeee-eeee-4eee-8eee-000000000001]` (`E1`)"),
    ("Allegati (ALL2)", "`testimonianza.pdf` (`application/pdf`, `204_800` B) + `screenshot.png` (`image/png`, `1_048_576` B)"),
    ("Cifratura payload (CIF1)", "Web Crypto attivo (`E2EE-AES256GCM-RSAOAEP-SHA256-v1`)"),
    ("Origine (ORI2)", "`idBozza = bbbbbbbb-bbbb-4bbb-8bbb-000000000001` (`UUID v4`, `[SINGLE]`)"),
    ("Canale di persistenza (CAN1)", "Upload su Storage `allegati-segnalazioni` + `POST invia-segnalazione` (`2xx`)"),
  ),
  azione-finale: [L'utente clicca su «Rivedi e invia segnalazione».],
  passi-extra: ("Nel riepilogo conferma l'invio definitivo della bozza (`Bozza --> Inviata`).",),
  oracolo: [
    - *UI:* conferma «Segnalazione inoltrata con successo», badge «Inviata», codice pratica `PH-YYYY-XXXXXX`; la bozza scompare dall'elenco bozze.
    - *API:* `POST invia-segnalazione` (con `idBozza`) restituisce HTTP `201` (`stato: "INVIATA"`).
    - *Postcondizioni:* pratica creata in stato `INVIATA` (`Bozza --> Inviata`) con payload e allegati cifrati su Storage privato, `metadato_statistico` anonimo e notifica al `CDF`; record della bozza eliminato da `IndexedDB` (`ArchivioOfflineLocale`) ed eventuale `bozza_segnalazione` remota.
    - *Criterio Pass/Fail:* `PASS` se la pratica è creata e la bozza non è più presente né in locale né sul DB; `FAIL` (`S2` se la bozza residua duplicata dopo l'invio, `S1` se l'invio fallisce o espone dati in chiaro).
  ],
)

#test-case(
  id: "TC-SYS-107",
  titolo: "Errore validazione: invio segnalazione senza tipologia selezionata",
  test-frame: "TF_INV_07: TIP2, DES1, EVE1, ALL1, CIF1, ORI1, CAN1",
  precondizione: [DB inizializzato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) autenticato con Diario sbloccato (`DiarioDemo2026!`) nella vista «Nuova segnalazione».],
  azione-input: [L'utente compila il modulo omettendo la selezione di `tipologia`:],
  input-rows: (
    ("Tipologia (TIP2)", "`null` / `\"\"` — nessuna voce selezionata (`[ERROR]`); componente: `STUDENTE`"),
    ("Descrizione (DES1)", "`string` (66 char ≥ 10): «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE1)", "`eventiSelezionatiIds = []` (`0` elementi)"),
    ("Allegati (ALL1)", "`allegatiAggiuntivi = []`"),
    ("Cifratura payload (CIF1)", "Web Crypto attivo"),
    ("Origine (ORI1)", "`idBozza = null`"),
    ("Canale di persistenza (CAN1)", "Backend operativo"),
  ),
  azione-finale: [L'utente clicca su «Rivedi e invia segnalazione» senza selezionare la tipologia.],
  oracolo: [
    - *UI:* blocco dell'invio con errore accessibile (`#err-tipologia`, `role="alert"`): «Selezionare una tipologia di segnalazione valida.»; la descrizione e gli altri campi restano invariati nel modulo.
    - *API:* nessuna chiamata HTTP inviata a `invia-segnalazione` (su chiamata API diretta: HTTP `400` `{ error: "Tipologia di segnalazione non valida." }`).
    - *Postcondizioni:* 0 righe create in `segnalazione`, `pratica`, `storico_transizione`, `metadato_statistico` e `notifica`.
    - *Criterio Pass/Fail:* `PASS` se blocco, diagnostica accessibile, preservazione dati e assenza di scritture DB sono soddisfatti; `FAIL` (`S2` se il modulo consente l'invio, `S3` se il messaggio è assente pur bloccando).
  ],
)

#test-case(
  id: "TC-SYS-108",
  titolo: "Errore validazione: invio segnalazione con descrizione vuota o inferiore a 10 caratteri",
  test-frame: "TF_INV_08: TIP1, DES2, EVE1, ALL1, CIF1, ORI1, CAN1",
  precondizione: [DB inizializzato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) autenticato con Diario sbloccato nella vista «Nuova segnalazione».],
  azione-input: [L'utente compila il modulo inserendo una descrizione non valida (casi limite `0` char, soli spazi, `9` char):],
  input-rows: (
    ("Tipologia (TIP1)", "`ENUM`: `MOLESTIE_MORALI_MOBBING`; componente accademica: `STUDENTE`"),
    ("Descrizione (DES2)", "`\"\"` (0 char); varianti limite: `\"     \"` (soli spazi) e `\"123456789\"` (9 char, inferiore a 10) (`[ERROR]`)"),
    ("Eventi del Diario (EVE1)", "`eventiSelezionatiIds = []` (`0` elementi)"),
    ("Allegati (ALL1)", "`allegatiAggiuntivi = []`"),
    ("Cifratura payload (CIF1)", "Web Crypto attivo"),
    ("Origine (ORI1)", "`idBozza = null`"),
    ("Canale di persistenza (CAN1)", "Backend operativo"),
  ),
  azione-finale: [L'utente clicca su «Rivedi e invia segnalazione» per ciascuna variante di `DES2`.],
  oracolo: [
    - *UI:* blocco dell'invio con errore accessibile (`#err-descrizione`, `role="alert"`): «Inserire una descrizione dei fatti di almeno 10 caratteri.»; tipologia e componente selezionate restano preservate.
    - *API:* nessuna chiamata HTTP inviata a `invia-segnalazione`.
    - *Postcondizioni:* 0 righe create in `segnalazione`, `pratica`, `metadato_statistico` o `notifica`.
    - *Criterio Pass/Fail:* `PASS` se il blocco client-side, il messaggio e l'assenza di effetti collaterali sono verificati; `FAIL` (`S2` se l'invio procede con descrizione vuota, `S3` su diagnostica imprecisa).
  ],
)

#test-case(
  id: "TC-SYS-109",
  titolo: "Errore integrità: evento del Diario già associato a un'altra pratica",
  test-frame: "TF_INV_09: TIP1, DES1, EVE4, ALL1, CIF1, ORI1, CAN1",
  precondizione: [DB inizializzato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) autenticato con Diario sbloccato; l'evento `E1` (`eeeeeeee-eeee-4eee-8eee-000000000001`) è già presente in `segnalazione.eventi_diario_ids` della pratica `PH-2026-DEMO01` (predisposto tramite fixture SQL); vista «Nuova segnalazione» attiva.],
  azione-input: [L'utente compila una nuova segnalazione selezionando l'evento `E1` già associato:],
  input-rows: (
    ("Tipologia (TIP1)", "`ENUM`: `MOLESTIE_MORALI_MOBBING`; componente accademica: `STUDENTE`"),
    ("Descrizione (DES1)", "`string` (66 char ≥ 10): «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE4)", "`UUID[]`: `[eeeeeeee-eeee-4eee-8eee-000000000001]` (`E1` già associato a `PH-2026-DEMO01`, `[ERROR]`)"),
    ("Allegati (ALL1)", "`allegatiAggiuntivi = []`"),
    ("Cifratura payload (CIF1)", "Web Crypto attivo"),
    ("Origine (ORI1)", "`idBozza = null`"),
    ("Canale di persistenza (CAN1)", "Chiamata reale `POST /functions/v1/invia-segnalazione`"),
  ),
  azione-finale: [L'utente clicca su «Rivedi e invia segnalazione» e tenta la conferma finale.],
  oracolo: [
    - *UI:* avviso di errore esplicito (`role="alert"`) che segnala l'impossibilità di associare un evento già collegato a un'altra segnalazione, preservando i campi inseriti.
    - *API:* rifiuto dell'operazione (`4xx` su `invia-segnalazione`, oppure impedimento preventivo della selezione in UI).
    - *Postcondizioni:* nessuna nuova riga creata in `segnalazione`, `pratica`, `metadato_statistico` o `notifica`; la pratica esistente e i suoi `eventi_diario_ids` restano invariati (assunzione di test: un evento è associabile a una sola segnalazione).
    - *Criterio Pass/Fail:* `PASS` se il riuso viene rifiutato senza effetti collaterali; `FAIL` (`S2`, da documentare in `TIR` qualora `rpc_invia_segnalazione` consenta l'associazione multipla verificando la sola ownership).
  ],
)

#test-case(
  id: "TC-SYS-110",
  titolo: "Errore di trasporto/server 5xx durante l'invio con salvataggio di ripiego in bozza",
  test-frame: "TF_INV_10: TIP1, DES1, EVE1, ALL1, CIF1, ORI1, CAN2",
  precondizione: [DB inizializzato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) autenticato con Diario sbloccato nella vista «Nuova segnalazione»; `IndexedDB` vuoto di bozze; intercettazione Playwright attiva su `**/functions/v1/invia-segnalazione` con risposta simulata HTTP `500`.],
  azione-input: [L'utente compila il modulo con il canale di persistenza configurato in errore `500`:],
  input-rows: (
    ("Tipologia (TIP1)", "`ENUM`: `MOLESTIE_MORALI_MOBBING`; componente accademica: `STUDENTE`"),
    ("Descrizione (DES1)", "`string` (66 char ≥ 10): «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE1)", "`eventiSelezionatiIds = []` (`0` elementi)"),
    ("Allegati (ALL1)", "`allegatiAggiuntivi = []`"),
    ("Cifratura payload (CIF1)", "Web Crypto attivo (`E2EE-AES256GCM-RSAOAEP-SHA256-v1`)"),
    ("Origine (ORI1)", "`idBozza = null`"),
    ("Canale di persistenza (CAN2)", "`page.route('**/functions/v1/invia-segnalazione')` → HTTP `500` `{ error: \"Errore interno\" }` (`[ERROR]`)"),
  ),
  azione-finale: [L'utente clicca su «Rivedi e invia segnalazione».],
  passi-extra: ("Nel riepilogo conferma l'invio, innescando la risposta `500` simulata.",),
  oracolo: [
    - *UI:* avviso non distruttivo (`role="alert"`): «Impossibile inviare la segnalazione al momento. I dati sono stati salvati al sicuro in bozza locale.»; il modulo non perde il testo inserito.
    - *API:* `POST invia-segnalazione` restituisce HTTP `500` `{ error: "Errore interno durante la registrazione della segnalazione." }`.
    - *Postcondizioni:* salvataggio automatico di ripiego in `IndexedDB` (`ArchivioOfflineLocale`, record bozza cifrato `AES-256-GCM` con `syncStatus = 'pending'` e voce accodata in `sync_queue`, `RNF_A_03`); nessuna riga creata sul DB remoto e nessuna notifica emessa al `CDF`.
    - *Criterio Pass/Fail:* `PASS` se il fallback cifrato in bozza locale riesce e nessun record remoto/notifica viene generato; `FAIL` (`S1` se i dati vengono persi o salvati in chiaro in `IndexedDB`, `S2` se manca l'avviso).
  ],
)

#test-case(
  id: "TC-SYS-111",
  titolo: "Errore sicurezza: rifiuto di payload in chiaro o non cifrato E2EE",
  test-frame: "TF_INV_11: TIP1, DES1, EVE1, ALL1, CIF2, ORI1, CAN1",
  precondizione: [DB inizializzato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) autenticato con JWT valido nella vista «Nuova segnalazione»; intercettazione di rete Playwright configurata per alterare il corpo JSON della `POST /functions/v1/invia-segnalazione` iniettando il campo proibito `descrizione` in chiaro (oppure sostituendo `payloadCifrato.iv` con stringa ≠ 16 char).],
  azione-input: [L'utente compila il modulo e il corpo HTTP viene alterato prima dell'inoltro al server:],
  input-rows: (
    ("Tipologia (TIP1)", "`ENUM`: `MOLESTIE_MORALI_MOBBING`; componente accademica: `STUDENTE`"),
    ("Descrizione (DES1)", "`string` (66 char ≥ 10): «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE1)", "`eventiSelezionatiIds = []` (`0` elementi)"),
    ("Allegati (ALL1)", "`allegatiAggiuntivi = []`"),
    ("Cifratura payload (CIF2)", "JSON alterato con campo in chiaro `\"descrizione\": \"testo in chiaro\"` o `iv: \"corto\"` (`[ERROR]`)"),
    ("Origine (ORI1)", "`idBozza = null`"),
    ("Canale di persistenza (CAN1)", "Inoltro reale verso `POST /functions/v1/invia-segnalazione`"),
  ),
  azione-finale: [L'utente conferma l'invio nel riepilogo facendo partire la richiesta alterata.],
  oracolo: [
    - *UI:* l'invio fallisce con messaggio di errore non distruttivo (`role="alert"`) senza confermare la creazione della pratica.
    - *API:* `POST invia-segnalazione` rifiuta il payload con HTTP `400` `{ error: 'Campo sensibile in chiaro non ammesso: "...". Trasmettere solo payload cifrati E2EE.' }` (oppure errore strutturale su `payloadCifrato`).
    - *Postcondizioni:* 0 righe create in `segnalazione`, `pratica`, `storico_transizione`, `metadato_statistico` e `notifica`; nessun testo in chiaro persistito su DB o log tecnici (`RNF_A_01`).
    - *Criterio Pass/Fail:* `PASS` se il server risponde `400` e non persiste alcun dato; `FAIL` (`S1` critico/bloccante se il payload in chiaro viene accettato o loggato).
  ],
)

#test-case(
  id: "TC-SYS-112",
  titolo: "Errore allegato non conforme: formato/MIME vietato, file vuoto o dimensione > 50 MiB",
  test-frame: "TF_INV_12: TIP1, DES1, EVE2, ALL3, CIF1, ORI1, CAN1",
  precondizione: [DB inizializzato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) autenticato con Diario sbloccato contenente l'evento `E1` (`eeeeeeee-eeee-4eee-8eee-000000000001`); fixture file non conformi predisposte (`script.exe`, `vuoto.pdf` da `0` B, `oltre_limite.pdf` da `52_428_801` B); vista «Nuova segnalazione» attiva.],
  azione-input: [L'utente compila il modulo, seleziona `E1` e carica un allegato non conforme (`RNF_U_02`):],
  input-rows: (
    ("Tipologia (TIP1)", "`ENUM`: `MOLESTIE_MORALI_MOBBING`; componente accademica: `STUDENTE`"),
    ("Descrizione (DES1)", "`string` (66 char ≥ 10): «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE2)", "`UUID[]` (`1` elemento): `[eeeeeeee-eeee-4eee-8eee-000000000001]` (`E1`, soddisfa `[IF: ha_eventi]`)"),
    ("Allegati (ALL3)", "`script.exe` (`application/x-msdownload`, `1_024` B); varianti limite: `vuoto.pdf` (`0` B) e `oltre_limite.pdf` (`52_428_801` B = 50 MiB + 1 B) (`[ERROR]`)"),
    ("Cifratura payload (CIF1)", "Web Crypto attivo"),
    ("Origine (ORI1)", "`idBozza = null`"),
    ("Canale di persistenza (CAN1)", "Backend operativo"),
  ),
  azione-finale: [L'utente seleziona il file non conforme nell'input `#segnalazione-allegati` e tenta di proseguire.],
  oracolo: [
    - *UI:* alert accessibile non distruttivo (`role="alert"`): «Formato "..." non ammesso per "script.exe". Formati consentiti: immagini (JPG, PNG, WebP), PDF, testo, audio e video MP4/WebM.» oppure «L'allegato "..." supera il limite massimo consentito di 50 MB.»; file scartato dalla lista e restanti dati del modulo preservati (`RNF_U_02`).
    - *API:* nessun upload verso `allegati-segnalazioni` e nessuna chiamata a `invia-segnalazione` (su chiamata API diretta con `dimensioneBytes > 52_428_800`: HTTP `400` `{ error: "dimensioneBytes allegato non valida (1 byte - 50 MiB)." }`).
    - *Postcondizioni:* 0 oggetti caricati sul bucket Storage, 0 righe in `allegato_segnalazione`, `segnalazione`, `pratica` e `notifica`.
    - *Criterio Pass/Fail:* `PASS` se il file è rifiutato preservando i dati compilati senza upload/scritture DB; `FAIL` (`S2` se il file non conforme viene caricato o i dati vengono persi, `S3` se il messaggio è impreciso).
  ],
)
