#import "../../templates/common.typ": palette-primary
#let test-case(
  // 1. Identificativo della specifica del caso di test
  id: "",           // Codice univoco: TC-<LIVELLO>-<NNN> (es. "TC-SYS-001")
  titolo: "",       // Titolo sintetico e descrittivo del caso di test
  livello: "",      // Livello: Unità | Integrazione (DB) | Integrazione (API) | Sistema (E2E) | Accessibilità
  strumento: "",    // Strumento ADR-002: Vitest | pgTAP | Deno Test | Playwright | @axe-core/playwright
  priorita: "",     // Priorità di rilascio: Critica (P1) | Alta (P2) | Media (P3)
  test-frame: "",   // Codice Test Frame o tecnica applicata (es. "TF-F1-NEG-01")
  // 2. Elementi oggetto di test
  test-items: [],   // Flussi [F1]-[F4], moduli/componenti e tracciabilità (RAD, SDD, DPD, ADR-002)
  // 3. Specifiche di input
  input: [],        // Dati inseriti, file, payload API/JWT, azioni utente o manomissioni simulate
  // 4. Specifiche di output
  output: [],       // Risultato atteso (oracolo), codici HTTP, stato DB/IndexedDB/Audit e vincoli
  // 5. Requisiti ambientali
  ambiente: [],     // Stack attivo (Supabase CLI, browser, Mailpit), utenze/ruoli e stato rete
  // 6. Requisiti procedurali speciali
  procedura: [],    // Vincoli operativi particolari (offline, ispezione rete/DB) e passi di esecuzione
  // 7. Dipendenze tra casi di test
  dipendenze: [],   // ID di eventuali test propedeutici oppure "Nessuna"
) = block(
  breakable: true,
  above: 1.4em,
  below: 1.4em,
  stack(
    dir: ttb,
    spacing: 0pt,
    block(
      width: 100%,
      fill: palette-primary,
      inset: (x: 10pt, y: 8pt),
      radius: (top: 4pt),
      text(fill: white, weight: "bold", size: 10.5pt)[#id — #titolo],
    ),
    [
      #set table.cell(breakable: false)
      #table(
        columns: (28%, 22%, 25%, 25%),
        inset: 8pt,
        align: left + horizon,
        stroke: 0.5pt + luma(205),
        fill: (x, y) => {
          if y == 0 and (x == 0 or x == 2) { palette-primary.lighten(90%) }
          else if y >= 1 and x == 0 { palette-primary.lighten(93%) }
          else { white }
        },
        [*Livello / Strumento*], [#livello (#strumento)],
        [*Priorità*], [#priorita],
        [*Test Frame / Tecnica*], table.cell(colspan: 3)[#test-frame],
        [*Elementi oggetto di test*], table.cell(colspan: 3)[#test-items],
        [*Specifiche di input*], table.cell(colspan: 3)[#input],
        [*Specifiche di output*], table.cell(colspan: 3)[#output],
        [*Requisiti ambientali*], table.cell(colspan: 3)[#ambiente],
        [*Requisiti procedurali speciali*], table.cell(colspan: 3)[#procedura],
        [*Dipendenze tra casi di test*], table.cell(colspan: 3)[#dipendenze],
      ),
    ]
  ),
)