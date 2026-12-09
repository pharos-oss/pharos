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

== Esiti per Test Case della TCS

La tabella riporta, per ogni caso di Livello 1 con test automatizzati, il numero di sotto-casi eseguiti in `ES-3` e l'esito. I sotto-casi sono i test il cui titolo inizia con `TC-<LIVELLO>-<NNN>.<NN>`.

#table(
  columns: (auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header([*ID Livello 1*], [*Suite*], [*Sotto-casi*], [*Esito*]),
  [`TC-INT-API-100`], [Deno Test], [2], [`PASS`],
  [`TC-INT-API-101`], [Deno Test], [2], [`PASS`],
  [`TC-INT-API-102`], [Deno Test], [1], [`PASS`],
  [`TC-INT-API-201`], [Deno Test], [5], [`PASS`],
  [`TC-INT-API-202`], [Deno Test], [6], [`PASS`],
  [`TC-INT-API-203`], [Deno Test], [12], [`PASS`],
  [`TC-INT-API-300`], [Deno Test], [26], [`PASS`],
  [`TC-INT-API-301`], [Deno Test], [10], [`PASS`],
  [`TC-INT-API-303`], [Deno Test], [10], [`PASS`],
  [`TC-INT-API-304`], [Deno Test], [8], [`PASS`],
  [`TC-UNIT-101`], [Vitest], [5], [`PASS`],
  [`TC-UNIT-102`], [Vitest], [2], [`PASS`],
  [`TC-UNIT-103`], [Vitest], [2], [`PASS`],
  [`TC-UNIT-104`], [Vitest], [3], [`PASS`],
  [`TC-UNIT-105`], [Vitest], [2], [`PASS`],
  [`TC-UNIT-106`], [Vitest], [5], [`PASS`],
  [`TC-UNIT-200`], [Vitest], [5], [`PASS`],
  [`TC-UNIT-204`], [Vitest], [13], [`PASS`],
  [`TC-UNIT-205`], [Vitest], [13], [`PASS`],
  [`TC-UNIT-300`], [Vitest], [5], [`PASS`],
  [`TC-UNIT-301`], [Vitest], [3], [`PASS`],
  [`TC-UNIT-302`], [Vitest], [1], [`PASS`],
  [`TC-UNIT-303`], [Vitest], [5], [`PASS`],
  [`TC-UNIT-400`], [Vitest], [2], [`PASS`],
  [`TC-UNIT-401`], [Vitest], [1], [`PASS`],
  [`TC-UNIT-402`], [Vitest], [10], [`PASS`],
  [`TC-UNIT-403`], [Vitest], [5], [`PASS`],
  [`TC-UNIT-500`], [Vitest], [1], [`PASS`],
  [`TC-UNIT-501`], [Vitest], [2], [`PASS`],
  [`TC-UNIT-503`], [Vitest], [8], [`PASS`],
  [`TC-UNIT-504`], [Vitest], [14], [`PASS`],
  [`TC-UNIT-505`], [Vitest], [5], [`PASS`],
  [`TC-UNIT-506`], [Vitest], [8], [`PASS`],
  [`TC-UNIT-507`], [Vitest], [18], [`PASS`],
  [`TC-UNIT-508`], [Vitest], [20], [`PASS`],
  [`TC-UNIT-509`], [Vitest], [11], [`PASS`],
  [`TC-UNIT-600`], [Vitest], [3], [`PASS`],
  [`TC-UNIT-601`], [Vitest], [3], [`PASS`],
  [`TC-UNIT-602`], [Vitest], [7], [`PASS`],
  [`TC-UNIT-603`], [Vitest], [17], [`PASS`],
  [`TC-UNIT-604`], [Vitest], [5], [`PASS`],
  [`TC-UNIT-605`], [Vitest], [3], [`PASS`],
  [`TC-UNIT-606`], [Vitest], [3], [`PASS`],
  [`TC-UNIT-607`], [Vitest], [13], [`PASS`],
  [`TC-UNIT-608`], [Vitest], [3], [`PASS`],
)

Totale: *226* sotto-casi `Vitest` su 35 casi di Livello 1 e *82* sotto-casi `Deno Test` con indice `.NN` su 10 casi di Livello 1, tutti `PASS`. Altri casi parametrici di `Deno Test` (matrice delle transizioni di stato, casi di validazione, notifiche con e senza _opt-in_) sono eseguiti e superati ma riportano nel titolo i _Test Frame_ e non un sotto-indice univoco.

#pagebreak()

== Test Case non eseguiti

I casi di Livello 1 seguenti non hanno esiti in questo report, ed non sono ancora stati automatizzati, oppure la loro suite non è stata eseguita nelle sessioni documentate.

- *Suite `pgTAP`* (`TC-INT-DB`): 13 file di test presenti nel repository, non eseguiti qui.

- *Suite di sistema `Playwright`* (`TC-SYS`) e accessibilità (`TC-A11Y`): non implementate; i _Test Frame_ derivati con il metodo _Category-Partition_ non hanno esecuzione.

- *Casi di Livello 1 senza sotto-casi nel codice*: `TC-UNIT-100`, `TC-UNIT-201`–`TC-UNIT-203`, `TC-UNIT-502`, e i casi `TC-INT-API` non elencati nella tabella precedente (`TC-INT-API-200`, `TC-INT-API-302`, `TC-INT-API-400`, `TC-INT-API-401`).

== Funzionalità dimostrate

Gli esiti `PASS` di `ES-3` dimostrano, a livello di unità e di integrazione con _handler_ simulati:

- La cifratura e la decifratura del Diario e delle note con chiavi per pratica; 
- La distinzione tra Diario bloccato e nota non decifrabile; la gestione delle transizioni di stato e dell'avanzamento dell'iter; 
- La coda di sincronizzazione offline con risoluzione dei conflitti; 
- L'accesso con secondo fattore per il `CDF`; la validazione degli allegati; 
- Le notifiche in-app per `UTENTE` e `CDF`; 
- Le viste Vue per consultazione, pratiche `CDF` e chiusura. 

Pertanto, non dimostrano il comportamento end-to-end su `Supabase` reale né l'applicazione delle policy RLS, che restano a carico delle suite `pgTAP` e `Playwright`.
