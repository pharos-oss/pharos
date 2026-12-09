#import "../../templates/common.typ": table-style, palette-primary
#import "../util/dipendenze.typ": dipendenze, ids-casi, livello, max-livello, etichette-tipo, verifica-dipendenze

#verifica-dipendenze()

= Dipendenze tra casi di test (Intercase Dependencies) <dipendenze_casi_di_test>

La presente sezione formalizza le dipendenze propedeutiche tra i *48 casi di test di sistema* (`TC-SYS-<NNN>`), definendo l'ordine logico e sequenziale di esecuzione della suite. Mappare le dipendenze evita fallimenti a cascata dovuti a precondizioni non soddisfatte e permette di distinguere i casi indipendenti da quelli vincolati a esecuzioni precedenti.

== Criteri di dipendenza

Un caso di test `B` dipende da un caso `A` quando, nella suite eseguita in sequenza, `A` deve concludersi con esito `PASS` prima di `B`. Ogni dipendenza è motivata e appartiene a uno dei tre tipi seguenti:

+ *Creazione di entità:* `B` opera su un'entità (ad esempio la pratica `PH-2026-DEMO01` in stato `INVIATA` o un evento già associato) creata dal flusso verificato in `A`.
+ *Cambio di stato:* `B` richiede che la pratica si trovi in uno stato di `STD_01` raggiunto tramite la transizione esercitata da `A` (`PRESA_IN_CARICO`, `IN_LAVORAZIONE`, `IN_ATTESA_INTEGRAZIONI`, `CHIUSA`).
+ *Percorso nominale:* `B` è una variante o un caso di errore dello stesso flusso di `A`; il percorso nominale deve funzionare prima di interpretare come corretto un rifiuto.

Le pre-condizioni dell'ambiente (utenze del `seed`, autenticazione, MFA TOTP `aal2`, sblocco del keystore `RSA-OAEP`, Mailpit) non sono dipendenze tra casi di test: sono requisiti ambientali comuni e non sono coperti da un `TC-SYS-*`. Gli stati terminali non raggiungibili dai flussi del TCS (`ARCHIVIATA`) sono predisposti da fixture SQL, come indicato nelle pre-condizioni delle singole schede.

Il campo «Dipendenze tra casi di test» di ciascuna scheda (@template_convenzioni) riporta gli identificativi propedeutici con tipo e motivazione. I dati sono mantenuti in `docs/tcs/data/dipendenze.typ`: a tempo di compilazione il TCS verifica che ogni propedeutico esista, che nessun caso dipenda da se stesso e che il grafo sia *privo di cicli*; in caso contrario la compilazione si interrompe indicando la catena circolare.

== Ordine di esecuzione per livelli

Il *livello di esecuzione* di un caso è la lunghezza del cammino più lungo dai casi indipendenti (livello `0`) fino al caso stesso. I casi di uno stesso livello non dipendono tra loro e possono essere eseguiti in qualsiasi ordine o in parallelo; l'ordine dei livelli (da `0` a #max-livello) è un ordine di esecuzione valido, quindi logicamente eseguibile dall'inizio alla fine.

#set table.cell(breakable: false)
#table(
  columns: (auto, 1fr, auto),
  ..table-style(palette-primary),
  inset: 6pt,
  align: left + horizon,
  table.header([*Livello*], [*Casi di test eseguibili al livello*], [*N. TC*]),
  ..range(max-livello + 1).map(l => {
    let ids = ids-casi.filter(id => livello(id) == l)
    ([*#l*], ids.map(id => raw(id.slice(7))).join([, ]), [#ids.len()])
  }).flatten(),
)

I casi sono indicati con la sola parte numerica `<NNN>` del codice `TC-SYS-<NNN>`.

== Catena principale del ciclo di vita

Le dipendenze seguono il ciclo di vita della pratica (`STD_01`):

#align(center)[
  `101` (invio) #sym.arrow `401` (presa in carico) #sym.arrow `403` (avvio lavorazione) #sym.arrow `201` (richiesta integrazioni) / `301` (chiusura) #sym.arrow `405`, `407` (notifiche collegate)
]

I casi di errore di ciascuna area (`107`--`112`, `202`--`211`, `308`--`316`, `409`) dipendono dal caso nominale della propria area, in modo che un fallimento del flusso nominale sia diagnosticato per primo e non si propaghi come falso esito negli altri.

== Elenco completo dei casi propedeutici

#[
  #set text(size: 8.3pt)
  #set par(justify: false)
  #set table.cell(breakable: false)
  #table(
    columns: (13%, 9%, 78%),
    ..table-style(palette-primary),
    inset: 5.5pt,
    align: left + horizon,
    table.header([*ID Test Case*], [*Livello*], [*Propedeutici (tipo)*]),
    ..ids-casi.map(id => {
      let d = dipendenze.at(id)
      (
        [#raw(id)],
        [#livello(id)],
        if d.da.len() == 0 [_Nessuno_] else {
          d.da.map(x => [#raw(x.at(0)) (#etichette-tipo.at(x.at(1)))]).join([; ])
        },
      )
    }).flatten(),
  )
]
