#import "../../templates/common.typ": table-style, palette-primary

= Anomalie e valutazione dei criteri di uscita <anomalie_conclusioni>

== Stato delle anomalie

#table(
  columns: (11%, 35%, 9%, 45%),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header([*ID*], [*Titolo*], [*Severità*], [*Stato alla data del report*]),
  [`INC-01`], [Nessuna notifica di nuova segnalazione per il `CDF`], [`S2`], [Corretta; regressione: `TC-UNIT-608.03`, `TC-UNIT-604.05`, `pgTAP` 002 (non eseguito qui)],
  [`INC-02`], [Note del `CDF` non consultabili dall'utente su pratica chiusa], [`S2`], [Corretta; regressione: `TC-UNIT-603.03`, `TC-UNIT-603.04`],
  [`INC-03`], [Messaggio errato «sblocca il diario» con diario già sbloccato], [`S3`], [Corretta; regressione: `TC-UNIT-504.07`, `TC-UNIT-504.08`, `TC-UNIT-205.03`],
  [`INC-04`], [E-mail di notifica non recapitate in ambiente locale], [`S3`], [Causa rimossa (`just funzioni`); verifica del recapito da eseguire],
)

Le prime tre anomalie risultano analizzate, corrette e validate da test automatizzati con esito `PASS` in `ES-2`. `INC-04` ha causa individuata e rimossa, ma la consegna dell'e-mail dopo il _fix_ non è stata ancora osservata, pertanto va chiusa con una verifica su `Mailpit`.

== Valutazione dei criteri di uscita

#table(
  columns: (1fr, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header([*Criterio (`TP_Pharos`)*], [*Esito*], [*Note*]),
  [100% `PASS` su `Vitest` e `Deno Test`], [Soddisfatto], [226 e 96 `PASS`, 0 `FAIL` in `ES-2`.],
  [Line coverage ≥ 80% (`Vitest`, `Deno Test`)], [Soddisfatto], [83,34% e 81,57%.],
  [Line coverage ≥ 90% sui moduli critici di sicurezza], [Non verificato], [Misurato solo `GestoreCifraturaClient` (98,67%).],
  [`pgTAP`: 100% RLS e trigger], [Non verificato], [Suite non eseguita nelle sessioni documentate.],
  [Suite di sistema: 100% eseguita, ≥ 95% `PASS`], [Non soddisfatto], [Batteria `Playwright` non implementata.],
  [Accessibilità WCAG 2.1 AA], [Non verificato], [Controlli automatici non implementati.],
  [0 `S1`, 0 `S2` aperte, al più 3 `S3`], [Soddisfatto], [Nessuna `S1`; `S2` corrette; 1 `S3` con verifica pendente.],
)

== Conclusioni

I test di unità e di integrazione eseguiti sono tutti superati, con la coverage entro i limiti previsti, e le anomalie rilevate durante l'integrazione sono corrette e protette da test di regressione. Il risultato complessivo della campagna *non è ancora attestabile*, in quanto mancano l'esecuzione della batteria di sistema, i controlli di accessibilità e l'esito documentato della suite `pgTAP`. Fino ad allora il TSR va considerato un rapporto intermedio.
