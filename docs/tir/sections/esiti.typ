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

- *Batteria di sistema `Playwright`:* i 48 casi di test di sistema `TC-SYS-101`–`TC-SYS-409` derivati dai Test Frame con il metodo _Category-Partition_ non hanno esecuzione in questo report.

- *Accessibilità* (`@axe-core/playwright`): non implementata.

== Funzionalità dimostrate

Gli esiti `PASS` di `ES-3` dimostrano, a livello di unità e di integrazione con _handler_ simulati:

- La cifratura e la decifratura del Diario e delle note con chiavi per pratica; 
- La distinzione tra Diario bloccato e nota non decifrabile; la gestione delle transizioni di stato e dell'avanzamento dell'iter; 
- La coda di sincronizzazione offline con risoluzione dei conflitti; 
- L'accesso con secondo fattore per il `CDF`; la validazione degli allegati; 
- Le notifiche in-app per `UTENTE` e `CDF`; 
- Le viste Vue per consultazione, pratiche `CDF` e chiusura. 

Pertanto, non dimostrano il comportamento end-to-end su `Supabase` reale né l'applicazione delle policy RLS, che restano a carico delle suite `pgTAP` e `Playwright`.
