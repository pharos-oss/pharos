#import "../../templates/common.typ": table-style, palette-primary

= Rischi e Piani di Contingenza <rischi_contingenze>

Questa sezione identifica i rischi tecnici, organizzativi e ambientali specifici dell'attività di Verifica e Convalida (V&V) della piattaforma Pharos, definendo per ciascuno la valutazione di probabilità e impatto, le misure preventive di mitigazione e il piano di contingenza da attivare al verificarsi dell'evento.

== Matrice dei rischi di testing e piani di mitigazione

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.2pt)
  #set table.cell(breakable: false)
  #table(
    columns: (7%, 21%, 12%, 25%, 35%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*ID*],
      [*Rischio di Testing*],
      [*Prob. / Imp.*],
      [*Impatto sulla Campagna V&V*],
      [*Mitigazione Preventiva e Piano di Contingenza*],
    ),
    [*`R_T01`*],
    [Ritardo nel congelamento del codice MVP (*code freeze*)],
    [Media / Alta],
    [Compressione della finestra di esecuzione E2E (`T7`), riduzione del tempo per bug fixing e regressione (`T8`) e rischio di slittamento di `M7`.],
    [*Mitigazione:* esecuzione continua di `Vitest`, `pgTAP` e `Deno Test` su ogni PR prima del merge. \ *Contingenza:* priorità tassativa ai flussi e ai casi `S1`/`P1` (E2EE, RBAC/RLS, Audit Log, immutabilità `CHIUSA`), ridistribuzione temporanea dei `TM` su bug fixing bloccante e gestione dei soli difetti `S3`/`S4` entro la soglia `TPD`.],
    [*`R_T02`*],
    [Instabilità o saturazione risorse dei container Docker / `Supabase CLI` / `Playwright`],
    [Media / Alta],
    [Errori di avvio stack, timeout o fallimenti intermittenti (_flaky_) > 10% con attivazione della sospensione `CS_04`.],
    [*Mitigazione:* utilizzo del profilo a basso consumo di RAM (`supabase start --exclude studio,logflare,vector`), configurazione containerizzata standardizzata (`ADR-004`) e worker limitati (`--maxWorkers=1`) su workstation con memoria ridotta. \ *Contingenza:* reset pulito (`supabase db reset`, `RR_03`), isolamento dei test affetti e validazione autorevole sui runner Linux effimeri di `GitHub Actions`.],
    [*`R_T03`*],
    [Mancato raggiungimento delle soglie di _line coverage_ (≥ 90% sicurezza, ≥ 80% logica e API)],
    [Media / Media],
    [Blocco del gate CI (`CS_03`) e impossibilità di avviare o chiudere la fase di sistema con giudizio `Global PASS`.],
    [*Mitigazione:* calcolo automatico della _line coverage_ su ogni PR (`Vitest` e `Deno Test`), escludendo i componenti `.vue` coperti dai test di sistema. \ *Contingenza:* analisi immediata del report LCOV per identificare i rami scoperti (tipicamente gestione errori/eccezioni) e aggiunta mirata di test prima del merge.],
    [*`R_T04`*],
    [Divergenza tra specifiche (`RAD`/`SDD`/`STD_01`/`TCS`) e implementazione MVP],
    [Media / Alta],
    [Esiti `FAIL` durante la campagna `T7` (es. transizioni di stato o vincoli non ancora recepiti dal backend) e ambiguità nell'oracolo.],
    [*Mitigazione:* revisione incrociata preventiva tra `TCS` e codice (endpoint, codici HTTP, messaggi UI) e applicazione della gerarchia documentale di @relazione_documenti. \ *Contingenza:* l'oracolo resta fedele alle specifiche autorevoli; ogni scostamento produce obbligatoriamente un `TIR` + bug ticket, risolto correggendo il codice o aggiornando formalmente la specifica con approvazione `PM`.],
    [*`R_T05`*],
    [Non determinismo nei test E2E asincroni (Realtime, Mailpit, Service Worker PWA)],
    [Media / Media],
    [Falsi negativi nelle suite `Playwright` su notifiche in tempo reale, modalità offline o sincronizzazione `sync_queue`.],
    [*Mitigazione:* divieto di attese temporali fisse (`sleep`), uso di asserzioni auto-attendenti di Playwright, pulizia di `IndexedDB`, cookie e inbox Mailpit prima di ogni caso. \ *Contingenza:* raccolta di trace Playwright e log container per distinguere difetti reali da race condition del test e stabilizzazione selettiva dei selettori (`data-testid`).],
    [*`R_T06`*],
    [Regressione di sicurezza o esposizione involontaria di dati in chiaro / segreti],
    [Bassa / Critica],
    [Attivazione immediata della sospensione `CS_01` (`S1` bloccante) e blocco assoluto del rilascio dell'MVP.],
    [*Mitigazione:* controlli automatici `Gitleaks` in pre-commit/CI, asserzioni E2EE su rete/DB/Storage e test negativi `pgTAP` su RLS e trigger. \ *Contingenza:* arresto immediato della campagna di sistema, correzione prioritaria con peer review rafforzata e riesecuzione integrale di tutte e cinque le suite (`RR_01`, `RR_02`).],
    [*`R_T07`*],
    [Disallineamento delle versioni della toolchain tra workstation locali e ambiente CI],
    [Bassa / Media],
    [Errori di build, falsi fallimenti locali o PDF `Typst` non riproducibili tra membri del team.],
    [*Mitigazione:* script di bootstrap con versioni fissate (`scripts/setup.sh`, `ADR-004`: Node.js 22, Deno 2.1.4, Supabase CLI 3.5.0, Typst 0.15.1, prek 0.5.11). \ *Contingenza:* riallineamento dell'ambiente locale tramite bootstrap e adozione dell'esito della pipeline `GitHub Actions` come riferimento ufficiale per il `TSR`.],
  )
]

== Monitoraggio e riesame dei rischi

I `PM` (Gabriele Di Stefano, Roberta Galluzzo) e i `Responsabili Ambiente & CI/CD` (Gianmarco Raimondi, Francesco Imbriaco) riesaminano lo stato dei rischi `R_T01`–`R_T07` a ogni milestone di @pianificazione_attivita e ogniqualvolta si attivi una condizione di sospensione (`CS_01`–`CS_04`). Eventuali rischi materializzati durante la campagna e le relative contromisure adottate vengono rendicontati nella sezione conclusiva del *Test Summary Report (`TSR`)*.
