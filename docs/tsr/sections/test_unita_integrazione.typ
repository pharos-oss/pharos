#import "../../templates/common.typ": table-style, palette-primary

= Test di unità e di integrazione <test_unita_integrazione>

== Strumenti e framework

I test di unità e di componenti sono eseguiti con `Vitest` 3 (ambiente `happy-dom`, `@vue/test-utils`) e misurati con `@vitest/coverage-v8` sui moduli `TypeScript` di `src/core` e `src/features`; lo script `npm run test:coverage` fa fallire l'esecuzione sotto il 80% di _line coverage_ e la pipeline CI ripete il controllo. I test di integrazione delle Edge Functions, invece, sono eseguiti con `Deno Test` e misurati con `deno coverage`, con soglia minima dell'80% verificata dalla pipeline. Il dettaglio dell'ambiente è descritto nel `TIR_Pharos`.

I componenti `.vue` non rientrano nella misura di _line coverage_, ed essi sono verificati dai test di vista (file `*View.spec.ts` e test dei componenti), il cui criterio è il 100% di `PASS`.

== Copertura per suite

#table(
  columns: (1fr, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header([*Famiglia*], [*Suite*], [*Test eseguiti in `ES-3`*]),
  [Unità e componenti], [`Vitest`], [226],
  [Integrazione delle Edge Functions], [`Deno Test`], [107 casi (87 funzioni di test)],
)

I test di unità e di integrazione non sono specificati caso per caso nella TCS, che contiene i soli casi di test di sistema derivati con il metodo _Category-Partition_ (si veda la sezione successiva). Il dettaglio per area funzionale e per file di test è nel `TIR_Pharos`. I test di integrazione notifiche richiamano alcuni _Test Frame_ nel titolo (`TF_NOT_xx`).

== Riepilogo quantitativo delle esecuzioni

#table(
  columns: (auto, auto, auto, auto, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header([*Esecuzione*], [*Suite*], [*`PASS`*], [*`FAIL`*], [*Line coverage*], [*Soglia TP*]),
  [`ES-1`], [`Vitest`], [365], [0], [83,34%], [≥ 80%: rispettata],
  [`ES-1`], [`Deno Test`], [107], [0], [81,68%], [≥ 80%: rispettata],
  [`ES-2`], [`Vitest`], [226], [0], [83,34%], [≥ 80%: rispettata],
  [`ES-2`], [`Deno Test`], [96], [0], [81,57%], [≥ 80%: rispettata],
  [`ES-3`], [`Vitest`], [226], [0], [83,34%], [≥ 80%: rispettata],
  [`ES-3`], [`Deno Test`], [107], [0], [89,27% (locale)], [≥ 80%: rispettata],
)

`ES-1` è l'esecuzione di partenza sulla suite esistente; `ES-2` è l'esecuzione dopo la riduzione dei test ridondanti, a parità di codice di prodotto. I test rimossi non coprivano righe uniche, dunque la coverage `Vitest` è invariata e quella `Deno` varia di 0,11 punti. L'obiettivo era mantenere la coverage tra l'80% e l'85% senza una suite sovradimensionata. Il margine di `Deno Test` sulla soglia risulta di 1,57 punti.

`ES-3` è l'esecuzione sulla suite di `dev` dopo il _merge_ della PR \#160, che aggiunge 11 test di infrastruttura delle Edge Functions (da 96 a 107 casi `Deno Test`). La pipeline CI aveva rilevato la coverage backend sotto la soglia dell'80% (circa il 75%, valore riferito dall'autore della modifica e non riprodotto in locale: anomalia `INC-05`); la misura locale di `ES-3` è dell'89,27%. Il valore ufficiale è quello calcolato dalla pipeline CI sul _merge_, da riportare in questo documento. Il codice client è invariato rispetto a `ES-2`.

Il controllo dei tipi `vue-tsc --noEmit` non ha riportato errori in `ES-2`.

== Soglie non ancora verificate

La soglia di *≥ 90%* di _line coverage_ sui moduli critici di sicurezza prevista dal `TP_Pharos` non è stata verificata modulo per modulo in questo report. È stata misurata solo la coverage complessiva e quella del modulo di cifratura client (`GestoreCifraturaClient`: 98,67%). La suite `pgTAP` (100% di tabelle con RLS e trigger di immutabilità) non è stata eseguita in queste sessioni.
