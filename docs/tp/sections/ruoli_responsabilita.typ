#import "../../templates/common.typ": table-style, palette-primary

= Ruoli e Responsabilità <ruoli_responsabilita>

Per assicurare una chiara separazione tra chi progetta, chi sviluppa, chi esegue le verifiche e chi approva il rilascio, questa sezione definisce i ruoli organizzativi del team impegnato nella campagna di Verifica e Convalida (V&V). Tali ruoli sono distinti dai *ruoli applicativi* del System Under Test (`UTENTE`, `CDF`, `AUDIT_AUTORIZZATO`), descritti in @panoramica_sistema e simulati mediante utenze sintetiche durante i test.

== Organizzazione del team di testing

In coerenza con la governance del repository (`CONTRIBUTING.md` e `ADR-003`), il progetto Pharos si articola in due livelli di responsabilità — *Project Manager (PM)* e *Team Member (TM)* — declinati nei seguenti ruoli operativi per la fase di V&V:

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.6pt)
  #set table.cell(breakable: false)
  #table(
    columns: (22%, 14%, 64%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: horizon,
    table.header(
      [*Ruolo di Testing*],
      [*Profilo*],
      [*Responsabilità Principali*],
    ),
    [*Responsabile Qualità e Approvazione*],
    [Project Manager (`PM`)],
    [Approva il `TPD`, il `TCS` e i criteri di accettazione (`Global PASS` / `Global FAIL`); governa il triage dei difetti `S1`–`S2`, valida le eventuali sospensioni (`CS_01`–`CS_04`) e rilascia l'approvazione finale su `TSR` e Pull Request verso `dev`/`main`.],
    [*Test Designer / Analista V&V*],
    [Team Member (`TM`)],
    [Progetta la strategia di copertura, deriva i 48 *Test Frame* completi con metodologia _Category-Partition_, redige e mantiene aggiornati `TPD` e `TCS` garantendo la tracciabilità bidirezionale verso `RAD_Pharos`, `SDD_Pharos`, `DPD_Pharos` e `ADR-002`.],
    [*Sviluppatore / Test Engineer*],
    [Team Member (`TM`)],
    [Implementa e mantiene le cinque suite automatizzate (`Vitest`, `pgTAP`, `Deno Test`, `Playwright`, `@axe-core/playwright`), garantisce il rispetto delle soglie di _line coverage_ (≥ 90% sicurezza, ≥ 80% logica client ed Edge Functions), corregge i difetti aperti nei `TIR` e aggiunge i relativi test di regressione.],
    [*Responsabile Ambiente & CI/CD*],
    [Team Member (`TM`)],
    [Mantiene l'ambiente containerizzato (`Docker`, `Supabase CLI`, script di seed e configurazione `ADR-004`) e i workflow `GitHub Actions`; monitora la stabilità dei runner, verifica il gate di copertura e gestisce il ripristino deterministico (`RR_03`).],
    [*Test Executor & Incident Manager*],
    [Team Member (`TM`)],
    [Esegue la batteria finale di sistema allineata ai 48 casi del `TCS` e i controlli manuali di accettazione e accessibilità WCAG 2.1 AA; registra ogni esito `FAIL` o `BLOCKED` nei *Test Incident Report (`TIR`)* aprendo i relativi bug ticket su GitHub; redige il *Test Summary Report (`TSR`)* dopo la regressione finale.],
  )
]

== Matrice di responsabilità (RACI)

La matrice seguente assegna a ciascuna macro-attività di V&V i ruoli *R* (_Responsible_, esecutore), *A* (_Accountable_, approvatore finale), *C* (_Consulted_) e *I* (_Informed_). In conformità alle regole di revisione del repository, ogni Pull Request di codice o documentazione di test richiede la revisione di almeno un `TM` indipendente dall'autore e l'approvazione esplicita di un `PM`.

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #set table.cell(breakable: false)
  #table(
    columns: (36%, 12%, 13%, 13%, 13%, 13%),
    ..table-style(palette-primary),
    inset: 6.5pt,
    align: (left + horizon, center + horizon, center + horizon, center + horizon, center + horizon, center + horizon),
    table.header(
      [*Attività di Verifica e Convalida*],
      [*PM*],
      [*Test Designer*],
      [*Test Engineer*],
      [*Ambiente / CI*],
      [*Executor / TIR*],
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
