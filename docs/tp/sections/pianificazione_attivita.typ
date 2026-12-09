#import "../../templates/common.typ": table-style, palette-primary

= Attività e Pianificazione Temporale <pianificazione_attivita>

La pianificazione delle attività di Verifica e Convalida (V&V) segue un approccio incrementale sincronizzato con lo sviluppo dell'MVP di Pharos. Le verifiche di unità e integrazione accompagnano continuamente le Pull Request su `dev`, mentre la campagna formale di sistema, la gestione dei `TIR`, la regressione integrale e la chiusura del `TSR` si concentrano nella finestra di consolidamento pre-consegna.

== Piano delle attività di V&V e milestone

La tabella seguente elenca le attività pianificate (`T1`–`T9`), le dipendenze logiche, i responsabili nominativi (cfr. @ruoli_responsabilita), le finestre temporali e i deliverable prodotti in coerenza con le consegne di progetto (novembre–dicembre 2026):

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.1pt)
  #set table.cell(breakable: false)
  #table(
    columns: (6%, 22%, 12%, 14%, 22%, 24%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*ID*],
      [*Attività di Testing*],
      [*Dipendenze*],
      [*Finestra / Milestone*],
      [*Responsabili*],
      [*Output / Criterio di completamento*],
    ),
    [*`T1`*],
    [Stesura, revisione e allineamento del *Test Plan Document* (`TP_Pharos`)],
    [`RAD`, `SDD`, `DPD`, `ADR-002`],
    [30/11 – 09/12/2026 \ _(M1: Piano approvato)_],
    [*R:* G. Raimondi, A. D'Amico, C. Saggese \ *A:* G. Di Stefano, R. Galluzzo],
    [`TP_Pharos` completo e approvato, allineato a `RAD` v1.3, `SDD` v1.5, `DPD` v1.0 e `ADR-004`.],
    [*`T2`*],
    [Setup ambiente containerizzato (`Docker` / `Supabase CLI`), seed sintetici e pipeline CI],
    [`ADR-002`, `ADR-004`],
    [01/12 – 08/12/2026 \ _(M2: CI operativa)_],
    [*R:* G. Raimondi, F. Imbriaco \ *C:* M. Senatore],
    [Stack locale riproducibile (`supabase start` / `db reset`), seed GDPR-compliant e workflow `GitHub Actions` verdi.],
    [*`T3`*],
    [Derivazione _Category-Partition_ (48 Test Frame completi) e stesura *TCS* con *Output specifications*],
    [`T1`, `RAD` v1.3, `SDD` v1.5],
    [30/11 – 09/12/2026 \ _(M3: TCS congelato)_],
    [*R:* G. Raimondi, A. D'Amico \ *A:* G. Di Stefano, R. Galluzzo],
    [`TCS_Pharos` con 48 schede `TC-SYS-101`–`409` complete di input concreti, output attesi e criteri `PASS`/`FAIL`.],
    [*`T4`*],
    [Implementazione ed esecuzione suite di Unità (`Vitest`, `@vue/test-utils`, `fake-indexeddb`)],
    [`T2`, codice moduli MVP],
    [02/12 – 09/12/2026 \ _(continuo su PR)_],
    [*R:* C. Saggese, L. Trotta \ *C:* G. Raimondi],
    [100% `PASS`, ≥ 90% _line coverage_ su sicurezza, ≥ 80% su logica client, test di vista sui componenti Vue.],
    [*`T5`*],
    [Implementazione ed esecuzione suite di Integrazione DB (`pgTAP`) e API (`Deno Test`)],
    [`T2`, migrazioni SQL ed Edge Functions],
    [04/12 – 09/12/2026 \ _(continuo su PR)_],
    [*R:* F. Imbriaco, M. Senatore \ *C:* G. Raimondi],
    [100% `PASS` su policy RLS _default-deny_, trigger immutabilità/audit e ≥ 80% _line coverage_ Edge Functions.],
    [*`T6`*],
    [Implementazione e allineamento suite di Sistema (`Playwright`) e Accessibilità (`@axe-core/playwright`)],
    [`T3`, `T4`, `T5`],
    [09/12 – 11/12/2026 \ _(M4: Suite E2E pronte)_],
    [*R:* C. Saggese, L. Trotta \ *C:* A. D'Amico],
    [Spec E2E tassativamente allineate ai 48 `TC-SYS` del `TCS`, test offline/Panic Button e audit WCAG 2.1 AA.],
    [*`T7`*],
    [Esecuzione campagna di sistema, Acceptance Testing, registrazione `TIR` e apertura bug ticket],
    [`T6`, _code freeze_ MVP],
    [11/12 – 12/12/2026 \ _(M5: Campagna eseguita)_],
    [*R:* A. D'Amico, M. Senatore, L. Trotta \ *C:* R. Galluzzo],
    [100% dei `TC-SYS` eseguiti (0 `BLOCKED` residui), tutti i `FAIL` documentati in `TIR` con severità `S1`–`S4` e Issue GitHub.],
    [*`T8`*],
    [Correzione difetti `S1`/`S2`, *Confirmation Testing* e regressione integrale delle 5 suite],
    [`T7`],
    [12/12 – 13/12/2026 \ _(M6: Regressione verde)_],
    [*R:* F. Imbriaco, C. Saggese, M. Senatore \ *A:* R. Galluzzo, G. Di Stefano],
    [0 `TIR` `S1`/`S2` aperti, build candidata verde al 100% su tutte e 5 le suite in CI.],
    [*`T9`*],
    [Redazione, verifica e approvazione finale del *Test Summary Report* (`TSR`)],
    [`T8`],
    [13/12 – 14/12/2026 \ _(M7: Rilascio MVP)_],
    [*R:* A. D'Amico, L. Trotta, M. Senatore \ *A:* G. Di Stefano, R. Galluzzo],
    [`TSR_Pharos` compilato con metriche finali, copertura, stato `TIR` e giudizio formale `Global PASS`.],
  )
]

== Regole di sincronizzazione e gestione degli scostamenti

- *Sovrapposizione controllata:* le attività `T4` e `T5` procedono in parallelo allo sviluppo incrementale delle singole feature su branch dedicati, così da individuare precocemente difetti di sicurezza o di contratto prima del _code freeze_.
- *Gate tra fasi:* il passaggio alla campagna formale `T7` è subordinato al soddisfacimento di `RR_02` (analisi statica e suite `T4`/`T5` verdi al 100% entro le soglie di copertura) e al congelamento del `TCS` (`M3`).
- *Impatto delle sospensioni sulla pianificazione:* l'attivazione di una condizione di sospensione (`CS_01`–`CS_04`, cfr. @criteri_sospensione_ripresa) sospende temporaneamente la milestone attiva e attiva le azioni di contingenza definite in @rischi_contingenze; i `PM` (Gabriele Di Stefano e Roberta Galluzzo) aggiornano le priorità delle Issue aperte per salvaguardare la data di rilascio `M7`.
