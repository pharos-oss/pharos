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
  [`INC-04`], [E-mail di notifica non recapitate in ambiente locale], [`S3`], [Causa rimossa (`just funzioni`); verifica del recapito da eseguire],
  [`INC-05`], [Line coverage del backend sotto la soglia nella pipeline CI], [`S3`], [Corretta con 11 nuovi test (`shared_infra.test.ts`, `inviaSegnalazione.test.ts`, `pratiche_cdf_lista_dettaglio.test.ts`); conferma della pipeline da registrare],
)

Le prime tre anomalie risultano analizzate, corrette e validate da test automatizzati con esito `PASS` in `ES-3`. `INC-05` è corretta con nuovi test (coverage locale 89,27%), ma il valore della pipeline CI dopo la correzione non è ancora registrato. `INC-04` ha causa individuata e rimossa, ma la consegna dell'e-mail dopo il _fix_ non è stata ancora osservata, pertanto va chiusa con una verifica su `Mailpit`.

== Valutazione dei criteri di uscita

#table(
  columns: (1fr, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header([*Criterio (`TP_Pharos`)*], [*Esito*], [*Note*]),
  [100% `PASS` su `Vitest` e `Deno Test`], [Soddisfatto], [226 e 107 `PASS`, 0 `FAIL` in `ES-3`.],
  [Line coverage ≥ 80% (`Vitest`, `Deno Test`)], [Soddisfatto], [83,34% e 89,27% (locale); conferma della pipeline CI da registrare.],
  [Line coverage ≥ 90% sui moduli critici di sicurezza], [Non verificato], [Misurato solo `GestoreCifraturaClient` (98,67%).],
  [`pgTAP`: 100% RLS e trigger], [Non verificato], [Suite non eseguita nelle sessioni documentate.],
  [Suite di sistema: 100% eseguita, ≥ 95% `PASS`], [Non soddisfatto], [Batteria `Playwright` non implementata.],
  [Accessibilità WCAG 2.1 AA], [Non verificato], [Controlli automatici non implementati.],
  [0 `S1`, 0 `S2` aperte, al più 3 `S3`], [Soddisfatto], [Nessuna `S1`; `S2` corrette; 3 `S3` (limite raggiunto), di cui `INC-04` con verifica pendente e `INC-05` con conferma della pipeline pendente.],
)

== Conclusioni

I test di unità e di integrazione eseguiti sono tutti superati, con la coverage entro i limiti previsti, e le anomalie rilevate durante l'integrazione sono corrette e protette da test di regressione. Il risultato complessivo della campagna *non è ancora attestabile*, in quanto mancano l'esecuzione della batteria di sistema, i controlli di accessibilità e l'esito documentato della suite `pgTAP`. Fino ad allora il TSR va considerato un rapporto intermedio.
