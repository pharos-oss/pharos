#import "../../templates/common.typ": table-style, palette-primary

= Ruoli e Responsabilità <ruoli_responsabilita>

Per assicurare una chiara separazione tra chi progetta, chi sviluppa, chi esegue le verifiche e chi approva il rilascio, questa sezione definisce i ruoli organizzativi del team impegnato nella campagna di Verifica e Convalida (V&V), distribuendo il carico operativo tra i *Team Member (`TM`)* e i *Project Manager (`PM`)*. Tali ruoli sono distinti dai *ruoli applicativi* del System Under Test (`UTENTE`, `CDF`, `AUDIT_AUTORIZZATO`), descritti in @panoramica_sistema e simulati mediante utenze sintetiche durante i test.

== Organizzazione del team di testing

In coerenza con la governance del repository (`CONTRIBUTING.md` e `ADR-003`), i sei `TM` e i due `PM` del progetto Pharos ricoprono i seguenti ruoli operativi per la fase di V&V:

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #set table.cell(breakable: false)
  #table(
    columns: (21%, 24%, 55%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*Ruolo di Testing*],
      [*Profilo e Assegnatari*],
      [*Responsabilità Principali*],
    ),
    [*Responsabili Qualità e Approvazione*],
    [`PM` \ Gabriele Di Stefano \ Roberta Galluzzo],
    [Approvano il `TPD`, il `TCS` e i criteri di accettazione (`Global PASS` / `Global FAIL`); governano il triage dei difetti `S1`–`S2`, autorizzano sospensioni e riprese (`CS_01`–`CS_04`, `RR_01`–`RR_03`), monitorano i rischi e rilasciano l'approvazione finale su `TSR` e Pull Request verso `dev`/`main`.],
    [*Test Designer / Analisti V&V*],
    [`TM` \ Alessia D'Amico \ Gianmarco Raimondi],
    [Progettano la strategia di copertura, derivano i 48 *Test Frame* completi con metodologia _Category-Partition_, redigono e mantengono aggiornati `TPD` e `TCS` (con *Output specifications* e criteri `PASS`/`FAIL`) garantendo la tracciabilità verso `RAD_Pharos`, `SDD_Pharos`, `DPD_Pharos` e `ADR-002`.],
    [*Test Engineer (Frontend, E2E e Accessibilità)*],
    [`TM` \ Carmine Saggese \ Leonardo Trotta],
    [Implementano e mantengono le suite client (`Vitest`, `@vue/test-utils`, `fake-indexeddb`), i test di sistema E2E (`Playwright`) allineati ai 48 `TC-SYS` e gli audit WCAG 2.1 AA (`@axe-core/playwright`), garantendo le soglie di copertura (≥ 90% sicurezza, ≥ 80% logica client) e i test di regressione UI.],
    [*Test Engineer (Database & API)*],
    [`TM` \ Francesco Imbriaco \ Mario Senatore],
    [Implementano e mantengono le suite di integrazione PostgreSQL (`pgTAP`: RLS _default-deny_, trigger di immutabilità e Audit Log _hash-chained_) e le suite Edge Functions (`Deno Test`, ≥ 80% _line coverage_), correggendo i difetti lato backend/DB e aggiungendo i test di regressione.],
    [*Responsabili Ambiente & CI/CD*],
    [`TM` \ Gianmarco Raimondi \ Francesco Imbriaco],
    [Mantengono lo stack containerizzato (`Docker`, `Supabase CLI`, migrazioni, seed sintetici GDPR-compliant e configurazione `ADR-004`) e i workflow `GitHub Actions`; monitorano la stabilità dei runner, il gate di copertura CI e il ripristino deterministico (`RR_03`).],
    [*Test Executor & Incident / TSR Manager*],
    [`TM` (verifica incrociata) \ Alessia D'Amico \ Leonardo Trotta \ Mario Senatore],
    [Eseguono la campagna finale di sistema allineata ai 48 casi del `TCS` e i controlli manuali di accettazione e WCAG 2.1 AA in indipendenza dagli autori delle singole feature; registrano ogni esito `FAIL` o `BLOCKED` nei `TIR` aprendo i bug ticket su GitHub e compilano il `TSR` finale.],
  )
]

== Matrice di responsabilità (RACI)

La matrice seguente assegna a ciascuna macro-attività di V&V i ruoli *R* (_Responsible_, esecutore), *A* (_Accountable_, approvatore finale), *C* (_Consulted_) e *I* (_Informed_). In conformità alle regole di revisione del repository, ogni Pull Request di codice o documentazione di test richiede la revisione di almeno un `TM` indipendente dall'autore e l'approvazione esplicita di uno dei `PM` (Gabriele Di Stefano o Roberta Galluzzo).

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.4pt)
  #set table.cell(breakable: false)
  #table(
    columns: (32%, 11%, 14%, 15%, 14%, 14%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: (left + horizon, center + horizon, center + horizon, center + horizon, center + horizon, center + horizon),
    table.header(
      [*Attività di Verifica e Convalida*],
      [*PM* \ (G. Di Stefano, R. Galluzzo)],
      [*Test Designer* \ (A. D'Amico, G. Raimondi)],
      [*Test Engineer* \ (C. Saggese, L. Trotta, F. Imbriaco, M. Senatore)],
      [*Ambiente / CI* \ (G. Raimondi, F. Imbriaco)],
      [*Executor / TIR* \ (A. D'Amico, L. Trotta, M. Senatore)],
    ),
    [Redazione e aggiornamento `TPD`], [A], [R], [C], [C], [I],
    [Derivazione _Category-Partition_ e stesura `TCS`], [A], [R], [C], [I], [C],
    [Setup stack Docker/Supabase e pipeline CI], [I], [I], [C], [R / A], [C],
    [Implementazione suite automatizzate (5 livelli)], [I], [C], [R], [C], [I],
    [Peer review PR (`RC1`–`RC17`) e merge su `dev`], [A], [C], [R], [C], [I],
    [Esecuzione campagna di sistema e accettazione], [I], [C], [C], [C], [R],
    [Apertura e tracciamento `TIR` / bug ticket], [C], [I], [C], [I], [R],
    [Triage severità `S1`/`S2` e autorizzazione sospensione], [A], [C], [C], [C], [R],
    [Bug fixing e _Confirmation / Regression Testing_], [I], [I], [R], [C], [R],
    [Compilazione e approvazione finale `TSR`], [A], [C], [I], [I], [R],
  )
]

== Fabbisogno di competenze e formazione

Per operare in modo uniforme sull'ecosistema MVP, tutti i `TM` coinvolti nelle attività di V&V devono padroneggiare:
- la toolchain containerizzata di progetto (`Docker`, `Supabase CLI`, `Node.js 22`, `Deno`, `Typst` e `prek`, installabili tramite lo script di bootstrap `scripts/setup.sh`);
- i principi di sicurezza non negoziabili dell'`ADR-002` (cifratura E2EE con Web Crypto API, policy RLS _default-deny_, trigger di sola lettura e _hash-chaining_ dell'Audit Log) necessari per progettare oracoli negativi efficaci;
- le tecniche di specifica _Category-Partition_ (costruzione di Test Frame completi senza omissioni) e i criteri WCAG 2.1 livello AA per le verifiche manuali di accessibilità.
