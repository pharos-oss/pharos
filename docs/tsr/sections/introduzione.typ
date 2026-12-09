#import "../../templates/common.typ": table-style, palette-primary

= Introduzione <introduzione>

Il presente *Test Summary Report (TSR)* raccoglie, sintetizza e valuta i risultati complessivi delle attività di verifica e validazione eseguite sulla piattaforma *Pharos*. Consolida i dati quantitativi (successi e fallimenti per esecuzione, coverage) e lo stato delle anomalie registrate nel `TIR_Pharos`, e valuta lo stato dei criteri di uscita del `TP_Pharos`.

Il report descrive lo stato *alla data del 09/12/2026* e non attesta il superamento complessivo della campagna, in quanto la batteria di sistema (`Playwright`) è eseguita solo in parte (36 casi su 48), mentre le suite di accessibilità e database (`pgTAP`) non sono comprese nelle esecuzioni qui riassunte, come specificato nelle sezioni seguenti.

== Relazione con gli altri documenti

#table(
  columns: (auto, 1fr),
  ..table-style(palette-primary),
  inset: 8pt,
  align: left + horizon,
  table.header([*Documento*], [*Relazione con il TSR*]),
  [`TP_Pharos`], [Fissa le soglie di coverage, i criteri `PASS`/`FAIL` e i criteri di accettazione ai quali il TSR confronta i risultati.],
  [`TCS_Pharos`], [Contiene i Test Frame (_Category-Partition_) e i casi di test di sistema `TC-SYS-<NNN>` a cui il TSR rimanda; i test di unità e di integrazione non sono specificati nella TCS.],
  [`TIR_Pharos`], [Registra ambiente, esiti dettagliati e anomalie `INC-01`–`INC-05`, riassunte qui.],
  [`RAD_Pharos`, `SDD_Pharos`, `DPD_Pharos`], [Documenti di prodotto rispetto ai quali si verifica la coerenza dei requisiti e dei sottosistemi.],
)

== Sottosistemi sottoposti a verifica

Crittografia client e gestione delle chiavi; stato e iter della pratica; archivio offline e sincronizzazione (PWA); sicurezza client (accesso, MFA, _Panic Button_, scadenza sessione, sblocco del Diario); gestori applicativi e viste per `UTENTE` e `CDF`; Edge Functions di invio, consultazione, presa in carico, avanzamento, chiusura e notifiche.
