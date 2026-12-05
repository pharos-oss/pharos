#import "../../templates/common.typ": table-style, palette-primary

= Sospensione e rimessa in attività <criteri_sospensione_ripresa>

Per evitare l'esecuzione di casi di test su build compromesse o su ambienti instabili, la campagna di V&V applica condizioni oggettive di sospensione e ripresa, coerenti con la classificazione di severità (S1–S4) e gli stati dei Test Case (PASS, FAIL, BLOCKED) definiti in @criteri_pass_fail.

== Condizioni di sospensione

L'esecuzione della campagna (o della fase attiva) è sospesa al verificarsi di almeno una delle seguenti condizioni misurabili:

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (10%, 24%, 44%, 22%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*ID*],
      [*Condizione*],
      [*Soglia Oggettiva e Misurabile*],
      [*Ambito Sospeso*],
    ),
    [*CS_01*],
    [Difetto bloccante di sicurezza o integrità],
    [Rilevazione di ≥ 1 difetto S1 – Critico / Bloccante che compromette la confidenzialità E2EE (plaintext su HTTP, DB o Storage), il controllo accessi (Auth/MFA/RBAC/RLS), l'immutabilità di CHIUSA/ARCHIVIATA o VoceAudit, oppure provoca perdita di dati nel Diario.],
    [Intera campagna di sistema (functional, acceptance e accessibilità).],
    [*CS_02*],
    [Blocco esteso o accumulo di difetti critici],
    [Oltre il 30% dei Test Case pianificati nella fase attiva risulta BLOCKED, oppure risultano aperti simultaneamente ≥ 3 TIR di severità S1 o ≥ 5 TIR di severità S2 – Maggiore sui flussi [F1]–[F4].],
    [Fase attiva e fasi successive dipendenti.],
    [*CS_03*],
    [Fallimento analisi statica o suite propedeutiche],
    [Build non compilabile, fallimento dell'analisi statica, ≥ 1 fallimento in Vitest, pgTAP o Deno Test, oppure copertura inferiore alle soglie minime (< 90% di _line coverage_ su sicurezza, < 80% di _line coverage_ su logica client, componenti UI ed Edge Functions critiche).],
    [Avvio o prosecuzione di Playwright e `@axe-core/playwright`.],
    [*CS_04*],
    [Indisponibilità o instabilità dell'ambiente],
    [Mancato avvio dei container Supabase CLI, errore nell'applicazione delle migrazioni/seed oppure tasso di fallimenti non deterministici (flaky) di origine infrastrutturale superiore al 10% dei casi eseguiti.],
    [Tutte le suite dipendenti dall'ambiente compromesso.],
  )
]

Gestione del blocco: al verificarsi di CS_01–CS_04, l'esecuzione dei casi dipendenti viene arrestata marcandoli come BLOCKED; per ciascuna anomalia viene aperto o aggiornato un Test Incident Report (TIR) con evidenze riproducibili (log CI, trace Playwright, query SQL o payload intercettati) e notificato il blocco al team sulla relativa Issue GitHub.

#pagebreak()

== Requisiti e modalità di ripresa post-risoluzione
Le attività sospese riprendono esclusivamente al soddisfacimento di tutti i requisiti corrispondenti alla causa di sospensione:

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (10%, 25%, 43%, 22%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*ID*],
      [*Requisito di Ripresa*],
      [*Condizione Oggettiva di Verifica*],
      [*Criteri Risolti*],
    ),
    [*RR_01*],
    [Risoluzione e verifica dei TIR bloccanti],
    [Tutti i TIR S1 (e i TIR S2 responsabili del superamento soglia) risultano corretti tramite Pull Request revisionata (PRCheck_Pharos) e verificati PASS con relativo test di regressione.],
    [CS_01, CS_02],
    [*RR_02*],
    [Build pulita, analisi statica e suite propedeutiche verdi],
    [Nuova build compilabile con analisi statica superata, 100% PASS su Vitest, pgTAP e Deno Test e pieno ripristino delle soglie di copertura (≥ 90% di _line coverage_ su sicurezza, ≥ 80% di _line coverage_ su logica client, componenti UI ed Edge Functions critiche).],
    [CS_01, CS_02, CS_03],
    [*RR_03*],
    [Ripristino deterministico dell'ambiente],
    [Ricostruzione pulita dello stack (supabase db reset e caricamento dei dati di seed) con verifica preliminare di operatività di tutti i servizi senza errori infrastrutturali.],
    [CS_04],
  )
]

Sequenza operativa alla ripresa:

1. *Confirmation Testing:* riesecuzione prioritaria dei Test Case precedentemente in stato FAIL legati al blocco, verificandone il passaggio a PASS.

2. *Sblocco dei casi sospesi:* esecuzione integrale dei Test Case contrassegnati come BLOCKED.

3. *Regressione:* riesecuzione automatica delle suite relative ai moduli modificati; qualora la sospensione sia derivata da CS_01 o abbia richiesto modifiche a crittografia client, schema PostgreSQL, policy RLS o trigger SQL, è obbligatoria la riesecuzione completa di tutte e cinque le suite automatizzate.