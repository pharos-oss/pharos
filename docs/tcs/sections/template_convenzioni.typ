#import "../util/test_case.typ": test-case
#import "../../templates/common.typ": table-style, palette-primary

= Template e convenzione nei casi di test <template_convenzioni>

Ogni caso di test del presente documento è formalizzato secondo un formato tabellare standardizzato, aderente alla struttura in sette sezioni dello standard IEEE 829 adottata da Bruegge & Dutoit e integrata con i riferimenti architetturali dell'ADR-002 e del Test Plan Document (TPD). Tale impostazione garantisce univocità, riproducibilità e tracciabilità bidirezionale verso i Test Frame, i requisiti del RAD e le test suite automatizzate.

== Convenzioni di nomenclatura degli identificativi
Per conciliare la stabilità della documentazione di specifica con l'elevata granularità dei test automatizzati scritti in fase di implementazione, la codifica degli identificativi adotta uno *schema gerarchico a due livelli*:

`TC-<LIVELLO>-<NNN>[.<NN>]`

- *Livello 1 — Identificativo di Specifica (`TC-<LIVELLO>-<NNN>`, presente nel TCS):* identifica un _caso di test logico_, ossia un singolo contratto comportamentale, requisito o scenario di errore con oracolo ben definito. Il codice numerico `<NNN>` a tre cifre (`001`–`999`) è ripartito in *fasce numeriche da 100 riservate per modulo o area funzionale* (cfr. @identificativi_casi_di_test).
- *Livello 2 — Sotto-indice di Esecuzione (`.<NN>`, presente nel codice sorgente, CI, TIR e TSR):* suffisso progressivo opzionale a due cifre (`01`–`99`) assegnato ai singoli casi atomici automatizzati (`it()`, `test()`, asserzioni `pgTAP`) che verificano variazioni di input, casi limite o parametrizzazioni interne del medesimo caso di test logico `TC-<LIVELLO>-<NNN>`.

Il prefisso fisso `TC` distingue univocamente i casi di test dagli altri artefatti di progetto (`TF_*` per i Test Frame, `FT_*` per le funzionalità, `RF_*`/`RNF_*` per i requisiti, `TIR_*` per gli incidenti), mentre `<LIVELLO>` identifica il livello di verifica e lo strumento ADR-002:

#set table.cell(breakable: false)
#table(
  columns: (auto, auto, auto, 1fr),
  ..table-style(palette-primary),
  inset: 9pt,
  align: horizon,
  table.header(
    [*Prefisso*],
    [*Livello di Test*],
    [*Strumento*],
    [*Ambito di Verifica*],
  ),
  [`TC-UNIT`],
  [Unità],
  [`Vitest`],
  [Logica client isolata: primitive Web Crypto (`AES-256-GCM`, `RSA-OAEP`, `PBKDF2`), _Recovery Key_, gestore dello stato (`State` pattern), `ArchivioOfflineLocale` (`Dexie.js`), _Panic Button_ e validatori.],
  [`TC-INT-DB`],
  [Integrazione (Database)],
  [`pgTAP`],
  [Policy RLS _default-deny_ per ruolo (`UTENTE`, `CDF`, `AUDIT_AUTORIZZATO`), trigger di immutabilità sulle pratiche chiuse/archiviate, catena crittografica _append-only_ `VoceAudit` e RPC `SECURITY DEFINER`.],
  [`TC-INT-API`],
  [Integrazione (Server API)],
  [`Deno Test`],
  [Contratti e controlli delle Edge Functions: `auth-guard` (whitelist dominio, JWT, MFA, rate limiting), validazione payload cifrati, keystore CDF, workflow pratiche, notifiche cieche e report CUG.],
  [`TC-SYS`],
  [Sistema (End-to-End)],
  [`Playwright`],
  [Flussi funzionali e di sicurezza completi `[F1]`–`[F4]` su browser reale, casi derivati dai Test Frame _Category Partition_ di @casi_test, modalità _offline-first_ PWA, ispezione del traffico di rete e notifiche cieche.],
  [`TC-A11Y`],
  [Non Funzionale (Accessibilità)],
  [`@axe-core/playwright`],
  [Conformità WCAG 2.1 livello AA sulle viste principali della PWA e della dashboard CDF, navigazione da tastiera, gestione focus e contrasto cromatico.],
)

=== Criterio di allocazione (`.NN` vs nuovo `NNN`) e regole di unicità
Per consentire al team di aggiungere test durante lo sviluppo senza destabilizzare il TCS o introdurre collisioni, vigono le seguenti regole vincolanti:

#table(
  columns: (1.2fr, auto, 1fr),
  ..table-style(palette-primary),
  inset: 8pt,
  align: left + horizon,
  table.header(
    [*Situazione in fase di implementazione*],
    [*Codifica da adottare*],
    [*Impatto sul documento TCS*],
  ),
  [Nuova variazione di input, valore limite, payload vuoto/lungo o combinazione interna a un contratto/oracolo già specificato],
  [Sotto-indice `.NN` nel codice (es. `TC-UNIT-100.14`)],
  [Nessuno: la scheda `TC-UNIT-100` resta invariata; il conteggio dei test eseguiti è consolidato nel `TSR`.],
  [Nuovo requisito, nuovo meccanismo architetturale o nuova classe di errore con oracolo e precondizioni distinti],
  [Nuovo codice `NNN` nella fascia riservata al modulo (es. `TC-UNIT-106`)],
  [Aggiunta in coda alla fascia aperta (`106–199`), senza mai rinumerare gli ID esistenti.],
)

+ *Unicità globale e verifica a tempo di compilazione:* ogni stringa `TC-<LIVELLO>-<NNN>` può essere assegnata a una sola scheda nel TCS. La macro `#test-case` registra ogni codice operativo in un registro statico Typst (`_tc-registry`) e interrompe la compilazione in caso di duplicazione. Il codice `000` (es. `TC-SYS-000`) è riservato esclusivamente agli esempi illustrativi.
+ *Immutabilità storica:* un identificativo assegnato non viene mai riutilizzato per uno scenario diverso; un caso rimosso viene contrassegnato come deprecato per preservare la coerenza storica di `TIR`, `TSR` e log CI.
+ *Mappatura con i Test Frame (`TF_<AREA>_<NN>`):* per le quattro aree critiche formalizzate tramite _Category Partition_ in @casi_test, ogni Test Case di sistema appartiene alla fascia dedicata (`100` Invio segnalazione, `200` Richiesta integrazioni, `300` Chiusura pratica, `400` Ricezione notifiche) e dichiara i Test Frame coperti. La cardinalità `TF → TC` è `1:1` per i frame d'errore o scenari isolati e `N:1` per combinazioni nominali o stati equivalenti raggruppati in un unico caso parametrizzato (es. `TF_CHI_01–TF_CHI_03 → TC-SYS-300`). Il codice non è un'etichetta: nel campo «Specifiche di input» la scheda riporta, per ogni Test Frame coperto, la tupla astratta di scelte derivata in @processo_derivazione e i dati concreti che la istanziano; per le funzionalità con un solo input significativo non si usano Test Frame e la scheda indica la tecnica _Equivalence Class Partitioning_ (ECP).
+ *Tracciabilità verso le suite automatizzate e il TSR:* ciascuna test suite riporta l'identificativo di Livello 1 nel blocco radice del test (es. blocco `describe` o sezione SQL `pgTAP`) e l'identificativo di Livello 2 (`.01`, `.02`, ...) nei singoli casi atomici (`it`, `test`, asserzioni `ok`), garantendo correlazione diretta tra i log della CI GitHub Actions, eventuali `TIR` e il presente TCS. Nel `TSR` conclusivo vengono riportate congiuntamente entrambe le metriche: copertura dei casi di test logici specificati nel TCS (Livello 1) e numero totale di test automatizzati eseguiti in CI (Livello 2).

== Tecniche di progettazione e classificazione delle priorità
Per massimizzare l'efficacia nell'individuazione dei difetti, i casi di test sono progettati combinando tecniche *black-box* e verifiche orientate alla sicurezza:

- *Category-Partition (Test Frame):* scomposizione sistematica di parametri, categorie, scelte e vincoli (`[PROPERTY]`, `[IF]`, `[ERROR]` con _Single-Error partitioning_) definita in @casi_test per generare i Test Frame `TF_<AREA>_<NN>` (`TF_INV_*`, `TF_RIC_*`, `TF_CHI_*`, `TF_NOT_*`).
- *Partizionamento in classi di equivalenza e valori limite:* suddivisione dei domini di ingresso (es. domini e-mail ammessi/non ammessi, lunghezza passphrase CDF ≥ 20 caratteri, dimensioni allegati, soglie minime di anonimato CUG) in partizioni valide e non valide.
- *Negative & Security Testing:* simulazione di tentativi di accesso non autorizzato, escalation di ruolo (`UTENTE → CDF`), alterazione di byte nei payload cifrati (`payload_cifrato`/`iv`), richieste prive di MFA e scritture dirette su tabelle protette o pratiche chiuse.

A ogni caso di test è assegnata una priorità che ne regola l'ordine di esecuzione e i criteri di blocco al rilascio:

- *Critica (P1):* verifica requisiti inderogabili di sicurezza, riservatezza E2EE, controllo accessi RBAC/RLS, immutabilità dell'Audit Log o integrità delle pratiche chiuse; un esito negativo blocca il rilascio.
- *Alta (P2):* verifica i flussi funzionali primari `[F1]`–`[F4]`, il comportamento _offline-first_ della PWA e la conformità WCAG 2.1 livello AA.
- *Media (P3):* verifica flussi secondari, casi limite non bloccanti e messaggi di feedback all'utente.

== Guida ai campi del template (Struttura IEEE 829)
La scheda utilizzata nei capitoli successivi organizza le informazioni di specifica nelle sette parti previste dal modello metodologico di riferimento:

+ *Identificativo della specifica del caso di test (Intestazione e metadati):* riunisce il codice univoco (`TC-<LIVELLO>-<NNN>`), il titolo descrittivo, il livello/strumento di esecuzione, la priorità (`P1`–`P3`), il riferimento ai _Test Frame_ (`TF_<AREA>_<NN>`) derivati in @casi_test o, in loro assenza, alla tecnica impiegata (ECP, white-box, contratto, audit WCAG) e, ove utile, il prefisso dei sotto-casi automatizzati (`.01–.NN`).
+ *Elementi oggetto di test:* elenca il flusso architetturale (`[F1]`–`[F4]` o area trasversale), i sottosistemi/componenti software esercitati e la tracciabilità puntuale verso i requisiti del `RAD`, le specifiche di `SDD`/`DPD` e le decisioni dell'`ADR-002`.
+ *Specifiche di input:* definisce in modo esatto e riproducibile tutti i valori in ingresso forniti al sistema (campi dei form, file cifrati, token JWT, intestazioni HTTP, eventi utente o payload manipolati).
+ *Specifiche di output:* descrive l'oracolo di test, ovvero l'insieme delle condizioni osservabili che determinano il superamento del caso (messaggi a schermo, codici di risposta HTTP, stato finale dei record nel database o in IndexedDB, voci di Audit Log, assenza di dati in chiaro e vincoli temporali).
+ *Requisiti ambientali:* specifica la configurazione tecnica e lo stato iniziale necessari prima dell'avvio del test (ambiente containerizzato `Supabase CLI`, browser, server SMTP locale Mailpit, utenze e ruoli preconfigurati, stato iniziale dei dati e connettività _online_ oppure _offline_).
+ *Requisiti procedurali speciali:* indica eventuali vincoli operativi particolari richiesti durante l'esecuzione (es. disconnessione simulata della rete, intercettazione del traffico HTTP, ispezione diretta del database o verifica dello svuotamento della RAM) unitamente alla sequenza ordinata dei passi da eseguire.
+ *Dipendenze tra casi di test:* riporta gli identificativi degli eventuali casi di test che devono essere eseguiti prima del caso corrente per predisporne lo stato, oppure dichiara l'indipendenza del test.

_(Nota operativa: gli esiti effettivi delle esecuzioni — `Pass` / `Fail` —, i log raccolti e le eventuali anomalie non risiedono nel TCS, ma vengono documentati nei Test Incident Report (`TIR`) e consolidati nel Test Summary Report (`TSR`))._

== Esempio di caso di test compilato
Di seguito si riporta un esempio illustrativo di compilazione della scheda (identificato dal codice convenzionale `TC-SYS-000` riservato agli esempi, escluso dal registro di unicità tramite `esempio: true` per non collidere con gli identificativi operativi censiti in @identificativi_casi_di_test):

#test-case(
  id: "TC-SYS-000",
  titolo: "Esempio — Rifiuto registrazione self-service con dominio e-mail non istituzionale",
  livello: "Sistema (E2E)",
  strumento: "Playwright",
  priorita: "Critica (P1)",
  test-frame: "Tecnica: Partizionamento in classi di equivalenza + Security Testing (Dominio non valido / Tentativo escalation ruolo)",
  sotto-casi: "TC-SYS-000.01–.NN (esempio illustrativo)",
  esempio: true,
  test-items: [
    - *Flusso:* `[F1]` Autenticazione e Controllo Accessi (registrazione self-service).
    - *Componenti:* Vista registrazione PWA, Supabase Auth Hook / trigger di validazione dominio.
    - *Tracciabilità:* `RAD` v1.3 (`RNF_S_01`), `SDD` v1.5 (`GestoreAccessiSicurezza`), `ADR-002` (Sez. 4.2 — Registrazione Utenti e Whitelist Dominio).
  ],
  input: [
    - *Indirizzo e-mail:* `utente.esterno@gmail.com` _(partizione non valida — dominio esterno)_.
    - *Password:* `PasswordSicura!2026`.
    - *Payload manipolato (opzionale):* campo `role: "CDF"` iniettato nei metadati della richiesta HTTP.
  ],
  output: [
    - L'interfaccia mostra un messaggio di errore chiaro e accessibile che richiede l'uso di un indirizzo istituzionale autorizzato.
    - L'endpoint di registrazione restituisce un codice di errore HTTP `4xx`.
    - Nessun record viene inserito in `auth.users` né nelle tabelle applicative; nessuna e-mail di conferma viene accodata su Mailpit.
  ],
  ambiente: [
    - Istanza locale containerizzata (`Supabase CLI`) con whitelist domini configurata su `@studenti.unisa.it` e `@unisa.it`, Mailpit attivo.
    - Browser Chromium gestito da Playwright con contesto pulito (nessuna sessione o cookie attivo).
    - Database privo di account associati all'indirizzo `utente.esterno@gmail.com`.
  ],
  procedura: [
    + Aprire la vista pubblica di registrazione, compilare i campi con gli input indicati e inviare il modulo.
    + Intercettare la risposta HTTP di signup tramite le API di rete di Playwright per verificare il codice di stato `4xx`.
    + Eseguire una verifica diretta sulla tabella `auth.users` e sull'inbox Mailpit al termine dell'operazione per accertare l'assenza di effetti collaterali.
  ],
  dipendenze: [
    Nessuna (caso di test autonomo e ripetibile).
  ],
)