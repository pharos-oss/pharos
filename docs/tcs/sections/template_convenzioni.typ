#import "../util/test_case.typ": test-case
#import "../../templates/common.typ": table-style, palette-primary

= Template e convenzione nei casi di test <template_convenzioni>

Ogni caso di test del presente documento è formalizzato secondo un formato tabellare standardizzato, aderente alla struttura in sette sezioni dello standard IEEE 829 adottata da Bruegge & Dutoit e integrata con i riferimenti architetturali dell'ADR-002. Tale impostazione garantisce univocità, riproducibilità e tracciabilità bidirezionale verso i requisiti del RAD.

== Convenzioni di nomenclatura degli identificativi
Ciascun caso di test è contraddistinto da un identificativo univoco strutturato secondo lo schema:

`TC-<LIVELLO>-<NNN>`

dove `<NNN>` è un numero progressivo a tre cifre (`001`, `002`, ...) e `<LIVELLO>` identifica il livello di verifica e il relativo framework stabilito nell'ADR-002:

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
  [Logica client isolata: primitive Web Crypto (`AES-256-GCM`, `RSA-OAEP`, `PBKDF2`), _Recovery Key_, pulizia RAM/storage del _Panic Button_, archivio cifrato IndexedDB e validatori.],
  [`TC-INT-DB`],
  [Integrazione (Database)],
  [`pgTAP`],
  [Policy RLS _default-deny_ per ruolo (`UTENTE`, `CDF`, `AUDIT_AUTORIZZATO`), trigger di immutabilità sulle pratiche chiuse, catena crittografica _append-only_ `VoceAudit` e RPC `SECURITY DEFINER`.],
  [`TC-INT-API`],
  [Integrazione (Server API)],
  [`Deno Test`],
  [Contratti e controlli delle Edge Functions: `auth-guard` (whitelist dominio, JWT, MFA), rate limiting, validazione payload cifrati, gestione keystore CDF e report CUG.],
  [`TC-SYS`],
  [Sistema (End-to-End)],
  [`Playwright`],
  [Flussi funzionali e di sicurezza completi `[F1]`–`[F4]` su browser reale, modalità _offline-first_ PWA, ispezione del traffico di rete e notifiche cieche.],
  [`TC-A11Y`],
  [Non Funzionale (Accessibilità)],
  [`@axe-core/playwright`],
  [Conformità WCAG 2.1 livello AA sulle viste principali della PWA, navigazione da tastiera e contrasto cromatico.],
)

== Tecniche di progettazione e classificazione delle priorità
Per massimizzare l'efficacia nell'individuazione dei difetti, i casi di test sono progettati combinando tecniche *black-box* e verifiche orientate alla sicurezza:

- *Partizionamento in classi di equivalenza e valori limite:* suddivisione dei domini di ingresso (es. domini e-mail ammessi/non ammessi, lunghezza passphrase CDF ≥ 20 caratteri, dimensioni allegati, soglie di anonimato CUG) in partizioni valide e non valide.
- *Category-Partition (Test Frame):* combinazione sistematica delle variabili di stato e dei ruoli applicativi per generare scenari rappresentativi, identificati da un codice di _Test Frame_ (es. `TF-F1-NEG-01`).
- *Negative & Security Testing:* simulazione di tentativi di accesso non autorizzato, alterazione di byte nei payload cifrati, richieste prive di MFA e scritture dirette su tabelle protette.

A ogni caso di test è assegnata una priorità che ne regola l'ordine di esecuzione e i criteri di blocco al rilascio:

- *Critica (P1):* verifica requisiti inderogabili di sicurezza, riservatezza E2EE, controllo accessi, immutabilità dell'Audit Log o integrità delle pratiche chiuse; un esito negativo blocca il rilascio.
- *Alta (P2):* verifica i flussi funzionali primari `[F1]`–`[F4]`, il comportamento _offline-first_ della PWA e la conformità WCAG 2.1 livello AA.
- *Media (P3):* verifica flussi secondari, casi limite non bloccanti e messaggi di feedback all'utente.

== Guida ai campi del template (Struttura IEEE 829)
La scheda utilizzata nei capitoli successivi organizza le informazioni di specifica nelle sette parti previste dal modello metodologico di riferimento:

+ *Identificativo della specifica del caso di test (Intestazione e metadati):* riunisce il codice univoco (`TC-<LIVELLO>-<NNN>`), il titolo descrittivo, il livello/strumento di esecuzione, la priorità (`P1`–`P3`) e il codice di _Test Frame_ o tecnica impiegata per derivare il caso.
+ *Elementi oggetto di test:* elenca il flusso architetturale (`[F1]`–`[F4]` o area trasversale), i sottosistemi/componenti software esercitati e la tracciabilità puntuale verso i requisiti del `RAD`, le specifiche di `SDD`/`DPD` e le decisioni dell'`ADR-002`.
+ *Specifiche di input:* definisce in modo esatto e riproducibile tutti i valori in ingresso forniti al sistema (campi dei form, file cifrati, token JWT, intestazioni HTTP, eventi utente o payload manipolati).
+ *Specifiche di output:* descrive l'oracolo di test, ovvero l'insieme delle condizioni osservabili che determinano il superamento del caso (messaggi a schermo, codici di risposta HTTP, stato finale dei record nel database o in IndexedDB, voci di Audit Log, assenza di dati in chiaro e vincoli temporali).
+ *Requisiti ambientali:* specifica la configurazione tecnica e lo stato iniziale necessari prima dell'avvio del test (ambiente containerizzato `Supabase CLI`, browser, server SMTP locale Mailpit, utenze e ruoli preconfigurati, stato iniziale dei dati e connettività _online_ oppure _offline_).
+ *Requisiti procedurali speciali:* indica eventuali vincoli operativi particolari richiesti durante l'esecuzione (es. disconnessione simulata della rete, intercettazione del traffico HTTP, ispezione diretta del database o verifica dello svuotamento della RAM) unitamente alla sequenza ordinata dei passi da eseguire.
+ *Dipendenze tra casi di test:* riporta gli identificativi degli eventuali casi di test che devono essere eseguiti prima del caso corrente per predisporne lo stato, oppure dichiara l'indipendenza del test.

*(Nota operativa: gli esiti effettivi delle esecuzioni — `Pass` / `Fail` —, i log raccolti e le eventuali anomalie non risiedono nel TCS, ma vengono documentati nei Test Incident Report (`TIR`) e consolidati nel Test Summary Report (`TSR`)).*

== Esempio di caso di test compilato
Di seguito si riporta un esempio illustrativo di applicazione del template al flusso `[F1]`:

#test-case(
  id: "TC-SYS-001",
  titolo: "Rifiuto registrazione self-service con dominio e-mail non istituzionale",
  livello: "Sistema (E2E)",
  strumento: "Playwright",
  priorita: "Critica (P1)",
  test-frame: "TF-F1-NEG-01 (Partizionamento in classi di equivalenza — Dominio non valido)",
  test-items: [
    - *Flusso:* `[F1]` Autenticazione e Controllo Accessi (registrazione self-service).
    - *Componenti:* Vista registrazione PWA, Supabase Auth Hook / trigger di validazione dominio.
    - *Tracciabilità:* `RAD` (`RF_AU_01`, `RNF_S_01`), `ADR-002` (Sez. 4.2 — Registrazione Utenti e Whitelist Dominio).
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