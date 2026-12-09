#import "../data/dipendenze.typ": dipendenze

// Dipendenze propedeutiche tra casi di test (issue #129).
// I dati risiedono in data/dipendenze.typ; qui si verificano a tempo di compilazione:
// - ogni propedeutico esiste ed è diverso dal caso stesso;
// - assenza di dipendenze circolari (assert con la catena che chiude il ciclo);
// - il livello di esecuzione è calcolato come lunghezza del cammino più lungo dalla radice.

#let etichette-tipo = (
  nominale: "percorso nominale",
  entita: "creazione di entità",
  stato: "cambio di stato",
)

#let ids-casi = dipendenze.keys().filter(k => k != "TC-SYS-000")

#let propedeutici(id) = dipendenze.at(id).da.map(d => d.at(0))

#let livello(id, catena: ()) = {
  assert(
    not catena.contains(id),
    message: "Dipendenza circolare tra casi di test: " + (catena + (id,)).join(" -> "),
  )
  let deps = propedeutici(id)
  for d in deps {
    assert(d in dipendenze, message: "Caso propedeutico inesistente: " + d + " (richiesto da " + id + ")")
    assert(d != id, message: "Un caso di test non può dipendere da se stesso: " + id)
  }
  if deps.len() == 0 { 0 } else { 1 + calc.max(..deps.map(d => livello(d, catena: catena + (id,)))) }
}

// Verifica globale: forza il calcolo del livello di tutti i casi (propaga gli assert).
#let verifica-dipendenze() = {
  for id in dipendenze.keys() { let _ = livello(id) }
}

#let max-livello = calc.max(..ids-casi.map(id => livello(id)))

// Contenuto del campo «Dipendenze tra casi di test» della scheda.
#let render-dipendenze(id) = {
  assert(
    id == "" or dipendenze.keys().contains(id),
    message: "Dipendenze mancanti in data/dipendenze.typ per " + id,
  )
  if id == "" { return [] }
  let d = dipendenze.at(id)
  let lv = livello(id)
  set list(tight: true, spacing: 0.5em)
  if d.da.len() == 0 [
    *Nessuna* (livello di esecuzione 0). #d.nota
  ] else [
    *Livello di esecuzione #lv.* Da eseguire con esito `PASS` prima di questo caso:
    #for (dep, tipo, motivo) in d.da [
      - #raw(dep) (_#etichette-tipo.at(tipo)_): #motivo
    ]
  ]
}
