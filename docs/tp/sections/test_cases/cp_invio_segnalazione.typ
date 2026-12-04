#import "../../../templates/common.typ": table-style, palette-primary

== Area: Invio segnalazione

Questa sezione formalizza i parametri, le categorie, i vincoli e i Test Frame (`TF_INV_01`--`TF_INV_15`) per la composizione e l'inoltro cifrato End-to-End di una segnalazione al CDF (`FT_04`, flusso `[F3]`), da cui derivano i casi di test `TC-SYS-100`--`TC-SYS-108`.

#v(0.5em)

=== Riferimenti architetturali e firma del metodo

- *Tracciabilità documentale:* `RAD` (`RF_GU_05`, `RF_GU_04`, `RNF_A_01`, `RNF_U_02`, `UC_03`, `SC_U_01`, `SC_U_06`), `SDD_Pharos` V1.0 (`CD_02_01`), `STD_01`, `TP_Pharos`, `ADR-002` (`FT_04`).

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
  
- *Pre-condizioni:* utente autenticato con ruolo `UTENTE` su dominio istituzionale ammesso; chiave simmetrica `DEK_Pratica` generata lato client (`Web Crypto API`, AES-256-GCM) e cifrata tramite Envelope Encryption (RSA-OAEP SHA-256) per il `CDF` e per l'`UTENTE`; eventuali eventi referenziati presenti nel Diario dell'utente (`ArchivioOfflineLocale`) e non associati ad altre segnalazioni.

- *Post-condizioni:* creazione atomica della pratica in stato `INVIATA` con payload cifrato; associazione degli eventi e degli allegati cifrati su bucket privato con nomi UUID opachi; creazione atomica del record anonimo `MetadatoStatistico` privo di chiavi esterne verso utente o pratica; eliminazione dell'eventuale bozza (`bozzaId`); emissione di notifica cieca verso il `CDF`.

=== Parametri, categorie e scelte

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #table(
    columns: (20%, 30%, 36%, 21%),
    ..table-style(palette-primary),
    inset: 8pt,
    align: horizon,
    table.header(
      [*Parametro*],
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
      - `[PROPERTY: zero_eventi]`
      - `[PROPERTY: ha_eventi]`
      - `[PROPERTY: ha_eventi]`
      - `[ERROR]`
    ],
    [*Allegati degli eventi*],
    [Presenza di file allegati agli eventi selezionati],
    [
      - Nessun allegato
      - Almeno un allegato validato (formato ammesso e dimensione $<= 50$ MB, `RNF_U_02`)
    ],
    [
      - --
      - `[IF: ha_eventi]`
    ],
    [*Cifratura del payload*],
    [Forma di `datiCifrati` ricevuto dal server (`GestoreAccessiSicurezza
    .verificaTransitoCifrato`)],
    [
      - Payload cifrato E2EE (`Byte[]` opaco)
      - Payload in chiaro o non conforme al formato cifrato
    ],
    [
      - --
      - `[ERROR]`
    ],
    [*`bozzaId`*],
    [Origine della compilazione],
    [
      - Nuova segnalazione (`bozzaId == null`)
      - Bozza salvata riaperta (`bozzaId != null`, `RF_GU_04`)
    ],
    [
      - --
      - --
    ],
    [*Canale di persistenza*],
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

Il vincolo `[IF: ha_eventi]` impedisce la generazione delle combinazioni inconsistenti in cui non viene selezionato alcun evento (`[PROPERTY: zero_eventi]`) ma si richiede la presenza di allegati agli eventi. Ogni scelta marcata `[ERROR]` è esercitata singolarmente mantenendo validi gli altri parametri (`Single-Error` partitioning) per evitare mascheramenti d'errore.

#v(0.5em)

=== Tabella dei Test Frame di sistema

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #set table.cell(breakable: false)
  #table(
    columns: (11%, 10%, 12%, 10%, 9%, 11%, 28%, 11%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Codice TF*],
      [*Tipologia*],
      [*Descrizione*],
      [*Eventi*],
      [*Allegati*],
      [*Origine*],
      [*Oracolo atteso*],
      [*Test Case*],
    ),
    [*`TF_INV_01`*], [Valida], [Compilata], [`0`], [Nessuno], [Nuova], [Stato `INVIATA`, codice pratica generato, payload cifrato su DB (`RNF_A_01`), `MetadatoStatistico` anonimo creato, notifica cieca al CDF (assunzione di test: invio ammesso con `0` eventi, come da `SC_U_01`).], [`TC-SYS-100`],
    [*`TF_INV_02`*], [Valida], [Compilata], [`0`], [Nessuno], [Bozza], [Come `TF_INV_01`; bozza cifrata eliminata dopo l'invio e assente dall'elenco bozze.], [`TC-SYS-103`],
    [*`TF_INV_03`*], [Valida], [Compilata], [`1`], [Nessuno], [Nuova], [Come `TF_INV_01`; evento associato alla segnalazione in forma cifrata.], [`TC-SYS-101`],
    [*`TF_INV_04`*], [Valida], [Compilata], [`1`], [Nessuno], [Bozza], [Come `TF_INV_03`; bozza cifrata eliminata dopo l'invio.], [`TC-SYS-103`],
    [*`TF_INV_05`*], [Valida], [Compilata], [`1`], [Presenti], [Nuova], [Come `TF_INV_03`; allegati cifrati su bucket privato Storage con nomi UUID opachi.], [`TC-SYS-101`],
    [*`TF_INV_06`*], [Valida], [Compilata], [`1`], [Presenti], [Bozza], [Come `TF_INV_05`; bozza cifrata eliminata dopo l'invio.], [`TC-SYS-103`],
    [*`TF_INV_07`*], [Valida], [Compilata], [`> 1`], [Nessuno], [Nuova], [Come `TF_INV_01`; tutti gli eventi associati alla segnalazione e cifrati.], [`TC-SYS-102`],
    [*`TF_INV_08`*], [Valida], [Compilata], [`> 1`], [Nessuno], [Bozza], [Come `TF_INV_07`; bozza cifrata eliminata dopo l'invio.], [`TC-SYS-103`],
    [*`TF_INV_09`*], [Valida], [Compilata], [`> 1`], [Presenti], [Nuova], [Come `TF_INV_07`; tutti gli allegati cifrati su Storage privato con nomi UUID opachi.], [`TC-SYS-102`],
    [*`TF_INV_10`*], [Valida], [Compilata], [`> 1`], [Presenti], [Bozza], [Come `TF_INV_09`; bozza cifrata eliminata dopo l'invio.], [`TC-SYS-103`],
    [*`TF_INV_11`*], [Non selez. `[ERROR]`], [Compilata], [`0`], [Nessuno], [Nuova], [Invio bloccato, nessuna riga creata su DB, errore accessibile su tipologia, dati preservati.], [`TC-SYS-104`],
    [*`TF_INV_12`*], [Valida], [Vuota `[ERROR]`], [`0`], [Nessuno], [Nuova], [Invio bloccato, nessuna riga creata su DB, errore accessibile su descrizione, dati preservati.], [`TC-SYS-105`],
    [*`TF_INV_13`*], [Valida], [Compilata], [Già usato `[ERROR]`], [Nessuno], [Nuova], [Evento rifiutato, nessuna nuova segnalazione creata, pratica esistente invariata (assunzione di test: un evento è associabile a una sola segnalazione).], [`TC-SYS-106`],
    [*`TF_INV_14`*], [Valida], [Compilata], [`0`], [Nessuno], [Nuova (err. `5xx` `[ERROR]`)], [Errore mostrato all'utente, dati mantenuti in bozza locale cifrata su `IndexedDB`, nessuna notifica al CDF.], [`TC-SYS-107`],
    [*`TF_INV_15`*], [Valida], [Compilata], [`0`], [Nessuno], [Nuova (payload in chiaro `[ERROR]`)], [Payload rifiutato da `verificaTransitoCifrato`, nessuna riga creata su DB, nessuna notifica al CDF, nessun `MetadatoStatistico`.], [`TC-SYS-108`],
  )
]