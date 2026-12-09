#import "../util/test_case.typ": test-case
#import "../../templates/common.typ": table-style, palette-primary

= Template e convenzione nei casi di test <template_convenzioni>

Ogni caso di test di sistema del presente documento è formalizzato secondo un formato tabellare compatto e omogeneo, derivato direttamente dai *Test Frame* del metodo *Category-Partition* con mappatura `1:1`. Tale impostazione garantisce leggibilità immediata, riproducibilità e tracciabilità univoca verso i requisiti del `RAD`, i contratti di `SDD`/`DPD` e i risultati registrati in `TIR` e `TSR`.

== Convenzioni di nomenclatura degli identificativi

Tutti i casi di test specificati nel presente TCS appartengono al livello di *Sistema (End-to-End)* e adottano lo schema univoco:

`TC-SYS-<NNN>`

- Il prefisso `TC-SYS` distingue univocamente i casi di test di sistema dagli altri artefatti di progetto (`TF_*` per i Test Frame, `FT_*` per le funzionalità, `RF_*`/`RNF_*` per i requisiti, `TIR_*` per gli incidenti).
- Il codice numerico `<NNN>` a tre cifre è ripartito in *fasce da 100*, una per ciascuna delle quattro aree funzionali analizzate con _Category-Partition_:
  - `101–112`: Area *Invio segnalazione* (`TF_INV_01`--`TF_INV_12`);
  - `201–211`: Area *Richiesta integrazioni* (`TF_RIC_01`--`TF_RIC_11`);
  - `301–316`: Area *Chiusura formale della pratica* (`TF_CHI_01`--`TF_CHI_16`);
  - `401–409`: Area *Ricezione notifiche di stato* (`TF_NOT_01`--`TF_NOT_09`).
- Il codice `TC-SYS-000` è riservato esclusivamente all'esempio illustrativo riportato in questa sezione (escluso dal registro di unicità tramite `esempio: true`).

=== Regole di unicità e costruzione dei Test Frame

+ *Unicità globale a tempo di compilazione:* ogni stringa `TC-SYS-<NNN>` è assegnata a una sola scheda. La macro `#test-case` registra ogni codice operativo in un registro statico Typst (`_tc-registry`) e interrompe la compilazione in caso di duplicazione.
+ *Immutabilità storica:* un identificativo assegnato non viene mai riutilizzato per uno scenario diverso, preservando la coerenza di `TIR`, `TSR` e log di esecuzione.
+ *Completezza di ogni Test Frame (divieto di costruzione «a piramide»):* ciascuna scelta di ogni categoria riceve un codice mnemonico univoco nell'area (es. `TIP1`/`TIP2`, `DES1`/`DES2`, `EVE1`--`EVE4`, ...). Ogni *Test Frame* (`TF_<AREA>_<NN>`) elenca esplicitamente *tutte le scelte*, esattamente una per ogni categoria definita nell'area — sia nei frame nominali sia nei frame `[ERROR]` — evitando qualsiasi costruzione parziale o progressiva («a piramide» / «albero di Natale»).
+ *Corrispondenza 1:1 (`TF → TC`):* a ciascuno dei 48 Test Frame corrisponde esattamente una scheda di caso di test di sistema `TC-SYS-<NNN>`, che sostituisce ogni scelta astratta del frame con un valore concreto nella tabella `INPUT | VALORE`.

== Struttura della scheda di caso di test

Ogni scheda operativa è organizzata in sei blocchi essenziali, progettati per consentire l'esecuzione immediata senza ambiguità:

+ *Intestazione (`Test Case ID` | `Test Frame`):* riporta l'identificativo univoco `TC-SYS-<NNN>` e il codice del Test Frame accompagnato dall'elenco completo di tutti i codici scelta che lo compongono.
+ *Elementi oggetto di test:* elenca, per ciascun caso, la feature del `TP_Pharos` (`FT_04`, `FT_06`, `FT_08`) e il flusso `[F3]` di appartenenza, l'oggetto puntuale della verifica (funzionalità, guardia di stato, vincolo o scenario di guasto), i moduli, i sottosistemi, le classi e le Edge Function coinvolti, la tracciabilità verso `RAD_Pharos`, `SDD_Pharos`, `DPD_Pharos` e `ADR-002` e le versioni dei documenti e dell'ambiente (Supabase CLI, Deno, build del frontend) con l'eventuale configurazione specifica del caso. I contenuti sono mantenuti in `docs/tcs/data/test_items.typ`, una voce per identificativo `TC-SYS-<NNN>`: la compilazione si interrompe se una scheda ne è priva.
+ *Pre-condizione:* descrive lo stato iniziale riproducibile del sistema (database dopo `supabase db reset`, utenza e ruolo autenticati, MFA/keystore/Diario sbloccati, stato della pratica, `IndexedDB` e Mailpit) prima dell'inserimento degli input.
+ *Flusso di eventi (Specifiche di Input e Azioni):* descrive la sequenza operativa numerata:
  - passo `1`: tabella interna `INPUT | VALORE` che associa a ogni parametro o condizione ambientale del Test Frame il valore esatto (con tipo di dato, formato, intervallo, MIME/dimensione o payload JSON) secondo le regole di @specifiche_input;
  - passi `2..N`: sequenza esatta delle azioni utente o delle invocazioni HTTP necessarie per innescare l'operazione sotto test.
+ *Oracolo (Output atteso e criteri Pass/Fail):* formalizza in modo oggettivo e deterministico le *Output specifications* del caso di test secondo le quattro dimensioni definite in @specifiche_output.
+ *Dipendenze tra casi di test:* indica gli identificativi dei casi di test che devono concludersi con esito `PASS` prima del caso corrente, con tipo (creazione di entità, cambio di stato, percorso nominale) e motivazione di ciascuna dipendenza, oppure «Nessuna» per i casi indipendenti. Il livello di esecuzione e l'assenza di dipendenze circolari sono verificati a tempo di compilazione (@dipendenze_casi_di_test); i dati sono in `docs/tcs/data/dipendenze.typ`.

== Specifiche di Input e dati iniziali di riferimento <specifiche_input>

Per rendere ogni caso di test 100% deterministico e riproducibile da qualsiasi esecutore, tutte le schede `TC-SYS-101`--`TC-SYS-409` fanno riferimento allo stato iniziale caricato da `supabase/seed.sql` (ripristinato tramite `supabase db reset`) e ai domini di validazione definiti in `RAD_Pharos` v1.3, `SDD_Pharos` v1.5 e `ADR-002`.

=== Utenze, chiavi e record iniziali di seed (`supabase/seed.sql`)

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.3pt)
  #set table.cell(breakable: false)
  #table(
    columns: (20%, 29%, 51%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header([*Entità / Profilo*], [*Identificativo / Credenziali*], [*Stato iniziale e parametri di dominio*]),
    [*Utente segnalante* \ (`UTENTE`)],
    [`giulia.rossi@studenti.unisa.it` \ UUID: `10000000-0000-4000-8000-000000000001` \ Password: `PharosTest2026!`],
    [Ruolo `app_metadata.ruolo = "UTENTE"`, componente accademica `STUDENTE`, `preferenze_notifiche.email_attiva = true` (modificabile per i casi `EML2`), Diario cifrato `dddddddd-dddd-4ddd-8ddd-000000000001` (passphrase `DiarioDemo2026!`).],
    [*Consigliere di Fiducia* \ (`CDF`)],
    [`elena.bianchi@unisa.it` \ UUID: `20000000-0000-4000-8000-000000000001` \ Password: `PharosTest2026!`],
    [Ruolo `app_metadata.ruolo = "CDF"`, MFA TOTP attiva (`aal2`), profilo `public.cdf.attivo = true`, keystore `RSA-OAEP` `cdf-key-2026-v1` (passphrase sblocco `PharosSblocco2026-Demo`).],
    [*Eventi del Diario* \ (`evento_diario`)],
    [`E1`: `eeeeeeee-eeee-4eee-8eee-000000000001` \ `E2`: `eeeeeeee-eeee-4eee-8eee-000000000002`],
    [Due eventi in stato `REGISTRATO` cifrati `AES-256-GCM-v1` nel Diario di `giulia.rossi`; per i casi con `> 1` eventi (`EVE3`) si crea un terzo evento `E3` (`eeeeeeee-eeee-4eee-8eee-000000000003`) tramite fixture o UI Diario.],
    [*Pratica demo* \ (`pratica`)],
    [`PH-2026-DEMO01` \ UUID: `60000000-0000-4000-8000-000000000001`],
    [Segnalazione `50000000-0000-4000-8000-000000000001` (`MOLESTIE_MORALI_MOBBING`), stato iniziale `INVIATA`, `sola_lettura = false`, cifrata con `cdf-key-2026-v1`.],
  )
]

=== Vincoli di tipo, formato e intervallo sugli input

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.3pt)
  #set table.cell(breakable: false)
  #table(
    columns: (22%, 23%, 55%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header([*Famiglia di Input*], [*Tipo / Formato*], [*Dominio valido e casi limite / non validi*]),
    [*Tipologia e Componente*],
    [`ENUM` (`string`)],
    [Tipologia ∈ {`MOLESTIE_SESSUALI`, `MOLESTIE_MORALI_MOBBING`, `VIOLENZA_DI_GENERE`, `DISCRIMINAZIONE`, `STALKING`, `STRAINING`, `ABUSO_DI_POTERE`, `ALTRO`}; Componente ∈ {`STUDENTE`, `DOCENTE`, `PERSONALE_TA`, `DOTTORANDO_ASSEGNISTA`, `ALTRO`}. Non valido: `null` o stringa vuota.],
    [*Descrizione segnalazione*],
    [`string` UTF-8],
    [Valido: lunghezza `trim()` ≥ 10 caratteri. Non valido / limite: `""` (0 char), `"   "` (soli spazi), `"breve"` (5 char < 10).],
    [*Allegati (`RNF_U_02`)*],
    [`File` / `Blob` binario],
    [Dimensione: `1` B ≤ `size` ≤ `52_428_800` B (50 MiB). MIME ammessi: `application/pdf`, `image/jpeg`, `image/png`, `image/webp`, `text/plain`, audio (`mp3`, `m4a`, `ogg`, `wav`), video (`mp4`, `webm`). Non validi / limite: `0` B, `52_428_801` B (50 MiB + 1 B), `application/x-msdownload` (`script.exe`).],
    [*Payload cifrato E2EE*],
    [`Base64` + `IV` 96 bit],
    [`versione_algoritmo = "E2EE-AES256GCM-RSAOAEP-SHA256-v1"`, `iv` Base64 esattamente 16 caratteri (12 byte), `payload_cifrato` e `dek_cifrata_cdf` Base64 non vuoti. Non valido: campi in chiaro (`descrizione`, `testo`, `nomeFile`), `iv` ≠ 16 char o Base64 malformato.],
    [*Nota CDF / Richiesta integrazioni*],
    [`string` UTF-8 cifrata],
    [Valido: `1` ≤ `trim().length` ≤ `2000` caratteri (cifrata Base64 ≤ `16_384` char, `visibileUtente = true` per richieste integrazioni). Non valido: `""`, `"   "`, payload non Base64 o `iv` ≠ 16 char.],
    [*Esito e Nota conclusiva*],
    [`ENUM` + `Base64` opzionale],
    [Esito ∈ {`RISOLTA_PROCEDURA_INFORMALE`, `AVVIATA_PROCEDURA_FORMALE`, `NON_PROCEDIBILE`}; nota facoltativa (`null`) per i primi due, obbligatoria (≥ 1 char cifrato) per `NON_PROCEDIBILE`. Non valido: `esito = null`, nota `null`/vuota su `NON_PROCEDIBILE`.],
    [*Identificativi & Canali*],
    [`UUID v4` / `boolean`],
    [`idPratica`, `idBozza`, `eventiDiarioIds[]` in formato `UUID v4`; `preferenze_notifiche.email_attiva` ∈ {`true`, `false`}; server SMTP locale Mailpit su `http://localhost:54324`.],
  )
]

== Specifiche di Output e criteri oggettivi di Pass/Fail <specifiche_output>

In coerenza con la sezione *Criteri di Pass/Fail* del *Test Plan Document* (`TP_Pharos` v0.4), il blocco *Oracolo* di ciascuna scheda `TC-SYS-*` scompone l'output atteso in quattro elementi verificabili, così da eliminare interpretazioni soggettive durante l'esecuzione:

+ *Risposta UI:* messaggi di conferma, etichette di stato, codici pratica mostrati a schermo oppure avvisi di diagnostica/validazione (accessibili tramite `role="alert"` / `aria-live`) e preservazione dei dati inseriti in caso di errore.
+ *Risposta API / Valori restituiti:* codice di stato HTTP esatto (`200`, `201`, `400`, `403`, `409`, `500`), codice diagnostico applicativo e campi del payload DTO restituito dall'Edge Function, oppure l'esplicita assenza di chiamata di rete nei blocchi client-side.
+ *Postcondizioni di sistema:* stato finale verificabile su database PostgreSQL (`pratica`, `segnalazione`, `allegato_segnalazione`, `esito_pratica`, `storico_transizione`, `metadato_statistico`, `voce_audit`, `notifica`, `errore_notifica`), bucket Storage privato (`allegati-segnalazioni`), archivio offline `IndexedDB`, inbox SMTP Mailpit e azioni di *rollback* ACID negli scenari di guasto.
+ *Criterio `PASS` / `FAIL` e severità (`TP_Pharos` v0.4):* regola booleana oggettiva di superamento e livello di severità (`S1`–`S4`) da attribuire al `TIR` in caso di fallimento.

=== Valutazione dell'esito e severità dei difetti

Ogni esecuzione assume in modo esclusivo uno stato tra *`PASS`*, *`FAIL`* e *`BLOCKED`* (cfr. `TP_Pharos` v0.4):

- *`PASS`:* tutte le pre-condizioni sono soddisfatte e ciascuna delle quattro dimensioni dell'Oracolo (UI, API, postcondizioni di persistenza/sicurezza, assenza di effetti collaterali e di dati sensibili in chiaro) coincide integralmente con quanto specificato.
- *`FAIL`:* si osserva almeno una discrepanza rispetto all'Oracolo (messaggio/codice errato, stato persistito difforme, mancato rollback ACID, violazione RLS/RBAC o E2EE, mancata registrazione su `VoceAudit`, perdita di dati). Impone la registrazione di un *Test Incident Report (`TIR`)* con evidenze riproducibili e severità `S1`–`S4`.
- *`BLOCKED`:* il test non può essere completato per un difetto bloccante a monte o indisponibilità dell'ambiente; impone riesecuzione a causa rimossa.

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.4pt)
  #set table.cell(breakable: false)
  #table(
    columns: (14%, 56%, 30%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header([*Severità*], [*Condizione di fallimento nel contesto dei 48 TC*], [*Impatto sul rilascio (`TPD`)*]),
    [*`S1` Critico*], [Esposizione di testo/allegati in chiaro su rete/DB/Storage, bypass RBAC/RLS (`403` mancante), mutazione consentita su pratica `CHIUSA`/`ARCHIVIATA`, mancato rollback su errore Audit Log, perdita di dati del segnalante o blocco di un flusso nominale `[F3]`.], [Bloccante assoluto (`0` ammessi; *Global FAIL*).],
    [*`S2` Maggiore*], [Transizione di stato difforme da `STD_01`, validazione obbligatoria aggirata (es. esito/nota `NON_PROCEDIBILE`, tipologia/descrizione, allegato > 50 MB), e-mail inviata senza _opt-in_ o mancato isolamento di un guasto notifiche.], [Bloccante per l'accettazione (`0` ammessi prima del `TSR`).],
    [*`S3` Minore*], [Messaggio diagnostico impreciso o poco chiaro a fronte di blocco, stato persistito e integrità correttamente preservati.], [Non bloccante entro soglia TPD (`≤ 3` con _workaround_).],
    [*`S4` Cosmetico*], [Difetto puramente grafico o tipografico privo di impatto funzionale, di sicurezza o di accessibilità.], [Non bloccante; riepilogato nel `TSR`.],
  )
]

_(Nota operativa: gli esiti effettivi delle esecuzioni — `PASS` / `FAIL` / `BLOCKED` —, le evidenze e le eventuali anomalie non risiedono nel TCS, ma vengono documentati nei `TIR` e consolidati nel `TSR`.)_

== Esempio di caso di test compilato

Di seguito si riporta un esempio illustrativo di compilazione della scheda (`TC-SYS-000`, escluso dal registro di unicità tramite `esempio: true`):

#test-case(
  id: "TC-SYS-000",
  titolo: "Esempio illustrativo — Invio segnalazione con tipologia non selezionata",
  test-frame: "TF_EX_01: TIP2, DES1, EVE1, ALL1, CIF1, ORI1, CAN1",
  esempio: true,
  precondizione: [Database ripristinato (`supabase db reset`); utente `giulia.rossi@studenti.unisa.it` (`UTENTE`, UUID `10000000-0000-4000-8000-000000000001`, password `PharosTest2026!`) autenticato con Diario sbloccato (`DiarioDemo2026!`) nella vista «Nuova segnalazione». Stack Supabase e Mailpit attivi.],
  azione-input: [L'utente compila il modulo di segnalazione omettendo la tipologia:],
  input-rows: (
    ("Tipologia (TIP2)", "`null` — nessuna voce selezionata nel menu `tipologia` (`[ERROR]`)"),
    ("Componente accademica", "`STUDENTE` (`ENUM`, obbligatorio per `MetadatoStatistico`)"),
    ("Descrizione (DES1)", "`string` (66 char ≥ 10): «Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE1)", "`eventiSelezionatiIds = []` (`UUID[]`, `0` elementi)"),
    ("Allegati (ALL1)", "`allegatiAggiuntivi = []` (nessun `File` selezionato)"),
    ("Cifratura payload (CIF1)", "Web Crypto attivo (`E2EE-AES256GCM-RSAOAEP-SHA256-v1`, `iv` 16 char Base64)"),
    ("Origine (ORI1)", "`idBozza = null` (nuova segnalazione da `[*]`)"),
    ("Canale di persistenza (CAN1)", "Backend reale attivo (`POST /functions/v1/invia-segnalazione`)"),
  ),
  azione-finale: [L'utente clicca sul pulsante «Rivedi e invia segnalazione».],
  oracolo: [
    - *UI:* blocco dell'avanzamento con errore accessibile (`role="alert"`, `#err-tipologia`): «Selezionare una tipologia di segnalazione valida.»; descrizione e campi già compilati restano preservati.
    - *API:* nessuna chiamata HTTP inviata a `invia-segnalazione` (validazione client-side preventiva; su chiamata diretta API: `400` `{ error: "Tipologia di segnalazione non valida." }`).
    - *Postcondizioni:* nessuna riga creata in `segnalazione`, `pratica`, `metadato_statistico` o `notifica`; nessun avviso al `CDF`.
    - *Criterio Pass/Fail:* `PASS` se il blocco, il messaggio e l'assenza di scritture su DB sono verificati integralmente; `FAIL` (`S2` se l'invio procede senza tipologia, `S3` se il messaggio diagnostico manca pur bloccando).
  ],
)
