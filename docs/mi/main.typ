// =============================================================================
// MAIN - Manuale di Installazione (MI_Pharos)
// CLI: typst compile --root . docs/mi/main.typ
// =============================================================================
#import "../templates/template.typ": doc-template
#import "../templates/common.typ": table-style, readable-text, palette-primary

#let metadata = (
  ("Riferimento", "MI_Pharos"),
  ("Data", "09/12/2026"),
  ("Destinatario", "Chi installa la piattaforma"),
  ("Presentato da", "Team Member"),
  ("Approvato da", "Project Manager"),
)

#let revision-history = (
  ("09/12/2026", "0.1", "Stesura del manuale di installazione", "Francesco Imbriaco"),
  ("09/12/2026", "0.2", "Correzione di comandi, impaginazione e credenziali; versione e storico revisioni in copertina e piè di pagina", "Francesco Imbriaco, Carmine Saggese"),
)

#show: doc-template.with(
  title: "Manuale di Installazione",
  doc-type: "Progetto Pharos",
  reference: "MI_Pharos",
  metadata: metadata,
  revision-history: revision-history,
  cover-logo-height: 9cm,
)
#show link: it => text(fill: blue, underline(it))
#show ref: set text(fill: blue)

#include "sections/manuale.typ"
