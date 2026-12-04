// =============================================================================
// MAIN - standard document built with doc-template.
// Example document: copy this folder to start a real one (e.g. docs/example/).
// CLI: typst compile --root . example/main.typ
// =============================================================================
#import "../templates/template.typ": doc-template
#import "../templates/common.typ": info, warn, danger, table-style, readable-text, palette-primary
// Once copied into the docs repository, adjust the two imports above to the new
// location: with the submodule in `docs/templates/` and the document in
// `docs/example/`, they become:
//
//   #import "../templates/template.typ": doc-template
//   #import "../templates/common.typ": info, warn, danger, table-style, readable-text, palette-primary

// Cover metadata: one row per (label, value) pair; () omits the table.
// No "Versione" row: the template adds it from the last revision-history entry.
#let metadata = (
  ("Riferimento", "TP_Pharos"),
  ("Data", "30/11/2026"),
  ("Destinatario", ""),
  ("Presentato da", ""),
  ("Approvato da", ""),
)

// One row per change: (date, version, description, authors).
// The last row's version is the one shown in the footer.
#let revision-history = (
  ("30/11/2026", "0.1", "Stesura sezioni: introduzione, relazioni con altri documenti e panoramica del sistema", "Gianmarco Raimondi, Carmine Saggese, Alessia D'Amico, Francesco Imbriaco"),
  ("03/12/2026", "0.2", "Stesura sezioni: feature da testare e pass/fail criteria", "Gianmarco Raimondi, Leonardo Trotta"),
  ("03/12/2026", "0.3", "Stesura sezioni: Approccio, Sospensione e rimessa in attività, Test deliverables, Materiale di testing", "Carmine Saggese, Alessia D'Amico")
  ("04/12/2026", "0.4", "Stesura sezione: casi di test di sistema (Test Frame)", "Francesco Imbriaco, Gianmarco Raimondi, Carmine Saggese"),

)

#show: doc-template.with(
  title: "Test Plan Document",
  doc-type: "Progetto Pharos",
  reference: "TP_Pharos",
  metadata: metadata,
  revision-history: revision-history,
  cover-logo-height: 9cm,
)
#show link: it => text(fill: blue, underline(it)) 
#show ref: set text(fill: blue)

#include "sections/introduzione.typ"

#pagebreak(weak: true)

#include "sections/relazione_documenti.typ"

#pagebreak(weak: true)

#include "sections/panoramica_sistema.typ"

#pagebreak(weak: true)


#include "sections/feature_da_testare.typ"

#pagebreak(weak: true)

#include "sections/pass_fail_criteria.typ"

#pagebreak(weak: true)

#include "sections/approccio.typ"

#pagebreak(weak: true)

#include "sections/sospensione_rimessa.typ"

#pagebreak(weak: true)

#include "sections/test_deliverables.typ"

#pagebreak(weak: true)

#include "sections/materiale_testing.typ"

#pagebreak(weak: true)

#include "sections/casi_di_test.typ"
