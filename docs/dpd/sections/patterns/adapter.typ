#import "../../../templates/common.typ": table-style, palette-primary

== Adapter - Disaccoppiamento del Modulo IA di Triage 


=== Contesto e motivazione
Nel flusso `[F2]` dell'SDD, l'Applicazione Web Utente (PWA) esegue la rimozione dei dati identificativi _on-device_ e invia al sottosistema Triage Guidato il solo testo depurato per ottenere una Valutazione IA (gravità, tipologia di violenza e passi dell'iter di segnalazione, `RF_GU_10`). Come definito nell'SDD, il Modulo IA di Triage (_stateless_ e _Zero-Retention_) può operare _on-premise_ oppure collegarsi a un Provider IA esterno vincolato da DPA, trattamento in area SEE e conformità a GDPR e AI Act (`RNF_IM_02`, `RNF_L_01`). Poiché i fornitori esterni espongono API e formati di risposta eterogenei, invocare direttamente un servizio esterno da Triage Guidato introdurrebbe un forte accoppiamento tecnologico.

=== Soluzione progettuale
Si adotta il pattern *Adapter* (mediante composizione), realizzando il componente Adattatore Provider IA già previsto nell'SDD all'interno del Modulo IA di Triage. Triage Guidato interagisce esclusivamente con l'interfaccia esposta dal Modulo IA di Triage. In caso di ricorso a un servizio gestito esterno, Adattatore Provider IA traduce richieste e risposte del Provider IA esterno, configura i parametri _Zero-Retention_ quando supportati (il cui rispetto effettivo resta demandato a DPA e verifica del provider) e gestisce i _timeout_ a supporto della soglia massima di $5$ s (`RNF_P_01`). In caso di esecuzione _on-premise_, il Modulo IA di Triage soddisfa direttamente il medesimo contratto senza ricorrere all'adattatore esterno.



=== Struttura e partecipanti

Nella Sezione 6 dell’SDD (Figura 6), Triage Guidato corrisponde a GestoreTriage, che utilizza ModuloIATriage per ottenere la Valutazione IA. A livello interno, ModuloIATriage accede al Provider IA esterno mediante IServizioIAEsterno. L’Adattatore Provider IA, già previsto nella decomposizione in sottosistemi ma non rappresentato come classe distinta nel diagramma, realizzerà tale contratto in fase di implementazione.

I ruoli dei partecipanti al pattern *Adapter* sono riportati in @tab_adapter.

#[
  #set par(justify: false)
  #show figure: set block(breakable: true)
  #set table.cell(breakable: false)
  #figure(
    caption: [Ruoli GoF nel pattern Adapter.],
    table(
      columns: (1.05fr, 1.35fr, 2.6fr),
      ..table-style(palette-primary),
      inset: 8pt,
      align: left + horizon,
      table.header([*Ruolo GoF*], [*Componente in Pharos*], [*Responsabilità*]),
      [*Client*], [Triage Guidato], [Inoltra il testo già depurato al Modulo IA di Triage e restituisce la Valutazione IA all'Utente.],
      [*Target*], [Modulo IA di Triage (interfaccia interna)], [Definisce il contratto di valutazione _stateless_ del testo depurato, indipendente dalla modalità di esecuzione.],
      [*Adapter*], [Adattatore Provider IA (interno al Modulo IA di Triage)], [Traduce richieste e risposte del fornitore esterno, configura i parametri _Zero-Retention_ quando supportati e gestisce errori e _timeout_; il rispetto effettivo dei vincoli resta soggetto a DPA e verifica del provider.],
      [*Adaptee*], [Provider IA esterno], [Servizio IA gestito opzionale, operante in area SEE sotto DPA con interfaccia proprietaria.],
    ),
  ) <tab_adapter>
]
=== Conseguenze e trade-off
- *Benefici:* consente di sostituire il fornitore esterno o passare all'esecuzione _on-premise_ senza modificare Triage Guidato; confina in un unico punto la traduzione dei formati e la gestione dei _timeout_.

- *Limiti:* introduce un lieve livello di intermediazione e richiede l'aggiornamento dell'Adattatore Provider IA in caso di variazioni dell'interfaccia del fornitore esterno.