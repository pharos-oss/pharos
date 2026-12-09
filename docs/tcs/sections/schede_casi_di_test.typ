#import "../util/test_case.typ": test-case
#import "../data/anagrafica.typ": casi
#import "../data/test_items.typ": test-items as dati-items
#import "../data/input.typ": input as dati-input
#import "../data/output.typ": output as dati-output
#import "../data/ambiente.typ": ambiente as dati-ambiente
#import "../data/procedura.typ": procedura as dati-procedura
#import "../data/dipendenze.typ": dipendenze as dati-dipendenze

= Schede dei casi di test <schede_casi_di_test>

La presente sezione riporta, per ciascun caso di test di Livello 1 censito in @identificativi_casi_di_test, la scheda compilata secondo il formato descritto in @template_convenzioni. I contenuti dei singoli campi (elementi oggetto di test, specifiche di input e di output, requisiti ambientali, requisiti procedurali speciali e dipendenze) sono mantenuti nei file della cartella `docs/tcs/data/`, uno per campo, così da poter essere aggiornati in modo indipendente.

#let gruppi = (
  ("TC-SYS", "Casi di test di Sistema (TC-SYS)"),
  ("TC-UNIT", "Casi di test di Unità (TC-UNIT)"),
  ("TC-INT-DB", "Casi di test di Integrazione Database (TC-INT-DB)"),
  ("TC-INT-API", "Casi di test di Integrazione API (TC-INT-API)"),
  ("TC-A11Y", "Casi di test di Accessibilità (TC-A11Y)"),
)

#for (prefisso, titolo-gruppo) in gruppi {
  heading(level: 2, titolo-gruppo)
  for (id, titolo, livello, strumento, priorita, frame, sotto) in casi.filter(c => c.at(0).starts-with(prefisso + "-")) {
    test-case(
      id: id,
      titolo: titolo,
      livello: livello,
      strumento: strumento,
      priorita: priorita,
      test-frame: frame,
      sotto-casi: sotto,
      test-items: dati-items.at(id, default: []),
      input: dati-input.at(id, default: []),
      output: dati-output.at(id, default: []),
      ambiente: dati-ambiente.at(id, default: []),
      procedura: dati-procedura.at(id, default: []),
      dipendenze: dati-dipendenze.at(id, default: []),
    )
  }
}
