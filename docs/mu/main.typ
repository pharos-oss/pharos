// =============================================================================
// MAIN - Manuale Utente (MU_Pharos)
// CLI: typst compile --root . docs/mu/main.typ
// =============================================================================
#import "../templates/template.typ": doc-template
#import "../templates/common.typ": table-style, readable-text, palette-primary

#let metadata = (
  ("Riferimento", "MU_Pharos"),
  ("Data", "09/12/2026"),
  ("Destinatario", "Utenti della piattaforma"),
  ("Presentato da", "Team Member"),
  ("Approvato da", "Project Manager"),
)

#let revision-history = ()

#show: doc-template.with(
  title: "Manuale Utente",
  doc-type: "Progetto Pharos",
  reference: "MU_Pharos",
  metadata: metadata,
  revision-history: revision-history,
  cover-logo-height: 9cm,
)
#show link: it => text(fill: blue, underline(it))
#show ref: set text(fill: blue)

#include "sections/manuale.typ"
