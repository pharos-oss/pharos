// =============================================================================
// MAIN - Design Pattern Document (DPD_Pharos)
// CLI: typst compile --root . dpd/main.typ
// =============================================================================
#import "../templates/template.typ": doc-template

#let metadata = (
  ("Riferimento", "TCS_Pharos"),
  ("Data", "30/11/2026"),
  ("Destinatario", ""),
  ("Presentato da", ""),
  ("Approvato da", ""),
)

#let revision-history = (
  ("30/11/2026", "0.1", "Stesura sezioni: introduzione, template e convenzione nei casi di test ", "Alessia D'Amico, Gianmarco Raimondi"),
)

#show: doc-template.with(
  title: "Test Cases Specification",
  doc-type: "Progetto Pharos",
  reference: "TCS_Pharos",
  metadata: metadata,
  revision-history: revision-history,
  cover-logo-height: 9cm,
)
#show link: it => text(fill: blue, underline(it))
#show ref: set text(fill: blue)

#include "sections/introduzione.typ"

#pagebreak(weak: true)

#include "sections/template_convenzioni.typ"

#pagebreak(weak: true)

#include "sections/casi_di_test.typ"