#import "../../templates/common.typ": table-style, palette-primary

= Relazione con Altri Documenti <relazione_documenti>
Il presente Test Plan Document (TPD) si colloca come elemento di raccordo tra la documentazione di analisi e progettazione della piattaforma Pharos e gli artefatti operativi di specifica, esecuzione e rendicontazione della campagna di Verifica e Convalida (V&V). Il documento non ridefinisce i requisiti del sistema, ma stabilisce le modalità con cui la conformità a ciascun documento a monte viene dimostrata in modo tracciabile e ripetibile.

== Documenti di riferimento e dipendenze
La tabella seguente sintetizza le relazioni tra il Test Plan e gli altri documenti dell'ecosistema di progetto, distinguendo tra documenti sorgente (Input) e artefatti prodotti a valle della pianificazione (Output).

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #table(
    columns: (25%, 17%, 59%),
    ..table-style(palette-primary),
    inset: 8pt,
    align: horizon,
    table.header(
      [*Documento*],
      [*Relazione*],
      [*Ruolo rispetto al Test Plan*],
    ),
    [*SoW* \ (Statement of Work / Scope Statement)],
    [Input],
    [Definisce lo _scope_ contrattuale del progetto, gli obiettivi di alto livello, la suddivisione modulare iniziale e le esclusioni formali originarie (tra cui gli iter esterni presso le Forze dell'Ordine), delimitando i confini generali della campagna di test.],
    [*RAD* \ (v1.1)],
    [Input primario],
    [Fornisce i requisiti funzionali, i requisiti non funzionali (sicurezza, riservatezza, integrità, disponibilità _offline_, accessibilità) e i casi d'uso che fungono da oracolo per i test di sistema e di accettazione e per la matrice di tracciabilità.],
    [*SDD* \ (v1.0)],
    [Input],
    [Descrive l'architettura Client/Server, la decomposizione in sottosistemi, le interfacce e i flussi architetturali, orientando la definizione dei test di integrazione tra client, logica applicativa e livello di persistenza.],
    [*DPD* \ (v1.0)],
    [Input],
    [Specifica i design pattern e i vincoli strutturali adottati, fornendo i criteri per progettare i test di unità e verificare il corretto disaccoppiamento e il rispetto delle responsabilità dei componenti.],
    [*Minuta n. 7* \ (`C09_Minuta_2026-11-27`)],
    [Input vincolante],
    [Formalizza la riduzione controllata dello _scope_ per l'MVP dovuta alle tempistiche di consegna, stabilendo l'esclusione del Modulo IA di Triage (e del relativo sottosistema Triage Guidato) dal perimetro di verifica.],
    [*ADR-002* \ (29/11/2026)],
    [Input vincolante],
    [Formalizza lo stack tecnologico effettivo dell'MVP, le deviazioni controllate rispetto all'SDD (autenticazione e-mail/password + MFA, keystore CDF cifrato con passphrase, Audit Log _append-only_ con _hash-chaining_) e le cinque suite automatizzate (`Vitest`, `pgTAP`, `Deno Test`, `Playwright`, `@axe-core/playwright`).],
    [*TCS* \ (Test Case Specification)],
    [Output],
    [Traduce la strategia e il perimetro definiti nel TPD in casi di test dettagliati, specificando precondizioni, dati di input, passi di esecuzione, risultati attesi e tracciabilità verso i requisiti del RAD.],
    [*TIR* \ (Test Incident Report)],
    [Output],
    [Registra le anomalie, i difetti e gli scostamenti rispetto ai risultati attesi emersi durante l'esecuzione dei casi di test, classificandoli per severità, priorità e stato di risoluzione.],
    [*TSR* \ (Test Summary Report)],
    [Output],
    [Sintetizza i risultati complessivi della campagna di V&V, riportando le metriche di copertura, l'esito degli incidenti tracciati nei TIR e il giudizio finale sul soddisfacimento dei criteri di uscita del TPD.],
  )
]

== Gerarchia delle fonti e tracciabilità
Per garantire coerenza durante la stesura e la valutazione dei casi di test, la risoluzione di eventuali disallineamenti tra i documenti di specifica segue una gerarchia esplicita:

- *Perimetro ed esclusioni:* Lo SoW (Scope Statement), la Minuta n. 7 (`C09_Minuta_2026-11-27`) e l'ADR-002 determinano quali moduli e funzionalità rientrano nella campagna di verifica dell'MVP e quali sono formalmente esclusi o rimandati al rilascio a regime.

- *Comportamento atteso (Oracolo funzionale e non funzionale):* Il RAD costituisce il riferimento primario per i criteri di accettazione dei quattro flussi `[F1]`–`[F4]` e dei vincoli trasversali (crittografia E2EE e assenza di dati sensibili in chiaro, integrità delle pratiche concluse, disponibilità _offline_, anonimato statistico e accessibilità WCAG 2.1 livello AA).

- *Architettura e implementazione tecnica dell'MVP:* L'SDD e il DPD definiscono rispettivamente la suddivisione modulare e i vincoli progettuali di riferimento; in caso di divergenza tra l'architettura a regime descritta nell'SDD e le scelte implementative dell'MVP, prevale quanto formalizzato nell'ADR-002.

Ogni caso di test formalizzato nel *TCS* è collegato in modo bidirezionale ai rispettivi identificativi di requisito del RAD, ai sottosistemi dell'SDD e alle decisioni architetturali dell'ADR-002; gli eventuali fallimenti sono tracciati nei relativi *TIR* e consolidati nel *TSR*, garantendo la piena tracciabilità dalla specifica al giudizio finale di verifica.