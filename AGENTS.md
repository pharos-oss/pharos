# AGENTS.md

Instructions for coding agents working in the Pharos repository. Read this file before changing code, tests, documentation, or workflows.

## 1. The specifications are the source of truth

Pharos is a specification-driven project. The files under `docs/` are not background reading: they define the required behavior, architecture, security invariants, test cases, and UI constraints. Before implementing or reviewing a change:

1. Locate the requirement IDs involved (`RF_GU_*`, `RF_GCDF_*`, `RNF_*`) in `docs/rad/`.
2. Read the relevant architecture and subsystem sections in `docs/sdd/`.
3. Read the applicable design patterns in `docs/dpd/`.
4. Read the relevant test cases in `docs/tcs/` and the strategy in `docs/tp/`.
5. Check `docs/adr/` for decisions that constrain the implementation, especially `ADR-002`.
6. Inspect `docs/models/` when the change touches a flow, class, state, deployment, or navigation.

| Path | Document | Use it for |
| :--- | :--- | :--- |
| `docs/rad/` | Requirements Analysis Document (`RAD_Pharos`) | Functional/non-functional requirements, use cases, object model, state diagrams, glossary. This is the primary source for *what* the system must do. |
| `docs/sdd/` | System Design Document (`SDD_Pharos`) | Architecture, subsystem decomposition, hardware/software mapping, design goals and trade-offs. This is the primary source for *how* the system is structured. |
| `docs/dpd/` | Design Pattern Document (`DPD_Pharos`) | Adopted GoF patterns (Adapter, State, Observer), their responsibilities, and the requirements/subsystems they map to. |
| `docs/tcs/` | Test Cases Specification (`TCS_Pharos`) | Test case format, conventions, preconditions, steps, oracles, and traceability to `RAD`/`ADR`. Follow these conventions when adding tests. |
| `docs/tp/` | Test Plan Document (`TP_Pharos`) | Test strategy, scope, levels, environments, pass/fail criteria, deliverables, and suspension criteria. |
| `docs/adr/` | Architecture Decision Records | Accepted technical decisions. `ADR-001` covers commit/CI automation for Typst; `ADR-002` covers the stack, security model, testing strategy, and MVP deviations. |
| `docs/models/` | PlantUML and Mermaid sources | Use-case, class, sequence, activity, statechart, deployment, navigational, and architectural diagrams. Keep them consistent with the prose specifications. |
| `docs/templates/` | Shared Typst templates (Git submodule) | Read-only reference for document layout. Do not edit this directory here; changes belong in `pharos-oss/docs-templates`. |
| `docs/out/` | Generated PDFs | Build output only. It is git-ignored; never commit generated PDFs. |

### Spec discipline

- Read the relevant sections in full, not only the line that matched your search. The surrounding text defines constraints, exceptions, and acceptance criteria.
- Do not implement behavior that contradicts the RAD, SDD, DPD, TCS, TP, or an accepted ADR.
- Do not silently deviate from a specification. If code and specification disagree, stop and report the conflict. If the user approves a decision change, record it in the appropriate spec or a new ADR before or alongside the implementation.
- Keep changes traceable: reference the relevant `RF_*`, `RNF_*`, or test-case IDs in tests, code comments where useful, and the PR description.
- When behavior, architecture, schema, security controls, or test coverage changes, update the corresponding documentation and diagrams in the same change. Do not let the specifications drift.
- Documentation is written in Italian. Keep terminology consistent with the glossaries in `docs/rad/`, `docs/sdd/`, and `docs/tcs/`.
- Stay inside the MVP scope defined by `ADR-002`. The AI triage module, SAML SSO, hardware HSM/KMS, external WORM storage, and production VPS/SMTP setup are explicitly deferred unless the user asks for them.

## 2. Repository map

| Path | Contents |
| :--- | :--- |
| `frontend/` | Vue 3 + TypeScript PWA (Vite, PrimeVue). The MVP adds Tailwind CSS, Dexie/IndexedDB, and Web Crypto per `ADR-002`. Contains Vitest tests and Playwright E2E/accessibility tests. |
| `supabase/functions/` | Supabase Edge Functions (TypeScript/Deno), including `hello` and their Deno tests. |
| `supabase/tests/` | pgTAP database tests. Database/RLS/trigger behavior belongs here. |
| `supabase/config.jsonc` | Local Supabase configuration. Do not commit secrets or local-only port changes. |
| `docs/` | Project specifications, ADRs, diagrams, and Typst sources. |
| `scripts/` | Cross-platform bootstrap scripts (`setup.sh`, `setup.ps1`). |
| `.github/workflows/` | GitHub Actions: documentation build, PR automation, Discord notification, project board sync, and OpenCode PR review. |
| `.github/opencode/` | Isolated read-only OpenCode configuration used by the PR review workflow. |
| `.github/scripts/opencode-review/` | Node.js helpers for the OpenCode PR review workflow. |
| `justfile` | Canonical local task runner for documentation build/lint. |
| `.pre-commit-config.yaml` | `prek` hooks: commitizen, CSpell, file size, case conflicts, illegal Windows names. |
| `.cz.yaml` | Commitizen/Conventional Commits configuration. |
| `.cspell.json` | Spelling dictionary and ignored paths. |

## 3. Setup

Run the bootstrap script once from the repository root:

```bash
./scripts/setup.sh        # Linux, macOS, WSL2
```

```powershell
.\scripts\setup.ps1       # Windows (PowerShell), bootstraps WSL2 when needed
```

The script installs the pinned toolchain (Typst 0.15.1, Just 1.59.0, prek 0.5.11, Supabase CLI 3.5.0, Deno 2.1.4, Node.js 22), Git LFS, Docker Engine, Liberation Sans, frontend npm dependencies, and Playwright browsers. Open a new terminal afterwards so `PATH`, `nvm`, and Docker permissions take effect.

If the repository was cloned without submodules or LFS objects:

```bash
git submodule update --init --recursive
git lfs pull
```

Verify the environment:

```bash
git --version && git lfs version && docker --version && docker compose version && docker ps
node -v && deno --version && supabase --version && just --version && prek --version && typst --version
typst fonts | grep -i "Liberation Sans"
```

See `SETUP.md` for OS-specific notes and troubleshooting. On Windows, use WSL2/Ubuntu and keep the repository on the Linux filesystem, not under `/mnt/c/`.

## 4. Commands

Use the `just` recipes instead of invoking tools directly when a recipe exists. Commands are listed with their working directory.

### Documentation (Typst)

```bash
just build rad        # compile docs/rad/main.typ to docs/out/rad.pdf
just build sdd        # any directory with docs/<name>/main.typ
just build-all        # compile every docs/*/main.typ
just watch sdd        # live rebuild while editing
just clean            # remove docs/out/*.pdf
```

Valid document names are the folders containing `main.typ`: `dpd`, `rad`, `sdd`, `tcs`, `tp`. `docs/adr/` and `docs/models/` are not compiled as Typst documents.

### Quality checks, spelling, and commits

```bash
just lint             # prek run --all-files: CSpell, file size, case conflicts, Windows names
prek run --all-files  # same checks when `just` is not available
prek install          # install the Git hooks (setup.sh already does this)
```

Commit messages are validated separately because Commitizen runs in the `commit-msg` stage:

```bash
pipx run --spec commitizen==4.19.3 cz check --rev-range origin/dev..HEAD
# or, if Commitizen is already installed locally:
cz check --rev-range origin/dev..HEAD
```

- Maximum file size is 1 MB (`check-added-large-files`).
- File names must not collide case-insensitively and must be valid on Windows.
- If CSpell flags a legitimate term, add it to the `"words"` array in `.cspell.json`. Use `ignorePaths` only for generated or vendored files.

### Frontend (Vue 3 + TypeScript)

Run from `frontend/`:

```bash
npm ci                # reproducible install from package-lock.json
npm run dev           # Vite dev server on http://localhost:5173
npm run test          # Vitest unit tests
npm run build         # vue-tsc type-check + Vite production build (PWA)
npx playwright test   # E2E + @axe-core/playwright; needs the local Supabase stack, a Playwright config, and specs
```

`npm run build` is also the frontend type-check. There is no standalone ESLint/Prettier script; match the existing style and keep TypeScript strictness in mind (`noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`). Playwright is installed, but the repository does not yet contain a Playwright configuration or E2E specs; add them when the task introduces E2E coverage.

### Supabase and Edge Functions

```bash
supabase start                                  # local stack (Docker must be running)
supabase start --exclude studio,logflare,vector # low-RAM alternative
supabase status                                 # local URLs and keys
supabase test db                                # pgTAP tests in supabase/tests/*_test.sql
deno test supabase/functions/                   # Deno tests for Edge Functions
supabase stop                                   # stop containers and free RAM
```

Use the local keys printed by `supabase status`; never commit them. `supabase/config.jsonc` is the local configuration, not a place for secrets.

### Workflows and review automation

If you change `.github/workflows/` or `.github/scripts/opencode-review/`:

```bash
actionlint .github/workflows/*.yml
zizmor --pedantic .github/workflows
for f in .github/scripts/opencode-review/*.mjs; do node --check "$f"; done
```

The documentation workflow runs on PRs to `dev`. The OpenCode review workflow runs automatically for trusted same-repository, non-draft PRs and on `/opencode` or `/oc` comments. Keep workflow permissions minimal and never execute pull-request code with the trusted token.

## 5. Architecture and non-negotiable security invariants

These come from `ADR-002`, the RAD, and the SDD. Never weaken them to make a feature or test pass.

### Client (PWA)

- Vue 3 + TypeScript, PrimeVue, Tailwind CSS, `vite-plugin-pwa`/Workbox.
- Sensitive content is encrypted in the browser with the Web Crypto API. Use `AES-256-GCM` for payloads and `RSA-OAEP` (SHA-256) for wrapping data-encryption keys.
- Decrypted `CryptoKey` objects live only in RAM (`extractable: false`) and must not be persisted in `localStorage`, `sessionStorage`, IndexedDB, or cookies.
- Offline storage uses Dexie/IndexedDB and may contain only already-encrypted records plus the sync queue. Sensitive API and Storage requests must use `NetworkOnly`; do not cache them.
- The Panic Button must clear in-memory keys and decrypted text, remove Supabase Auth tokens from browser storage, close Realtime channels, and navigate away with `window.location.replace(...)`.
- Accessibility is a requirement, not a polish item: target WCAG 2.1 level AA, keyboard navigation, focus management, accessible dialogs/tables, and sufficient contrast.

### Backend and database

- Supabase (PostgreSQL) with Row-Level Security enabled and default-deny on every table.
- Sensitive payloads are opaque ciphertext to the backend and database. Never add plaintext sensitive columns, searchable plaintext, original file names in indexed metadata, or sensitive data in logs.
- Client-side direct CRUD is limited to a user's own diary and private drafts. Protected workflow, audit, metadata, notification, and keystore tables are written only through Edge Functions and `SECURITY DEFINER` RPCs.
- `SECURITY DEFINER` functions must set `search_path` explicitly (for example `SET search_path = pg_catalog, public`), qualify objects, and revoke `EXECUTE` from `PUBLIC`, `anon`, and `authenticated`.
- Closed/archived practices are read-only at the engine level. Audit entries and transition history are append-only.
- The audit log uses hash chaining and is written synchronously in the same transaction as the audited operation. If the audit write fails, the operation must roll back.
- Roles (`UTENTE`, `CDF`, `AUDIT_AUTORIZZATO`) are provisioned server-side. Never trust client-supplied roles or `user_metadata` for authorization. Privileged roles require MFA/TOTP.
- Notifications must not leak sensitive details. E-mail notifications are opt-in, use a neutral sender/subject/body, and default to in-app Realtime.
- Use `UUIDv4` public identifiers, `TIMESTAMPTZ` in UTC, PostgreSQL `ENUM`s for states/roles, and the standard encrypted-column layout (`payload_cifrato`, `iv`, `versione_algoritmo`, key-wrapping columns, `key_version_id`).
- Statistical metadata must not contain foreign keys to users, reports, or practices. Apply the k-anonymity/suppression thresholds from the specs.

## 6. Spec-driven workflow

For every non-trivial task:

1. **Identify the requirement.** Search `docs/rad/` for the requirement ID or the behavior you are changing. If no requirement covers it, say so before implementing.
2. **Check the design.** Read the relevant `docs/sdd/` subsystem/architecture section and the `docs/dpd/` patterns. Follow the documented boundaries; do not move responsibilities across subsystems without an ADR.
3. **Check the tests.** Read the `docs/tp/` strategy and the `docs/tcs/` conventions/cases. Add or update tests at the level the spec requires.
4. **Inspect the diagrams.** If the change affects flows, classes, states, deployment, or navigation, update the PlantUML/Mermaid sources in `docs/models/` (and regenerate any derived assets under `docs/sdd/assets/` when applicable).
5. **Implement narrowly.** Keep the diff scoped to the task. Do not refactor unrelated code or rename things for taste.
6. **Validate.** Run the checks from the next section that apply to the files you changed.
7. **Update the specs.** If behavior or a decision changed, update the RAD/SDD/DPD/TCS/TP or add an ADR. Mention the update in your final report.

Never use code as the only source of truth for a decision that the specs already define. Never use the specs as a reason to ignore a real bug: report the conflict and propose the smallest correct fix.

## 7. Testing

Use the test level that matches the change:

| Area | Location | Command |
| :--- | :--- | :--- |
| Frontend units, composables, crypto, offline queue | `frontend/src/**/*.test.ts` | `cd frontend && npm run test` |
| Edge Functions | `supabase/functions/**/*_test.ts` | `deno test supabase/functions/` |
| Database, RLS, triggers, RPCs, audit chain | `supabase/tests/*_test.sql` | `supabase test db` (stack must be running) |
| E2E, offline/PWA flows, accessibility | `frontend/` Playwright tests | `cd frontend && npx playwright test` |

Guidelines:

- Add tests for new behavior and for bug fixes. A bug fix without a regression test is incomplete.
- Do not delete, skip, or weaken tests to make a change pass. If a test is wrong, explain why and update it with the spec reference.
- Map tests to the relevant requirement or test-case ID where the existing style does so.
- Keep unit tests isolated. For IndexedDB-dependent code, use `fake-indexeddb`; for browser behavior, use Playwright rather than mocking the browser.
- Playwright E2E tests require `supabase start` and the local stack. If you add E2E tests, add the Playwright configuration and the npm script or document the exact command.
- Do not claim a test passed unless you actually ran it. If a tool is missing, report the exact command that could not run.

## 8. Coding conventions

- Match the surrounding file: indentation, quotes, semicolons, naming, and component structure.
- Frontend components use Vue 3 Single-File Components with `<script setup lang="ts">`.
- Prefer the existing stack. Adding a dependency requires a concrete justification and should be consistent with `ADR-002`; ask before introducing a new framework, state manager, crypto library, or UI kit.
- Keep TypeScript types explicit at module boundaries. Avoid `any`; if unavoidable, isolate it and explain why.
- Never log secrets, tokens, personal data, plaintext payloads, file names, or key material.
- Do not add `TODO` comments without a tracked issue or a clear reason in the PR description.
- Keep generated and vendored files out of commits: `docs/out/`, `frontend/dist/`, `frontend/node_modules/`, `.texpile/`, and PDFs (all are git-ignored).
- Do not edit `docs/templates/` (submodule) or `docs/templates/.git`. Changes to shared templates belong in the templates repository.
- Typst documents import the shared template from `../templates/`; keep relative paths correct when adding a section. Compile with `just build <name>` or `just build-all`.
- When adding a section file, include it from the document's `main.typ` and keep the existing page-break style.
- For spelling, add legitimate domain terms to `.cspell.json`; do not add broad ignore patterns for source files.

## 9. Commit, branch, and pull-request conventions

- Branch from `dev`, never from `main`. Use Conventional Branch names: `feat/<issue-name>`, `fix/<issue-name>`, `docs/<issue-name>`, `refactor/<issue-name>`, `ci/<issue-name>`.
- Do not push directly to `main` or `dev`. Open a pull request.
- Commits follow Conventional Commits v1.0.0 with the types allowed by `.cz.yaml`:
  `feat`, `fix`, `docs`, `chore`, `refactor`, `ci`.
- Format: `<type>(<scope>): <description>`, with an optional lowercase scope. Descriptions and commit prose are in Italian, for example `docs(rad): aggiunta sezione requisiti` or `fix(sdd): corretto diagramma`.
- A PR needs two reviewers (one TM and one PM) and explicit PM approval before merge. Merge with a classic merge commit, never squash/rebase unless the team explicitly asks.
- Keep PRs atomic and scoped to one issue. Fill in the PR template and check the review checklist (`RC1`–`RC17`) where applicable.
- Do not commit unless the user asks. When asked, stage only the files relevant to the task and leave unrelated user changes untouched.

### PR review checklist (RC1–RC17)

`CONTRIBUTING.md` §7 requires every pull request to be checked against the team review checklist. Before requesting review, self-check each item and mark it verified or N/A with a justification in the PR checklist. The reviewer tags findings with the matching `RC` ID.

- **RC1** Pipeline CI/CD: all automated checks (linter, formatter, tests, build) are green.
- **RC2** Compilation and rendering: the application, `.typ` documents, and PlantUML sources compile and generate their output without errors or blocking warnings.
- **RC3** Branch state: the branch is up to date with its target (`main`/`dev`) and has no merge conflicts.
- **RC4** Scope and atomicity: the pull request resolves one well-defined task/issue, has an explanatory title, and contains no out-of-scope changes.
- **RC5** Requirements coverage: acceptance criteria are met and edge cases are handled in code or covered in the expected document sections.
- **RC6** Alignment with existing content: new parts do not contradict existing documents or code and keep the same aliases, entity names, actors, and definitions.
- **RC7** Text/diagram alignment: flows, states, and components described in the RAD/SDD/design documents match the PlantUML diagrams.
- **RC8** Design/implementation alignment: architecture, entities, method signatures, and state transitions in the code match the design specifications, or the documentation is updated in the same change.
- **RC9** No dead code or orphan content: all new code is invoked and wired into the application flow; every new `.typ` file, section, or diagram is included (`#include`) and referenced.
- **RC10** Structural quality and readability: modular code without logic bugs, clear prose without ambiguity, legible diagrams without overlapping labels and lines.
- **RC11** Formal correctness: architectural principles, dynamic Typst references (`@label`), and PlantUML conventions (arrows, guards, interfaces, stereotypes).
- **RC12** Tests and traceability: new features and bug fixes have meaningful automated tests (all passing); new requirements or use cases are traced and covered in the Test Plan.
- **RC13** Final output verification: practical check of the result (real execution or visual inspection of the compiled PDF for margins, tables, page breaks, and refreshed exported diagrams).
- **RC14** Style and template uniformity: consistent language register, document structure, diagram style, and implementation patterns; respects the Typst templates and style guide.
- **RC15** Naming and glossary: file names, code identifiers, and domain terms are consistent with the project glossary.
- **RC16** Metadata and history: revision table, changelog, or release notes updated when applicable.
- **RC17** Repository hygiene: no temporary or accidentally generated files, commented-out code, untracked TODOs, or hardcoded secrets/credentials.

## 10. Agent behavior and guardrails

- Read a file before editing it. Preserve user changes, local modifications, and unrelated work.
- Prefer small, reversible edits. Do not rewrite files wholesale when a targeted edit is enough.
- Do not run destructive commands (`rm -rf` outside generated output, `git reset --hard`, force-push, `git clean -fdx`) without explicit confirmation.
- Never print, commit, or copy secrets, `.env` files, tokens, keys, or credentials. `.env*` is git-ignored for a reason.
- Do not disable security controls, RLS, MFA checks, CSP, audit logging, or test coverage to make something work.
- Do not modify Git history, tags, releases, or the `docs/templates` submodule pointer unless the task explicitly requires it.
- If instructions conflict (user vs. spec vs. existing code), stop and surface the conflict with the relevant file/requirement. Do not guess silently.
- In your final report, state what changed, which specs/requirements you followed, which commands you ran, and what you could not run.

## 11. Before you finish

Run the checks that match your changes:

```bash
# Always
just lint

# Documentation / Typst
just build-all

# Frontend
cd frontend && npm run test && npm run build

# Edge Functions
deno test supabase/functions/

# Database (requires `supabase start`)
supabase test db

# E2E / accessibility (requires the local stack)
cd frontend && npx playwright test

# Workflows or review scripts
actionlint .github/workflows/*.yml
zizmor --pedantic .github/workflows
for f in .github/scripts/opencode-review/*.mjs; do node --check "$f"; done
```

Also confirm:

- [ ] The change follows the relevant RAD/SDD/DPD/ADR sections.
- [ ] Requirement and test-case traceability is preserved.
- [ ] Specs, diagrams, and tests are updated when behavior changed.
- [ ] Every PR review checklist item (`RC1`–`RC17`) is verified or marked N/A with a justification.
- [ ] No generated files, secrets, or unrelated changes are included.
- [ ] The commit message (if you are asked to commit) follows Conventional Commits.

## 12. Troubleshooting

Start with `SETUP.md`. Common issues:

- **`prek`, `just`, `typst`, `deno`, `supabase`, or `nvm` not found:** run `./scripts/setup.sh`, then open a new terminal or `exec $SHELL -l`.
- **Docker socket permission denied:** on Linux run `exec $SHELL -l`; on WSL2 run `wsl --shutdown` from PowerShell and reopen Ubuntu; on macOS start Colima with `colima start`.
- **`supabase start` port conflict:** find the process with `lsof -i :54331` (or `ss -tulpn | grep 54331`) and stop it. Do not commit local port changes to `supabase/config.jsonc`.
- **`supabase test db` says no tests:** tests must be in `supabase/tests/` with the `_test.sql` suffix and contain `plan(N)` plus at least one assertion.
- **Typst cannot find Liberation Sans:** run `fc-cache -f` on Linux, or `brew install --cask font-liberation` on macOS.
- **Git LFS files are pointers:** run `git lfs install && git lfs pull`.
- **CSpell rejects a legitimate term:** add it to `"words"` in `.cspell.json`; do not ignore the whole file.
