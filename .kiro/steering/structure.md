---
inclusion: always
---

# Structure

## Layout

```
/                          repository root (public GitHub repo)
├─ .kiro/
│  ├─ steering/            these files
│  ├─ specs/               incident-sim, investigation-engine, investigation-ui, investigation-scene, investigation-room, room-simplification
│  └─ hooks/
├─ api/
│  ├─ narrate.ts           serverless adapter → src/engine/narrator (server side only)
│  └─ _lib/                server-only: Gemini provider, config, rate limiter, request handling, logging
├─ src/
│  ├─ sim/                 Spec 1: incident-sim
│  │  ├─ prng.ts           seeded PRNG
│  │  ├─ scenario/         ground-truth event scripts per case
│  │  ├─ plant/            physics: speed, current, temperature, vibration
│  │  ├─ plc/              scan cycle, interlocks, register writes (runs in a Web Worker)
│  │  ├─ modbus/           MBAP/FC03 encode/decode
│  │  └─ historian/        poller → evidence ledger
│  ├─ engine/              Spec 2: investigation-engine
│  │  ├─ checker/          hypotheses, rules, verdicts
│  │  └─ narrator/         contract, schema, validator, cache lookup, templates, prompts/
│  ├─ ui/                  Spec 3: investigation-ui (2D components, screens, theme)
│  │  ├─ room/             Spec 5: investigation-room (room screen, replay deck, 2D backdrop)
│  │  │  └─ witness/        room-simplification: Witness_Sheet, readings, conversation, ask box
│  │  ├─ notebook/         Spec 5: notebook shell and pages
│  │  └─ onboarding/       Spec 5: guided first case, glossary, hints
│  ├─ scene/               Spec 4: investigation-scene (3D PSX scene, shaders, lazy-loaded)
│  ├─ data/cases/case-1/   scenario parameters, human notes, cached testimony
│  └─ main.tsx
├─ scripts/
│  ├─ eval-grounding.ts    baited-question suite
│  ├─ build-testimony-cache.ts  offline testimony cache builder
│  ├─ check-bundle.ts      build check: no Gemini key or SDK in the client bundle
│  └─ lib/                 shared code for the scripts above
├─ tests/
│  └─ contract/            cross-spec contract tests (UI request body vs api/_lib/request.ts)
├─ docs/
│  ├─ kiro-log.md          dated Kiro evidence log
│  └─ physics.md           why the simulated values are plausible
├─ planning/               private planning notes; git-ignored, never import from here or reference publicly
├─ .gitignore              ignores planning/, node_modules/, dist/, .env*; never ignores .kiro/
├─ LICENSE                 OSI license detectable by GitHub
└─ README.md
```

## Dependency rules

- `src/sim` imports nothing from `src/engine`, `src/ui`, or `api`.
- `src/engine` may import types and the ledger from `src/sim`, never from `src/ui`.
- `src/ui` may import from `src/sim` and `src/engine`. It loads `src/scene` only through a lazy dynamic import.
- `src/scene` receives a cursor-derived view model as props from `src/ui` and may import types from `src/sim`. It may also `import type` from `src/ui/scene-model.ts`, and from nothing else in `src/ui`. It never imports `src/engine` or reads the ledger beyond what it is given, so it cannot show future evidence. Scene test files (`src/scene/**/*.test.ts(x)`, never shipped) may also import values from `src/sim`, `src/ui/scene-model.ts` and `src/data` for cross-checks.
- `api/` (and its server-only `api/_lib/`) may import from `src/engine` (narrator and checker), `src/sim` (to build the memoized ledger), and shared types. It never imports UI or scene code. Only `api/` and `scripts/` may import `@google/genai`.
- Nothing imports from `planning/`.

## Spec ownership

| Spec | Owns |
|---|---|
| `incident-sim` | `src/sim/**`, `src/data/cases/**` (except cached testimony and eval fixtures), `docs/physics.md` |
| `investigation-engine` | `src/engine/**`, `api/**`, `scripts/eval-grounding.ts`, `scripts/build-testimony-cache.ts`, `scripts/check-bundle.ts`, `scripts/lib/**`, cached testimony files, eval fixtures |
| `investigation-ui` | `src/ui/**`, `src/main.tsx`, the UI-specific blocks of `eslint.config.js` and `vite.config.ts`, and UI cases added to `scripts/lint-rules.test.ts` |
| `investigation-ui` (contract tests) | `tests/contract/**` |
| `investigation-scene` | `src/scene/**`, CC0 asset files under `public/assets/scene/`, the `src/scene` block of `eslint.config.js` and its cases in `scripts/lint-rules.test.ts`, scene dependencies in `package.json` and the `src/scene` include in `tsconfig.app.json` |
| `investigation-room` | `src/ui/room/**`, `src/ui/notebook/**`, `src/ui/onboarding/**`. It may also change any other file in `src/ui/**`, `src/main.tsx` and `index.html` to build the room screen, rewriting old-layout tests rather than deleting them. In `src/scene` it may change only the framing exceptions: in `src/scene/look.ts`, the camera presets and the lights-out visibility constants `FOG` and `SELECTABLE_EMISSIVE_FLOOR` (the selectable emissive floor); in `src/scene/Scene.tsx`, the full-bleed layout and the single `onUnavailable` call (the optional `SceneProps.onUnavailable` in `src/ui/scene-model.ts`); full-bleed layout and the Witness_List position in `src/scene/scene.css`; hit boxes in `src/scene/witness-parts.ts`; the scene tests that assert those values, the `Scene.test.ts` cases for `onUnavailable`, and new framing tests. It never changes `src/sim`, `src/engine`, `src/data`, `api` or `scripts`. |
| `room-simplification` | `src/ui/room/**` (including `src/ui/room/witness/`), `src/ui/notebook/**`, `src/ui/onboarding/**`. It may also change any other file in `src/ui/**`, `src/main.tsx` and `index.html`. In `src/scene` it may change only `scene.css` (the Witness_List position and look) and the scene tests that assert it (`witness-row.test.ts`, and the `Scene.test.ts` or `WitnessList.test.ts` cases that read those rules). It never changes `src/sim`, `src/engine`, `src/data`, `api` or `scripts`. |

A task in one spec must not rewrite another spec's files except to consume a published type. If a change is needed across specs, update the owning spec first.

### Files inside `src/data/cases/case-1/`

| File | Owner spec |
|---|---|
| `scenario.ts` — timing constants, threshold constants, signal parameters | `incident-sim` |
| `testimony-cache.json` — pre-generated witness responses | `investigation-engine` |
| `eval-questions.json` — grounding evaluation fixture | `investigation-engine` |
| `notes.ts` — human note text and metadata | `incident-sim` |

## Naming

- Evidence IDs follow `register-map.md` (`EV-SPD-015610` and similar).
- Hypotheses: `H1-motor-thermal`, `H2-bearing`, `H3-jam` (Case 1).
- Files: `kebab-case.ts`; React components `PascalCase.tsx`; tests `*.test.ts`, property-based tests `*.pbt.test.ts`.

## Hooks

Agent hooks live in `.kiro/hooks/`, one `<name>.kiro.hook` JSON file each:

- `scenario-regression.kiro.hook`: on edit of `src/sim/**/*.ts`, `src/data/cases/**`, `src/engine/checker/**/*.ts` or `src/engine/case-*.ts`, runs `npm run test:scenario`.
- `grounding-guard.kiro.hook`: on edit of `src/engine/narrator/**/*.ts`, `api/_lib/gemini-provider.ts` or `api/_lib/handler.ts`, runs `npm run eval:grounding -- --provider=fake` (never live Gemini).
- `scene-safety.kiro.hook`: on edit of `src/scene/**/*.ts(x)`, runs `npx vitest run src/scene`.
- `no-future-knowledge-review.kiro.hook`: on edit of `src/ui/**/*.tsx`, asks the agent to review the file for cursor leaks, without editing.
- `pre-submit-gate.kiro.hook`: manual trigger, runs typecheck, lint, `npm test`, `test:scenario` and `build`.
- `secret-guard.kiro.hook`: on edit of any `.ts`, `.tsx`, `.json` or `.md` file, asks the agent to warn about key-like strings without echoing them or reading `.env.local`.
- `kiro-log-reminder.kiro.hook`: on edit of `.kiro/specs/**/tasks.md`, asks the agent to append a `docs/kiro-log.md` row when a task is newly marked done.

## Kiro artifacts

- `/.kiro` is committed and **never** listed in `.gitignore`.
- Log notable Kiro effects in `docs/kiro-log.md` as: date · task · Kiro action · artifact · effect.
- Use the real current date (the project runs Oct 30 – Dec 4, **2026**). Get it from the system clock (for example, `date`); never guess a date.
