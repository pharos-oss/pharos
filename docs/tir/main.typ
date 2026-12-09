// =============================================================================
// MAIN - Test Incident Report (TIR_Pharos)
// CLI: typst compile --root . docs/tir/main.typ
// =============================================================================
#import "../templates/template.typ": doc-template
#import "../templates/common.typ": info, warn, danger, table-style, readable-text, palette-primary

#let metadata = (
  ("Riferimento", "TIR_Pharos"),
  ("Data", "09/12/2026"),
  ("Destinatario", "Team di Sviluppo e Team V&V"),
  ("Presentato da", "Team Member"),
  ("Approvato da", "Project Manager"),
)

#let revision-history = (
  ("09/12/2026", "0.1", "Prima stesura: introduzione, ambiente di esecuzione, esiti dei test di unità e integrazione, anomalie INC-01–INC-04", "Francesco Imbriaco"),
  ("09/12/2026", "0.2", "Aggiunta dell'esecuzione ES-3 sulla suite dopo il merge della PR #160 (test di infrastruttura), aggiornamento degli esiti per Test Case e nuova anomalia INC-05", "Francesco Imbriaco"),
  ("09/12/2026", "0.3", "Esiti riportati per area e per suite al posto degli identificativi dei test di unità e integrazione, non più specificati nella TCS", "Francesco Imbriaco"),
)

#show: doc-template.with(
  title: "Test Incident Report",
  doc-type: "Progetto Pharos",
  reference: "TIR_Pharos",
  metadata: metadata,
  revision-history: revision-history,
  cover-logo-height: 9cm,
)
#show link: it => text(fill: blue, underline(it))
#show ref: set text(fill: blue)

#include "sections/introduzione.typ"

#pagebreak(weak: true)

#include "sections/ambiente.typ"

#pagebreak(weak: true)

#include "sections/esiti.typ"

#pagebreak(weak: true)

#include "sections/anomalie.typ"
