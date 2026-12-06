# ADR-003: Struttura Standardizzata del Repository e Workflow di Sviluppo del Team

- **Stato:** Proposto
- **Autori:** Gianmarco Raimondi, Francesco Imbriaco
- **Data:** 05-12-2026
- **Riferimenti:**
  - `ADR-002` – Architettura Tecnologica, Sicurezza, Infrastruttura, UI e Strategia di Testing per l'MVP di Pharos
  - `SDD_Pharos` (v1.0)
  - `DPD_Pharos` (v1.0)
  - `TP_Pharos` (In via di definizione)

---

## 1. Contesto e Definizione del Problema

Con l'avvio dello sviluppo parallelo dell'MVP di **Pharos** da parte del team su più User Story e casi d'uso (`[F1]`–`[F4]`), emerge la necessità di definire una **struttura del repository standardizzata** e un **workflow operativo condiviso**.

Il repository integra tre contesti con runtime e toolchain distinti:
1. **Documentazione di progetto** (`Typst`, `PlantUML`, ADR in Markdown);
2. **Applicazione Frontend PWA** (`Vue 3`, `TypeScript`, `Vite`, `Vitest`);
3. **Backend e Database** (`Supabase`, `PostgreSQL`, `Edge Functions` in `Deno`, `pgTAP`), oltre ai test end-to-end (`Playwright`).

Senza una convenzione uniforme sull'organizzazione delle cartelle, sulla gestione delle migration SQL, sui file di configurazione locale e sui criteri di Pull Request, il lavoro concorrente su più branch aumenta il rischio di conflitti di merge, accoppiamento involontario tra funzionalità, errori di risoluzione tra runtime Node/Vite e Deno ed esposizione accidentale di variabili d'ambiente locali.

---

## 2. Driver Decisionali

* **Riduzione dei conflitti Git in sviluppo parallelo:** consentire a ciascun membro (o coppia) di lavorare in autonomia su una User Story o caso d'uso limitando le sovrapposizioni sui file condivisi.
* **Tracciabilità diretta con `SDD_Pharos`, `DPD_Pharos` e `TP_Pharos`:** mappare in modo trasparente i sottosistemi (`MO_GU`, `MO_GCDF`, Reportistica CUG, Diario) e le cinque batterie di test previste in `ADR-002`.
* **Isolamento netto dei runtime:** separare le configurazioni TypeScript/Vite del frontend (`Node.js`) da quelle delle Edge Functions (`Deno`) e del database (`PostgreSQL`).
* **Basso overhead di manutenzione:** evitare configurazioni complesse di monorepo multi-package non giustificate per i tempi dell'MVP, mantenendo una struttura immediatamente comprensibile a tutto il team.
* **Sicurezza operativa sul repository:** prevenire il commit di segreti/file `.env` e garantire coerenza nelle migration e nelle revisioni di codice.

---

## 3. Opzioni Considerate

Per l'organizzazione interna del frontend (`frontend/src/`), mantenendo fissa la separazione di root (`docs/`, `frontend/`, `supabase/`, `e2e/`), sono state valutate due opzioni principali:

1. **Opzione 1 — Architettura Feature-Based (Vertical Slice):** suddivisione di `frontend/src/` in `core/` (infrastruttura trasversale) e `features/<nome-feature>/` (componenti, dominio, servizi, tipi, viste e test co-locati per ciascuna area funzionale).
2. **Opzione 2 — Architettura Layer-Based (Horizontal Slice):** mantenimento delle cartelle tecniche di primo livello (`components/`, `domain/`, `services/`, `types/`, `views/`, `tests/`) con obbligo di sottocartella per dominio all'interno di ciascuno strato.

---

## 4. Esito della Decisione

Si adotta l'**Opzione 1 — Architettura Feature-Based (Vertical Slice)** per il frontend, affiancata da una struttura standardizzata per `supabase/`, `e2e/` e `.github/`, e da un insieme vincolante di regole di workflow condivise.

### 4.1 Struttura Standardizzata del Repository

```text
pharos/
├── .github/
│   ├── pull_request_template.md         # Checklist Definition of Done (test, edge case, .typ/.puml)
│   └── workflows/
│       └── ci.yml                       # Pipeline CI: vue-tsc, Vitest, Deno check/test, pgTAP
├── .vscode/
│   └── settings.json                    # Deno abilitato solo su supabase/functions
├── docs/                                # RAD, SDD, DPD, TPD, ADR, diagrammi .puml
├── e2e/                                 # Test Playwright + @axe-core/playwright (WCAG 2.1 AA)
├── supabase/
│   ├── config.jsonc                      # Configurazione Supabase CLI
│   ├── seed.sql                         # Dati iniziali di sviluppo (whitelist domini, chiavi test)
│   ├── migrations/
│   │   ├── 20260101000001_extensions_and_enums.sql
│   │   ├── ...                          # Baseline iniziale (001..008) immutabile
│   │   └── <timestamp>_<nome>.sql       # Nuove migration generate via `supabase migration new`
│   ├── functions/
│   │   ├── deno.json                    # Import map (`npm:@supabase/supabase-js@2`) e lib `deno.window`
│   │   ├── .env.example                 # Template variabili d'ambiente Edge Functions
│   │   ├── _shared/                     # Utility condivise (authGuard, cors, errors, logTecnico, notificaInviaCieca)
│   │   ├── allegati-prepara-upload/
│   │   │   └── index.ts
│   │   └── segnalazione-invia/
│   │       └── index.ts
│   └── tests/
│       ├── db/                          # Suite pgTAP (RLS, trigger immutabilità, RPC)
│       └── functions/                   # Suite Deno Test
└── frontend/
    ├── .env.example                     # Template variabili Vite
    ├── package.json
    ├── tsconfig.json                    # Esclude `../supabase`
    ├── vitest.config.ts
    └── src/
        ├── main.ts
        ├── App.vue
        ├── core/                        # Infrastruttura trasversale condivisa da tutte le feature
        │   ├── components/              # Componenti UI riusabili (AppShell, AlertBanner, BaseModal)
        │   ├── crypto/
        │   │   └── GestoreCifraturaClient.ts
        │   ├── storage/
        │   │   └── ArchivioOfflineLocale.ts
        │   ├── supabase/
        │   │   └── client.ts
        │   ├── router/
        │   │   └── index.ts             # Route applicative + guardie RBAC (UTENTE / CDF)
        │   └── stores/
        │       └── sessione.ts
        └── features/                    # 1 sottocartella = 1 area funzionale / User Story
            ├── segnalazione/            # RF_GU_05 / UC_03
            │   ├── components/          # ModuloSegnalazioneForm.vue, DialogRiepilogoSegnalazione.vue
            │   ├── domain/              # GestoreStatoSegnalazione.ts, ValidatoreSegnalazione.ts
            │   ├── services/            # GestoreSegnalazione.ts
            │   ├── types/               # segnalazione.ts
            │   ├── views/               # InvioSegnalazioneView.vue
            │   └── tests/           # Unit e system test della feature (*.spec.ts)
            |       ├── unit/         
            │       └── system/ 
            ├── diario/                  # Flusso [F2]
            ├── pratiche-cdf/            # Flusso [F3] lato CDF
            └── report-cug/              # Flusso [F4]
```

### 4.2 Regole di Isolamento e Dipendenze nel Frontend

1. **Confini tra feature:** una cartella in `features/<A>/` **non può importare** file interni di `features/<B>/`. Le dipendenze sono consentite solo nella direzione `features/*` -> `core/*`.
2. **Promozione in `core/`:** quando un componente UI, un tipo o una utility diventa necessario a due o più feature, viene promosso in `frontend/src/core/` tramite una modifica dedicata e revisionata.
3. **Coerenza dei nomi:**
   * Le classi di dominio e i servizi mantengono il nome esatto definito in `SDD_Pharos` (es. `GestoreSegnalazione.ts`, `GestoreCifraturaClient.ts`, `ArchivioOfflineLocale.ts`).
   * Il suffisso `*View.vue` è riservato esclusivamente ai componenti pagina collocati in `views/`; i componenti di supporto collocati in `components/` utilizzano nomi descrittivi del ruolo UI (es. `ConfermaInvioCard.vue`, `DialogRiepilogoSegnalazione.vue`).
   * I file di test seguono la convenzione `*.spec.ts` per Vitest, `*.test.ts` per Deno Test e `*.test.sql` per pgTAP.

### 4.3 Regole di Workflow del Team

1. **Branching e Pull Request:**
   * Ogni PR deve essere focalizzata su una singola User Story o correzione, superare i controlli automatici (`vue-tsc`, `vitest run`, `deno check`, `deno test`, `supabase test db`) e ricevere almeno due approvazioni da parte di altri membri del team prima del merge.
   * I team member sono responsabili delle revisioni sulle Pull Request di implementazione.
2. **Gestione delle Migration SQL:**
   * Le migration iniziali (`001`–`008`) costituiscono la *baseline* condivisa e non vengono rinumerate.
   * Ogni nuova RPC o modifica allo schema viene creata esclusivamente tramite `supabase migration new <nome_descrittivo>` per garantire timestamp univoci e prevenire collisioni tra branch paralleli.
3. **Gestione Segreti e Variabili Locali:**
   * I file `.env` (sia in `frontend/` sia in `supabase/functions/`) sono esclusi tramite `.gitignore` e non vengono mai committati.
   * Ogni nuova variabile d'ambiente introdotta deve essere documentata nel corrispondente `.env.example`.

---

## 5. Analisi Comparativa delle Opzioni (Pro e Contro)

| Criterio | **Opzione 1: Feature-Based (Scelta)** | Opzione 2: Layer-Based potenziata |
| :--- | :--- | :--- |
| **Conflitti Git in parallelo** | **Molto bassi:** ogni sviluppatore lavora confinato nella propria `features/<nome>/`; l'unico punto di contatto frequente è `core/router/index.ts`. | **Medio-bassi:** nonostante le sottocartelle, file trasversali (`types/`, barrel `index.ts`) restano più esposti a conflitti. |
| **Navigazione e produttività** | **Elevata per User Story:** UI, statechart, servizi, tipi e test di una funzionalità risiedono in un unico albero. | **Frammentata:** una modifica end-to-end richiede di aprire 5–6 cartelle diverse contemporaneamente. |
| **Code Review e Ownership** | **Immediata:** ogni PR ha un perimetro verticale chiaro, allineato a `MO_GU` / `MO_GCDF` e mappabile su `CODEOWNERS`. | Più vantaggiosa solo in team organizzati rigidamente per ruolo tecnico (solo UI vs solo logica). |
| **Rischio di disordine** | Richiede disciplina sul confine `core/` vs `features/` per evitare import incrociati o duplicazioni di componenti UI. | Posizionamento intuitivo per ogni nuovo file in base al solo ruolo tecnico. |
| **Sforzo di adozione** | Nullo | Nullo |

---

## 6. Conseguenze

### Positive
* **Allineamento naturale con la suddivisione del lavoro:** ogni User Story corrisponde a una fetta verticale chiara (cartella feature + eventuale Edge Function + migration dedicata + test co-locati).
* **Riduzione del carico cognitivo in review e debugging:** chi revisiona una PR o indaga un difetto trova nello stesso contesto tutti gli artefatti legati a quel requisito.
* **Isolamento affidabile degli ambienti:** la separazione di `tsconfig.json` e `supabase/functions/deno.json` elimina gli errori di compilazione incrociati tra Vite/Node e Deno.

### Negative e Trade-off
* **Disciplina sui confini architetturali:** il team deve verificare in fase di Code Review che non vengano introdotti import diretti tra feature diverse e che i componenti comuni siano promossi in `core/components/`.

---

## 7. Ulteriori Informazioni

* **Prossimi passi operativi:**
  1. Approvazione del presente ADR da parte del team.
  2. Verifica di `supabase/config.jsonc` (o allineamento della configurazione Supabase CLI) e creazione di `supabase/functions/.env.example`.