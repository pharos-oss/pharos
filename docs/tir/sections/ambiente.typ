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
  [Sistema (`Playwright`)], [Batteria di livello API in `e2e/sistema`: chiama le Edge Functions con un token del `CDF` con secondo fattore (`TOTP`, livello `aal2`), prepara le pratiche con la chiave `service_role` e verifica database e casella `Mailpit`. Eseguita sullo stack `docker compose` locale (porta API `55321`, `Mailpit` `54324`), un solo _worker_. Copre 36 dei 48 casi: l'area invio segnalazione (`TC-SYS-101`–`TC-SYS-112`), che richiede l'interfaccia, non è automatizzata.],
  [Accessibilità], [I controlli `axe-core` non sono ancora implementati: nessuna esecuzione.],
)

== Sistema sotto test
Codice dell'MVP sul ramo `dev`. `ES-1` e `ES-2` sono state eseguite al _merge_ della PR \#152 (`db1aaf6`); `ES-3` è stata eseguita su `dev` dopo il _merge_ della PR \#160 (`9b1ddc3`); `ES-4` è stata eseguita sul ramo `test/sistema-playwright`, creato a partire da `dev`. I test della TCS sono aggiornati secondo il documento `TCS_Pharos` v0.9. Sistema operativo dell'esecuzione: `Linux` x86-64.

== Sessioni di esecuzione

#table(
  columns: (auto, auto, 1fr),
  ..table-style(palette-primary),
  inset: 8pt,
  align: left + horizon,
  table.header([*ID*], [*Data*], [*Descrizione*]),
  [`ES-1`], [09/12/2026], [Esecuzione di partenza sulla suite completa esistente su `dev`: `Vitest` e `Deno Test`, con misura della coverage.],
  [`ES-2`], [09/12/2026], [Esecuzione dopo la riduzione dei test ridondanti (coverage mantenuta tra 80% e 85%), l'aggiunta dello script di coverage. Stesso codice di prodotto di `ES-1`.],
  [`ES-3`], [09/12/2026], [Esecuzione su `dev` dopo il _merge_ della PR \#160: alla suite di `ES-2` si aggiungono 11 test di infrastruttura delle Edge Functions (`shared_infra.test.ts` e integrazioni di `inviaSegnalazione`, `pratiche_cdf_lista_dettaglio`, `utente_handler`), introdotti per riportare la coverage backend sopra la soglia dell'80% rilevata dalla pipeline CI. Ambiente locale come per `ES-2`.],
  [`ES-4`], [09/12/2026], [Batteria di sistema `Playwright` sullo stack `docker compose` locale; per le notifiche è stata aggiunta in locale, senza includerla nel repository, la variabile `SUPABASE_PUBLISHABLE_KEY` (vedi `INC-06`). Codice di `dev`.],
)
