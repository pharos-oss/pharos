// =============================================================================
// MAIN - Test Summary Report (TSR_Pharos)
// CLI: typst compile --root . docs/tsr/main.typ
// =============================================================================
#import "../templates/template.typ": doc-template
#import "../templates/common.typ": info, warn, danger, table-style, readable-text, palette-primary

#let metadata = (
  ("Riferimento", "TSR_Pharos"),
  ("Data", "09/12/2026"),
  ("Destinatario", "Team di Sviluppo e Team V&V"),
  ("Presentato da", "Team Member"),
  ("Approvato da", "Project Manager"),
)

#let revision-history = (
  ("09/12/2026", "0.1", "Prima stesura: introduzione, test di unità e integrazione, test di sistema, stato delle anomalie e valutazione dei criteri di uscita", "Francesco Imbriaco"),
  ("09/12/2026", "0.2", "Aggiunta dell'esecuzione ES-3 (test di infrastruttura, PR #160), nuova anomalia INC-05 e aggiornamento dei criteri di uscita", "Francesco Imbriaco"),
  ("09/12/2026", "0.3", "Copertura riportata per suite e riferimenti alle regressioni per file di test, al posto degli identificativi dei test di unità e integrazione non più specificati nella TCS", "Francesco Imbriaco"),
)

#show: doc-template.with(
  title: "Test Summary Report",
  doc-type: "Progetto Pharos",
  reference: "TSR_Pharos",
  metadata: metadata,
  revision-history: revision-history,
  cover-logo-height: 9cm,
)
#show link: it => text(fill: blue, underline(it))
#show ref: set text(fill: blue)

#include "sections/introduzione.typ"

#pagebreak(weak: true)

#include "sections/test_unita_integrazione.typ"

#pagebreak(weak: true)

#include "sections/test_sistema.typ"

#pagebreak(weak: true)

#include "sections/anomalie_e_conclusioni.typ"
