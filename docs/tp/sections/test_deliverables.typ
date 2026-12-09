#import "../../templates/common.typ": table-style, palette-primary

= Test Deliverables <deliverable_test>

In conformità allo standard *IEEE Std 829-1998*, la fase di verifica della piattaforma Pharos produce quattro deliverable documentali formali, versionati nel repository Git di progetto in formato Typst e distribuiti in PDF.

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
    [*Test Plan Document* \ (`TP`)],
    [Test Plan],
    [Definisce obiettivi, relazioni documentali, panoramica del SUT, perimetro di verifica (`FT_01`–`FT_09` ed esclusioni), criteri di pass/fail, approccio e strumenti per tutti i livelli (inclusa la revisione del codice), criteri di sospensione e rimessa in attività, Test Deliverables, Materiale di testing, Ruoli e Responsabilità, Attività e Pianificazione Temporale e Rischi e Piani di Contingenza.],
    [*Test Case Specification* \ (`TCS`)],
    [Test Design & Test Case Specification],
    [Specifica i 48 casi di test di sistema (`TC-SYS-101`–`409`) derivati con metodologia _Category-Partition_ sulle quattro aree critiche (Invio segnalazione, Richiesta integrazioni, Chiusura pratica, Notifiche di stato): Test Frame completi senza omissioni, pre-condizioni, input concreti, flusso di eventi, *Output specifications* e criteri `PASS`/`FAIL` tracciati verso `RAD_Pharos`, `SDD_Pharos`, `DPD_Pharos` e `ADR-002`. I test di unità, integrazione e accessibilità restano eseguiti e verificati automaticamente nelle suite CI e rendicontati nel `TSR`.],
    [*Test Incident Report* \ (`TIR`)],
    [Test Incident Report],
    [Registra ogni anomalia, inclusi i fallimenti in stato `FAIL` e i blocchi `BLOCKED` (tracciati tramite scheda dedicata e GitHub Issue): ID univoco, Test Case e build di riferimento, severità (`S1`–`S4`), configurazione ambiente, passi di riproduzione, comportamento osservato rispetto all'oracolo, evidenze allegate e stato fino alla chiusura post-regressione.],
    [*Test Summary Report* \ (`TSR`)],
    [Test Summary Report],
    [Consolida gli esiti della campagna sulla build candidata al rilascio: riepilogo `PASS`/`FAIL`/`BLOCKED`, copertura dei requisiti e _line coverage_ per le suite applicabili, stato dei `TIR`, eventuali `S3`/`S4` accettati, esiti WCAG 2.1 AA e prestazioni, e giudizio finale (`Global PASS` / `Global FAIL`).],
  )
]