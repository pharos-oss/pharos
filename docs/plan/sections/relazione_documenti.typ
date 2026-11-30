#import "../../templates/common.typ": table-style, palette-primary

= Relazione con Altri Documenti <relazione_documenti>
Il presente Test Plan Document (TPD) si colloca come elemento di raccordo tra la documentazione di analisi e progettazione della piattaforma Pharos e gli artefatti operativi di specifica, esecuzione e rendicontazione della campagna di Verifica e Convalida (V&V). Il documento non ridefinisce i requisiti del sistema, ma stabilisce le modalità con cui la conformità a ciascun documento a monte viene dimostrata in modo tracciabile e ripetibile.

== Documenti di riferimento e dipendenze
La tabella seguente sintetizza le relazioni tra il Test Plan e gli altri documenti dell'ecosistema di progetto, distinguendo tra documenti sorgente (*Input*) e artefatti prodotti a valle della pianificazione (*Output*).

#table(
  columns: (auto, auto, 1fr),
  ..table-style(palette-primary),
  inset: 10pt,
  align: horizon,
  table.header(
    [*Documento*],
    [*Relazione*],
    [*Ruolo rispetto al Test Plan*],
  ),
  [*SoW* \ (Statement of Work)],
  [Input],
  [Definisce lo _scope_ contrattuale del progetto, gli obiettivi di alto livello e le esclusioni formali (Modulo IA di Triage e iter esterni presso le Forze dell'Ordine), delimitando i confini della campagna di test.],
  [*RAD* \ (v1.0)],
  [Input primario],
  [Fornisce i requisiti funzionali, i requisiti non funzionali (sicurezza, privacy, accessibilità, affidabilità) e i casi d'uso che fungono da oracolo per i test di sistema e di accettazione e per la matrice di tracciabilità.],
  [*SDD* \ (v0.8)],
  [Input],
  [Descrive la decomposizione in sottosistemi, le interfacce e i flussi architetturali a regime, orientando la definizione dei test di integrazione tra client, logica applicativa e livello di persistenza.],
  [*DPD* \ (v0.2)],
  [Input],
  [Specifica i design pattern e i vincoli strutturali adottati, fornendo i criteri per verificare nei test di unità e di integrazione il corretto disaccoppiamento e il rispetto delle responsabilità dei componenti.],
  [*Minuta n° 7* \ (`C09_Minuta_2026-11-27`)],
  [Input vincolante],
  [Formalizza la riduzione controllata dello _scope_ per l'MVP dovuta alle tempistiche di consegna, giustificando l'esclusione temporanea del Modulo IA di Triage (e del sottosistema Triage Guidato) dal perimetro di verifica.],
  [*ADR-002* \ (MVP Pharos)],
  [Input vincolante],
  [Formalizza lo stack tecnologico effettivo dell'MVP, le deviazioni controllate rispetto all'SDD (autenticazione e-mail/password + MFA, Audit Log _append-only_ con _hash-chaining_) e le cinque suite automatizzate (`Vitest`, `pgTAP`, `Deno Test`, `Playwright`, `@axe-core/playwright`).],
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

== Gerarchia delle fonti e tracciabilità
Per garantire coerenza durante la stesura e la valutazione dei casi di test, la risoluzione di eventuali disallineamenti tra i documenti di specifica segue una gerarchia esplicita:

- *Perimetro ed esclusioni:* Il SoW, la Minuta n° 7 (`C09_Minuta_2026-11-27`) e l'ADR-002 determinano quali funzionalità rientrano nella campagna di verifica dell'MVP e quali sono formalmente rimandate al rilascio a regime.
- *Comportamento atteso (Oracolo funzionale e non funzionale):* Il RAD costituisce il riferimento primario per i criteri di accettazione dei flussi `[F1]`–`[F4]` e dei vincoli trasversali (crittografia E2EE, anonimato statistico, accessibilità WCAG 2.1 AA).
- *Implementazione tecnica dell'MVP:* In caso di divergenza tra l'architettura target descritta nell'SDD e le scelte implementative dell'MVP, prevale quanto formalizzato nell'ADR-002.

Ogni caso di test formalizzato nel *TCS* è collegato in modo biunivoco ai rispettivi identificativi di requisito del RAD e alle decisioni architetturali dell'ADR-002; gli eventuali fallimenti sono tracciati nei relativi *TIR* e consolidati nel *TSR*, garantendo la piena tracciabilità dalla specifica al giudizio finale di verifica.