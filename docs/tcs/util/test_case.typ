#import "../../templates/common.typ": palette-primary
#import "../data/test_items.typ": test-items as dati-test-items
#import "dipendenze.typ": render-dipendenze

// Registro di compilazione per garantire l'unicità globale degli ID nel TCS
#let _tc-registry = state("tcs-registered-ids", ())

// Valuta come markup Typst le stringhe contenenti formattazione inline (es. `codice`).
#let _render-markup(val) = if type(val) == str { eval(val, mode: "markup") } else { val }

// Scheda di specifica di un Test Case di sistema (stile GreenTrails con palette Pharos).
// Ogni scheda corrisponde 1:1 a un Test Frame completo di tutte le scelte.
// Gli elementi oggetto di test (issue #124) sono letti da data/test_items.typ tramite l'id.
// Le dipendenze tra casi di test (issue #129) sono lette da data/dipendenze.typ tramite l'id.
#let test-case(
  id: "",              // Identificativo univoco: TC-SYS-<NNN> (es. "TC-SYS-101")
  titolo: "",          // Titolo sintetico opzionale mostrato sopra la scheda
  test-frame: "",      // Codice TF e tupla completa di tutte le scelte (es. "TF_INV_01: TIP1, DES1, EVE1, ALL1, CIF1, ORI1, CAN1")
  precondizione: [],   // Stato iniziale richiesto prima di eseguire il flusso
  azione-input: "",    // Passo 1 del flusso di eventi (es. "L'utente compila il modulo di segnalazione:")
  input-rows: (),      // Coppie ((input, valore), ...) per la tabella interna INPUT | VALORE
  azione-finale: "",   // Passo 2 del flusso di eventi (es. "L'utente invia la segnalazione.")
  passi-extra: (),     // Eventuali passi numerati aggiuntivi (3, 4, ...) dopo azione-finale
  oracolo: [],         // Output specifications: UI, API, persistenza/postcondizioni e criterio Pass/Fail
  esempio: false,      // Se true, esclude l'ID dal controllo di unicità (riservato a TC-SYS-000)
) = {
  // Elementi oggetto di test: obbligatori per ogni scheda (assert a tempo di compilazione)
  assert(
    id == "" or dati-test-items.keys().contains(id),
    message: "Elementi oggetto di test mancanti in data/test_items.typ per " + id,
  )
  let elementi = dati-test-items.at(id, default: [])

  let fill-header = palette-primary
  let fill-light = palette-primary.lighten(88%)
  let fill-zebra-a = palette-primary.lighten(93%)
  let fill-zebra-b = palette-primary.lighten(84%)
  let border = 0.5pt + palette-primary.darken(15%)

  let inner-input-table = if input-rows.len() > 0 {
    table(
      columns: (40%, 60%),
      inset: (x: 6pt, y: 3pt),
      align: (left + horizon, left + horizon),
      stroke: 0.4pt + white,
      fill: (x, y) => {
        if y == 0 { fill-header }
        else if calc.rem(y, 2) == 1 { fill-zebra-a }
        else { fill-zebra-b }
      },
      table.header(
        text(fill: white, weight: "bold", size: 8pt)[INPUT],
        text(fill: white, weight: "bold", size: 8pt)[VALORE],
      ),
      ..input-rows.map(r => (
        text(weight: "bold", size: 8pt)[#_render-markup(r.at(0))],
        text(size: 8pt)[#_render-markup(r.at(1))],
      )).flatten(),
    )
  } else {
    none
  }

  let titolo-block = if titolo != "" {
    block(below: 2.5pt, text(fill: palette-primary, weight: "bold", size: 9pt)[#id — #titolo])
  } else {
    none
  }

  let scheda = block(
    breakable: false,
    above: 0.7em,
    below: 0.7em,
    {
      titolo-block
      set par(justify: false, leading: 0.48em)
      set list(spacing: 2.8pt, indent: 2pt, body-indent: 4pt)
      set text(hyphenate: false, size: 8.2pt)
      table(
        columns: (17%, 17%, 16%, 50%),
        inset: (x: 6pt, y: 3.8pt),
        align: left + horizon,
        stroke: border,
        fill: (x, y) => {
          if y == 0 and (x == 0 or x == 2) { fill-header }
          else if y == 0 { fill-light }
          else if y == 1 or y == 3 or y == 5 or y == 7 or y == 9 { fill-header }
          else { fill-light }
        },
        text(fill: white, weight: "bold")[Test Case ID],
        text(weight: "bold")[#id],
        text(fill: white, weight: "bold")[Test Frame],
        text(weight: "bold", size: 7.9pt)[#test-frame],

        table.cell(colspan: 4, align: center)[#text(fill: white, weight: "bold")[Elementi oggetto di test]],
        table.cell(colspan: 4, inset: (x: 8pt, y: 6pt))[#elementi],

        table.cell(colspan: 4, align: center)[#text(fill: white, weight: "bold")[Pre-condizione]],
        table.cell(colspan: 4)[#precondizione],

        table.cell(colspan: 4, align: center)[#text(fill: white, weight: "bold")[Flusso di eventi]],
        table.cell(colspan: 4, inset: (x: 7pt, y: 4.2pt))[
          *1.* #_render-markup(azione-input)
          #if inner-input-table != none [
            #v(2.5pt)
            #inner-input-table
            #v(2.5pt)
          ] else [
            #v(2pt)
          ]
          *2.* #_render-markup(azione-finale)
          #for (i, passo) in passi-extra.enumerate() [
            \ *#(i + 3).* #_render-markup(passo)
          ]
        ],

        table.cell(colspan: 4, align: center)[#text(fill: white, weight: "bold")[Oracolo (Output atteso e criteri Pass/Fail)]],
        table.cell(colspan: 4, inset: (x: 7pt, y: 4.2pt))[#oracolo],

        table.cell(colspan: 4, align: center)[#text(fill: white, weight: "bold")[Dipendenze tra casi di test]],
        table.cell(colspan: 4, inset: (x: 8pt, y: 6pt))[#render-dipendenze(id)],
      )
    },
  )

  if not esempio and id != "" {
    _tc-registry.update(ids => {
      assert(
        not ids.contains(id),
        message: "Collisione rilevata: identificativo Test Case duplicato (" + id + ")",
      )
      ids + (id,)
    })
  }
  scheda
}
