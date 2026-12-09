#import "../../templates/common.typ": table-style, palette-primary

= Anomalie e valutazione dei criteri di uscita <anomalie_conclusioni>

== Stato delle anomalie

#table(
  columns: (11%, 35%, 9%, 45%),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header([*ID*], [*Titolo*], [*Severità*], [*Stato alla data del report*]),
  [`INC-01`], [Nessuna notifica di nuova segnalazione per il `CDF`], [`S2`], [Corretta; regressione: `CampanellaNotifiche.spec.ts`, `LayoutAreaCdf.spec.ts`, `pgTAP` 002 (non eseguito qui)],
  [`INC-02`], [Note del `CDF` non consultabili dall'utente su pratica chiusa], [`S2`], [Corretta; regressione: `dettaglioSegnalazioneView.spec.ts`],
  [`INC-03`], [Messaggio errato «sblocca il diario» con diario già sbloccato], [`S3`], [Corretta; regressione: `gestoreConsultazioneSegnalazioni.spec.ts`, `esitoChiusuraUtente.spec.ts`],
  [`INC-04`], [E-mail di notifica non recapitate in ambiente locale], [`S3`], [Verifica del recapito eseguita in `ES-4` con esito negativo: vedi `INC-06`],
  [`INC-05`], [Line coverage del backend sotto la soglia nella pipeline CI], [`S3`], [Corretta con 11 nuovi test (`shared_infra.test.ts`, `inviaSegnalazione.test.ts`, `pratiche_cdf_lista_dettaglio.test.ts`); conferma della pipeline da registrare],
  [`INC-06`], [E-mail neutra mai consegnata nello stack Docker], [`S2`], [Aperta; _ticket_ da assegnare. Regressione: `TC-SYS-201`, `401`, `403`, `405`, `407`],
  [`INC-07`], [Richiesta di integrazioni ammessa da `PRESA_IN_CARICO`, in contrasto con la TCS], [`S2`], [Aperta; _ticket_ da assegnare. Da decidere se correggere codice o TCS. Regressione: `TC-SYS-203`],
)

Le prime tre anomalie risultano analizzate, corrette e validate da test automatizzati con esito `PASS` in `ES-3`. `INC-05` è corretta con nuovi test (coverage locale 89,27%), ma il valore della pipeline CI dopo la correzione non è ancora registrato. La verifica di `INC-04` in `ES-4` ha dato esito negativo: l'e-mail non viene consegnata nello stack Docker (`INC-06`, aperta). `INC-07` è una discrepanza fra TCS e codice, da risolvere con una decisione del Team.

== Valutazione dei criteri di uscita

#table(
  columns: (30%, 14%, 56%),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header([*Criterio (`TP_Pharos`)*], [*Esito*], [*Note*]),
  [100% `PASS` su `Vitest` e `Deno Test`], [Soddisfatto], [226 e 107 `PASS`, 0 `FAIL` in `ES-3`.],
  [Line coverage ≥ 80% (`Vitest`, `Deno Test`)], [Soddisfatto], [83,34% e 89,27% (locale); conferma della pipeline CI da registrare.],
  [Line coverage ≥ 90% sui moduli critici di sicurezza], [Non verificato], [Misurato solo `GestoreCifraturaClient` (98,67%).],
  [`pgTAP`: 100% RLS e trigger], [Non verificato], [Suite non eseguita nelle sessioni documentate.],
  [Suite di sistema: 100% eseguita, ≥ 95% `PASS`], [Non soddisfatto], [36 casi su 48 automatizzati e 31 eseguiti: 25 `PASS` e 6 `FAIL` (80,6%).],
  [Accessibilità WCAG 2.1 AA], [Non verificato], [Controlli automatici non implementati.],
  [0 `S1`, 0 `S2` aperte, al più 3 `S3`], [Non soddisfatto], [Nessuna `S1`; `INC-06` e `INC-07` (`S2`, la seconda come prevede il criterio `FAIL` di `TC-SYS-203` nella TCS v0.9) aperte; 3 `S3` (`INC-03`–`INC-05`), entro il limite di 3. Severità da confermare dal Team V&V.],
)

== Conclusioni

I test di unità e di integrazione eseguiti sono tutti superati, con la coverage entro i limiti previsti, e le anomalie rilevate durante l'integrazione sono corrette e protette da test di regressione. Il risultato complessivo della campagna *non è positivo allo stato attuale*: la batteria di sistema è eseguita solo in parte e ha rilevato due anomalie aperte (`INC-06`, `INC-07`), con il tasso di superamento sotto la soglia e il limite sulle anomalie `S2` aperte superato. Mancano inoltre i controlli di accessibilità, l'esito documentato della suite `pgTAP` e i 12 casi dell'area invio segnalazione. Il TSR va considerato un rapporto intermedio.
