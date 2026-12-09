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

Ogni scheda operativa è organizzata in cinque blocchi essenziali, progettati per consentire l'esecuzione immediata senza ambiguità:

+ *Intestazione (`Test Case ID` | `Test Frame`):* riporta l'identificativo univoco `TC-SYS-<NNN>` e il codice del Test Frame accompagnato dall'elenco completo di tutti i codici scelta che lo compongono.
+ *Elementi oggetto di test:* elenca, per ciascun caso, la feature del `TP_Pharos` (`FT_04`, `FT_06`, `FT_08`) e il flusso `[F3]` di appartenenza, l'oggetto puntuale della verifica (funzionalità, guardia di stato, vincolo o scenario di guasto), i moduli, i sottosistemi, le classi e le Edge Function coinvolti, la tracciabilità verso `RAD_Pharos`, `SDD_Pharos`, `DPD_Pharos` e `ADR-002` e le versioni dei documenti e dell'ambiente (Supabase CLI, Deno, build del frontend) con l'eventuale configurazione specifica del caso. I contenuti sono mantenuti in `docs/tcs/data/test_items.typ`, una voce per identificativo `TC-SYS-<NNN>`: la compilazione si interrompe se una scheda ne è priva.
+ *Pre-condizione:* descrive lo stato iniziale del sistema, l'utenza autenticata, il ruolo, lo stato della pratica e la configurazione dei servizi richiesti prima di avviare il flusso.
+ *Flusso di eventi:* descrive la sequenza operativa numerata:
  - passo `1`: tabella interna a due colonne `INPUT | VALORE`, che associa a ogni parametro o condizione ambientale del Test Frame (con il relativo codice scelta) il dato concreto inserito o predisposto;
  - passo `2` (ed eventuali passi successivi): azione di conferma, invio o invocazione che innesca l'operazione sotto test.
+ *Oracolo:* enuncia in forma chiara e verificabile il risultato atteso (esito UI, stato persistito sul database, integrità crittografica E2EE, `VoceAudit`, notifiche cieche o codice di errore) rispetto al quale determinare l'esito _Pass_ / _Fail_.

_(Nota operativa: gli esiti effettivi delle esecuzioni — `Pass` / `Fail` —, le evidenze e le eventuali anomalie non risiedono nel TCS, ma vengono documentati nei Test Incident Report (`TIR`) e consolidati nel Test Summary Report (`TSR`))._

== Esempio di caso di test compilato

Di seguito si riporta un esempio illustrativo di compilazione della scheda (`TC-SYS-000`, escluso dal registro di unicità tramite `esempio: true`):

#test-case(
  id: "TC-SYS-000",
  titolo: "Esempio illustrativo — Invio segnalazione con tipologia non selezionata",
  test-frame: "TF_EX_01: TIP2, DES1, EVE1, ALL1, CIF1, ORI1, CAN1",
  esempio: true,
  precondizione: [L'utente `giulia.rossi@studenti.unisa.it` (`UTENTE`) ha effettuato l'accesso, ha sbloccato il Diario e si trova nella schermata «Nuova segnalazione».],
  azione-input: [L'utente compila il modulo di segnalazione omettendo la tipologia:],
  input-rows: (
    ("Tipologia (TIP2)", "Nessuna tipologia selezionata (`null`, `[ERROR]`)"),
    ("Descrizione (DES1)", "«Dal 3 novembre il responsabile mi esclude dalle riunioni di gruppo.»"),
    ("Eventi del Diario (EVE1)", "Nessun evento selezionato (`0` elementi)"),
    ("Allegati (ALL1)", "Nessun file allegato"),
    ("Cifratura payload (CIF1)", "Cifratura E2EE attiva"),
    ("Origine (ORI1)", "Nuova segnalazione (`bozzaId == null`)"),
    ("Canale di persistenza (CAN1)", "Backend operativo"),
  ),
  azione-finale: [L'utente clicca sul pulsante di invio della segnalazione.],
  oracolo: [L'invio è bloccato con messaggio di errore accessibile sul campo tipologia; nessuna riga è creata sul database, nessuna notifica è inviata al `CDF` e i dati già inseriti nel modulo sono preservati.],
)
