# Implementation Plan: investigation-ui

Conventions for every task: this spec owns `src/ui/**`, `src/main.tsx`, `index.html`, `tests/contract/**`, the UI blocks of `eslint.config.js` and `vite.config.ts`, and the UI cases in `scripts/lint-rules.test.ts`. It never modifies `src/sim/**`, `src/engine/**`, `api/**`, `src/data/**`, or other `scripts/**` files, except the export-only barrel lines of task 1.1, which belong to `incident-sim` and `investigation-engine`. React 19 + TypeScript `strict`, named exports only (no default exports, `Scene` included), every player-facing string from `src/ui/copy.ts`, every colour from `src/ui/theme/tokens.ts`. Tests sit next to the code: `*.test.ts` runs in Node, `*.test.tsx` (including `*.pbt.test.tsx` and `*.scenario.test.tsx`) runs in jsdom. Property tests use fast-check, print the failing seed, and get full-case ledgers from the memoized `src/ui/test-support/ledgers.ts`, so each file builds the default ledger at most once. Default property budgets from the design: `numRuns` 200 for pure functions and 100 for single-component renders, 60 s per property test; the expensive ones (P17, P18, P19, the keyboard solve) state their own counts and timeouts. No test calls the live endpoint or Gemini: every `fetch` is a fake. Values, strings, tables, and formulas come from `design.md`; `requirements.md`, `product.md`, `register-map.md`, `grounding.md`, and `#case-1` win on any disagreement. A task is done when its own tests pass and `npm run typecheck` and `npm run lint` stay green.

## Tasks

- [x] 1. Prerequisites and tooling
  - [x] 1.1 Add the D2 export-only barrel lines to `src/sim/index.ts` and `src/engine/index.ts`
    - `src/sim/index.ts` appends exactly the three lines from the design's Prerequisites 1 (`decodeRequest`, `decodeResponse`, `toHex` from `./modbus/codec`; the `Fc03*` types from `./modbus/frames`; `WorkerRequest`, `WorkerResponse` from `./plc/worker-protocol`).
    - `src/engine/index.ts` appends exactly the five lines from the design (`CASE_1_ENGINE`, `WITNESSES`, `WITNESS_NAMES`, `SIGNALS_BY_WITNESS`, `QUESTION_INTENTS`, `formatValue`, `wallClock`, `effectiveVerdict`).
    - No other line, function body, type, constant or test expectation changes. Record each change as a one-line completed task in `.kiro/specs/incident-sim/tasks.md` and `.kiro/specs/investigation-engine/tasks.md` (the owning specs), as Requirements D2 states.
    - Add `src/ui/barrels.test.ts` (Node): every name above is exported and defined from the barrel. Both specs' existing tests pass unchanged.
    - _Requirements: 19.1_
  - [x] 1.2 Add the `<noscript>` message to `index.html`
    - Text from the copy table (`noscript`): "Ghost Shift needs JavaScript to run this simulated investigation." Keep the existing `lang="en"`, title and viewport meta.
    - _Requirements: 1.4_
  - [x] 1.3 Add the two dev dependencies
    - `@testing-library/user-event` and `@testing-library/jest-dom` in `devDependencies` (reasons already in `design.md`, Dependencies). No runtime dependency, no `axe-core`, no ESLint React plugin. Run `npm install` and commit the lockfile.
    - _Requirements: 19.5_
  - [x] 1.4 Split Vitest into a Node and a jsdom project in `vite.config.ts`, and add `tests` to `tsconfig.app.json`
    - `defineConfig(({ mode }) => …)` with `worker: { format: 'es' }` and the two `test.projects` from the design: `node` (`src/**/*.test.ts`, `scripts/**/*.test.ts`, `api/**/*.test.ts`, `tests/**/*.test.ts`) and `ui` (jsdom, `src/ui/**/*.test.tsx`, `setupFiles: ['src/ui/test-support/setup.ts']`).
    - Create `src/ui/test-support/setup.ts` (imports `@testing-library/jest-dom/vitest`, RTL `cleanup` in `afterEach`) and a smoke test `src/ui/test-support/setup.test.tsx` that renders a `<button>` and uses `toHaveAccessibleName`, so the `ui` project has a test from the start.
    - `tsconfig.app.json`: add `"tests"` to `include`; nothing else changes. Every existing test keeps its environment.
    - _Requirements: 19.3_
  - [x] 1.5 Add the serve-only dev route `devNarrateRoute(mode)` to `vite.config.ts`
    - Inline plugin exactly as in the design's "Local dev route" section: `apply: 'serve'`, does nothing unless `NARRATE_DEV_ROUTE === 'on'`, loads `/api/_lib/handler.ts` with `server.ssrLoadModule` at request time (no static import of `api/`), reads the environment with `loadEnv(mode, process.cwd(), '')` into a closure, no `define`, no `VITE_` variable, default `envPrefix`, writes nothing from the environment to a response or a log.
    - Default `npm run dev` therefore has no `/api` route and runs offline; the manual check in task 14.2 exercises both modes.
    - _Requirements: 11.13_
  - [x] 1.6 Append the UI blocks to `eslint.config.js`
    - Block 1, UI app code (`src/ui/**/*.{ts,tsx}`, `src/main.tsx`): `paths: ['@google/genai']`; patterns `**/api/**`, `**/scripts/**`, `**/planning/**`, `**/scene/**`, `**/tests/**`, `@google/genai/*`, `react/*`; regexes `(^|/)sim/(?!index$).+` and `(^|/)engine/(?!index$).+` (barrels only) and `(^|/)test-support(/|$)` for non-test files. `react`, `react-dom` and `react-dom/client` are allowed. Dynamic `import()` stays unrestricted.
    - Block 2, UI test files (`src/ui/**/*.test.{ts,tsx}`): the same, except `plc/worker-handler` is allowed by the sim regex and `test-support` is allowed.
    - Block 3, contract tests (`tests/**/*.ts`): may import `src/sim`, `src/engine`, `src/ui/narration/request-body`, `src/ui/test-support/*` and `api/_lib/request`; every other `src/ui` or `api` path is banned.
    - None of these blocks matches `src/scene/**`. The `src/scene` block (including the `import type` allowance for `src/ui/scene-model.ts`) is owned by `investigation-scene` (scene D8, `structure.md`) and is not written here. Every existing block and ban stays unchanged.
    - _Requirements: 19.1, 19.2_
  - [x] 1.7 Add the UI cases to `scripts/lint-rules.test.ts`
    - Every row of the design's lint-case table except the four `src/scene/x.tsx` rows, which belong to `investigation-scene`: `react` in `src/ui/x.tsx` and `react-dom/client` in `src/main.tsx` clean; `api/_lib/request` in `src/ui/x.ts` error; static `../scene/x` in `src/ui/x.tsx` error and `() => import('../scene/index')` clean; deep `sim/plc/plc` and `engine/checker/check` in `src/ui/x.ts` error; `../sim` and `../sim/index` clean; `sim/plc/worker-handler` clean in `src/ui/data/x.test.ts` and an error in `src/ui/data/x.ts`; `react` in `src/sim/x.ts` and `src/engine/x.ts` still an error; `api/_lib/request` clean and `api/_lib/handler` an error in `tests/contract/x.ts`.
    - Add one case: `import '../test-support/ledgers'` is an error in `src/ui/data/x.ts` and clean in `src/ui/data/x.test.ts`. The existing cases keep passing.
    - _Requirements: 19.1, 19.2_
  - [x] 1.8 Checkpoint: run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`; all pass
    - `build` is included because `vite.config.ts` changed; `check-bundle` must stay clean with the dev route present.
    - _Requirements: 11.13, 19.3, 19.4_

- [x] 2. Ledger loader and LedgerIndex
  - [x] 2.1 Create `src/ui/constants.ts`
    - `INITIAL_CURSOR = 660`, `WINDOW_END_T = 900`, `MAX_PINS = 64`, `MAX_QUESTION_CHARS = 200`, `WORKER_TIMEOUT_MS = 10_000`, `PROBE_TIMEOUT_MS = 3_000`, `LIVE_TIMEOUT_MS = 9_000`, `SEANCE_STORAGE_KEY = 'ghost-shift.seance-offline'`, `TESTIMONY_PER_WITNESS = 3`, and `BOUNDARY_CURSORS` (339, 340, 369, 370, 371, 379, 380, 381, 402, 403, 604, 605, 659, 660, 900) for tests.
    - _Requirements: 2.3, 3.8, 4.1, 11.3, 11.6_
  - [x] 2.2 Create `src/ui/test-support/ledgers.ts` and `src/ui/test-support/fake-worker.ts`
    - `ledgers.ts`: module-scope memo of `runCase('case-1', seed).ledger` per seed, `defaultLedger()`, `truncated(ledger, c) = ledgerFromEntries(ledger.visibleAt(c), ledger.wireTapAt(c))`, and the parsed committed testimony cache. Pure TypeScript (no JSX), so Node tests and `tests/contract` can import it.
    - `fake-worker.ts`: a `Worker`-shaped fake that wraps `createWorkerHandler` and `structuredClone`s every message, with scripted modes `ok`, `error-reply`, `onerror`, `messageerror` and `silent` (never replies).
    - _Requirements: 2.7, 2.9, 22.4_
  - [x] 2.3 Implement `src/ui/data/plc-worker.ts` and `src/ui/data/load-case.ts`
    - `createPlcWorker()` exactly as in the design (the only `new Worker(new URL(…))`, `null` when `Worker` is undefined or construction throws).
    - `loadCase(deps: LoadDeps): Promise<CaseData>` with steps 1–5 of the design: cache import and ledger path in parallel; worker path with `{ type: 'load', caseId: 'case-1', seed: CASE_1_DEFAULT_SEED }` and `ledgerFromEntries`; fallback on `error`, `onerror`, `onmessageerror`, a throwing rebuild or `workerTimeoutMs` (then `terminate()`); `await afterPaint()` before `buildOnMainThread()`; reject when both fail; cache through `parseTestimonyCache`, `cache: null` on any failure with no message. `CaseData` keeps `worker?` for the Should probe. The index is built by `buildLedgerIndex` (task 2.5) once on success.
    - The seed is always the `CASE_1_DEFAULT_SEED` constant; no wall-clock or random value reaches `src/sim` or `src/engine`.
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6, 2.7, 19.6_
  - [x] 2.4 Example tests in `src/ui/data/load-case.test.ts` (Node)
    - Worker-ledger equivalence: through the fake worker, `serializeLedger` of the loaded ledger equals that of `runCase('case-1', CASE_1_DEFAULT_SEED).ledger` (2.9).
    - Fallback when `Worker` is undefined, on an `error` reply, on `onerror`, and on timeout (fake timers), each with `afterPaint` awaited before `buildOnMainThread` (2.3); both paths failing rejects (2.5); a rejected cache import and an invalid cache both give `cache: null` (2.6). The case that an injected `loadCase` bypasses the worker entirely (2.7) needs `App` and `AppDeps`, so it is tested in task 4.6.
    - _Requirements: 2.2, 2.3, 2.5, 2.6, 2.7, 2.9_
  - [x] 2.5 Implement `buildLedgerIndex` in `src/ui/data/ledger-index.ts`
    - Every field and accessor of the design's `LedgerIndex` table except `geometry` (task 6.2 adds it): `samples[code]` and `sampleAt`, `trend` with lowest and highest entries (earliest on ties), `events` with `eventsUpTo` and `previousEventT`, `logRowsUpTo`, `alarmsUpTo`, `notesUpTo` (t < 0 always included), `tap` and `pollAt`, `firstOwnT` and `isSilent`, `tOf` and `isVisible`. All arrays frozen; `…UpTo(c)` use a binary-search upper bound and a one-entry memo per list.
    - Every accessor takes the cursor and returns only data with t ≤ c.
    - _Requirements: 4.6, 4.7, 20.2, 21.1_
  - [x] 2.6 Example tests in `src/ui/data/ledger-index.test.ts`
    - Default seed: `sampleAt('SPD', 370)` is `EV-SPD-015610` with raw 1197 and `sampleAt('SPD', 371)` is `EV-SPD-015611` (5.11 data); `previousEventT(380)` is 340, `previousEventT(340)` is null; `eventsUpTo(605)` ends with the three 605 status changes and `EV-ALM-2`, `EV-ALM-3`; `isSilent('night-watch', 339)` true and at 340 false; `pollAt(c).t === c` for every c in [0, 900]; `notesUpTo(0)` holds `EV-NOTE-1` only.
    - Measure `buildLedgerIndex` once on the default ledger with a throwaway command (not a timed assertion) and record the number in the design's A2 table, replacing "estimated under 20 ms".
    - _Requirements: 2.8, 4.7, 5.11, 9.13, 21.1_
  - [x] 2.7 Property test P20 in `src/ui/data/ledger-index.pbt.test.ts`
    - Ledger index is c-bounded: for generated c in [0, 900] plus `BOUNDARY_CURSORS`, every accessor returns the same value for the index of the full default ledger and the index of `truncated(c)`. `numRuns` 200, timeout 60 s.
    - _Requirements: 20.2, 21.1_
  - [x] 2.8 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 19.4_

- [x] 3. State model, reducer and selectors
  - [x] 3.1 Create `src/ui/copy.ts`
    - Every key of the design's copy table, including the Should strings, as constants and template functions (`hiddenPins(n, time)`, `silent(name, time)`, `verdictHidden(time)`, `reportHidden(time)`, `testimonyAnnouncement(…)`, `verdictAnnouncement(…)`, `trendSummary(…)`, `readout(…)`). The Cold_Open constants (`coldOpen.*`) are used only by `ColdOpen`. The verdict wording table goes in `verdict-copy.ts` (task 10.1). No string gives safety advice or maintenance instructions.
    - _Requirements: 3.6, 9.2, 14.1, 17.6_
  - [x] 3.2 Create `src/ui/state/state.ts` and `src/ui/state/actions.ts`
    - `UiState`, `TestimonyRecord`, `Announcement` exactly as in the design; `createInitialState({ seanceOffline })` with `cursor = maxVisited = INITIAL_CURSOR`, empty `pinSet`, `selectedWitness: 'drive'`, `endpoint: 'unknown'`, `seq: 0`. The action union holds every action of the reducer table.
    - _Requirements: 4.1, 13.9_
  - [x] 3.3 Implement `src/ui/state/reducer.ts`
    - Every rule of the design's action table: cursor clamp and round, same object when unchanged, `maxVisited`, the hidden-pin announcement when the count changes to a non-zero n, closing `detail` when it becomes future; `previousEvent` and `eventJump` never move forward; `pin` only for a known ID with t ≤ cursor, not already pinned, below 64; `unpin` only for a visible pin; `narrationReceived` failure counting (`endpoint: 'unavailable'` at two consecutive failures) and stale-seq discard; `accused` runs `check(ledger, { hypothesis, pins: visiblePins, cursor })` and resets `revealed` and `hintsShown`, or records `checkerError` (`BAD_PINS_MESSAGE` for `BAD_PINS`) leaving `current` and `pinSet` unchanged; `revealRequested` requires `current` and `cursor ≥ current.result.cursor` and calls `reveal(ledger, current.result, cursor)`; `detailOpened` only for visible IDs. Actions needing case data are ignored while `load.status !== 'ready'`.
    - Pure: no React, DOM, clock or randomness.
    - _Requirements: 4.1, 4.3, 4.7, 4.8, 9.5, 10.2, 11.9, 13.2, 13.5, 13.6, 13.7, 14.2, 14.8, 14.10, 15.2, 15.6_
  - [x] 3.4 Implement `src/ui/state/selectors.ts`
    - `visiblePins` (sorted by t, then ID), `hiddenPinCount`, `effectiveResult`, `verdictContext` (through the engine's `effectiveVerdict`), `shownReport`, `shownTestimony(witness)` (records with `cursor > state.cursor` become the hidden placeholder), `effectiveOffline`, exactly as in the design's selector table.
    - _Requirements: 9.10, 13.6, 13.8, 14.9, 15.5_
  - [x] 3.5 Example tests in `src/ui/state/reducer.test.ts` and `src/ui/state/selectors.test.ts`
    - One case per action rule. State-level oracles: at 660 with no pins, `H1-motor-thermal` gives `contradicted` with [`EV-SPD-015611`, `EV-STS-015620-B1`, `EV-CUR-015621`] (14.12); at 380 with {`EV-SPD-015611`, `EV-STS-015620-B1`}, `H3-jam` gives `insufficient` with only `H3-c` and candidate `EV-SPD-015610` (14.13).
    - Pin `EV-STS-015620-B1` at 380 and scrub to 370: `pinSet` unchanged, `visiblePins` empty, announcement "1 pin(s) hidden: later than 01:56:10". A stale `narrationReceived` is dropped; two failed live outcomes set `endpoint: 'unavailable'`, one `ok` in between resets the count. Reveal at a cursor below the Accusation_Cursor is ignored. Actions before `loadSucceeded` change nothing.
    - _Requirements: 9.5, 11.9, 13.6, 14.8, 14.12, 14.13_
  - [x] 3.6 Create the state arbitrary `src/ui/test-support/arbitraries.ts`
    - Action sequences of `cursorSet`, `cursorStepped`, `previousEvent`, `eventJump`, `pin` (IDs visible at the current cursor, random strings and future IDs), `unpin`, `accused` (each hypothesis), `revealRequested`, `hintShown`, `witnessSelected`, `narrationReceived` (bodies built by Local_Narrate), folded through the real reducer from a ready state, with cursors biased to `BOUNDARY_CURSORS`. Pure TypeScript (no JSX) so `tests/contract` can use it.
    - _Requirements: 22.2_
  - [x] 3.7 Property tests P1 and P2 in `src/ui/state/reducer.pbt.test.ts`
    - P1 cursor bounds: after any action sequence the cursor is an integer in [0, 900].
    - P2 no forward jump: `previousEvent` and `eventJump` never leave a cursor greater than the one before.
    - `numRuns` 200, timeout 60 s.
    - _Requirements: 4.1, 4.3, 4.7, 4.8, 4.9, 4.10_
  - [x] 3.8 Property tests P3 and P4 in `src/ui/state/reducer.pbt.test.ts`
    - P3 pin visibility: Visible_Pins is a duplicate-free subset of IDs with t ≤ cursor; a cursor action leaves `pinSet` unchanged; `pin` of an unknown or future ID changes nothing; `pinSet` size ≤ 64.
    - P4 hide-and-restore: moving earlier and back to the same cursor with no pin action restores the same Visible_Pins.
    - `numRuns` 200, timeout 60 s.
    - _Requirements: 13.2, 13.5, 13.6, 13.8, 13.9, 13.11_
  - [x] 3.9 Property test P5 in `src/ui/state/reducer.pbt.test.ts`
    - Report gating (state level): `shownReport` is non-null only if (current is supported, or Reveal followed the current result) and cursor ≥ the report's cursor; a new accusation clears `revealed`. `numRuns` 200, timeout 60 s.
    - _Requirements: 15.3, 15.5, 15.6, 15.7_
  - [x] 3.10 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 19.4_

- [x] 4. App shell, cold open, loading, theme and live regions
  - [x] 4.1 Create `src/ui/theme/tokens.ts`, `src/ui/theme/contrast.ts`, and `src/ui/theme/app.css`
    - `tokens.ts`: every token of the design's theme table with its hex value. `contrast.ts`: WCAG relative luminance, `contrastRatio`, and `CONTRAST_PAIRS` (every pair of the contrast table with its threshold).
    - `app.css`: colour only through `var(--gs-*)`; monospace stack for data, IDs and hex; handwritten stack for notes; scanlines as a background gradient; heading glow only at 24 px and larger; overlays `pointer-events: none`; focus ring 2 px solid `focus` with 2 px offset; `min-width`/`min-height: 24px` for interactive elements; the cold-open beacon rotation with a 2 s period as the only animation; `@media (prefers-reduced-motion: reduce)` turning off every animation, transition and smooth scroll; the grid (three columns ≥ 1280 px, two below 1180 px, one below 760 px, no fixed widths).
    - _Requirements: 3.5, 3.7, 8.3, 17.1, 17.2, 17.4, 17.5, 17.7, 18.6_
  - [x] 4.2 Example tests in `src/ui/theme/tokens.test.ts` (Node)
    - Recompute every `CONTRAST_PAIRS` ratio and fail below its threshold. Read `app.css` and fail on any literal colour, any undeclared `--gs-*` variable, any animation period under 1 s (at most one flash per beacon pass), a missing `prefers-reduced-motion` block, a decorative overlay without `pointer-events: none`, or interactive selectors without the 24 px minimum.
    - _Requirements: 3.7, 17.2, 17.3, 17.4, 17.5, 18.6_
  - [x] 4.3 Create the accessibility primitives in `src/ui/a11y/` with tests
    - `LiveRegions.tsx` (polite `aria-live` and verdict `role="status"`, re-render only on a new `seq`, cleared for one frame before writing), `RadioGroup.tsx` (roving tabindex; arrows, Home and End move and select; Tab leaves), `Dialog.tsx` (focus to heading on open, Tab cycles inside, Escape closes, focus returns to the opener), `use-reduced-motion.ts`, `VisuallyHidden.tsx`.
    - Tests `LiveRegions.test.tsx` (same text with a new `seq` is announced once per event, identical `seq` not re-announced), `RadioGroup.test.tsx`, `Dialog.test.tsx` (trap, Escape, focus return).
    - _Requirements: 10.3, 17.5, 18.1, 18.3_
  - [x] 4.4 Create `src/ui/state/context.ts` and the shared components in `src/ui/components/`
    - `context.ts`: the dispatch and case-data React contexts used by panels (add the file to the design's module layout table; it is a small addition the design leaves implicit under `App.tsx`).
    - `SimulatedLabel.tsx` (visible text "Simulated incident"), `Panel.tsx` (`<section aria-labelledby>` with an `h2`), `PanelBoundary.tsx` (class error boundary rendering `copy.panelError`), `PinControl.tsx` (`aria-pressed` true only for Visible_Pins, accessible name "Pin <id>"/"Unpin <id>", disabled for pinning at 64), `EvidenceLink.tsx` (button that dispatches `detailOpened`).
    - Test `src/ui/components/PanelBoundary.test.tsx`: a throwing child shows the error text and a sibling panel stays usable.
    - _Requirements: 1.1, 1.2, 1.5, 13.1, 13.5_
  - [x] 4.5 Implement `src/ui/app-deps.ts`, `src/ui/App.tsx`, the screens, `src/main.tsx`, and `src/ui/test-support/render.tsx`
    - `app-deps.ts`: `AppDeps` (`loadCase`, `fetch`, `preferences`, `sceneLoader?`) and `createBrowserDeps()` with a module-level promise memo around `loadCase`, so StrictMode cannot build twice; Retry clears the memo.
    - `App.tsx`: one `useReducer`, derived phase, `:root` token injection, context providers; after dismissal with a ready ledger, focus moves to the Scrubber (the Scrubber element exists from task 5.1; until then focus goes to the timeline heading).
    - `screens/ColdOpen.tsx` (ALARM text with icon, the two Static_Text lines, Simulated label, focused "Open the case file" button, `document` keydown for Escape, Enter, Space; reads no ledger data), `screens/LoadingScreen.tsx` (`role="status"` text, Simulated label, error text with Retry and no panels), `screens/InvestigationLayer.tsx` (header with title and Simulated label, then every Must region as a `Panel` in its `PanelBoundary` with its heading, with placeholder bodies that later groups replace, and `LiveRegions`).
    - `main.tsx`: `createRoot(#root).render(<StrictMode><App deps={createBrowserDeps()} /></StrictMode>)` and `import './ui/theme/app.css'`.
    - `test-support/render.tsx`: `renderApp({ ledger?, cache?, fetch?, preferences? })` with an injected `loadCase`, plus `renderPanel` helpers.
    - The app is now runnable with `npm run dev`: cold open, loading, then the investigation skeleton at 02:01:00.
    - _Requirements: 1.1, 1.2, 2.1, 2.4, 2.5, 2.7, 3.1, 3.2, 3.3, 3.6_
  - [x] 4.6 Example tests in `src/ui/screens/ColdOpen.test.tsx` and `src/ui/App.test.tsx`
    - Cold open: all 3.1 texts, button focused, dismissal by click, Enter, Space and Escape with no delay, no Ledger-derived value and no time other than 02:00:05, static beacon under mocked reduced motion. Dismissal with a ready ledger shows the layer at cursor 660 with focus on the Scrubber target; dismissal while loading shows `role="status"`, then the layer (3.4).
    - App: an injected `loadCase` is the only loader used and no worker is created (2.7); a rejecting `loadCase` shows the error and Retry with no panel; Retry calls `loadCase` again; "Simulated incident" is visible on the cold open, the loading screen and the layer; every 1.1 region exists with its heading and a region role.
    - _Requirements: 1.1, 1.2, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.8_
  - [x] 4.7 Source-scan tests `src/ui/no-html.test.ts` and `src/ui/source-rules.test.ts` (Node)
    - `no-html.test.ts`: no `dangerouslySetInnerHTML` or `innerHTML` in any `src/ui` file.
    - `source-rules.test.ts`: in non-test `src/ui` files and `src/main.tsx`, no `Math.random`, `Date.now`, `new Date(` or `performance.now`; no `http://` or `https://` URL; `fetch(` appears only in `narration/router.ts` (added in task 9.3, so the test lists that file as the only allowed one); no `import.meta.env` and no `VITE_`; `index.html` loads no external resource.
    - _Requirements: 1.3, 9.11, 11.13, 19.6_
  - [x] 4.8 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 19.4_

- [x] 5. Scrubber and event list
  - [x] 5.1 Implement `src/ui/panels/Scrubber.tsx` and `src/ui/panels/EventList.tsx` and wire them into `InvestigationLayer`
    - Slider exactly as in the design: `role="slider"`, `tabIndex 0`, `aria-label="Scrub time"`, `aria-valuemin 0`, `aria-valuemax 900`, `aria-valuenow`, `aria-valuetext` = `wallClock(c)`, visible time, window bounds and help text; the key table (all keys `preventDefault`, `[` bound on the slider only); "−1 s", "+1 s" and "Previous event" buttons (the last disabled when none); pointer capture with at most one `cursorSet` per animation frame and a flush on `pointerup`/`pointercancel`.
    - `EventList`: `eventsUpTo(c)` as buttons "HH:MM:SS · summary" dispatching `eventJump`; "No events yet." when empty. No next-event control anywhere.
    - `React.memo` on both; App focuses the slider after the cold open.
    - _Requirements: 3.3, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 18.2_
  - [x] 5.2 Example tests in `src/ui/panels/Scrubber.test.tsx`
    - Every key in the key table from 660, clamping at 0 and 900, both step buttons, `[` and "Previous event" (no-op before the first event), `[` ignored when focus is elsewhere, pointer drag with mocked `requestAnimationFrame` (one dispatch per frame, nearest integer second), `aria-*` values, event list contents at 380 and jump to an event; no control names a later event.
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 18.2_
  - [x] 5.3 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 19.4_

- [x] 6. Signal charts and trend charts
  - [x] 6.1 Create `src/ui/panels/charts/axes.ts` and extend `src/ui/data/ledger-index.test.ts`
    - The fixed axis table (CUR 0–450, TMP 400–1300, SPD 0–1500, VIB 0–1600, trend VIB 100–300, trend TMP 550–750, raw units) with ticks and units, as Static_Text constants; bands come from `CASE_1_BANDS`.
    - Test: every default-seed sample and trend value fits its axis range (A2 ranges); nothing at runtime derives a range from the ledger.
    - _Requirements: 5.3_
  - [x] 6.2 Implement `src/ui/panels/charts/geometry.ts` and add `geometry` to `LedgerIndex`
    - `x = 10 + t`, `y(raw) = 150 − 140 × (clamp(raw, lo, hi) − lo) / (hi − lo)` rounded to 0.1; per signal `pts[901]`, `above[901]` (up-triangle path fragments), `below[901]` (down-triangle); accessors `linePoints(code, c)` and `markers(code, dir, c)` join only indexes 0…c.
    - Extend P20 (`ledger-index.pbt.test.ts`) to cover `linePoints` and `markers`.
    - _Requirements: 5.2, 5.5, 21.1, 21.2_
  - [x] 6.3 Implement `src/ui/panels/charts/SignalChart.tsx` and `src/ui/panels/charts/TrendChart.tsx` and wire them in
    - SignalChart per the design: `viewBox 0 0 920 160`, band `rect` plus two dashed edge lines and the text "normal", one `<polyline>`, two marker `<path>`s, alarm marker lines labelled from the ID ("ALM-1", shared label for equal t), cursor line, Readout (`formatValue` + unit, band status text, ID, `PinControl`), `role="img"` with `aria-labelledby` on the title and Readout.
    - TrendChart: same band rendering, all trend points, no cursor line, `copy.trendSummary` with lowest and highest values and IDs; receives no cursor prop. Both `React.memo`.
    - _Requirements: 5.1, 5.2, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 21.2_
  - [x] 6.4 Example tests in `src/ui/panels/charts/SignalChart.test.tsx` and `src/ui/panels/charts/TrendChart.test.tsx`
    - Band shading with edges and "normal" text; out-of-band markers use a distinct shape; alarm markers at 380 ("ALM-1") and none at 379; accessible name includes the Readout; Readout at 370 shows `1197 rpm`, "normal", `EV-SPD-015610`, at 371 "below normal", `EV-SPD-015611` (5.11); exactly one polyline per chart.
    - Trend charts render at every cursor with the lowest/highest summary.
    - _Requirements: 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.11, 18.5_
  - [x] 6.5 Property test P9 in `src/ui/panels/charts/SignalChart.pbt.test.tsx`
    - Chart no-future: every polyline point and marker x is ≤ 10 + c; alarm markers only for alarms with t ≤ c; the render equals the render from `truncated(c)`; axis ranges are identical at every c. Generated c plus `BOUNDARY_CURSORS` as examples. `numRuns` 100, timeout 60 s.
    - _Requirements: 5.2, 5.3, 5.7, 5.10, 20.6_
  - [x] 6.6 Render-count test `src/ui/InvestigationLayer.render-count.test.tsx`
    - With React `<Profiler>`: 10 cursor steps do not re-render either `TrendChart`. Task 9.11 extends it to the witness list.
    - _Requirements: 21.2_
  - [x] 6.7 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 19.4_

- [x] 7. Wire tap, alarm log, status panel and notes
  - [x] 7.1 Implement `src/ui/panels/wire-fields.ts` and `src/ui/panels/WireTapPanel.tsx`
    - Byte groups from the design's frame table, each as selectable monospace `toHex` text with its label; decoded table (Address 40001 + offset, Signal, Raw, Value via `formatValue` + unit, STS as set bit names or "none"); "Malformed frame" with the raw hex on a decode failure, an exception reply or a register count ≠ 5 (exception code shown with `copy.modbusException`). Shows only `pollAt(c)`.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_
  - [x] 7.2 Example tests in `src/ui/panels/WireTapPanel.test.tsx`
    - At 380: field labels and byte groups, a 12-byte request and a 19-byte response, decoded table rows 40001–40005 with the STS row naming Run and Torque warning; hex is plain selectable text; an injected corrupted record shows "Malformed frame" and its hex.
    - _Requirements: 6.1, 6.2, 6.3, 6.5_
  - [x] 7.3 Property test P10 in `src/ui/panels/WireTapPanel.pbt.test.tsx`
    - Wire-tap consistency and no-future: decoded register values equal the raw values of the five samples at t = c; only the record with t = c is shown; the render equals the `truncated(c)` render. `numRuns` 100, timeout 60 s.
    - _Requirements: 6.4, 6.6, 20.6_
  - [x] 7.4 Implement `src/ui/panels/AlarmLog.tsx` and `src/ui/panels/StatusPanel.tsx`
    - AlarmLog: `logRowsUpTo(c)` as a table (Time, ID, Entry, Pin) with ▲ for alarms and ◆ for status changes; "LATCHED · NOT ACKNOWLEDGED" on the `EV-ALM-1` row while bit 1 is set at c.
    - StatusPanel: four named bits with ■ ON / □ OFF text and shape, ▲ on a fault bit that is ON, the latched tag while bit 1 is set, the STS sample ID and its `PinControl`.
    - _Requirements: 7.1, 7.2, 7.3, 7.4_
  - [x] 7.5 Example tests in `src/ui/panels/AlarmLog.test.tsx`
    - At 379 torque warning "OFF" and no `EV-ALM-1`; at 380 "ON", "LATCHED · NOT ACKNOWLEDGED", `EV-ALM-1` and `EV-STS-015620-B1` listed with Pin controls (7.5); at 605 thermal trip and E-stop ON with ▲, Run OFF; every state has text and a shape.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 18.5_
  - [x] 7.6 Property test P11 in `src/ui/panels/AlarmLog.pbt.test.tsx`
    - Alarm log and status no-future: the combined render equals the `truncated(c)` render and contains no ID of an entry with t > c. `numRuns` 100, timeout 60 s.
    - _Requirements: 7.1, 7.2, 20.6_
  - [x] 7.7 Implement `src/ui/panels/NotesPanel.tsx` with example tests `src/ui/panels/NotesPanel.test.tsx`
    - `notesUpTo(c)` as `<blockquote>` with verbatim text, witness name, ID, `PinControl` and time; t < 0 adds "before this shift"; handwritten font class on `noteBg` with `notesInk`.
    - Test: at 339 only `EV-NOTE-1` (14:00:00, "before this shift"); at 340 `EV-NOTE-2` appears; at 660 all three; text equals the ledger note text exactly.
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [x] 7.8 Property test P12 in `src/ui/panels/NotesPanel.pbt.test.tsx`
    - Notes no-future, as P11 for the Notes_Panel. `numRuns` 100, timeout 60 s.
    - _Requirements: 8.1, 20.6_
  - [x] 7.9 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 19.4_

- [x] 8. Evidence board, evidence detail and hidden pins
  - [x] 8.1 Implement `src/ui/panels/EvidenceBoard.tsx`
    - `visiblePins` as a list, each item focusable with time, witness name, summary and Unpin; Delete or Backspace unpins and moves focus to the next item or the board heading (`tabIndex -1`); "Board full (64)"; while `hiddenPinCount > 0`, only `copy.hiddenPins(n, wallClock(c))` and nothing else about hidden pins; "No pins yet…" when empty.
    - _Requirements: 13.3, 13.4, 13.5, 13.6, 13.7, 13.8_
  - [x] 8.2 Implement `src/ui/panels/EvidenceDetail.tsx` and wire `EvidenceLink`
    - `Dialog` with ID, time, witness name, register and raw value when `register !== null`, summary, `PinControl`, Close; opened by `detailOpened` (visible IDs only), opener stored in a ref for focus return.
    - _Requirements: 10.1, 10.2, 10.3_
  - [x] 8.3 Example tests in `src/ui/panels/EvidenceBoard.test.tsx`
    - Pin from a Readout and the Alarm_Log; `aria-pressed` and accessible names; unpin; Delete and Backspace focus moves; board full at 64 disables pinning and shows "Board full (64)".
    - Hide-and-restore (first part): pin `EV-STS-015620-B1` at 380, scrub to 370, see "1 pin(s) hidden: later than 01:56:10" in the board and the polite live region, with no ID, summary or time of the pin anywhere in the DOM; scrub back to 380 and see it listed again. Task 10.6 adds the accuse-and-ask steps.
    - _Requirements: 13.1, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.11, 18.3_
  - [x] 8.4 Example tests in `src/ui/panels/EvidenceDetail.test.tsx`
    - Fields for a sample (with register and raw) and a note (without); a future ID does not open; focus moves into the dialog and returns to the opener on Escape and on Close; pinning from the dialog.
    - _Requirements: 10.1, 10.2, 10.3, 18.4_
  - [x] 8.5 Property test P13 in `src/ui/panels/EvidenceBoard.pbt.test.tsx`
    - Hidden-pin privacy and board no-future: for action sequences from `arbitraries.ts`, the rendered board and live regions contain no Hidden_Pin ID; the notice contains no evidence ID and no time other than `wallClock(c)`; the render equals the `truncated(c)` render. `numRuns` 100, timeout 60 s.
    - _Requirements: 13.7, 13.10, 20.6_
  - [x] 8.6 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 19.4_

- [x] 9. Narration routing, Séance offline, witnesses and questions
  - [x] 9.1 Implement `src/ui/storage.ts` with example tests `src/ui/storage.test.ts`
    - `createPreferenceStore(getStorage)` with every access, including `getStorage()`, in `try/catch`; `'on'` → true, `'off'` → false, anything else → null; in-memory value on any throw, no error surfaced.
    - Test: valid, invalid and missing values; storage that throws on access, on read and on write keeps the in-memory value.
    - _Requirements: 12.2, 12.3, 12.4, 12.6_
  - [x] 9.2 Implement `src/ui/panels/SeanceSwitch.tsx`, wire the preference into `App`, and add `src/ui/panels/SeanceSwitch.test.tsx`
    - `button role="switch" aria-checked aria-describedby` ("Use offline testimony only"); initial state from the store (default off); an effect writes on every toggle; "Séance unreachable: offline testimony" while `!seanceOffline && endpoint !== 'available'`.
    - Test: Space and Enter toggle; the stored value is read at start and written at once; with `localStorage` throwing on every call the app loads, the switch works within the session, and an offline question still returns testimony (12.6); the unreachable text appears and disappears with the endpoint state.
    - _Requirements: 12.1, 12.2, 12.3, 12.5, 12.6, 17.6_
  - [x] 9.3 Implement `src/ui/narration/request-body.ts`, `accept-reply.ts`, `router.ts`, and `src/ui/test-support/fake-fetch.ts`
    - `buildNarrateBody(state, caseData, question)`: exactly `{ caseId: 'case-1', witness, cursor, pins: visiblePins, question }` plus `accusation: { hypothesis, pins: result.pins, cursor: result.cursor }` only when `effectiveResult` exists; no history field.
    - `acceptLiveReply(json, request, ctx)`: every clause of 11.4; the displayed claims are the validator's parsed copy; `silent` only when `index.isSilent(witness, cursor)`.
    - `probeEndpoint`: `GET /api/narrate` with `AbortSignal.timeout(PROBE_TIMEOUT_MS)`; available only for status 405 with a JSON content type.
    - `routeQuestion`: offline → Local_Narrate (`narrate(req, { ledger, config: CASE_1_ENGINE, cache })`, no `fetch`), `live: 'skipped'`; online → `POST` with `Content-Type: application/json` and the combined abort/`LIVE_TIMEOUT_MS` signal, accepted reply → `live: 'ok'`, every other outcome → Local_Narrate with the same request, `live: 'failed'`; external abort → `'aborted'`; Local_Narrate input error → `{ kind: 'no-answer' }`.
    - `fake-fetch.ts`: scripted status, headers, body, throw and hang.
    - _Requirements: 1.3, 9.12, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8_
  - [x] 9.4 Example tests in `src/ui/narration/accept-reply.test.ts` and `src/ui/narration/router.test.ts`
    - Each 11.4 clause rejected on its own (non-JSON, wrong kind, witness or cursor mismatch, bad source, failing validation, `silent` for a witness with visible entries); probe 405 JSON → available, 200 HTML (Vite's fallback under plain `npm run dev`), 404, a throw and a timeout → unavailable (11.13); offline makes no `fetch` call; online failures fall back to the exact Local_Narrate result; the live request aborts at the timeout; the body has exactly the listed keys.
    - _Requirements: 11.1, 11.3, 11.4, 11.5, 11.6, 11.8, 11.13_
  - [x] 9.5 Property tests P14 and P15 in `src/ui/narration/router.pbt.test.ts`
    - P14 router fallback: for arbitrary fake `fetch` behaviour (status, headers, body, throw, hang), the result is either a reply accepted by `acceptLiveReply` or exactly Local_Narrate's result for the same request, and every displayed claim passes `validateResponse`. `numRuns` 100, timeout 60 s.
    - P15 request carries no future: for any reachable state, `body.pins` equals Visible_Pins sorted by (t, ID), the Local_Narrate request gets the same pins, and `accusation` is present only when Accusation_Cursor ≤ cursor. `numRuns` 200, timeout 60 s.
    - _Requirements: 11.2, 11.4, 11.5, 11.7, 11.10, 11.12_
  - [x] 9.6 Property test P16 in `tests/contract/narrate-body.pbt.test.ts`
    - Request shape: for any reachable state from `arbitraries.ts` and any question (each intent, free text of 1–200 characters including control and non-ASCII characters), `parseNarrateBody(new Request('http://x/api/narrate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))` returns ok. Imports only what the contract lint block allows. `numRuns` 200, timeout 60 s.
    - _Requirements: 9.12, 11.11_
  - [x] 9.7 Implement `src/ui/narration/use-questions.ts` and the probe trigger in `App`
    - `ask(question, witness?)`: new seq, abort the previous live request, `questionSent`, `routeQuestion` with Visible_Pins and verdict context at send time, `narrationReceived`; focus is not moved. Probe per U5: once per session, at startup when Séance offline is off, otherwise the first time the player turns it off; `endpoint` stays `'unknown'` (offline) until it finishes.
    - _Requirements: 9.4, 9.5, 11.3, 18.4_
  - [x] 9.8 Implement `src/ui/panels/WitnessPanel.tsx` and `src/ui/panels/TestimonyView.tsx` and wire them in
    - WitnessPanel: `RadioGroup` of `WITNESSES` with names and source descriptions; one Intent_Button per intent except `other`; `<textarea maxLength=200>` in component state only, "n/200" count, Ask disabled while the trimmed text is empty. Witness list and intent buttons receive no cursor prop.
    - TestimonyView: the selected witness's newest record with "<name> at HH:MM:SS"; silent text; claims as text nodes followed by `EvidenceLink`s; UNSUPPORTED stamp (bordered box with ✕) and its explanation; "Source: séance/casebook/template" with a visually hidden expansion; "The witness does not answer." only for `no-answer`; pending text; "Testimony from a later time is hidden." for a record with `cursor > c`. Announcements through the polite live region.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 11.8, 18.3_
  - [x] 9.9 Example tests in `src/ui/panels/WitnessPanel.test.tsx`
    - Witness group by keyboard; intent buttons and labels; free text: count, 200-character limit, Ask disabled for whitespace; silent The Night Watch at 300 and testimony citing `EV-NOTE-2` at 340 (9.13); evidence link opens the detail; UNSUPPORTED stamp for a `cause` question before a verdict; source text; testimony hidden after scrubbing earlier and shown again after scrubbing back; a newer question discards the older reply; focus stays on the control used; announcement text; question text is rendered as text and not kept in state.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 9.13, 18.3, 18.4, 18.5_
  - [x] 9.10 Example tests in `src/ui/InvestigationLayer.online.test.tsx`
    - Séance offline off and a fake `fetch`: probe 405 JSON makes the layer online; a valid reply is shown with its source; an invalid reply, a network error and a timeout each show the Local_Narrate testimony with no error text; two failures make later questions go offline without `fetch`; probe failure shows "Séance unreachable: offline testimony".
    - _Requirements: 11.2, 11.5, 11.9, 12.5_
  - [x] 9.11 Extend `src/ui/InvestigationLayer.render-count.test.tsx`
    - 10 cursor steps also do not re-render the witness list, the intent buttons or `SeanceSwitch`.
    - _Requirements: 21.2_
  - [x] 9.12 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 19.4_

- [x] 10. Accusation, verdict, hints, coroner view and Reveal
  - [x] 10.1 Implement `src/ui/panels/verdict-copy.ts` with an example test `src/ui/panels/verdict-copy.test.ts`
    - Every row of the verdict wording table, including the two H1 contradicted variants chosen by whether a TMP sample above band is visible at the Accusation_Cursor (U10), the H2 line per fired rule by ID kind, and the three H3 hints.
    - Test: no text names a hypothesis label other than the accused one; hints contain no time, number or evidence ID; the H1 variant at 380 is the "still inside its normal band" text and at 660 the required sentence.
    - _Requirements: 14.5, 14.6, 14.7_
  - [x] 10.2 Implement `src/ui/panels/AccusationPanel.tsx`
    - `RadioGroup` of the three D8 labels in `HYPOTHESIS_IDS` order with identical styling; "Evidence attached: n pin(s)" listing the Visible_Pins; "Accuse" enabled once a hypothesis is chosen, any pin count, no warning. After `accused`, an effect keyed on `current.seq` focuses the Verdict heading.
    - _Requirements: 14.1, 14.2, 18.4_
  - [x] 10.3 Implement `src/ui/panels/VerdictPanel.tsx`
    - "No accusation yet."; `copy.verdictHidden(time)` only when cursor < Accusation_Cursor, with the time in `<time data-player-time>`; otherwise the verdict word with a shape icon, the accused label, "at HH:MM:SS", the fixed text, then contradicting IDs as `EvidenceLink`s with time, summary and "pinned"/"not pinned" against Visible_Pins, or the H3 hints with "Show me" and their `candidateIds` or "None visible yet" after `hintShown`, or the H1/H2 insufficient text; `checkerError` text; the Reveal button (U11); the Simulated label. Renders words, IDs and conditions straight from the `CheckerResult`.
    - _Requirements: 1.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 14.11, 15.2_
  - [x] 10.4 Implement `src/ui/panels/CoronerView.tsx` and wire it in
    - Renders nothing (not CSS-hidden) when `shownReport` is null; `copy.reportHidden(time)` in `<time data-player-time>` when the report's cursor > c; otherwise "Coroner's report", the Simulated label, "For reference" on the reveal path, ordered steps with "Step n", label, `EvidenceLink`s with time and summary, "your pin" for `pinnedIds` on the supported path, and `flavor.text` as one sentence when present. After `revealRequested`, focus moves to its heading.
    - _Requirements: 1.2, 15.1, 15.3, 15.4, 15.5, 18.4_
  - [x] 10.5 Example tests in `src/ui/panels/VerdictPanel.test.tsx` and `src/ui/panels/CoronerView.test.tsx`
    - Verdict: at 660 with no pins, H1 shows "CONTRADICTED" with `EV-SPD-015611`, `EV-STS-015620-B1`, `EV-CUR-015621` marked "not pinned" (14.12); H2 at 660 contradicted with the trend line; H1 insufficient at 370; at 380 with {`EV-SPD-015611`, `EV-STS-015620-B1`}, H3 "INSUFFICIENT" with only hint (c) and `EV-SPD-015610` only after "Show me" (14.13); a checker input error shows its message and keeps the previous verdict; accuse again replaces the result; focus moves to the Verdict heading; the verdict announcement; hidden message after scrubbing earlier; no report step text in the DOM after contradicted or insufficient.
    - Coroner: at 380 with {`EV-SPD-015610`, `EV-SPD-015611`, `EV-STS-015620-B1`}, H3 "SUPPORTED" with a report citing only t ≤ 380 and "your pin" marks (15.8); Reveal after a contradicted verdict shows "For reference" and moves focus to the heading; a new non-supported accusation removes the revealed report; the report is hidden after scrubbing earlier; "Simulated incident" is visible in the Verdict_Panel and the Coroner_View.
    - _Requirements: 1.2, 14.1, 14.3, 14.4, 14.6, 14.7, 14.8, 14.9, 14.10, 14.12, 14.13, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.8, 18.3, 18.4, 18.5_
  - [x] 10.6 Extend `src/ui/panels/EvidenceBoard.test.tsx` with the accuse-and-ask steps of the hide-and-restore example
    - At 370 with `EV-STS-015620-B1` hidden: "Evidence attached: 0 pin(s)", accusing passes no pin to `check()` (spy on the stored result's `pins`), and a question's Local_Narrate request and request body carry no hidden pin; scrubbing back to 380 lists the pin again.
    - _Requirements: 11.12, 13.6, 13.11, 14.2_
  - [x] 10.7 Property tests P6 and P7 in `src/ui/panels/VerdictPanel.pbt.test.tsx`
    - P6 checker decides: for any action sequence ending in `accused`, the stored result deep-equals `check(ledger, { hypothesis, pins: visiblePins, cursor })`, and the rendered verdict word, contradicting IDs and missing conditions equal it.
    - P7 verdict panel no-future: rendered at c, output equals the render from `truncated(c)` and has no ID with t > c; a result with cursor > c renders only `verdictHidden`.
    - `numRuns` 100, timeout 60 s.
    - _Requirements: 14.2, 14.9, 14.11, 20.6_
  - [x] 10.8 Property test P8 in `src/ui/panels/CoronerView.pbt.test.tsx`
    - Coroner view gating and no-future (DOM): step labels are in the DOM only under P5's condition; output equals the `truncated(c)` render; a report with cursor > c renders only `reportHidden`. `numRuns` 100, timeout 60 s.
    - _Requirements: 15.3, 15.5, 15.7, 20.6_
  - [x] 10.9 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 19.4_

- [x] 11. Scene view model and SceneSlot
  - [x] 11.1 Implement `src/ui/scene-model.ts` with example tests `src/ui/scene-model.test.ts` (Node)
    - `SceneFlags`, `SceneViewModel`, `SceneProps`, `deriveSceneViewModel` exactly as in the design: reads only `ledger.visibleAt(cursor)`, returns no IDs or summaries, imports only types from `src/sim` and `WITNESSES`, `WITNESS_NAMES`, `wallClock` from the engine barrel; no React, DOM or network.
    - Test (16.6): `beaconOn` false at 379 and true at 380; `lightsOn` true at 604 and false at 605; SPD < 1150 at 371; The Night Watch silent at 339 and not at 340; the serialized model contains no `EV-` string.
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.6_
  - [x] 11.2 Property test P17 in `src/ui/scene-model.pbt.test.ts`
    - Scene no-future: for generated seeds and cursors, `deriveSceneViewModel(ledger, c, flags)` deep-equals the result on `truncated(c)`, failing seed printed. **25** runs, each with 1–8 cursors on one seed (at most 25 `runCase` calls), timeout **180 s**.
    - _Requirements: 16.4, 16.5_
  - [x] 11.3 Implement `src/ui/panels/SceneSlot.tsx` and wire it into `InvestigationLayer` and `ColdOpen`
    - Add `data-gs-witness="<witness>"` to each witness radio in the Witness_Panel, so the scene's fallback can return focus to the matching 2D control (investigation-scene design, Interpretations item 4).
    - Default loader from `import.meta.glob('../scene/index.tsx')` (empty until the scene spec adds the file); a test-only `loader` prop; `React.lazy` around the module's named `Scene`, inside `Suspense` (fallback null) and an error boundary rendering null; renders null unless a loader exists and `canvas.getContext('webgl2')` succeeds (checked once). `InvestigationLayer` computes the model only when a loader exists.
    - Scene callback: `onSelectWitness(w)` dispatches `witnessSelected` and calls `ask({ intent: 'observe' }, w)` without moving focus; a no-op on the cold open. On the cold open, `SceneSlot` renders with phase `cold-open` only if the ledger was ready the first time the screen rendered (latched); `ColdOpen` itself reads no ledger data.
    - No scene is rendered in this spec, and nothing in the 2D layer depends on it.
    - _Requirements: 16.7, 16.8_
  - [x] 11.4 Example tests in `src/ui/panels/SceneSlot.test.tsx`
    - Null without a loader (the production glob in this repo); null with a loader but no WebGL 2 context (jsdom); with a stubbed `webgl2` context and a loader returning a test `Scene`, the component receives the model and `onSelectWitness`; a rejecting loader renders null and the rest of the layer works; `onSelectWitness('belt')` selects The Belt, asks `observe`, and leaves focus where it was; the cold-open latch (ledger loaded later → no scene on the cold open).
    - _Requirements: 16.7, 16.8_
  - [x] 11.5 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 19.4_

- [x] 12. Full-DOM no-future properties and the keyboard-only solve
  - [x] 12.1 Implement `src/ui/test-support/dom-tokens.ts` with an example test `src/ui/test-support/dom-tokens.test.ts`
    - Collects every text node and attribute value (including `aria-*`, `title`, SVG coordinates and `data-*`); extracts evidence IDs and the tokens `\d{2}:\d{2}:\d{2}` and `\d+(\.\d+)?`; `STATIC_TOKENS` from every `copy.ts` constant, the axis tick labels, the window bounds and `wallClock(c)`; `futureOnlyTokens(dom, ledger, c)` per the design, skipping `[data-player-time]` text for time tokens only (still scanned for IDs and values).
    - Test: a hand-built DOM with a future ID, a future-only value, a static token and a `data-player-time` time gives exactly the expected findings.
    - _Requirements: 20.1, 20.4_
  - [x] 12.2 Property test P18 in `src/ui/InvestigationLayer.nofuture.pbt.test.tsx`
    - Truncation equivalence: for a cursor c and a UI state reachable at c (pins including Hidden_Pins, a selected witness, questions asked at c through Local_Narrate), the Investigation_Layer DOM rendered with the full default ledger equals the DOM rendered with `truncated(c)`. The cold open is not covered (3.8).
    - The file holds only P18 and P19 and builds the ledger once at file scope. **15** generated runs plus the 15 `BOUNDARY_CURSORS` as explicit examples; timeout **180 s** per test.
    - _Requirements: 3.8, 20.1, 20.2, 20.3, 20.5_
  - [x] 12.3 Property test P19 in `src/ui/InvestigationLayer.nofuture.pbt.test.tsx`
    - DOM no-future: after generated action sequences (scrub, pin, unpin, ask, accuse, Reveal), the DOM at the resulting c contains no ID of an entry with t > c and no Future-only token (`dom-tokens.ts`), failing seed printed. **15** runs, timeout **180 s**.
    - _Requirements: 20.1, 20.4, 20.5_
  - [x] 12.4 End-to-end keyboard-only solve `src/ui/case-1.solve.scenario.test.tsx`
    - Real default ledger and committed cache through the injected `loadCase`; Séance offline stored as `on`; a `fetch` stub that throws and fails the test if called. Only `userEvent.keyboard` and `userEvent.tab`, with a `tabTo(name)` helper (Tab until the focused element has that accessible name, at most 300 presses).
    - Steps from the design: Enter on the cold open; choose "Motor overheated", Accuse, see "CONTRADICTED"; Scrubber Page Down ×5 and Right ×10 to 370, pin `EV-SPD-015610` from the SPD Readout; Right, pin `EV-SPD-015611`; Right ×9, pin `EV-STS-015620-B1` in the Alarm_Log; select The Belt, press "What do you see now?", read the testimony; choose "Conveyor jammed", Accuse, see "SUPPORTED"; find the step labels "The belt still runs at normal speed", "The belt slows: the jam begins", "The drive strains; the torque warning latches and is never acknowledged". No scene is present. Timeout **120 s**.
    - _Requirements: 14.12, 16.7, 18.1, 22.3, 22.4_
  - [x] 12.5 Checkpoint: run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run test:scenario`; all pass
    - `test:scenario` now runs the sim and engine scenario tests plus the new solve.
    - _Requirements: 19.4, 22.3_

- [ ] 13. Should items (optional)
  - Every sub-task in this group is optional (`*`) and Should priority. They are listed in the requirements' cut order: the first listed is the first to cut (25 → 23 → 24 → 27 → 26, with 26.5 before 26.1–26.4). If time is short, implement from the bottom of the list upward. Each optional task must keep every Must test, P18 and P19 green; new text that shows a player-chosen future time uses `<time data-player-time>`.
  - **Status (2026-11-22):** 13.1 to 13.12 and 13.15 are implemented and green. 13.13 and 13.14 stay unchecked, because they are measurements on the reference laptop and by hand (steps are in each task); only 26.2 was measured. So the parent task 13 stays unchecked. Where the code is: `panels/WireTapPanel.tsx` and `panels/wire-fields.ts` (13.1); `audio/audio-engine.ts`, `components/ShellControls.tsx` and `App.tsx` (13.2 to 13.4, 13.12); `panels/charts/SignalChart.tsx` and `geometry.ts` (13.5); `screens/InvestigationLayer.tsx` (13.6); `panels/TestimonyView.tsx` (13.7); `panels/VerdictPanel.tsx` (13.8); `panels/EvidenceBoard.tsx` and the `clearPins` step in `test-support/arbitraries.ts` (13.9); `panels/charts/TrendChart.tsx` (13.10); `state/reducer.ts` (13.11). Tests: `WireTapPanel.probe.test.tsx`, `App.shell.test.tsx`, `audio/audio-engine.test.ts`, `storage.test.ts`, `SignalChart.hover.test.tsx`, `SignalChart.pbt.test.tsx` (P9 hover), `InvestigationLayer.should.test.tsx`, `state/reducer.test.ts`. Existing tests changed on purpose because the behaviour changed: `CoronerView.test.tsx` confirms Reveal first, `TrendChart.test.tsx` expects one Pin control, and `InvestigationLayer.online.test.tsx` reads the newest of several testimonies. `copy.modbusException` now pads the code ("Exception 02: Illegal Data Address"), and the Should strings stay flat keys in `copy.ts` (`copy.aboutText`, `copy.reduceEffectsDescription`). P6/P7 (`VerdictPanel.pbt`) and P8 (`CoronerView.pbt`) now draw their "shown" and "hidden" branches from dedicated weighted arbitraries (`resultBranchesArb`), because a vacuity guard failed once when the generic step mix changed. Checkpoint 13.15: `typecheck`, `lint`, `npm test` (117 files, 1159 tests) and `test:scenario` (3 files, 14 tests) pass.
  - [x]* 13.1 Modbus probe in `src/ui/panels/WireTapPanel.tsx` (optional, Should 25)
    - Shown only when `CaseData.worker` exists: offset (0–65535) and quantity (1–125) fields, an FC03 request encoded in the UI from the barrel's frame types, `{ type: 'fc03', t: cursor, frame }` posted to the worker, request and reply bytes decoded as in 6.1–6.2, the exception reply "Exception 02: Illegal Data Address" for offsets outside 0–4. Tests in `src/ui/panels/WireTapPanel.probe.test.tsx` with the fake worker: normal reply, exception reply, `t` always equals the cursor, hidden on the fallback path.
    - _Requirements: 25.1, 25.2, 25.3_
  - [x]* 13.2 Audio (optional, Should 23.1)
    - Klaxon on the cold open and a short cue when stepping across an alarm, synthesized with Web Audio (no asset file), started only after a user gesture, low default volume, off by default, a Mute control in the shell. Test with a stubbed `AudioContext`: no sound before a gesture or while muted.
    - _Requirements: 23.1_
  - [x]* 13.3 Replay cold open (optional, Should 23.2)
    - Shell control, enabled only while the cursor is ≥ 605; shows the cold open, then restores the previous cursor and focus. Test: disabled at 604, restores 700 after replay.
    - _Requirements: 23.2_
  - [x]* 13.4 Reduce effects switch (optional, Should 23.3)
    - `role="switch"` with `copy.reduceEffects.description`; applies the reduced-motion behaviour regardless of the OS setting and feeds the scene flags; stored like the séance preference under a new `constants.ts` key `ghost-shift.reduce-effects` (add the key to the design). Test with throwing storage.
    - _Requirements: 23.3_
  - [x]* 13.5 Chart hover and click (optional, Should 24.1)
    - Hover at a time ≤ cursor shows that sample's value and ID; click opens its Evidence_Detail; positions after the cursor show nothing. Extend P9 so hover output at any pointer x never names an entry with t > c.
    - _Requirements: 24.1_
  - [x]* 13.6 "Return to" control (optional, Should 24.2)
    - "Return to <time>" sets the cursor to `maxVisited`; the time is in `<time data-player-time>`; shown only while `maxVisited > cursor`. Test the label and the jump; P19 stays green.
    - _Requirements: 24.2_
  - [x]* 13.7 Testimony history (optional, Should 24.3)
    - TestimonyView lists up to `TESTIMONY_PER_WITNESS` records per witness, each labelled with its cursor and hidden when later than the cursor. Test the cap and the per-record hiding.
    - _Requirements: 24.3_
  - [x]* 13.8 Reveal confirmation (optional, Should 24.4)
    - Reveal opens a `Dialog` ("This shows the full causal chain.", "Show it", "Cancel"); only "Show it" dispatches `revealRequested`. Update the keyboard solve only if it uses Reveal (it does not).
    - _Requirements: 24.4_
  - [x]* 13.9 Clear all pins (optional, Should 24.5)
    - Board control with confirmation that dispatches `pinsCleared`, emptying the whole Pin_Set including Hidden_Pins. Test, and add `pinsCleared` to `arbitraries.ts` so P3, P4 and P13 cover it.
    - _Requirements: 24.5_
  - [x]* 13.10 Keyboard pinning on trend charts (optional, Should 24.6)
    - A focusable point list or roving focus over trend points with a `PinControl` each. Test pinning `EV-TRD-VIB-*` entries by keyboard; TrendChart still renders no cursor-dependent content.
    - _Requirements: 24.6_
  - [x]* 13.11 Alarm crossing announcement (optional, Should 24.7)
    - A one-second step across an alarm entry announces its summary in the polite live region (reducer sets `announce.polite`). Test 379 → 380 announces `EV-ALM-1`'s summary; a 10-second step does not.
    - _Requirements: 24.7_
  - [x]* 13.12 About notice (optional, Should 27)
    - "About" control opening a `Dialog` with `copy.about.text`; focus in on open and back to "About" on close; no safety advice; the Simulated label stays. Test focus and text.
    - _Requirements: 27.1, 27.2, 27.3_
  - [ ]* 13.13 Manual 60 fps scrub trace (optional, Should 26.5)
    - On an A1 laptop, record a Chrome performance trace while holding an arrow key on the Scrubber and dragging across [0, 900]; check that at least 95% of frames are ≤ 16.7 ms; record the browser, machine and result in `docs/kiro-log.md`.
    - **Left unchecked: a measurement on the reference laptop (A1) that Kiro cannot make or invent.** Steps for the user:
      1. Run `npm run build`, then `npx vite preview`, and open the printed URL in Chrome at 1280×720 (a production build; the dev server adds overhead). Close other tabs and extensions, plug in the laptop, and turn off battery saver.
      2. Press Enter on the cold open so the layer shows with focus on the Scrubber.
      3. Open DevTools, Performance panel, tick "Screenshots", leave CPU throttling at "No throttling", and press Record.
      4. Hold the Right Arrow key for about 10 s (the cursor runs from 02:01:00 to 02:05:00 and stops at 900), then hold Left Arrow for about 10 s. Then drag the Scrubber thumb from the far left to the far right and back, slowly and fast, for about 10 s. Stop recording.
      5. In the Frames lane, select the whole recording and read the frame list (or use the "Frames" summary in the Summary tab). Count frames with duration ≤ 16.7 ms and divide by all frames. The pass mark is at least 95%.
      6. Record the Chrome version, the laptop model and GPU, the number of frames, the percentage, and the longest frame in `docs/kiro-log.md`. If the result is under 95%, record it as it is and note the longest tasks from the Main lane.
    - _Requirements: 26.5_
  - [ ]* 13.14 Quality budgets 26.1–26.4 (optional, Should 26)
    - [x] 26.2 (done by Kiro): `npm run build` (including `check-bundle`) on 2026-11-22: `dist/assets/testimony-cache-D0KkYV_b.js` is its own chunk (151.07 kB, 11.46 kB gzip), the initial 2D JavaScript `dist/assets/index-08f4Ub_G.js` is 330.53 kB, **105.04 kB gzip** (budget 250 KB gzip), the CSS is 2.74 kB gzip, and the PLC worker is a separate 14.57 kB chunk. `dist/` was deleted afterwards. This was measured with all Should items of group 13 included.
    - [ ] 26.1 Load time, **left for the user (reference laptop A1):**
      1. `npm run build`, `npx vite preview`, open the URL in Chrome with an empty cache (DevTools, Network, "Disable cache" on, hard reload).
      2. In the Performance panel record a page load (the reload button in the panel). With CPU throttling off, find First Contentful Paint in the Timings lane.
      3. Press Enter on the cold open as soon as it shows. Note the time from first paint until the Scrubber has focus and the panels respond to a keypress (the Scrubber moves with Left Arrow). The budget is at most 3 s from first paint.
      4. Record the browser, machine, first-paint time and time-to-interactive in `docs/kiro-log.md`. Repeat three times and record the worst.
    - [ ] 26.3 Manual accessibility check, **left for the user (needs a screen reader):**
      1. Pick Chrome plus NVDA (Windows) or VoiceOver (macOS). Note the versions.
      2. Cold open: Tab and Shift+Tab reach "Open the case file", "Unmute sound" and "Reduce effects" in a sensible order and each has a visible focus ring. The screen reader reads "ALARM", "Line 3 stopped 02:00:05", the title and "Simulated incident". ALARM is conveyed by text, not only by the beacon colour.
      3. Layer at 660 (02:01:00): walk the page with Tab only. Check that every control is reachable and has a visible focus indicator, the Scrubber announces its value and arrow, Shift+arrow, Page Up/Down, Home/End and `[` work, each panel is a named region, and alarm states in the charts, the Alarm log and the Logbook status have a text or shape cue next to the colour. Ask a witness a question and confirm the testimony text is read once from the polite live region.
      4. Verdict panel with a contradicted verdict: choose "Motor overheated", press Accuse with no pins, and confirm "CONTRADICTED" is read from the status region, focus moves to the Verdict heading, the contradicting IDs are listed with "not pinned", and Reveal asks for confirmation ("This shows the full causal chain.").
      5. Record the browser, screen reader, what was announced and any problem in `docs/kiro-log.md`.
    - [ ] 26.4 Reflow, **left for the user:** open the preview in Chrome, set the window to 1024 px wide (DevTools device toolbar, "Responsive", 1024 × 768), then set browser zoom to 200% (Ctrl and +, until the zoom shows 200%, which makes the layout width 512 CSS px). On the cold open, the layer at 660 and a contradicted verdict, check that there is no horizontal scrollbar on the page, no text is clipped or overlapped, every control is still reachable, and the charts keep their labels. Record the result in `docs/kiro-log.md`.
    - **Left unchecked:** 26.1, 26.3 and 26.4 need the reference laptop, a screen reader and a person. Only 26.2 was measured.
    - _Requirements: 26.1, 26.2, 26.3, 26.4_
  - [x] 13.15 Checkpoint (only if any task in this group was done): run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run test:scenario`; all pass
    - _Requirements: 19.4_

- [ ] 14. Final verification
  - [x] 14.1 Run the full gate
    - `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, and `npm run build` (including `check-bundle`) all pass with the dev route present in `vite.config.ts`. Delete `dist/` afterwards.
    - _Requirements: 11.13, 19.4_
  - [ ] 14.2 Manual `npm run dev` smoke check (steps for the user to run and report)
    - Status (2026-11-22, Chrome via browser automation, production preview at 1280 wide): steps 1-9 pass. Cold open text and focus correct; layer opens at 02:01:00 with focus on the Scrubber and no horizontal scroll; only same-origin requests plus one `GET /api/narrate` probe (HTML reply, "Séance unreachable"); Séance offline persists across reload with no `/api/` request; "Motor overheated" is CONTRADICTED listing `EV-SPD-015611`, `EV-STS-015620-B1`, `EV-CUR-015621`; keyboard scrub and pins work and only evidence at or before the cursor is offered; The Belt testimony cites only earlier IDs (source casebook); scrubbing back hides 2 pins, the verdict and the testimony; "Conveyor jammed" at 01:56:20 is SUPPORTED with "your pin" marks and the report stops at 01:56:20. No console errors. OPEN: step 10 (Performance trace) and step 11 (dev route) not run.
    1. Run `npm run dev` with no `NARRATE_DEV_ROUTE` set and open the printed local URL in Chrome at 1280×720.
    2. Cold open: "ALARM", "Line 3 stopped 02:00:05", "The 2:00 AM Line Stop" and "Simulated incident" are visible, and "Open the case file" has focus. Press Enter.
    3. The layer opens at 02:01:00 with focus on the Scrubber, every panel visible, and no horizontal scrollbar.
    4. In the browser's Network panel, confirm the only requests are same-origin files and one `GET /api/narrate` probe; the probe gets an HTML page, the header shows "Séance unreachable: offline testimony", and no error appears.
    5. Turn "Séance offline" on, reload, and confirm the switch stays on and no `/api/narrate` request is made.
    6. Accuse "Motor overheated" with no pins: "CONTRADICTED" lists `EV-SPD-015611`, `EV-STS-015620-B1`, `EV-CUR-015621`.
    7. Using only the keyboard, scrub to 01:56:10, pin `EV-SPD-015610`; step to 01:56:11, pin `EV-SPD-015611`; step to 01:56:20, pin `EV-STS-015620-B1` from the Alarm log; ask The Belt "What do you see now?" and read the testimony with its evidence links.
    8. Scrub back to 01:56:10: the board says "2 pin(s) hidden: later than 01:56:10" (with no ID; the 01:56:11 and 01:56:20 pins are both later), and the verdict shows "Verdict recorded at 02:01:00…". Scrub forward again and the pins return.
    9. At 01:56:20 accuse "Conveyor jammed": "SUPPORTED" and the coroner's report appear with "your pin" marks.
    10. In the Performance panel, record the page load (worker path) and confirm no main-thread task over 200 ms (2.8); record the longest task in `docs/kiro-log.md`.
    11. Optional, no model cost: stop the server, run with `NARRATE_DEV_ROUTE=on` and `NARRATE_LIVE` unset (off), turn Séance offline off, reload, and confirm the unreachable text is gone and testimony shows source "casebook" or "template" from the server. Do not set `NARRATE_LIVE=on` for this check.
    - _Requirements: 1.2, 1.3, 2.8, 3.1, 3.3, 11.13, 12.2, 13.6, 14.9, 17.7, 18.1_
  - [x] 14.3 Review coverage and close the spec
    - Confirm each requirement and property in the tables below has a passing test or a recorded manual result, mark the spec complete, and add the implementation row to `docs/kiro-log.md`.
    - **Review (2026-11-22):** P1 to P5 (state/reducer.pbt), P6 and P7 (VerdictPanel.pbt), P8 (CoronerView.pbt), P9 (SignalChart.pbt), P10 (WireTapPanel.pbt), P11 (AlarmLog.pbt), P12 (NotesPanel.pbt), P13 (EvidenceBoard.pbt), P14 and P15 (
arration/router.pbt), P16 (	ests/contract/narrate-body.pbt), P17 (scene-model.pbt), P18 and P19 (InvestigationLayer.nofuture.pbt) and P20 (data/ledger-index.pbt) each have a passing test in the 117-file, 1159-test run. Every Must requirement maps to a passing example or property test, with these gaps that no automated test can close: the browser-only parts of 1.2, 1.3, 2.8 (main-thread task under 200 ms), 3.1, 3.3, 11.13, 12.2, 13.6, 14.9, 17.7 and 18.1 are covered by the manual steps in 14.2, which is unchecked. Parent task 14 stays unchecked until the user runs 14.2 and reports.
    - _Requirements: 19.4, 22.1, 22.2_

## Correctness property coverage

| Property | Task | numRuns | Timeout |
|---|---|---|---|
| P1, P2 | 3.7 | 200 | 60 s |
| P3, P4 | 3.8 | 200 | 60 s |
| P5 | 3.9 | 200 | 60 s |
| P6, P7 | 10.7 | 100 | 60 s |
| P8 | 10.8 | 100 | 60 s |
| P9 | 6.5 (extended by optional 13.5) | 100 | 60 s |
| P10 | 7.3 | 100 | 60 s |
| P11 | 7.6 | 100 | 60 s |
| P12 | 7.8 | 100 | 60 s |
| P13 | 8.5 | 100 | 60 s |
| P14 | 9.5 | 100 | 60 s |
| P15 | 9.5 | 200 | 60 s |
| P16 | 9.6 | 200 | 60 s |
| P17 | 11.2 | 25 (1–8 cursors each) | 180 s |
| P18 | 12.2 | 15 + 15 boundary examples | 180 s per test |
| P19 | 12.3 | 15 | 180 s |
| P20 | 2.7 (extended in 6.2) | 200 | 60 s |

## Requirement coverage

Must requirements:

| Requirement | Tasks |
|---|---|
| 1.1 | 4.4, 4.5, 4.6 |
| 1.2 | 4.4, 4.5, 4.6, 10.3, 10.4, 10.5, 14.2 |
| 1.3 | 4.7, 9.3, 14.2 |
| 1.4 | 1.2 |
| 1.5 | 4.4 |
| 2.1 | 2.3, 4.5 |
| 2.2 | 2.3, 2.4 |
| 2.3 | 2.1, 2.3, 2.4 |
| 2.4 | 4.5, 4.6 |
| 2.5 | 2.3, 2.4, 4.5, 4.6 |
| 2.6 | 2.3, 2.4 |
| 2.7 | 2.2, 2.3, 2.4, 4.5 |
| 2.8 | 2.6, 14.2 |
| 2.9 | 2.2, 2.4 |
| 3.1 | 4.5, 4.6, 14.2 |
| 3.2 | 4.5, 4.6 |
| 3.3 | 4.5, 4.6, 5.1, 14.2 |
| 3.4 | 4.6 |
| 3.5 | 4.1, 4.6 |
| 3.6 | 3.1, 4.5, 4.6 |
| 3.7 | 4.1, 4.2 |
| 3.8 | 2.1, 4.6, 12.2 |
| 4.1 | 2.1, 3.2, 3.3, 3.7 |
| 4.2 | 5.1, 5.2 |
| 4.3 | 3.3, 3.7, 5.1, 5.2 |
| 4.4 | 5.1, 5.2 |
| 4.5 | 5.1, 5.2 |
| 4.6 | 2.5, 5.1, 5.2 |
| 4.7 | 2.5, 2.6, 3.3, 3.7, 5.1, 5.2 |
| 4.8 | 3.3, 3.7, 5.1, 5.2 |
| 4.9 | 3.7 |
| 4.10 | 3.7 |
| 5.1 | 6.3 |
| 5.2 | 6.2, 6.3, 6.5 |
| 5.3 | 6.1, 6.5 |
| 5.4 | 6.3, 6.4 |
| 5.5 | 6.2, 6.3, 6.4 |
| 5.6 | 6.3, 6.4 |
| 5.7 | 6.3, 6.4, 6.5 |
| 5.8 | 6.3, 6.4 |
| 5.9 | 6.3, 6.4 |
| 5.10 | 6.5 |
| 5.11 | 2.6, 6.4 |
| 6.1 | 7.1, 7.2 |
| 6.2 | 7.1, 7.2 |
| 6.3 | 7.1, 7.2 |
| 6.4 | 7.1, 7.3 |
| 6.5 | 7.1, 7.2 |
| 6.6 | 7.3 |
| 7.1 | 7.4, 7.5, 7.6 |
| 7.2 | 7.4, 7.5, 7.6 |
| 7.3 | 7.4, 7.5 |
| 7.4 | 7.4, 7.5 |
| 7.5 | 7.5 |
| 8.1 | 7.7, 7.8 |
| 8.2 | 7.7 |
| 8.3 | 4.1, 7.7 |
| 8.4 | 7.7 |
| 9.1 | 9.8, 9.9 |
| 9.2 | 3.1, 9.8, 9.9 |
| 9.3 | 9.8, 9.9 |
| 9.4 | 9.7, 9.8, 9.9 |
| 9.5 | 3.3, 3.5, 9.7, 9.9 |
| 9.6 | 9.8, 9.9 |
| 9.7 | 9.8, 9.9 |
| 9.8 | 9.8, 9.9 |
| 9.9 | 9.8, 9.9 |
| 9.10 | 3.4, 9.8, 9.9 |
| 9.11 | 4.7, 9.8, 9.9 |
| 9.12 | 9.3, 9.6 |
| 9.13 | 2.6, 9.9 |
| 10.1 | 8.2, 8.4 |
| 10.2 | 3.3, 8.2, 8.4 |
| 10.3 | 4.3, 8.2, 8.4 |
| 11.1 | 9.3, 9.4 |
| 11.2 | 9.3, 9.5, 9.10 |
| 11.3 | 2.1, 9.3, 9.4, 9.7 |
| 11.4 | 9.3, 9.4, 9.5 |
| 11.5 | 9.3, 9.4, 9.5, 9.10 |
| 11.6 | 2.1, 9.3, 9.4 |
| 11.7 | 9.3, 9.5 |
| 11.8 | 9.3, 9.4, 9.8 |
| 11.9 | 3.3, 3.5, 9.10 |
| 11.10 | 9.5 |
| 11.11 | 9.6 |
| 11.12 | 9.5, 10.6 |
| 11.13 | 1.5, 1.8, 4.7, 9.4, 14.1, 14.2 |
| 12.1 | 9.2 |
| 12.2 | 9.1, 9.2, 14.2 |
| 12.3 | 9.1, 9.2 |
| 12.4 | 9.1 |
| 12.5 | 9.2, 9.10 |
| 12.6 | 9.1, 9.2 |
| 13.1 | 4.4, 8.3 |
| 13.2 | 3.3, 3.8 |
| 13.3 | 8.1, 8.3 |
| 13.4 | 8.1, 8.3 |
| 13.5 | 3.3, 3.8, 4.4, 8.1, 8.3 |
| 13.6 | 3.3, 3.4, 3.5, 3.8, 8.1, 8.3, 10.6, 14.2 |
| 13.7 | 3.3, 8.1, 8.3, 8.5 |
| 13.8 | 3.4, 3.8, 8.1, 8.3 |
| 13.9 | 3.2, 3.8 |
| 13.10 | 8.5 |
| 13.11 | 3.8, 8.3, 10.6 |
| 14.1 | 3.1, 10.2, 10.5 |
| 14.2 | 3.3, 10.2, 10.6, 10.7 |
| 14.3 | 10.3, 10.5 |
| 14.4 | 10.3, 10.5 |
| 14.5 | 10.1, 10.3 |
| 14.6 | 10.1, 10.3, 10.5 |
| 14.7 | 10.1, 10.3, 10.5 |
| 14.8 | 3.3, 10.3, 10.5 |
| 14.9 | 3.4, 10.3, 10.5, 10.7, 14.2 |
| 14.10 | 3.3, 10.5 |
| 14.11 | 10.3, 10.7 |
| 14.12 | 3.5, 10.5, 12.4 |
| 14.13 | 3.5, 10.5 |
| 15.1 | 10.4, 10.5 |
| 15.2 | 3.3, 10.3, 10.5 |
| 15.3 | 3.9, 10.4, 10.5, 10.8 |
| 15.4 | 10.4, 10.5 |
| 15.5 | 3.4, 3.9, 10.4, 10.5, 10.8 |
| 15.6 | 3.3, 3.9, 10.5 |
| 15.7 | 3.9, 10.8 |
| 15.8 | 10.5 |
| 16.1 | 11.1 |
| 16.2 | 11.1 |
| 16.3 | 11.1 |
| 16.4 | 11.1, 11.2 |
| 16.5 | 11.2 |
| 16.6 | 11.1 |
| 16.7 | 11.3, 11.4, 12.4 |
| 16.8 | 11.3, 11.4 |
| 17.1 | 4.1 |
| 17.2 | 4.1, 4.2 |
| 17.3 | 4.2 |
| 17.4 | 4.1, 4.2 |
| 17.5 | 4.1, 4.2, 4.3, 4.6 |
| 17.6 | 3.1, 9.2 |
| 17.7 | 4.1, 14.2 |
| 18.1 | 4.3, 12.4, 14.2 |
| 18.2 | 5.1, 5.2 |
| 18.3 | 4.3, 8.3, 9.8, 9.9, 10.5 |
| 18.4 | 8.4, 9.7, 9.9, 10.2, 10.4, 10.5 |
| 18.5 | 6.4, 7.5, 9.9, 10.5 |
| 18.6 | 4.1, 4.2 |
| 19.1 | 1.1, 1.6, 1.7 |
| 19.2 | 1.6, 1.7 (UI half; the `src/scene` block and its four lint cases belong to `investigation-scene` under scene D8 and `structure.md`) |
| 19.3 | 1.4 |
| 19.4 | every checkpoint, 14.1 |
| 19.5 | 1.3 |
| 19.6 | 2.3, 4.7 |
| 20.1 | 12.1, 12.2, 12.3 |
| 20.2 | 2.5, 2.7, 12.2 |
| 20.3 | 12.2 |
| 20.4 | 12.1, 12.3 |
| 20.5 | 12.2, 12.3 |
| 20.6 | 6.5, 7.3, 7.6, 7.8, 8.5, 10.7, 10.8, 11.2 |
| 21.1 | 2.5, 2.6, 2.7, 6.2 |
| 21.2 | 6.2, 6.3, 6.6, 9.11 |
| 22.1 | 4.6, 5.2, 8.3, 9.1, 9.2, 9.9, 9.10, 10.5, 10.6 |
| 22.2 | 3.6, 3.7, 3.8, 3.9, 6.5, 7.3, 7.6, 7.8, 8.5, 9.5, 9.6, 10.7, 10.8, 11.2, 12.2, 12.3, 2.7 |
| 22.3 | 12.4, 12.5 |
| 22.4 | 2.2, 12.4 |

Should requirements (all optional):

| Requirement | Tasks |
|---|---|
| 23.1 | 13.2 |
| 23.2 | 13.3 |
| 23.3 | 13.4 |
| 24.1 | 13.5 |
| 24.2 | 13.6 |
| 24.3 | 13.7 |
| 24.4 | 13.8 |
| 24.5 | 13.9 |
| 24.6 | 13.10 |
| 24.7 | 13.11 |
| 25.1–25.3 | 13.1 |
| 26.1–26.4 | 13.14 |
| 26.5 | 13.13 |
| 27.1–27.3 | 13.12 |
