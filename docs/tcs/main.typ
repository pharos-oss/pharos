// =============================================================================
// MAIN - Test Case Specification (TCS_Pharos)
// CLI: typst compile --root . tcs/main.typ
// =============================================================================
#import "../templates/template.typ": doc-template

#let metadata = (
  ("Riferimento", "TCS_Pharos"),
  ("Data", "09/12/2026"),
  ("Destinatario", "Stakeholder Di Progetto"),
  ("Presentato da", "Team Member"),
  ("Approvato da", "Project Manager"),
)

#let revision-history = (
  ("30/11/2026", "0.1", "Stesura sezioni: introduzione, template e convenzione nei casi di test", "Alessia D'Amico, Gianmarco Raimondi"),
  ("09/12/2026", "0.2", "Raffinamento derivazione Category-Partition (vincoli [PROPERTY], [IF], [SINGLE], allineamento RF_GCDF_06) e aggiornamento catalogo identificativi", "Gianmarco Raimondi, Alessia D'Amico"),
  ("09/12/2026", "0.3", "Revisione su soli casi di test di sistema Category-Partition (48 Test Frame completi con tutte le scelte e 48 schede 1:1); rimozione sezioni unità, integrazione e accessibilità", "Gianmarco Raimondi"),
  ("09/12/2026", "0.4", "Aggiunta degli elementi oggetto di test (feature, componenti, tracciabilità RAD/SDD/DPD/ADR-002, versioni e configurazione) a tutte le schede dei casi di test di sistema", "Carmine Saggese"),
  ("09/12/2026", "0.5", "Formalizzazione delle Output specifications (UI, API, postcondizioni DB/Audit/Notifiche, rollback e criteri oggettivi Pass/Fail allineati al TPD) per tutti i 48 casi di test", "Gianmarco Raimondi, Mario Senatore"),
  ("09/12/2026", "0.6", "Formalizzazione delle specifiche di ingresso (Input specifications): dati iniziali di seed, tipi, formati, intervalli, casi limite, precondizioni riproducibili e sequenze operative per tutti i 48 casi di test", "Gianmarco Raimondi"),
  ("09/12/2026", "0.7", "Aggiunta delle dipendenze tra casi di test (Intercase Dependencies): campo nelle schede, ordine di esecuzione per livelli e verifica di assenza di dipendenze circolari", "Carmine Saggese"),
  ("09/12/2026", "0.8", "Aggiunta della sezione Esigenze ambientali (requisiti hardware e software, servizi e porte, dati di popolamento, strumenti e simulazioni per area, scostamenti dal Test Plan)", "Francesco Imbriaco"),
  ("09/12/2026", "0.9", "Aggiunta della sezione Requisiti procedurali speciali (preparazione e ripristino finale, vincoli temporali e di concorrenza, interventi manuali, rischi operativi, coerenza con sospensione e ripresa del Test Plan)", "Francesco Imbriaco"),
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

#include "sections/template_convenzioni.typ"

#pagebreak(weak: true)

#include "sections/esigenze_ambientali.typ"

#pagebreak(weak: true)

#include "sections/requisiti_procedurali.typ"

#pagebreak(weak: true)

#include "sections/casi_di_test.typ"

#pagebreak(weak: true)

#include "sections/identificativi_casi_di_test.typ"

#pagebreak(weak: true)

#include "sections/dipendenze_casi_di_test.typ"