#import "../../templates/common.typ": table-style, palette-primary

= Test Deliverables <deliverable_test>

In conformità allo standard *IEEE Std 829-1998*, la fase di verifica della piattaforma Pharos produce quattro deliverable documentali formali, versionati nel repository Git di progetto in formato Typst e distribuiti in PDF, affiancati dagli artefatti prodotti dalle suite automatizzate in `GitHub Actions`.

== Deliverable documentali (IEEE Std 829-1998)

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (22%, 20%, 58%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*Deliverable*],
      [*Riferimento IEEE 829*],
      [*Contenuto e Scopo*],
    ),
    [*Test Plan Document* \ (`TPD`)],
    [Test Plan],
    [Definisce obiettivi, relazioni documentali, panoramica del SUT, perimetro di verifica (`FT_01`–`FT_09` ed esclusioni), criteri di pass/fail, approccio e strumenti per tutti i livelli (inclusa la revisione del codice), criteri di sospensione e rimessa in attività, Test Deliverables e Materiale di testing.],
    [*Test Case Specification* \ (`TCS`)],
    [Test Design & Test Case Specification],
    [Specifica ogni Test Case di unità, integrazione, sistema (functional e acceptance), sicurezza e accessibilità (ID univoco, precondizioni, dati di input, passi operativi, oracolo atteso) e include la Matrice di Tracciabilità dei Requisiti (`RTM`) verso `RAD_Pharos`, `SDD_Pharos` e `ADR-002`.],
    [*Test Incident Report* \ (`TIR`)],
    [Test Incident Report],
    [Registra ogni anomalia o fallimento in stato `FAIL` (tracciato tramite scheda dedicata e GitHub Issue): ID univoco, Test Case e build di riferimento, severità (`S1`–`S4`), configurazione ambiente, passi di riproduzione, comportamento osservato rispetto all'oracolo, evidenze allegate e stato fino alla chiusura post-regressione.],
    [*Test Summary Report* \ (`TSR`)],
    [Test Summary Report],
    [Consolida gli esiti della campagna sulla build candidata al rilascio: riepilogo `PASS`/`FAIL`/`BLOCKED`, copertura dei requisiti e _branch coverage_, stato dei `TIR`, eventuali `S3`/`S4` accettati, esiti WCAG 2.1 AA e prestazioni, e giudizio finale (`Global PASS` / `Global FAIL`).],
  )
]

== Artefatti tecnici ed evidenze di esecuzione

A supporto della tracciabilità e della ripetibilità delle verifiche, ogni esecuzione locale e in `GitHub Actions` produce e archivia i seguenti artefatti tecnici:

- *Script di test e dati di seed:* codice sorgente versionato delle cinque suite (`Vitest`, `pgTAP`, `Deno Test`, `Playwright`, `@axe-core/playwright`), fixture di allegati sintetici e script SQL di inizializzazione del database di test.

- *Log di esecuzione CI:* esiti di analisi statica, risultati per singolo Test Case associati al commit verificato e misurazioni di prestazione (Panic Button < 200 ms, caricamento `CDF` ≤ 2 s).

- *Report di copertura e sicurezza DB:* metriche di _branch coverage_ (`Vitest` globale ≥ 80%, sicurezza ≥ 90%; `Deno Test` funzioni critiche ≥ 80%) e output `pgTAP` di verifica di RLS e trigger PostgreSQL.

- *Evidenze E2E, E2EE e accessibilità:* trace e screenshot dei fallimenti `Playwright`, evidenze di assenza di testo in chiaro su rete/DB/Storage, report `@axe-core/playwright` (WCAG 2.1 AA) e riscontri delle verifiche manuali di accessibilità e accettazione.