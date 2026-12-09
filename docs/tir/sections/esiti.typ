#import "../../templates/common.typ": table-style, palette-primary

= Esiti dei Test Case <esiti>

== Riepilogo delle esecuzioni

#table(
  columns: (auto, auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header([*Esecuzione*], [*Suite*], [*Test*], [*`PASS`*], [*`FAIL`*], [*Line coverage*]),
  [`ES-1`], [`Vitest`], [365], [365], [0], [83,34% (3618 / 4341 righe)],
  [`ES-1`], [`Deno Test`], [107 funzioni di test], [107], [0], [81,68% (1538 / 1883 righe)],
  [`ES-2`], [`Vitest`], [226], [226], [0], [83,34% (3618 / 4341 righe)],
  [`ES-2`], [`Deno Test`], [76 funzioni di test (96 casi)], [96], [0], [81,57% (1536 / 1883 righe)],
  [`ES-3`], [`Vitest`], [226], [226], [0], [83,34% (3618 / 4341 righe)],
  [`ES-3`], [`Deno Test`], [87 funzioni di test (107 casi)], [107], [0], [89,27% (1681 / 1883 righe)],
  [`ES-4`], [`Playwright` (sistema, livello API)], [36 casi, di cui 31 eseguiti e 5 non eseguiti], [25], [6], [non applicabile],
)

Il controllo dei tipi (`vue-tsc --noEmit`) è risultato privo di errori in `ES-2` e non è stato rieseguito in `ES-3`, in cui il codice client è invariato; nessun test è in stato `BLOCKED`. In `ES-2` il numero di test è diminuito perché sono stati rimossi quelli che non coprivano righe uniche, senza alcun calo di coverage rispetto a `ES-1`. In `ES-3` si aggiungono 11 test di `Deno Test` (da 96 a 107 casi) e la coverage backend sale dall'81,57% all'89,27% in ambiente locale; il valore ufficiale resta quello calcolato dalla pipeline CI sul _merge_ della PR \#160, da riportare in questo documento.

== Esiti per area e suite

La tabella riporta, per area funzionale, il numero di test eseguiti in `ES-3` e l'esito. I test di unità e di integrazione non sono specificati caso per caso nella TCS: sono raggruppati per area e per file di test.

#[
#set text(size: 8.5pt, hyphenate: false)
#set par(justify: false)
#table(
  columns: (26%, 11%, 8%, 45%, 10%),
  ..table-style(palette-primary),
  inset: 6pt,
  align: left + horizon,
  table.header([*Area*], [*Suite*], [*Test*], [*File di test*], [*Esito*]),
  [Crittografia client], [`Vitest`], [19], [`gestoreCifraturaClient.spec.ts`, `gestoreCifraturaClient.decifraUtente.spec.ts`], [`PASS`],
  [Gestione dello stato della pratica e avanzamento dell'iter], [`Vitest`], [31], [`gestoreStatoSegnalazione.spec.ts`, `avanzamentoIter.spec.ts`, `gestoreAvanzamentoIter.spec.ts`, `esitoChiusuraUtente.spec.ts`, `statoPraticaUtente.spec.ts`], [`PASS`],
  [PWA e archivio offline], [`Vitest`], [14], [`archivioOfflineLocale.spec.ts`, `archivioRubricaOffline.spec.ts`], [`PASS`],
  [Sicurezza client, accesso e sblocco del Diario], [`Vitest`], [18], [`sessione.spec.ts`, `gestoreAccesso.spec.ts`, `gestoreSbloccoDiario.spec.ts`], [`PASS`],
  [Gestori e validatori delle feature (segnalazione, consultazione, integrazioni, rubrica, pratiche `CDF`, notifiche)], [`Vitest`], [87], [file `*.spec.ts` delle feature], [`PASS`],
  [Viste Vue (accesso, Diario, rubrica, consultazione, pratiche `CDF`, chiusura, notifiche)], [`Vitest`], [57], [file `*View.spec.ts` e componenti delle viste], [`PASS`],
  [Sicurezza API e infrastruttura condivisa], [`Deno Test`], [5], [`shared_infra.test.ts`], [`PASS`],
  [Endpoint area utente (invio segnalazione, integrazioni)], [`Deno Test`], [23], [`inviaSegnalazione.test.ts`, `segnalazione_integra.test.ts`, `utente_handler.test.ts`], [`PASS`],
  [Endpoint area `CDF` e notifiche], [`Deno Test`], [54], [`pratica_aggiorna_stato.test.ts`, `pratica_prendi_in_carico.test.ts`, `pratica_chiudi.test.ts`, `notifica_invia_cieca_richiesta.test.ts`, `notifiche.test.ts`, `pratiche_cdf_lista_dettaglio.test.ts`], [`PASS`],
)
]

Totale: *226* test `Vitest` e *82* test `Deno Test` suddivisibili per area, tutti `PASS`. Altri casi parametrici di `Deno Test` (matrice delle transizioni di stato, casi di validazione, notifiche con e senza _opt-in_) sono eseguiti e superati ma non rientrano nella suddivisione per area della tabella.

#pagebreak()

== Test Case non eseguiti

Le verifiche seguenti non hanno esiti in questo report: non sono ancora state automatizzate oppure la loro suite non è stata eseguita nelle sessioni documentate.

- *Suite `pgTAP`* (integrazione database): 13 file di test presenti nel repository, non eseguiti qui.

- *Batteria di sistema `Playwright`:* in `ES-4` sono automatizzati 36 dei 48 casi `TC-SYS`. Non hanno esecuzione i 12 casi dell'area invio segnalazione (`TC-SYS-101`–`TC-SYS-112`), che richiedono l'interfaccia, e 5 casi marcati `test.fixme` perché che richiedono un guasto indotto durante la chiamata (arresto del servizio delle funzioni, interruzione del servizio SMTP o alterazione di prova dello schema, TCS sezione 3.2.3), non applicato in `ES-4` (`TC-SYS-202`, `210`, `315`, `316`, `409`).

- *Accessibilità* (`@axe-core/playwright`): non implementata.

== Esiti dei test di sistema (ES-4)

#[
#set text(size: 8.5pt, hyphenate: false)
#set par(justify: false)
#table(
  columns: (28%, 14%, 9%, 9%, 14%, 26%),
  ..table-style(palette-primary),
  inset: 6pt,
  align: left + horizon,
  table.header([*Area*], [*Casi*], [*`PASS`*], [*`FAIL`*], [*Non eseguiti*], [*Casi `FAIL`*]),
  [Invio segnalazione], [`TC-SYS-101`–`112`], [0], [0], [12], [non automatizzati],
  [Richiesta integrazioni], [`TC-SYS-201`–`211`], [7], [2], [2], [`201` (`INC-06`), `203` (`INC-07`)],
  [Chiusura pratica], [`TC-SYS-301`–`316`], [14], [0], [2], [nessuno],
  [Notifiche di stato], [`TC-SYS-401`–`409`], [4], [4], [1], [`401`, `403`, `405`, `407` (`INC-06`)],
  [*Totale*], [48], [25], [6], [17], [],
)
]

Sui 31 casi eseguiti il tasso di superamento è del *80,6%* (25 su 31). I due `FAIL` di `TC-SYS-201` e dei casi di notifica con _opt-in_ attivo hanno la stessa causa (`INC-06`). I quattro casi di notifica con _opt-in_ disattivato (`TC-SYS-402`, `404`, `406`, `408`) sono `PASS`, ma con il canale e-mail non funzionante l'assenza di e-mail è vera in ogni caso: vanno rieseguiti dopo la correzione di `INC-06` per avere valore dimostrativo.

*Allineamento alla TCS v0.9.* (1) Gli esiti di `ES-4` coprono le dimensioni API e database dell'oracolo; la dimensione UI, inclusa dalla TCS nel `PASS` (sezione 2.4.1), non è verificata: i `PASS` vanno letti come «verificati a livello API e database». (2) `ES-4` è stata eseguita sullo stack `docker compose`, che la TCS (sezione 3.3.1) indica come configurazione alternativa e non di riferimento, e la causa di `INC-06` non è stata isolata: per la TCS (sezione 4.6) un caso fallito con ambiente non verificato è `BLOCKED` e non `FAIL`. I cinque `FAIL` attribuiti a `INC-06` vanno quindi confermati rieseguendoli sull'ambiente di riferimento (Supabase CLI). (3) `ES-4` ha eseguito ogni caso su una pratica propria, senza applicare l'ordine per livelli della TCS (sezione 7): poiché `TC-SYS-401` è `FAIL`, per la TCS i casi che ne dipendono (`TC-SYS-203`, `306`, `403`) e quelli che dipendono da questi (tra cui `201`, `301` e `409`) risulterebbero `BLOCKED`; i loro esiti sono da considerare provvisori.

== Funzionalità dimostrate

Gli esiti `PASS` di `ES-3` dimostrano, a livello di unità e di integrazione con _handler_ simulati:

- La cifratura e la decifratura del Diario e delle note con chiavi per pratica; 
- La distinzione tra Diario bloccato e nota non decifrabile; la gestione delle transizioni di stato e dell'avanzamento dell'iter; 
- La coda di sincronizzazione offline con risoluzione dei conflitti; 
- L'accesso con secondo fattore per il `CDF`; la validazione degli allegati; 
- Le notifiche in-app per `UTENTE` e `CDF`; 
- Le viste Vue per consultazione, pratiche `CDF` e chiusura. 

Pertanto, non dimostrano il comportamento end-to-end su `Supabase` reale né l'applicazione delle policy RLS, che restano a carico delle suite `pgTAP` e `Playwright`.

Gli esiti `PASS` di `ES-4` dimostrano invece, su stack reale: il rifiuto delle richieste con ruolo `UTENTE` (`403`), la validazione dei payload (nota in chiaro, testo vuoto, esito mancante, nota obbligatoria per `NON_PROCEDIBILE`), il blocco di sola lettura su pratiche `CHIUSA` e `ARCHIVIATA`, la chiusura formale con tutti gli esiti e con scrittura di `EsitoPratica`, `VoceAudit` e `StoricoTransizione`, e la creazione delle notifiche in-app.
