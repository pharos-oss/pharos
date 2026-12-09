#import "../../../templates/common.typ": table-style, palette-primary

== Area: Invio segnalazione

Questa sezione formalizza i parametri, le categorie, i vincoli e i Test Frame (`TF_INV_01`--`TF_INV_16`) per la composizione e l'inoltro cifrato End-to-End di una segnalazione al CDF (`FT_04`, flusso `[F3]`), da cui derivano i casi di test `TC-SYS-100`--`TC-SYS-109`.

#v(0.5em)

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD_Pharos` v1.1 (`RF_GU_05`, `RF_GU_04`, `RNF_A_01`, `RNF_U_02`, `UC_03`, `SC_U_01`, `SC_U_06`), `SDD_Pharos` v1.0 (`CD_02_01`), `STD_01`, `DPD_Pharos` v1.0 (_Observer_), `TP_Pharos`, `ADR-002` (`FT_04`).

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

  - Edge Functions / Servizi MVP: `allegati-prepara-upload` (Storage privato con UUID opachi), `segnalazione-invia`, `notifica-invia-cieca`.

- *Pre-condizioni:* utente autenticato con ruolo `UTENTE` su dominio istituzionale ammesso; chiave simmetrica `DEK_Pratica` generata lato client (`Web Crypto API`, `AES-256-GCM`) e cifrata tramite Envelope Encryption (`RSA-OAEP` SHA-256) per il `CDF` e per l'`UTENTE`; segnalazione avviata da stato iniziale `[*]` o da bozza cifrata in stato `BOZZA` (`STD_01`, `RF_GU_04`); eventuali eventi referenziati presenti nel Diario dell'utente (`ArchivioOfflineLocale`) e non associati ad altre segnalazioni.

- *Post-condizioni:* transizione atomica alla creazione della pratica in stato `INVIATA` (`[*] --> Inviata` o `Bozza --> Inviata` in `STD_01`, con `entry / assegnaCodice()` e `entry / notificaCDF()`); persistenza del payload cifrato e associazione degli eventi e degli allegati cifrati su bucket privato con nomi UUID opachi; creazione atomica del record anonimo `MetadatoStatistico` privo di chiavi esterne verso utente o pratica; eliminazione dell'eventuale bozza (`bozzaId`); emissione di notifica cieca verso il `CDF`.

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #table(
    columns: (16%, 35%, 33%, 15%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*Parametro / Ambiente*],
      [*Categoria*],
      [*Scelte*],
      [*Vincoli / Annotazioni*],
    ),
    [*`tipologia` (in `metadati`)*],
    [Selezione della tipologia di segnalazione],
    [
      - Valida (selezionata tra le tipologie previste)
      - Non selezionata (`null`)
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`descrizione` (in `datiCifrati`)*],
    [Contenuto testuale della descrizione],
    [
      - Compilata (testo non vuoto cifrato client-side con `DEK_Pratica`)
      - Vuota o composta da soli spazi
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`eventiIds`*],
    [Cardinalità e stato degli eventi del diario allegati],
    [
      - Nessun evento (`0` elementi)
      - Un solo evento valido (`1` elemento)
      - Più eventi validi (`> 1` elementi)
      - Almeno un evento già associato a un'altra segnalazione
    ],
    [
      - --
      - `[PROPERTY: ha_eventi]`
      - `[PROPERTY: ha_eventi]`
      - `[ERROR]`
    ],
    [*Allegati degli eventi*],
    [Presenza e conformità dei file allegati agli eventi selezionati (`RNF_U_02`)],
    [
      - Nessun allegato
      - Almeno un allegato valido (formato/MIME ammesso e dimensione ≤ 50 MB)
      - Almeno un allegato non conforme (formato/MIME vietato o dimensione > 50 MB)
    ],
    [
      - --
      - `[IF: ha_eventi]`
      - `[IF: ha_eventi]`, `[ERROR]`
    ],
    [*Cifratura del payload*],
    [Forma di `datiCifrati` ricevuto dal server (`GestoreAccessiSicurezza.
    verificaTransitoCifrato`)],
    [
      - Payload cifrato E2EE (`Byte[]` opaco)
      - Payload in chiaro o non conforme al formato cifrato
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`bozzaId`*],
    [Origine della compilazione (`STD_01`)],
    [
      - Nuova segnalazione (`bozzaId == null`, da `[*]`)
      - Bozza salvata riaperta (`bozzaId != null`, da `Bozza`, `RF_GU_04`)
    ],
    [
      - --
      - --
    ],
    [*Canale di persistenza* \ _(ambiente)_],
    [Esito della chiamata verso backend / database],
    [
      - Persistenza completata (`2xx`)
      - Errore di rete o server (`5xx`)
    ],
    [
      - --
      - `[ERROR]`
    ],
  )
]

Il vincolo `[IF: ha_eventi]` impedisce la generazione delle combinazioni inconsistenti in cui non viene selezionato alcun evento (`0` elementi) ma si richiede la presenza di allegati (validi o non conformi). Il prodotto cartesiano delle scelte valide genera esattamente 10 frame nominali (`TF_INV_01`--`TF_INV_10`); ciascuna delle 6 scelte marcate `[ERROR]` è esercitata singolarmente mantenendo validi i restanti parametri (_Single-Error partitioning_, `TF_INV_11`--`TF_INV_16`, con `Eventi = 1` in `TF_INV_16` per soddisfare `[IF: ha_eventi]`).

#v(0.5em)

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8pt)
  #set table.cell(breakable: false)
  #table(
    columns: (10%, 8.5%, 9.5%, 8%, 10%, 8%, 11%, 25%, 10%),
    ..table-style(palette-primary),
    inset: 5pt,
    align: horizon,
    table.header(
      [*Codice TF*],
      [*Tipologia*],
      [*Descrizione*],
      [*Eventi*],
      [*Allegati*],
      [*Origine*],
      [*Canale / E2EE*],
      [*Oracolo atteso*],
      [*Test Case*],
    ),
    [*`TF_INV_01`*], [Valida], [Compilata], [`0`], [Nessuno], [Nuova], [OK], [Stato `INVIATA`, codice pratica generato (`assegnaCodice`), payload cifrato su DB (`RNF_A_01`), `MetadatoStatistico` anonimo creato, notifica cieca al CDF (assunzione di test: invio ammesso con `0` eventi, come da `SC_U_01`).], [`TC-SYS-100`],
    [*`TF_INV_02`*], [Valida], [Compilata], [`0`], [Nessuno], [Bozza], [OK], [Come `TF_INV_01`; bozza cifrata eliminata dopo l'invio e assente dall'elenco bozze (`Bozza --> Inviata`).], [`TC-SYS-103`],
    [*`TF_INV_03`*], [Valida], [Compilata], [`1`], [Nessuno], [Nuova], [OK], [Come `TF_INV_01`; evento associato alla segnalazione in forma cifrata.], [`TC-SYS-101`],
    [*`TF_INV_04`*], [Valida], [Compilata], [`1`], [Nessuno], [Bozza], [OK], [Come `TF_INV_03`; bozza cifrata eliminata dopo l'invio.], [`TC-SYS-103`],
    [*`TF_INV_05`*], [Valida], [Compilata], [`1`], [Validi], [Nuova], [OK], [Come `TF_INV_03`; allegati conformi cifrati su bucket privato Storage con nomi UUID opachi.], [`TC-SYS-101`],
    [*`TF_INV_06`*], [Valida], [Compilata], [`1`], [Validi], [Bozza], [OK], [Come `TF_INV_05`; bozza cifrata eliminata dopo l'invio.], [`TC-SYS-103`],
    [*`TF_INV_07`*], [Valida], [Compilata], [`> 1`], [Nessuno], [Nuova], [OK], [Come `TF_INV_01`; tutti gli eventi associati alla segnalazione e cifrati.], [`TC-SYS-102`],
    [*`TF_INV_08`*], [Valida], [Compilata], [`> 1`], [Nessuno], [Bozza], [OK], [Come `TF_INV_07`; bozza cifrata eliminata dopo l'invio.], [`TC-SYS-103`],
    [*`TF_INV_09`*], [Valida], [Compilata], [`> 1`], [Validi], [Nuova], [OK], [Come `TF_INV_07`; tutti gli allegati cifrati su Storage privato con nomi UUID opachi.], [`TC-SYS-102`],
    [*`TF_INV_10`*], [Valida], [Compilata], [`> 1`], [Validi], [Bozza], [OK], [Come `TF_INV_09`; bozza cifrata eliminata dopo l'invio.], [`TC-SYS-103`],
    [*`TF_INV_11`*], [Non selez. \ `[ERROR]`], [Compilata], [`0`], [Nessuno], [Nuova], [OK], [Invio bloccato, nessuna riga creata su DB, errore accessibile su tipologia, dati preservati.], [`TC-SYS-104`],
    [*`TF_INV_12`*], [Valida], [Vuota \ `[ERROR]`], [`0`], [Nessuno], [Nuova], [OK], [Invio bloccato, nessuna riga creata su DB, errore accessibile su descrizione, dati preservati.], [`TC-SYS-105`],
    [*`TF_INV_13`*], [Valida], [Compilata], [Già usato \ `[ERROR]`], [Nessuno], [Nuova], [OK], [Evento rifiutato, nessuna nuova segnalazione creata, pratica esistente invariata (assunzione di test: un evento è associabile a una sola segnalazione).], [`TC-SYS-106`],
    [*`TF_INV_14`*], [Valida], [Compilata], [`0`], [Nessuno], [Nuova], [Err. `5xx` \ `[ERROR]`], [Errore mostrato all'utente, dati mantenuti in bozza locale cifrata su `IndexedDB`, nessuna notifica al CDF.], [`TC-SYS-107`],
    [*`TF_INV_15`*], [Valida], [Compilata], [`0`], [Nessuno], [Nuova], [In chiaro \ `[ERROR]`], [Payload rifiutato da `verificaTransitoCifrato`, nessuna riga creata su DB, nessuna notifica al CDF, nessun `MetadatoStatistico`.], [`TC-SYS-108`],
    [*`TF_INV_16`*], [Valida], [Compilata], [`1`], [Non conf. \ `[ERROR]`], [Nuova], [OK], [Allegato rifiutato (formato/MIME vietato o dimensione > 50 MB, `RNF_U_02`), messaggio accessibile non distruttivo con dati preservati, nessun upload su Storage né riga su DB, nessuna notifica al CDF.], [`TC-SYS-109`],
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
    [Tipologia], [Valida], [`MOLESTIE_MORALI_MOBBING` selezionata nel menu],
    [Tipologia], [Non selez. `[ERROR]`], [nessuna tipologia selezionata (`null`)],
    [Descrizione], [Compilata], [testo «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»],
    [Descrizione], [Vuota `[ERROR]`], [campo vuoto (variante: soli spazi)],
    [Eventi (diario)], [`0`], [nessun evento del Diario selezionato],
    [Eventi (diario)], [`1`], [evento «E1» del Diario di giulia.rossi],
    [Eventi (diario)], [`> 1`], [eventi «E1», «E2» ed «E3» del Diario],
    [Eventi (diario)], [Già usato `[ERROR]`], [evento «E1» già associato a una pratica esistente (fixture)],
    [Allegati], [Nessuno], [nessun file allegato],
    [Allegati], [Validi], [`testimonianza.pdf` (circa 200 KB) e `screenshot.png` (circa 1 MB), entro il limite di 50 MB],
    [Allegati], [Non conf. `[ERROR]`], [`script.exe` (formato vietato) oppure file da 51 MB (oltre il limite di 50 MB)],
    [Origine], [Nuova], [avvio da «Nuova segnalazione» (`bozzaId == null`)],
    [Origine], [Bozza], [bozza cifrata salvata in precedenza e riaperta dall'elenco bozze (`bozzaId != null`)],
    [Canale / E2EE (ambiente)], [OK], [nessuna intercettazione: chiamata reale a `invia-segnalazione`],
    [Canale / E2EE (ambiente)], [Err. `5xx` `[ERROR]`], [`page.route` su `**/functions/v1/invia-segnalazione` risponde `500`],
    [Canale / E2EE (ambiente)], [In chiaro `[ERROR]`], [payload della chiamata sostituito con JSON in chiaro (non cifrato)],
  )
]
