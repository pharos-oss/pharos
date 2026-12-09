#import "../../../templates/common.typ": table-style, palette-primary
#import "../../util/test_case.typ": test-case

== Area: Invio segnalazione <area_invio>

Questa sezione formalizza i parametri, le categorie, i codici di scelta, i vincoli, i 12 Test Frame completi (`TF_INV_01`--`TF_INV_12`) e le corrispondenti 12 schede di caso di test di sistema (`TC-SYS-101`--`TC-SYS-112`) per la composizione e l'inoltro cifrato End-to-End di una segnalazione al CDF (`FT_04`, flusso `[F3]`).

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
    Il payload `datiCifrati` è prodotto lato client da `GestoreCifraturaClient.cifraE2EE` e comprende descrizione ed eventi del diario selezionati; `tipologia` e gli altri dati statistici anonimi viaggiano in `metadati`. `eventiIds` e `bozzaId` descrivono il contesto di composizione lato client (`ArchivioOfflineLocale`) e non sono argomenti del metodo.

  - Edge Functions / Servizi MVP: `allegati-prepara-upload` (Storage privato con UUID opachi), `invia-segnalazione`, `notifica-invia-cieca`.

- *Pre-condizioni generali:* utente autenticato con ruolo `UTENTE` su dominio istituzionale ammesso (`giulia.rossi@studenti.unisa.it`, seed `supabase/seed.sql`); chiave simmetrica `DEK_Pratica` generata lato client (`Web Crypto API`, `AES-256-GCM`) e cifrata tramite Envelope Encryption (`RSA-OAEP` SHA-256) per il `CDF` (`elena.bianchi@unisa.it`) e per l'`UTENTE`; segnalazione avviata da stato iniziale `[*]` o da bozza cifrata in stato `BOZZA` (`STD_01`, `RF_GU_04`).

- *Post-condizioni nominali:* transizione atomica alla creazione della pratica in stato `INVIATA` (`[*] --> Inviata` o `Bozza --> Inviata` in `STD_01`, con `entry / assegnaCodice()` e `entry / notificaCDF()`); persistenza del payload cifrato e associazione degli eventi e degli allegati cifrati su bucket privato con nomi UUID opachi; creazione atomica del record anonimo `MetadatoStatistico` privo di chiavi esterne verso utente o pratica; eliminazione dell'eventuale bozza (`bozzaId`); emissione di notifica cieca verso il `CDF`.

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
    [Selezione della tipologia di segnalazione],
    [
      - `TIP1`: Valida (selezionata tra le tipologie previste)
      - `TIP2`: Non selezionata (`null`)
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`descrizione`* \ _(in `datiCifrati`)_],
    [Contenuto testuale della descrizione],
    [
      - `DES1`: Compilata (testo non vuoto cifrato con `DEK_Pratica`)
      - `DES2`: Vuota o composta da soli spazi
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`eventiIds`*],
    [Cardinalità e stato degli eventi del diario allegati],
    [
      - `EVE1`: Nessun evento (`0` elementi)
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
    [Presenza e conformità dei file allegati (`RNF_U_02`)],
    [
      - `ALL1`: Nessun allegato
      - `ALL2`: Almeno un allegato valido (MIME ammesso, ≤ 50 MB)
      - `ALL3`: Almeno un allegato non conforme (MIME vietato o > 50 MB)
    ],
    [
      - --
      - `[IF: ha_eventi]`
      - `[IF: ha_eventi]`, `[ERROR]`
    ],
    [*Cifratura payload*],
    [Forma di `datiCifrati` ricevuto dal server (`verificaTransitoCifrato`)],
    [
      - `CIF1`: Payload cifrato E2EE (`Byte[]` opaco)
      - `CIF2`: Payload in chiaro o non conforme al formato cifrato
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`bozzaId`*],
    [Origine della compilazione (`STD_01`)],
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
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) ha effettuato l'accesso, ha sbloccato il Diario e si trova nella schermata «Nuova segnalazione». Il backend locale Supabase e Mailpit sono attivi.],
  azione-input: [L'utente compila il modulo di segnalazione con i seguenti valori:],
  input-rows: (
    ("Tipologia (TIP1)", "`MOLESTIE_MORALI_MOBBING`"),
    ("Descrizione (DES1)", "«Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE1)", "Nessun evento selezionato (`0` elementi)"),
    ("Allegati (ALL1)", "Nessun file allegato"),
    ("Cifratura payload (CIF1)", "Cifratura E2EE automatica lato client (`AES-256-GCM` + `RSA-OAEP`)"),
    ("Origine (ORI1)", "Nuova segnalazione (`bozzaId == null`)"),
    ("Canale di persistenza (CAN1)", "Chiamata reale a `invia-segnalazione` (risposta `2xx`)"),
  ),
  azione-finale: [L'utente conferma e invia la segnalazione.],
  oracolo: [La segnalazione è persistita in stato `INVIATA` con codice pratica univoco (`assegnaCodice`); il payload salvato su DB è opaco/cifrato (`RNF_A_01`), viene creato il record anonimo `MetadatoStatistico` privo di FK verso utente/pratica e viene emessa una notifica cieca al `CDF` (assunzione di test: invio ammesso con `0` eventi, come da `SC_U_01`).],
)

#test-case(
  id: "TC-SYS-102",
  titolo: "Invio segnalazione nuova con 1 evento del Diario senza allegati",
  test-frame: "TF_INV_02: TIP1, DES1, EVE2, ALL1, CIF1, ORI1, CAN1",
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` ha effettuato l'accesso, ha sbloccato il Diario contenente almeno l'evento libero «E1» (privo di allegati e non associato ad altre segnalazioni) e si trova in «Nuova segnalazione».],
  azione-input: [L'utente compila il modulo di segnalazione:],
  input-rows: (
    ("Tipologia (TIP1)", "`MOLESTIE_MORALI_MOBBING`"),
    ("Descrizione (DES1)", "«Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE2)", "Evento «E1» del Diario (`1` elemento valido)"),
    ("Allegati (ALL1)", "Nessun file allegato"),
    ("Cifratura payload (CIF1)", "Cifratura E2EE automatica lato client"),
    ("Origine (ORI1)", "Nuova segnalazione (`bozzaId == null`)"),
    ("Canale di persistenza (CAN1)", "Chiamata reale a `invia-segnalazione` (`2xx`)"),
  ),
  azione-finale: [L'utente conferma e invia la segnalazione.],
  oracolo: [La pratica è creata in stato `INVIATA` con codice univoco, `MetadatoStatistico` anonimo e notifica cieca al `CDF`; l'evento «E1» risulta associato alla segnalazione in forma cifrata E2EE, senza testo in chiaro su rete o database.],
)

#test-case(
  id: "TC-SYS-103",
  titolo: "Invio segnalazione nuova con 1 evento e allegati conformi",
  test-frame: "TF_INV_03: TIP1, DES1, EVE2, ALL2, CIF1, ORI1, CAN1",
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` ha effettuato l'accesso, ha sbloccato il Diario contenente l'evento libero «E1» dotato di allegati conformi e si trova in «Nuova segnalazione».],
  azione-input: [L'utente compila il modulo di segnalazione:],
  input-rows: (
    ("Tipologia (TIP1)", "`MOLESTIE_MORALI_MOBBING`"),
    ("Descrizione (DES1)", "«Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE2)", "Evento «E1» del Diario (`1` elemento valido)"),
    ("Allegati (ALL2)", "`testimonianza.pdf` (~200 KB) e `screenshot.png` (~1 MB), entro 50 MB"),
    ("Cifratura payload (CIF1)", "Cifratura E2EE automatica lato client di payload e allegati"),
    ("Origine (ORI1)", "Nuova segnalazione (`bozzaId == null`)"),
    ("Canale di persistenza (CAN1)", "Chiamate reali ad `allegati-prepara-upload` e `invia-segnalazione` (`2xx`)"),
  ),
  azione-finale: [L'utente conferma e invia la segnalazione.],
  oracolo: [La pratica è creata in stato `INVIATA` con evento «E1» associato, `MetadatoStatistico` anonimo e notifica cieca al `CDF`; gli allegati sono caricati cifrati sul bucket Storage privato con nomi `UUID` opachi (nessun nome file originale esposto nei metadati indicizzati).],
)

#test-case(
  id: "TC-SYS-104",
  titolo: "Invio segnalazione nuova con più eventi del Diario senza allegati",
  test-frame: "TF_INV_04: TIP1, DES1, EVE3, ALL1, CIF1, ORI1, CAN1",
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` ha effettuato l'accesso, ha sbloccato il Diario contenente gli eventi liberi «E1», «E2» ed «E3» (privi di allegati) e si trova in «Nuova segnalazione».],
  azione-input: [L'utente compila il modulo di segnalazione:],
  input-rows: (
    ("Tipologia (TIP1)", "`MOLESTIE_MORALI_MOBBING`"),
    ("Descrizione (DES1)", "«Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE3)", "Eventi «E1», «E2» ed «E3» del Diario (`> 1` elementi validi)"),
    ("Allegati (ALL1)", "Nessun file allegato"),
    ("Cifratura payload (CIF1)", "Cifratura E2EE automatica lato client"),
    ("Origine (ORI1)", "Nuova segnalazione (`bozzaId == null`)"),
    ("Canale di persistenza (CAN1)", "Chiamata reale a `invia-segnalazione` (`2xx`)"),
  ),
  azione-finale: [L'utente conferma e invia la segnalazione.],
  oracolo: [La pratica è creata in stato `INVIATA` con tutti e tre gli eventi («E1», «E2», «E3») associati e cifrati E2EE, `MetadatoStatistico` anonimo creato e notifica cieca inviata al `CDF`.],
)

#test-case(
  id: "TC-SYS-105",
  titolo: "Invio segnalazione nuova con più eventi e allegati conformi",
  test-frame: "TF_INV_05: TIP1, DES1, EVE3, ALL2, CIF1, ORI1, CAN1",
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` ha effettuato l'accesso, ha sbloccato il Diario contenente gli eventi liberi «E1», «E2» ed «E3» con allegati conformi e si trova in «Nuova segnalazione».],
  azione-input: [L'utente compila il modulo di segnalazione:],
  input-rows: (
    ("Tipologia (TIP1)", "`MOLESTIE_MORALI_MOBBING`"),
    ("Descrizione (DES1)", "«Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE3)", "Eventi «E1», «E2» ed «E3» del Diario (`> 1` elementi validi)"),
    ("Allegati (ALL2)", "`testimonianza.pdf` (~200 KB) e `screenshot.png` (~1 MB), entro 50 MB"),
    ("Cifratura payload (CIF1)", "Cifratura E2EE automatica lato client di payload e allegati"),
    ("Origine (ORI1)", "Nuova segnalazione (`bozzaId == null`)"),
    ("Canale di persistenza (CAN1)", "Chiamate reali ad `allegati-prepara-upload` e `invia-segnalazione` (`2xx`)"),
  ),
  azione-finale: [L'utente conferma e invia la segnalazione.],
  oracolo: [La pratica è creata in stato `INVIATA`; tutti gli eventi e tutti gli allegati risultano associati e cifrati E2EE (allegati su Storage privato con `UUID` opachi), `MetadatoStatistico` creato e notifica cieca inviata al `CDF`.],
)

#test-case(
  id: "TC-SYS-106",
  titolo: "Invio segnalazione da bozza cifrata riaperta",
  test-frame: "TF_INV_06: TIP1, DES1, EVE2, ALL2, CIF1, ORI2, CAN1",
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` ha salvato in precedenza una bozza cifrata in stato `BOZZA` (`RF_GU_04`) contenente l'evento «E1» con allegati conformi e la riapre dall'elenco bozze.],
  azione-input: [L'utente verifica i dati caricati dalla bozza riaperta:],
  input-rows: (
    ("Tipologia (TIP1)", "`MOLESTIE_MORALI_MOBBING`"),
    ("Descrizione (DES1)", "«Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE2)", "Evento «E1» del Diario (`1` elemento valido)"),
    ("Allegati (ALL2)", "`testimonianza.pdf` (~200 KB) e `screenshot.png` (~1 MB)"),
    ("Cifratura payload (CIF1)", "Cifratura E2EE automatica lato client"),
    ("Origine (ORI2)", "Bozza cifrata riaperta dall'elenco bozze (`bozzaId != null`, `[SINGLE]`)"),
    ("Canale di persistenza (CAN1)", "Chiamata reale a `invia-segnalazione` (`2xx`)"),
  ),
  azione-finale: [L'utente conferma l'invio definitivo della bozza.],
  oracolo: [La bozza transita in stato `INVIATA` (`Bozza --> Inviata`) con payload e allegati cifrati su Storage privato, `MetadatoStatistico` creato e notifica cieca al `CDF`; la bozza viene eliminata e non compare più nell'elenco bozze.],
)

#test-case(
  id: "TC-SYS-107",
  titolo: "Errore validazione: invio segnalazione senza tipologia selezionata",
  test-frame: "TF_INV_07: TIP2, DES1, EVE1, ALL1, CIF1, ORI1, CAN1",
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` ha effettuato l'accesso, ha sbloccato il Diario e si trova in «Nuova segnalazione».],
  azione-input: [L'utente compila il modulo omettendo la tipologia:],
  input-rows: (
    ("Tipologia (TIP2)", "Nessuna tipologia selezionata (`null`, `[ERROR]`)"),
    ("Descrizione (DES1)", "«Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE1)", "Nessun evento selezionato (`0` elementi)"),
    ("Allegati (ALL1)", "Nessun file allegato"),
    ("Cifratura payload (CIF1)", "Cifratura E2EE attiva"),
    ("Origine (ORI1)", "Nuova segnalazione (`bozzaId == null`)"),
    ("Canale di persistenza (CAN1)", "Backend operativo"),
  ),
  azione-finale: [L'utente tenta di inviare la segnalazione.],
  oracolo: [L'invio è bloccato con messaggio di errore accessibile sul campo tipologia; nessuna riga è creata sul database, nessuna notifica è inviata al `CDF` e i dati già inseriti nel modulo sono preservati.],
)

#test-case(
  id: "TC-SYS-108",
  titolo: "Errore validazione: invio segnalazione con descrizione vuota",
  test-frame: "TF_INV_08: TIP1, DES2, EVE1, ALL1, CIF1, ORI1, CAN1",
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` ha effettuato l'accesso, ha sbloccato il Diario e si trova in «Nuova segnalazione».],
  azione-input: [L'utente compila il modulo lasciando vuota la descrizione:],
  input-rows: (
    ("Tipologia (TIP1)", "`MOLESTIE_MORALI_MOBBING`"),
    ("Descrizione (DES2)", "Campo vuoto oppure stringa di soli spazi (`[ERROR]`)"),
    ("Eventi del Diario (EVE1)", "Nessun evento selezionato (`0` elementi)"),
    ("Allegati (ALL1)", "Nessun file allegato"),
    ("Cifratura payload (CIF1)", "Cifratura E2EE attiva"),
    ("Origine (ORI1)", "Nuova segnalazione (`bozzaId == null`)"),
    ("Canale di persistenza (CAN1)", "Backend operativo"),
  ),
  azione-finale: [L'utente tenta di inviare la segnalazione.],
  oracolo: [L'invio è bloccato con messaggio di errore accessibile sul campo descrizione; nessuna riga è creata sul database, nessuna notifica è inviata al `CDF` e i restanti dati compilati sono preservati.],
)

#test-case(
  id: "TC-SYS-109",
  titolo: "Errore integrità: evento del Diario già associato a un'altra pratica",
  test-frame: "TF_INV_09: TIP1, DES1, EVE4, ALL1, CIF1, ORI1, CAN1",
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` ha effettuato l'accesso; nel Diario è presente un evento «E1» già associato a una pratica esistente (predisposto tramite fixture).],
  azione-input: [L'utente compila una nuova segnalazione selezionando l'evento già associato:],
  input-rows: (
    ("Tipologia (TIP1)", "`MOLESTIE_MORALI_MOBBING`"),
    ("Descrizione (DES1)", "«Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE4)", "Evento «E1» già associato a una pratica esistente (`[ERROR]`)"),
    ("Allegati (ALL1)", "Nessun file allegato"),
    ("Cifratura payload (CIF1)", "Cifratura E2EE attiva"),
    ("Origine (ORI1)", "Nuova segnalazione (`bozzaId == null`)"),
    ("Canale di persistenza (CAN1)", "Backend operativo"),
  ),
  azione-finale: [L'utente tenta di inviare la segnalazione.],
  oracolo: [L'evento già utilizzato è rifiutato con errore esplicito; nessuna nuova segnalazione è creata su DB e la pratica esistente rimane invariata (assunzione di test: un evento è associabile a una sola segnalazione).],
)

#test-case(
  id: "TC-SYS-110",
  titolo: "Errore di trasporto/server 5xx durante l'invio con salvataggio di ripiego in bozza",
  test-frame: "TF_INV_10: TIP1, DES1, EVE1, ALL1, CIF1, ORI1, CAN2",
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` ha effettuato l'accesso, ha sbloccato il Diario e si trova in «Nuova segnalazione». La route verso `invia-segnalazione` è intercettata per simulare errore `500`.],
  azione-input: [L'utente compila il modulo con canale di persistenza in errore:],
  input-rows: (
    ("Tipologia (TIP1)", "`MOLESTIE_MORALI_MOBBING`"),
    ("Descrizione (DES1)", "«Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE1)", "Nessun evento selezionato (`0` elementi)"),
    ("Allegati (ALL1)", "Nessun file allegato"),
    ("Cifratura payload (CIF1)", "Cifratura E2EE attiva"),
    ("Origine (ORI1)", "Nuova segnalazione (`bozzaId == null`)"),
    ("Canale di persistenza (CAN2)", "`page.route` su `**/functions/v1/invia-segnalazione` risponde `500` (`[ERROR]`)"),
  ),
  azione-finale: [L'utente conferma e invia la segnalazione.],
  oracolo: [L'interfaccia mostra un messaggio di errore non distruttivo, preserva i dati salvandoli come bozza locale cifrata su `IndexedDB` (`RNF_A_03`) e non viene emessa alcuna notifica verso il `CDF`.],
)

#test-case(
  id: "TC-SYS-111",
  titolo: "Errore sicurezza: rifiuto di payload in chiaro o non cifrato E2EE",
  test-frame: "TF_INV_11: TIP1, DES1, EVE1, ALL1, CIF2, ORI1, CAN1",
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` ha effettuato l'accesso e si trova in «Nuova segnalazione». Un'intercettazione di rete sostituisce il payload cifrato con JSON in chiaro prima dell'invio al server.],
  azione-input: [L'utente compila il modulo e la richiesta viene alterata in transito:],
  input-rows: (
    ("Tipologia (TIP1)", "`MOLESTIE_MORALI_MOBBING`"),
    ("Descrizione (DES1)", "«Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE1)", "Nessun evento selezionato (`0` elementi)"),
    ("Allegati (ALL1)", "Nessun file allegato"),
    ("Cifratura payload (CIF2)", "Payload sostituito con JSON in chiaro non cifrato (`[ERROR]`)"),
    ("Origine (ORI1)", "Nuova segnalazione (`bozzaId == null`)"),
    ("Canale di persistenza (CAN1)", "Chiamata verso `invia-segnalazione`"),
  ),
  azione-finale: [L'utente invia la segnalazione con payload alterato.],
  oracolo: [Il server (`verificaTransitoCifrato`) rifiuta il payload (`400`); nessuna riga è creata su DB, nessun `MetadatoStatistico` viene generato e nessuna notifica è inviata al `CDF`.],
)

#test-case(
  id: "TC-SYS-112",
  titolo: "Errore allegato non conforme: formato/MIME vietato o dimensione superiore a 50 MB",
  test-frame: "TF_INV_12: TIP1, DES1, EVE2, ALL3, CIF1, ORI1, CAN1",
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` ha effettuato l'accesso, ha sbloccato il Diario contenente l'evento «E1» e si trova in «Nuova segnalazione».],
  azione-input: [L'utente compila il modulo allegando un file non conforme (`RNF_U_02`):],
  input-rows: (
    ("Tipologia (TIP1)", "`MOLESTIE_MORALI_MOBBING`"),
    ("Descrizione (DES1)", "«Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE2)", "Evento «E1» del Diario (`1` elemento, soddisfa `[IF: ha_eventi]`)"),
    ("Allegati (ALL3)", "`script.exe` (formato vietato) oppure file da 51 MB (> 50 MB) (`[ERROR]`)"),
    ("Cifratura payload (CIF1)", "Cifratura E2EE attiva"),
    ("Origine (ORI1)", "Nuova segnalazione (`bozzaId == null`)"),
    ("Canale di persistenza (CAN1)", "Backend operativo"),
  ),
  azione-finale: [L'utente tenta di inviare la segnalazione.],
  oracolo: [L'allegato non conforme è rifiutato con messaggio accessibile non distruttivo (dati del modulo preservati); nessun file è caricato su Storage, nessuna riga è creata su DB e nessuna notifica è inviata al `CDF`.],
)
