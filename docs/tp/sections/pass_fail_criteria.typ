#import "../../templates/common.typ": table-style, palette-primary

= Criteri di Pass/Fail <criteri_pass_fail>
La definizione preventiva degli oracoli, dei criteri di valutazione del singolo caso di test e delle soglie oggettive di accettazione complessiva elimina ogni ambiguità interpretativa durante l'esecuzione della campagna di Verifica e Convalida (V&V). I criteri stabiliti in questa sezione governano il rilascio dell'MVP di *Pharos* attraverso le cinque suite automatizzate definite nell'`ADR-002` (`Vitest`, `pgTAP`, `Deno Test`, `Playwright`, `@axe-core/playwright`) e le verifiche manuali complementari.

== Definizione di Oracolo di Test
Per *oracolo di test* si intende il meccanismo o la fonte autorevole e deterministica che, data una configurazione iniziale (precondizioni) e un insieme di input applicati al System Under Test (SUT), stabilisce univocamente l'output, le transizioni di stato e gli effetti collaterali attesi, consentendo di decidere oggettivamente se il comportamento osservato sia conforme o difettoso.

In coerenza con la gerarchia delle fonti stabilita in @relazione_documenti, l'oracolo di verifica per Pharos deriva da tre livelli complementari:

- *Oracolo funzionale e qualitativo primario (`RAD_Pharos` v1.3 e Statement of Work):* definisce i comportamenti attesi, le precondizioni, le postcondizioni, le transizioni di stato (`STD_01`) e i requisiti non funzionali per gli Use Case ad alta priorità (`UC_01`, `UC_03`, `UC_04`, `UC_CDF_01`, `UC_CDF_02`) e per i criteri qualitativi di sicurezza, affidabilità, usabilità e prestazioni concordati nello Statement of Work.

- *Oracolo architetturale e di progettazione (`SDD_Pharos` v1.5 e `DPD_Pharos` v1.0):* stabilisce i contratti tra sottosistemi, le firme dei metodi, la separazione delle responsabilità e il rispetto dei design pattern strutturali (Adapter, State, Observer) nei test di unità, integrazione e sistema.

- *Oracolo tecnico e di sicurezza dell'MVP (`ADR-002`):* prevale sulle specifiche a regime dell'SDD per le deviazioni controllate dell'MVP e fissa i parametri verificabili in modo oggettivo (algoritmi `AES-256-GCM`, `RSA-OAEP` SHA-256 e `PBKDF2-SHA256`, policy RLS _default-deny_, trigger _append-only_ e _hash-chaining_ su `VoceAudit`, soglie minime di anonimato CUG, Panic Button inferiore a 200 ms, conformità WCAG 2.1 livello AA).

Sul piano operativo, ciascuna batteria di test applica specifici meccanismi di oracolo automatizzato:

- *Oracoli di stato e di persistenza:* asserzioni sul contenuto di PostgreSQL (stati delle pratiche, `StoricoTransizione`, `VoceAudit`, `MetadatoStatistico`) e dell'archivio locale `IndexedDB` (`ArchivioOfflineLocale`, `sync_queue`).

- *Oracoli crittografici e di confidenzialità:* ispezione automatizzata di payload HTTP, bucket Storage e righe di database per accertare l'assenza di testo in chiaro, la non esportabilità delle `CryptoKey` in RAM, l'integrità della catena di hash (`hashPrecedente` → `hashCorrente`) e l'effettiva negazione di accesso (codici HTTP `401`/`403` o zero righe restituite da RLS) per ruoli non autorizzati.

- *Oracoli di standard esterni e prestazionali:* valutazione automatizzata delle regole di accessibilità WCAG 2.1 livello AA mediante `@axe-core/playwright` e verifica deterministica delle soglie temporali tramite metriche di `Playwright`.

#pagebreak()

== Esito di un singolo Test Case e classificazione dei difetti
Durante l'esecuzione della campagna, ogni singolo Test Case formalizzato nel *Test Case Specification (`TCS`)* assume in modo mutualmente esclusivo uno dei seguenti stati:

- *Successo (`PASS`):* tutte le precondizioni risultano soddisfatte, ogni passo operativo viene completato senza errori imprevisti e tutti i risultati osservati (interfaccia utente, codici di stato API/RPC, persistenza su database e `IndexedDB`, cifratura dei payload, registrazione atomica su `VoceAudit`, tempi di risposta e accessibilità) coincidono integralmente con l'oracolo atteso, senza produrre effetti collaterali non previsti.

- *Fallimento (`FAIL`):* si verifica almeno una discrepanza tra il comportamento osservato del SUT e l'oracolo atteso (output o transizione di stato errata, eccezione non gestita, violazione di policy RLS o trigger SQL, esposizione di dati in chiaro, mancata scrittura su Audit Log, violazione WCAG 2.1 AA o superamento di una soglia prestazionale). Ogni esito `FAIL` comporta obbligatoriamente la registrazione di un *Test Incident Report (`TIR`)* corredato da evidenze riproducibili e livello di severità.

- *Bloccato (`BLOCKED`):* il Test Case non può essere eseguito o portato a termine a causa di un difetto bloccante a monte o dell'indisponibilità di un prerequisito di ambiente. Lo stato `BLOCKED` non equivale a `PASS` e impone la riesecuzione del caso di test una volta rimossa la causa ostativa.

Ogni difetto tracciato in un `TIR` è classificato secondo quattro livelli di severità, utilizzati per valutare oggettivamente i criteri di accettazione complessiva:

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (17%, 55%, 28%),
    ..table-style(palette-primary),
    inset: 8pt,
    align: horizon,
    table.header(
      [*Severità*],
      [*Definizione ed Esempi nel Contesto Pharos*],
      [*Impatto sul Rilascio*],
    ),
    [*S1 – Critico / Bloccante*],
    [Compromissione di sicurezza, riservatezza E2EE o integrità legale: presenza di dati sensibili in chiaro su rete/DB/Storage, bypass di RLS/MFA/RBAC, modifica o cancellazione consentita su pratiche `CHIUSA`/`ARCHIVIATA` o su `VoceAudit`, perdita di dati del Diario, crash o blocco completo di un flusso core `[F1]`–`[F4]`.],
    [Bloccante assoluto: impedisce il superamento della campagna fino a risoluzione e regressione verificate.],
    [*S2 – Maggiore*],
    [Malfunzionamento rilevante di un requisito funzionale o non funzionale ad alta priorità senza compromissione crittografica diretta: fallimento della sincronizzazione _offline_, mancata soppressione di celle CUG sotto soglia, violazione WCAG 2.1 AA di impatto `critical` o `serious`, superamento delle soglie di latenza (Panic Button ≥ 200 ms o caricamento CDF > 2 s).],
    [Bloccante per l'accettazione: richiede correzione prima della chiusura del *TSR*.],
    [*S3 – Minore*],
    [Anomalia circoscritta che non impedisce il completamento dello Use Case e dispone di un _workaround_ immediato (es. messaggio di validazione impreciso pur bloccando il file non conforme e preservando i dati inseriti).],
    [Non bloccante entro la soglia massima concordata; documentato nel *TSR* con piano di correzione.],
    [*S4 – Cosmetico*],
    [Difetto puramente grafico, di allineamento o tipografico che non incide su funzionalità, sicurezza, comprensibilità o accessibilità WCAG 2.1 AA.],
    [Non bloccante; registrato nel backlog evolutivo e riepilogato nel *TSR*.],
  )
]

#pagebreak()

== Soglie minime di copertura per i Test di Unità e di Integrazione
Per prevenire l'accumulo di difetti latenti nei livelli architetturali inferiori prima dell'esecuzione dei test di sistema, il completamento delle suite di unità e integrazione è subordinato al raggiungimento delle seguenti soglie oggettive:

- *Test di Unità (`Vitest` – Frontend PWA/CDF, servizi client e modulo crittografico):*

  - *Tasso di superamento:* *100%* dei Test Case di unità in stato `PASS` (0 fallimenti).
  
  - *Soglia rafforzata sui moduli critici di sicurezza:* *≥ 90%* di _line coverage_ sui componenti crittografici e di protezione (Web Crypto API, generazione e wrapping di `DEK_Diario`, `DEK_Pratica` e `DEK_Interna_Pratica`, `Recovery Key`, logica di azzeramento del Panic Button e validazione di allegati/stati), al fine di esercitare sia i rami nominali sia tutti i percorsi di eccezione ed errore.
  
  - *Soglia sulla logica applicativa client:* *≥ 80%* di _line coverage_ su store di stato, validatori, gestori di sincronizzazione e servizi client, misurata tramite il motore di coverage integrato in `Vitest`.
  
  - *Componenti di interfaccia (UI):* la _line coverage_ è misurata sui soli moduli `TypeScript` (`core` e `features`) e non sui file `.vue`. I componenti Vue 3/PrimeVue sono verificati dai Test di Sistema (`tests/system`), che ne esercitano rendering e interazione senza introdurre test fragili sui singoli rami condizionali grafici; per questi il criterio è il 100% di `PASS`, non una soglia percentuale.

- *Test di Integrazione Database e Sicurezza (`pgTAP` – PostgreSQL):*

  - *Tasso di superamento:* *100%* delle asserzioni `pgTAP` in stato `PASS`.
  
  - *Copertura di sicurezza DB:* *100%* delle tabelle sottoposte a policy RLS _default-deny_ verificate in positivo e in negativo per ciascun ruolo (`UTENTE`, `CDF`, `AUDIT_AUTORIZZATO`, utente non autenticato); *100%* dei trigger di immutabilità (`CHIUSA`/`ARCHIVIATA`, `VoceAudit`, `StoricoTransizione`) e delle funzioni `SECURITY DEFINER` (`search_path` fissato) verificati con esito `PASS`.

- *Test di Integrazione Applicativa (`Deno Test` – Supabase Edge Functions):*

  - *Tasso di superamento:* *100%* dei Test Case di integrazione API/Edge Functions in stato `PASS`.
  
  - *Soglia minima di Line Coverage:* *≥ 80%* di _line coverage_ sulle Edge Functions dell'MVP (`auth-guard`, `invia-segnalazione`, `pratica-aggiorna-stato`, `pratica-chiudi`, `notifica-invia-cieca`, `report-genera-cug`).

== Criteri oggettivi di accettazione complessiva per i Test di Sistema

La campagna di verifica dell'MVP di Pharos è dichiarata *superata (Global PASS)* esclusivamente al soddisfacimento simultaneo di tutti i criteri oggettivi di sistema e di accettazione riportati nella tabella seguente. Il mancato rispetto anche di uno solo dei vincoli obbligatori comporta l'esito *Global FAIL* e l'apertura di un ciclo di correzione e regressione.

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (24%, 22%, 54%),
    ..table-style(palette-primary),
    inset: 8pt,
    align: horizon,
    table.header(
      [*Dimensione di Valutazione*],
      [*Soglia Oggettiva di Accettazione*],
      [*Criterio di Verifica e Strumento di Misura*],
    ),
    [*Copertura dei requisiti ad alta priorità*],
    [*100%*],
    [Ogni Use Case ad alta priorità (`UC_01`, `UC_03`, `UC_04`, `UC_CDF_01`, `UC_CDF_02`), ogni feature inclusa (`FT_01`–`FT_09`) e ogni requisito non funzionale critico del RAD e dello SoW risulta tracciato ed esercitato da almeno un Test Case nel *TCS*.],
    [*Tasso di esecuzione della suite di sistema*],
    [*100%* eseguiti \ (*0* `BLOCKED`)],
    [Tutti i Test Case di sistema pianificati (`Playwright` E2E e controlli manuali) devono essere completati nel ciclo finale senza casi sospesi o bloccati.],
    [*Superamento Test Case critici e di sicurezza*],
    [*100%* `PASS`],
    [Nessun fallimento ammesso sui flussi nominali ed eccezionali di sicurezza, cifratura E2EE, controllo accessi RBAC/RLS, immutabilità delle pratiche concluse, Audit Log _append-only_, Panic Button e soppressione sotto soglia CUG.],
    [*Tasso di superamento complessivo (Sistema E2E)*],
    [*≥ 95%* `PASS`],
    [Calcolato sull'intera batteria di sistema (`Playwright`); l'eventuale quota residua (≤ 5%) può riguardare unicamente difetti di severità `S3 – Minore` o `S4 – Cosmetico` formalmente accettati e documentati nel *TSR*.],
    [*Difetti aperti (TIR) per severità*],
    [*0* `S1`, *0* `S2`, \ *≤ 3* `S3`],
    [Nessun difetto aperto di severità `S1 – Critico` o `S2 – Maggiore` al termine della campagna; al più 3 difetti `S3 – Minore` con _workaround_ documentato; eventuali `S4 – Cosmetico` tracciati nel *TSR*.],
    [*Copertura strutturale (Unità e Integrazione)*],
    [*Vitest:* ≥ 90% line su sicurezza, ≥ 80% line su logica client (UI esclusa, verificata dai test di sistema); Deno Test: ≥ 80% line],
    [Copertura misurata con 100% di test in stato `PASS` sulle tre suite: `Vitest` (moduli critici di sicurezza e logica applicativa con soglie di _line coverage_; componenti UI Vue 3/PrimeVue con 100% di `PASS` dei test di sistema), `pgTAP` (100% delle tabelle con policy RLS _default-deny_, trigger di immutabilità e funzioni `SECURITY DEFINER`) e `Deno Test` (≥ 80% di _line coverage_ sulle Edge Functions dell'MVP, incluse `auth-guard`, `invia-segnalazione`, `pratica-aggiorna-stato`, `pratica-chiudi`, `notifica-invia-cieca`, `report-genera-cug`).],
    [*Accessibilità (WCAG 2.1 livello AA)*],
    [0 violazioni `critical` o `serious`],
    [Verifica automatizzata mediante `@axe-core/playwright` e controlli manuali complementari sui flussi dell'MVP; qualsiasi violazione WCAG 2.1 livello AA di impatto `critical` o `serious` è classificata `S2 – Maggiore` e risulta bloccante per il rilascio.],
    [*Prestazioni e reattività*],
    [Panic Button < 200 ms; \ Caricamento CDF ≤ 2 s],
    [Misurazione automatizzata in `Playwright` del tempo di oscuramento/reindirizzamento del Panic Button (`ADR-002`) e del tempo di caricamento delle pratiche lato CDF (`RNF_P_02`).],
    [*Integrità di regressione*],
    [*100%* `PASS`],
    [Riesecuzione completa e priva di fallimenti delle cinque suite automatizzate (`Vitest`, `pgTAP`, `Deno Test`, `Playwright`, `@axe-core/playwright`) sulla build candidata al rilascio dopo l'ultima correzione.],
  )
]