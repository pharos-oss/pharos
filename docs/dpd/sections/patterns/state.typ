#import "../../../templates/common.typ": table-style, palette-primary

== State - Ciclo di vita della Pratica

=== Contesto e motivazione

Nel flusso `[F3]` dell'SDD, ogni segnalazione inviata tramite Gestione Utente (`MO_GU`) dà origine a una Pratica in Gestione CDF (`MO_GCDF`) che attraversa i sei stati definiti nel RAD: `Inviata`, `Presa in carico`, `In lavorazione`, `In attesa di integrazioni`, `Chiusa` e `Archiviata`. Le operazioni consentite (consultazione di stato e cronologia, presa in carico, inserimento di Note CDF, richiesta o invio di Integrazioni, chiusura con Esito Pratica, interruzione dell'iter con archiviazione; `RF_GU_05`–`06`, `RF_GU_08`–`09`, `RF_GCDF_03`–`06`) variano in base allo Stato Pratica attivo. Inoltre, sulle pratiche `Chiusa` e `Archiviata` vige il vincolo di sola lettura (`RNF_A_02`). Gestire tali regole con istruzioni condizionali distribuite nei sottosistemi applicativi renderebbe il ciclo di vita fragile ed esposto a transizioni non valide.

=== Soluzione progettuale

La Sezione 6 dell'SDD (Figura 5) rappresenta gli stati della Pratica mediante l'enumerazione 'StatoPratica'. La realizzazione del pattern *State* mediante classi associate ai valori dell'enumerazione è demandata all'implementazione. L'entità Pratica (Context) mantiene lo stato corrente e delega le operazioni dipendenti dallo stato all'oggetto corrispondente, coordinandosi con Persistenza Dati per la storicizzazione delle transizioni. La classe astratta comune rifiuta in modo predefinito tutte le operazioni di modifica; ciascuno stato concreto definisce le operazioni ammissibili in funzione dello stato corrente e della Pratica, garantendo il blocco applicativo in sola lettura per gli stati `Chiusa` e `Archiviata`. Persistenza Dati applica inoltre separatamente il vincolo di sola lettura a livello di database richiesto da `RNF_A_02`. A ogni transizione valida viene attivata la notifica verso i componenti descritti in *Observer*.

=== Struttura e partecipanti

I ruoli dei partecipanti al pattern *State* sono riportati in @tab_state. Le classi associate ai ruoli State e ConcreteState sono demandate all’implementazione.

#[
  #set par(justify: false)
  #show figure: set block(breakable: true)
  #set table.cell(breakable: false)
  #figure(
    caption: [Ruoli GoF nel pattern State.],
    table(
      columns: (1.05fr, 1.35fr, 2.6fr),
      ..table-style(palette-primary),
      inset: 8pt,
      align: left + horizon,
      table.header([*Ruolo GoF*], [*Componente in Pharos*], [*Responsabilità*]),
      [*Context*], [Pratica (`MO_GCDF`)], [Mantiene lo Stato Pratica corrente e delega le operazioni del ciclo di vita all'oggetto corrispondente.],
      [*State*], [Classe astratta associata all'enumerazione 'StatoPratica'], [Definisce le operazioni sul ciclo di vita e rifiuta in modo predefinito ogni modifica non consentita.],
      [*ConcreteState* (stati attivi)], [Classi associate ai valori `Inviata`, `Presa in carico`, `In lavorazione`, `In attesa di integrazioni`], [Abilitano esclusivamente le azioni e le transizioni valide nel rispettivo Stato Pratica.],
      [*ConcreteState* (stati terminali)], [Classi associate ai valori  `Chiusa`, `Archiviata`], [Consentono la sola consultazione e bloccano qualsiasi operazione di modifica a livello applicativo (`RNF_A_02`).],
    ),
  ) <tab_state>
]

=== Conseguenze e trade-off

- *Benefici:* elimina le catene condizionali duplicate, rende il vincolo applicativo di sola lettura sugli stati terminali un invariante strutturale e isola eventuali evoluzioni future del ciclo di vita.

- *Limiti:* la realizzazione del pattern mediante classi concrete, demandata all’implementazione, comporta un aumento del numero di classi e richiede l’associazione tra il valore dell’enumerazione 'StatoPratica' e il corrispondente oggetto comportamentale.