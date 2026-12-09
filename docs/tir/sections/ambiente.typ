#import "../../templates/common.typ": table-style, palette-primary

= Ambiente di esecuzione <ambiente>

== Strumenti e framework

#table(
  columns: (auto, 1fr),
  ..table-style(palette-primary),
  inset: 8pt,
  align: left + horizon,
  table.header([*Suite*], [*Strumenti e configurazione*]),
  [Unità e componenti (`Vitest`)], [`Vitest` 3 con ambiente `happy-dom` 17, `@vue/test-utils` 2.4, `Vue` 3.5, `TypeScript` 5.7, `Node.js` 22. Coverage con `@vitest/coverage-v8` su `src/core` e `src/features` (file `.ts`, esclusi i `.spec.ts` e i tipi). Controllo dei tipi con `vue-tsc --noEmit`.],
  [Integrazione (`Deno Test`)], [`Deno` 2.9.6 in locale (la pipeline CI usa `2.1.4`), `deno test --no-check --allow-env` sulle Edge Functions con _handler_ simulati. Il pacchetto `@std/assert` è risolto tramite _import map_ locale, perché il registro `JSR` non era raggiungibile dall'ambiente di esecuzione. Coverage con `deno coverage` in formato `lcov` su `supabase/functions`.],
  [Database (`pgTAP`)], [13 file in `supabase/tests/db` (piano complessivo dichiarato: 170 asserzioni). *Non eseguita* nelle sessioni qui documentate: richiede `Postgres` e `Supabase` locali.],
  [Sistema (`Playwright`) e accessibilità], [La batteria `Playwright` e i controlli `@axe-core/playwright` non sono ancora implementati: nessuna esecuzione.],
)

== Sistema sotto test
Codice dell'MVP sul ramo `dev`. `ES-1` e `ES-2` sono state eseguite al _merge_ della PR \#152 (`db1aaf6`); `ES-3` è stata eseguita su `dev` dopo il _merge_ della PR \#160 (`9b1ddc3`). I test della TCS sono aggiornati secondo il documento `TCS_Pharos` v0.3. Sistema operativo dell'esecuzione: `Linux` x86-64.

== Sessioni di esecuzione

#table(
  columns: (auto, auto, 1fr),
  ..table-style(palette-primary),
  inset: 8pt,
  align: left + horizon,
  table.header([*ID*], [*Data*], [*Descrizione*]),
  [`ES-1`], [09/12/2026], [Esecuzione di partenza sulla suite completa esistente su `dev`: `Vitest` e `Deno Test`, con misura della coverage.],
  [`ES-2`], [09/12/2026], [Esecuzione dopo la riduzione dei test ridondanti (coverage mantenuta tra 80% e 85%), la rinomina dei test con gli ID di Livello 2 della TCS e l'aggiunta dello script di coverage. Stesso codice di prodotto di `ES-1`.],
  [`ES-3`], [09/12/2026], [Esecuzione su `dev` dopo il _merge_ della PR \#160: alla suite di `ES-2` si aggiungono 11 test di infrastruttura delle Edge Functions (`shared_infra.test.ts` e integrazioni di `inviaSegnalazione`, `pratiche_cdf_lista_dettaglio`, `utente_handler`), introdotti per riportare la coverage backend sopra la soglia dell'80% rilevata dalla pipeline CI. Ambiente locale come per `ES-2`.],
)
