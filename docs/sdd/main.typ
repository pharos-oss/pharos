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
  ("Riferimento", "SDD_Pharos"),
  ("Data", "01/12/2026"),
  ("Destinatario", "Stakeholder di progetto"),
  ("Presentato da", "Team Member"),
  ("Approvato da", "Project Manager"),
)

// One row per change: (date, version, description, authors).
// The last row's version is the one shown in the footer.
#let revision-history = (
  ("21/11/2026", "0.1", "Stesura introduzione del documento", "Francesco Imbriaco, Leonardo Trotta"),
  ("23/11/2026", "0.2", "Stesura sezioni design goals e trade offs", "Tutti i TM"),
  ("24/11/2026", "0.3", "Stesura dell'Architettura del sistema corrente e della Panoramica del sistema proposto", "Carmine Saggese"),
  ("26/11/2026", "0.4", "Sviluppo della sezione: Decomposizione in sottosistemi", "Carmine Saggese, Francesco Imbriaco, Mario Senatore"),
  ("27/11/2026", "0.5", "Sviluppo della mappatura software/hardware", "Gianmarco Raimondi, Alessia D'Amico"),
  ("28/11/2026", "0.6", "Elaborazione del diagramma delle classi ristrutturato", "Gianmarco Raimondi, Leonardo Trotta, Alessia D'Amico"),
  ("28/11/2026", "0.7", "Inserimento Glossario", "Francesco Imbriaco"),
  ("01/12/2026", "1.0", "Revisione finale e aggiornamento diagrammi", "Mario Senatore"),
  ("07/12/2026", "1.1", "Aggiornamento del class diagram ristrutturato per le notifiche di stato (PreferenzeNotifiche, opt-in e-mail)", "Francesco Imbriaco"),
  ("08/12/2026", "1.2", "Aggiornamento diagramma delle classi ristrutturato e tracciabilità MO_GCDF per presa in carico segnalazione (RF_GCDF_03)", "Gianmarco Raimondi, Alessia D'Amico"),
  ("10/12/2026", "1.3", "Aggiornamento del class diagram per servizi territoriali e rubrica di primo soccorso", "Carmine Saggese"),
  ("11/12/2026", "1.4", "Aggiornamento del class diagram per l'avanzamento dell'iter e le note del CDF", "Carmine Saggese"),
  ("11/12/2026", "1.5", "Aggiornamento diagrammi (CD_02_01, CD_02_02, SD_02) e tracciabilità MO_GCDF per chiusura formale pratica (RF_GCDF_06)", "Gianmarco Raimondi, Francesco Imbriaco"),
)

#show: doc-template.with(
  title: "System Design Document",
  doc-type: "Progetto Pharos",
  reference: "SDD_Pharos",
  metadata: metadata,
  revision-history: revision-history,
  cover-logo-height: 9cm,
)
#show link: it => text(fill: blue, underline(it)) 
#show ref: set text(fill: blue)

#include "sections/introduzione.typ"

#pagebreak(weak: true)

#include "sections/architettura_corrente.typ"

#pagebreak(weak: true)

#include "sections/architettura_proposta.typ"

#pagebreak(weak: true)

#include "sections/system_decomposition/decomposizione_sottosistemi.typ"

#pagebreak(weak: true)

#include "sections/hardware_software_mapping/descrizione_mappatura.typ"

#pagebreak(weak: true)

#include "sections/class_diagram/class_diagram_ristrutturato.typ"

#pagebreak(weak: true)

#include "sections/glossary.typ"

