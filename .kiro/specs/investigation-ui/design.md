# Design Document: investigation-ui

## Overview

The 2D investigation layer is a React 19 + TypeScript single-page app. One `useReducer` holds all UI state. The Ledger is built once (PLC worker first, main thread as fallback) and turned into a precomputed per-second index, so a cursor change is a few array lookups plus four string joins. Every panel reads Ledger data only through index accessors bounded by the cursor. Accusations and Reveal call `check()` and `reveal()` inside the reducer. Questions go through a Narration_Router that tries `POST /api/narrate` only when the endpoint is known to be available and the player has not chosen Séance offline, validates every live reply on the client, and otherwise answers with Local_Narrate.

Ground truth: `requirements.md` (approved), `product.md`, `tech.md`, `structure.md`, `register-map.md`, `grounding.md`, `#case-1`, and the code listed under Consumed code.

### Consumed code (read for this design)

| Module | What the UI uses |
|---|---|
| `src/sim/index.ts` | `runCase`, `ledgerFromEntries`, `serializeLedger`, evidence types; after D2: `decodeRequest`, `decodeResponse`, `toHex`, `Fc03*`, `WorkerRequest`, `WorkerResponse` |
| `src/sim/plc/plc.worker.ts`, `worker-handler.ts`, `worker-protocol.ts` | `load` → `{ type: 'loaded', entries, wireTap }` or `{ type: 'error', message }`; `fc03` (Should 25 only) |
| `src/sim/historian/ledger.ts` | `visibleAt`/`wireTapAt` are binary-search slices over frozen arrays; `byId` is a Map |
| `src/sim/historian/summary.ts` | Fixed-format `summary` strings, shown verbatim |
| `src/sim/modbus/codec.ts`, `frames.ts` | `decodeRequest`/`decodeResponse` return `Result<…, ModbusDecodeError>`; `toHex` gives lowercase space-separated bytes. The `Fc03*` types live in `frames.ts`, not `codec.ts` |
| `src/engine/index.ts` | `check`, `reveal`, `narrate`, `validateResponse`, `parseTestimonyCache`, `HYPOTHESIS_IDS`, `BAD_PINS_MESSAGE` and types; after D2: `CASE_1_ENGINE`, `WITNESSES`, `WITNESS_NAMES`, `SIGNALS_BY_WITNESS`, `QUESTION_INTENTS`, `formatValue`, `wallClock`, `effectiveVerdict` |
| `src/engine/checker/check.ts`, `h1.ts`, `h2.ts`, `h3.ts` | Coroner step labels (fixed strings), H2 contradiction ID kinds (trend IDs and/or an SPD pair), H3 `missingEvidence` order a, b, c with at most one candidate |
| `src/engine/narrator/narrate.ts`, `input-builder.ts` | Silent iff the witness has no own entry in `visibleAt(cursor)`; free text is cleaned and limited to 200 characters by the engine |
| `api/_lib/request.ts`, `handler.ts`, `api/narrate.ts` | Body contract (exact keys, pins ≤ 64 matching `^EV-[A-Z0-9-]{1,24}$`, question text ≤ 400, body ≤ 4096 bytes); `GET` returns JSON 405 before any work; `handleNarrate(request, { clientId, env })` |
| `eslint.config.js`, `vite.config.ts`, `tsconfig.*.json`, `package.json`, `scripts/lint-rules.test.ts`, `scripts/check-bundle.ts` | Current bans, Vitest config, typecheck split, bundle rules |

## Assumptions (measured)

**A2 · Ledger build cost, measured 2026-11-21.** A throwaway script under the OS temp directory (not in the repo) ran with `tsx` on Node v26.4.0, on this development machine: Intel Core i7-8565U (2018, 15 W, 4 cores). This CPU is slower than the A1 reference class, so the numbers are an upper bound for A1.

| Measurement | Result |
|---|---|
| `runCase('case-1', CASE_1_DEFAULT_SEED)`, 5 runs | 349, 299, 283, 362, 301 ms (median 301 ms) |
| `createWorkerHandler()({ type: 'load', … })` | 279 ms |
| `loaded` message size, `v8.serialize` (the structured-clone wire format) | entries 691 760 B, wireTap 114 848 B, whole message 806 641 B (≈ 788 KiB) |
| `JSON.stringify(entries)` | 780 196 characters |
| `structuredClone(loaded message)` round trip | 12 ms |
| `ledgerFromEntries(entries, wireTap)` on the clone | 6 ms |
| Counts | 5475 entries; 1381 wire-tap records (480 trend polls with t < 0, 901 window polls with unique t = 0…900); request 12 B, response 19 B |

Consequences: the worker path costs the main thread about 20 ms for deserialization and rebuild, plus the index build (measured 2026-11-21 with a throwaway `tsx` script on the same machine: 7 consecutive runs of `buildLedgerIndex` on the default ledger took 1.4, 1.2, 1.2, 2.0, 1.0, 1.0 and 0.6 ms, first run 1.4 ms; this excluded the chart geometry; re-measured 2026-11-22 with task 6.2's geometry included, same machine and method, 7 consecutive runs took 4.3, 2.8, 2.8, 2.8, 1.8, 2.7 and 1.4 ms, first run 4.3 ms), well under the 200 ms limit of 2.8. The main-thread fallback blocks once for about 300 ms, which is acceptable for a failure path that paints the loading state first.

Default-seed value ranges used to choose the fixed chart axes (checked by a unit test, never read at runtime): CUR raw 0–392, TMP 649–1181, SPD 0–1203, VIB 24–1419; trend VIB 204–216, trend TMP 649–651.

## Decisions

| # | Decision | Reason / alternative rejected |
|---|---|---|
| U1 | One reducer at the `App` level owns boot, investigation and network state. The loaded case (`ledger`, `index`, `cache`) is stored in state, so the reducer stays a pure `(state, action) → state` function that can call `check()` and `reveal()`. | A reducer created per ledger, or a context-held ledger, would make property tests drive two objects. |
| U2 | Precomputed `LedgerIndex` (per-second arrays, per-signal point strings). Every accessor takes the cursor and returns only data with t ≤ c. This is how 20.2 and 21.1 coexist: an accessor is a cached view of `visibleAt(c)`/`wireTapAt(c)`, and P20 proves the full and truncated ledgers give identical accessor results. | Calling `visibleAt(c)` per panel per frame copies up to 5475 entries several times per frame. |
| U3 | Charts draw a `<polyline>` built by joining precomputed `"x,y"` strings for t ≤ c. Out-of-band markers are one `<path>` per direction per chart, built the same way. | Clipping a full path would put future coordinates in the DOM (20.1). One SVG node per marker would mean ~500 nodes per chart. |
| U4 | Worker timeout 10 000 ms; probe timeout 3000 ms; live request timeout 9000 ms. | Worker: about 30× the measured 0.3 s, so it only fires when the worker is stuck. Live: the server makes at most two 4 s model attempts, so 9 s covers a slow but valid answer and stays within the 10 s cap of 11.6. |
| U5 | The endpoint probe runs once per session: at startup if Séance_Offline is off, otherwise the first time the player turns it off. | Reconciles 11.3 with 22.3 (the keyboard solve runs with Séance offline on and a `fetch` that fails the test if called). A player who stays offline never touches the network. |
| U6 | The scene attaches with no `src/ui` edit: `SceneSlot` discovers `src/scene/index.tsx` with `import.meta.glob('../scene/index.tsx')` (lazy, compiled to a dynamic `import()`), which yields nothing until that file exists. The module exports a named component `Scene: (props: SceneProps) => JSX.Element`, and `SceneSlot` wraps the module's named `Scene` export with `React.lazy`. No UI file passes a loader in production code. Tests pass a `loader` prop. | A loader constant in a UI file would make the scene spec edit a UI-owned file. `tech.md` allows default exports only for route or page components, so the export is named. |
| U7 | The request-shape property (11.11) lives in a new root folder, `tests/contract/narrate-body.pbt.test.ts`. A dedicated lint block lets that folder import `src/ui/narration/request-body.ts` and `api/_lib/request.ts` and nothing else outside `src/sim`, `src/engine` and `src/ui/test-support`. | `src/ui` may not import `api/` (19.1); `api/` and `scripts/` may not import UI code and are owned by `investigation-engine`. Needs a `structure.md` entry (Prerequisites). |
| U8 | Custom roving-tabindex `RadioGroup` (witnesses, hypotheses) and a custom focus-trapped `Dialog`. | Native radio arrow keys and `<dialog>.showModal()` are not reliably simulated in jsdom, and the keyboard-only solve must run there. |
| U9 | No font files. Data uses a system monospace stack; notes use a system handwritten stack with a sans-serif fallback. | A7 allows system fonts; adds no asset or license notice. |
| U10 | The H1 contradicted text has two fixed variants, chosen by whether a high TMP sample is visible at the Accusation_Cursor. | At cursor 380 the winding has not heated yet; "before the winding temperature rose" would hint at the future. The 660 demo shows the required sentence. |
| U11 | Reveal is part of the verdict details, so it is rendered only while the Effective_Verdict exists (cursor ≥ Accusation_Cursor). | 14.9 forbids rendering verdict details while hidden; Reveal from a hidden verdict would show a report beside a hidden verdict. |
| U12 | The dev route for `/api/narrate` is an opt-in, serve-only Vite plugin inside `vite.config.ts` (see Local dev route). | Keeps 11.13's default offline `npm run dev` and puts no server code in the client graph. |

### Requirement interpretation to confirm

**20.4 versus 14.9, 15.5 (and Should 24.2).** "Verdict recorded at 02:01:00…" at cursor 370 contains 02:01:00, which is the Wall_Clock_Label of future entries (`EV-NOTE-3` and every sample at t=660), so a literal reading of 20.4 fails whenever the player accuses and then scrubs back. The time is the player's own action (20.2 lists player actions as an allowed input) and reveals no evidence. Design: these hiding messages (and the Should "Return to" label) wrap the time in `<time data-player-time>`. The P19 token scan skips the text of `[data-player-time]` elements for Wall_Clock_Label tokens only; it still scans them for evidence IDs and value tokens. P18 (truncation equivalence) covers them unchanged. If you prefer a strict reading, the alternative is a requirements change that drops the time from 14.9 and 15.5.

## Prerequisites (before any `src/ui` task)

1. **D2 barrel additions (export-only, owned by `incident-sim` and `investigation-engine`).**

   `src/sim/index.ts` appends:
   ```ts
   export { decodeRequest, decodeResponse, toHex } from './modbus/codec';
   export type { Fc03Request, Fc03Response, Fc03Exception } from './modbus/frames';
   export type { WorkerRequest, WorkerResponse } from './plc/worker-protocol';
   ```
   `src/engine/index.ts` appends:
   ```ts
   export { CASE_1_ENGINE } from './case-1';
   export { WITNESSES, WITNESS_NAMES, SIGNALS_BY_WITNESS } from './witnesses';
   export { QUESTION_INTENTS } from './narrator/intents';
   export { formatValue, wallClock } from './format';
   export { effectiveVerdict } from './narrator/types';
   ```
   No other line changes. Both specs' existing tests must pass unchanged.
2. **`structure.md`**: done. It lists `tests/contract/` in the layout and gives it to `investigation-ui` (U7).
3. **`index.html`** (UI-owned): add `<noscript>` with the copy-table text. It already has `lang="en"`, the title and the viewport meta tag.

## Architecture

```mermaid
flowchart TB
  main[main.tsx] --> App
  App -->|boot| LoadCase[data/load-case.ts]
  LoadCase -->|postMessage load| Worker[sim/plc/plc.worker.ts]
  LoadCase -.fallback.-> RunCase[runCase on main thread]
  LoadCase -->|dynamic import| Cache[testimony-cache.json chunk]
  App --> Reducer[state/reducer.ts]
  Reducer --> Check[engine check / reveal]
  App --> ColdOpen & Loading & Layer[InvestigationLayer]
  Layer --> Panels[panels/*]
  Panels --> Index[data/ledger-index.ts accessors (t ≤ c)]
  Panels --> Selectors[state/selectors.ts]
  Layer --> Q[narration/use-questions.ts]
  Q --> Router[narration/router.ts]
  Router -->|POST, validated| API[/api/narrate/]
  Router -->|fallback| Narrate[engine narrate, no provider]
  Layer --> SceneSlot -.lazy glob.-> Scene[src/scene/index.tsx (future)]
```

### Module layout (`src/ui`)

| Path | Contents |
|---|---|
| `src/main.tsx` | `createRoot(#root).render(<StrictMode><App deps={createBrowserDeps()} /></StrictMode>)`; imports `theme/app.css` |
| `App.tsx` | Boot phases, reducer, probe trigger, context providers |
| `app-deps.ts` | `AppDeps` (`loadCase`, `fetch`, `preferences`, `sceneLoader?`) and `createBrowserDeps()`; `loadCase` is memoized per page so StrictMode's double effect cannot build twice (2.1) |
| `constants.ts` | `INITIAL_CURSOR = 660`, `WINDOW_END_T = 900`, `MAX_PINS = 64`, `MAX_QUESTION_CHARS = 200`, `WORKER_TIMEOUT_MS = 10_000`, `PROBE_TIMEOUT_MS = 3_000`, `LIVE_TIMEOUT_MS = 9_000`, `SEANCE_STORAGE_KEY = 'ghost-shift.seance-offline'`, `REDUCE_EFFECTS_STORAGE_KEY = 'ghost-shift.reduce-effects'` (Should 23.3), `TESTIMONY_PER_WITNESS = 3` |
| `copy.ts` | Every player-facing string and template function (Copy table) |
| `scene-model.ts` | `SceneViewModel`, `SceneFlags`, `SceneProps`, `deriveSceneViewModel` (pure, no React) |
| `storage.ts` | `createPreferenceStore(getStorage)` |
| `data/load-case.ts` | `loadCase(deps)`: ledger and cache in parallel |
| `data/plc-worker.ts` | `createPlcWorker()` (the only `new Worker(new URL(…))`) |
| `data/ledger-index.ts` | `buildLedgerIndex(ledger)` and accessors |
| `state/state.ts`, `state/actions.ts`, `state/reducer.ts`, `state/selectors.ts` | State model |
| `narration/request-body.ts` | `buildNarrateBody(state, caseData, question, witness?)` and `buildNarrateRequest(...)` (the Local_Narrate input with the same pins, so 11.12 is checked in one place) |
| `narration/accept-reply.ts` | `acceptLiveReply(json, request, ctx)` (11.4) |
| `narration/router.ts` | `probeEndpoint`, `routeQuestion` |
| `narration/use-questions.ts` | Hook: sequence numbers, abort, dispatch |
| `theme/tokens.ts`, `theme/contrast.ts`, `theme/app.css` | Colour tokens, contrast pairs, CSS using `var(--gs-*)` only |
| `a11y/LiveRegions.tsx`, `a11y/RadioGroup.tsx`, `a11y/Dialog.tsx`, `a11y/use-reduced-motion.ts`, `a11y/VisuallyHidden.tsx` | Accessibility primitives |
| `components/PinControl.tsx`, `EvidenceLink.tsx`, `PanelBoundary.tsx`, `SimulatedLabel.tsx`, `Panel.tsx`, `PlayerTime.tsx` | Shared pieces; `PlayerTimeText` renders a copy template with the player's own time in `<time data-player-time>` |
| `screens/ColdOpen.tsx`, `LoadingScreen.tsx`, `InvestigationLayer.tsx` | Screens |
| `panels/Scrubber.tsx`, `EventList.tsx` | Timeline |
| `panels/charts/axes.ts`, `geometry.ts`, `SignalChart.tsx`, `TrendChart.tsx` | Charts |
| `panels/WireTapPanel.tsx`, `panels/wire-fields.ts` | Wire tap |
| `panels/AlarmLog.tsx`, `StatusPanel.tsx`, `NotesPanel.tsx`, `status-word.ts` | Logbook and notes; `status-word.ts` is the only source of the status bits at the cursor (status-word rule) |
| `panels/WitnessPanel.tsx`, `TestimonyView.tsx` | Questioning |
| `panels/EvidenceBoard.tsx`, `EvidenceDetail.tsx` | Pins |
| `panels/AccusationPanel.tsx`, `VerdictPanel.tsx`, `verdict-copy.ts`, `CoronerView.tsx` | Accusation, verdict, report |
| `panels/SeanceSwitch.tsx`, `panels/SceneSlot.tsx` | Shell controls, scene slot |
| `test-support/setup.ts`, `ledgers.ts`, `render.tsx`, `arbitraries.ts`, `fake-worker.ts`, `fake-fetch.ts`, `layer.ts` (keyboard scrub, pin and accuse helpers), `dom-tokens.ts` | Test helpers (never imported by app code; enforced by a lint pattern) |

### Component tree

```
App
├─ ColdOpen                          (phase cold-open)
│  └─ SceneSlot                      (phase cold-open, Should; only when the ledger is already loaded)
├─ LoadingScreen                     (phase loading | load-error; Retry)
└─ InvestigationLayer                (phase investigation)
   ├─ header: title · SimulatedLabel · SeanceSwitch (+ unreachable text)
   ├─ SceneSlot                      (renders null in this spec)
   ├─ Scrubber · EventList
   ├─ column A: SignalChart ×4 (CUR, TMP, SPD, VIB) · TrendChart ×2 (VIB, TMP)
   ├─ column B: WireTapPanel · AlarmLog · StatusPanel · NotesPanel
   ├─ column C: WitnessPanel · TestimonyView · EvidenceBoard ·
   │            AccusationPanel · VerdictPanel (SimulatedLabel) · CoronerView (SimulatedLabel)
   ├─ EvidenceDetail (Dialog, when open)
   └─ LiveRegions (polite, verdict)
```

Each panel is wrapped in `PanelBoundary` (a class component, because React error boundaries require one), which renders `copy.panelError` in place of the panel (1.5). Landmarks: `header` (banner), `main`, and each panel is `<section aria-labelledby>` with an `h2` (1.1).

Layout: CSS grid. At ≥ 1280 px three columns (`minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1fr)`), each scrolling vertically on its own, with the scrubber spanning the top. At < 1180 px two columns, at < 760 px one. No fixed widths, so 200% zoom reflows (17.7, 26.4).

## Data loading

### `loadCase(deps): Promise<CaseData>`

```ts
interface CaseData { ledger: EvidenceLedger; index: LedgerIndex; cache: TestimonyCache | null }
interface LoadDeps {
  createWorker: () => Worker | null;         // null when Worker is undefined
  buildOnMainThread: () => EvidenceLedger;   // () => runCase('case-1', CASE_1_DEFAULT_SEED).ledger
  importCache: () => Promise<unknown>;       // () => import('…/testimony-cache.json').then(m => m.default)
  afterPaint: () => Promise<void>;           // rAF then setTimeout(0)
  workerTimeoutMs: number;                   // WORKER_TIMEOUT_MS
}
```

1. Start `importCache()` and the ledger path at once (26.2). The cache result goes through `parseTestimonyCache`; a rejected import or a parse error gives `cache: null` with no message (2.6).
2. Worker path: `createWorker()`; if null, go to the fallback. Post `{ type: 'load', caseId: 'case-1', seed: CASE_1_DEFAULT_SEED }`. Resolve on `loaded` with `ledgerFromEntries(entries, wireTap)`. Fall back on: `error` reply, `worker.onerror`, `onmessageerror`, `ledgerFromEntries` throwing, or no reply within `workerTimeoutMs` (then `worker.terminate()`).
3. Fallback: `await afterPaint()`, then `buildOnMainThread()` (2.3).
4. If both fail, reject; `App` shows `copy.loadError` and Retry, which clears the memo and calls `loadCase` again (2.5).
5. `buildLedgerIndex(ledger)` runs once on success.

The worker stays alive after `loaded` and is kept in `CaseData.worker?` for the Should Modbus probe (25); with the fallback there is no worker and the probe is not rendered.

`createBrowserDeps().loadCase` wraps this in a module-level promise memo. Tests inject `loadCase: () => Promise.resolve(caseData)` (2.7). `data/plc-worker.ts`:

```ts
export function createPlcWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  try { return new Worker(new URL('../../sim/plc/plc.worker.ts', import.meta.url), { type: 'module' }); }
  catch { return null; }
}
```

### `LedgerIndex`

Built once, all arrays frozen. `t` indexes are 0…900.

| Field | Type | Accessor (all c-bounded) |
|---|---|---|
| `samples[code]` for CUR, TMP, SPD, STS, VIB | `(SampleEntry \| undefined)[901]` | `sampleAt(code, c)` → `samples[code][c]` |
| `geometry[code]` for the 4 charts | `{ pts: string[901]; above: string[901]; below: string[901] }` | `linePoints(code, c)`, `markers(code, dir, c)` (see Charts) |
| `trend` | VIB and TMP trend entries (all t < 0), geometry, lowest/highest entry (earliest on ties) | constant (always visible) |
| `events` | alarm, status-change and note entries with t ≥ 0, sorted by (t, ledger order) | `eventsUpTo(c)`, `previousEventT(c)` (largest t < c, or null) |
| `logRows` | alarm and status-change entries with t ≥ 0 | `logRowsUpTo(c)` |
| `alarms` | alarm entries | `alarmsUpTo(c)` |
| `notes` | all note entries | `notesUpTo(c)` (t < 0 always included) |
| `tap` | `(WireTapRecord \| undefined)[901]` from records with t ≥ 0 | `pollAt(c)` → `tap[c]` |
| `firstOwnT[witness]` | earliest t of an entry with that witness, or `Infinity` | `isSilent(w, c)` → `firstOwnT[w] > c` |
| `tOf(id)` | `ledger.byId(id)?.t` | `isVisible(id, c)` → defined and ≤ c |

`…UpTo(c)` use a binary-search upper bound and return a frozen slice cached per (list, c) in a one-entry memo, so repeated reads in one render are free. P20 checks every accessor against an index built from `Truncated_Ledger(c)`.

## State model

### `UiState`

```ts
interface UiState {
  coldOpenDismissed: boolean;
  load: { status: 'loading' } | { status: 'ready'; data: CaseData } | { status: 'error' };
  cursor: number;                          // integer in [0, 900], starts at INITIAL_CURSOR
  maxVisited: number;                      // Should 24.2
  pinSet: readonly EvidenceId[];           // insertion order, unique, ≤ 64; Cursor actions never touch it
  selectedWitness: Witness;                // 'drive'
  selectedHypothesis: HypothesisId | null;
  pending: { seq: number; witness: Witness; cursor: number } | null;
  testimony: readonly TestimonyRecord[];   // newest first, ≤ 3 per witness
  current: { seq: number; result: CheckerResult } | null;   // Current_Result
  checkerError: string | null;
  revealed: { forSeq: number; report: CoronerReport } | null;
  hintsShown: readonly H3Condition[];      // reset by each accusation
  detail: { id: EvidenceId } | null;
  seanceOffline: boolean;
  endpoint: 'unknown' | 'available' | 'unavailable';  // Endpoint_Available === 'available'
  probeStarted: boolean;
  consecutiveFailures: number;
  announce: { polite: Announcement | null; verdict: Announcement | null };
  seq: number;                             // monotonically increasing action counter for results and announcements
}
type TestimonyRecord = { seq: number; witness: Witness; cursor: number; body: Narration | { kind: 'no-answer' } };
type Announcement = { seq: number; text: string };
```

Phase is derived: not dismissed → `cold-open`; dismissed and `loading` → `loading`; `error` → `load-error`; `ready` → `investigation`.

### Actions and reducer rules

| Action | Rule |
|---|---|
| `coldOpenDismissed` | Sets the flag. |
| `loadSucceeded { data }` / `loadFailed` / `retryRequested` | Set `load`. |
| `cursorSet { t }` | `t = clamp(round(t), 0, 900)`; if unchanged return the same state object. Updates `maxVisited`. Computes the hidden-pin count before and after; if it changed to a non-zero n, sets `announce.polite = copy.hiddenPins(n, wallClock(t))`. Closes `detail` if its entry is now later than the cursor. |
| `cursorStepped { delta }` | `cursorSet(cursor + delta)`. |
| `previousEvent` | `index.previousEventT(cursor)`; no-op when null. |
| `eventJump { t }` | Ignored unless `t ≤ cursor` (4.8, 4.10). |
| `pin { id }` | Applied only if `tOf(id)` is defined and ≤ cursor, `id ∉ pinSet`, and `pinSet.length < 64` (13.2, 13.5). |
| `unpin { id }` | Applied only if `id ∈ pinSet` and `isVisible(id, cursor)`, so a Hidden_Pin cannot be unpinned (13.7). |
| `pinsCleared` (Should 24.5) | Empties `pinSet`. |
| `witnessSelected { witness }` | Sets the selection. |
| `questionSent { seq, witness, cursor }` | Sets `pending`. |
| `narrationReceived { seq, body, live }` | Updates `consecutiveFailures` from `live` (`ok` → 0, `failed` → +1, `skipped`/`aborted` → unchanged); at 2 sets `endpoint: 'unavailable'` (11.9). Records the testimony and announces it only if `seq === pending?.seq` (9.5), then clears `pending`. |
| `probeStarted` / `probeFinished { available }` | Probe bookkeeping (U5). |
| `seanceToggled` | Flips `seanceOffline`; the persisting effect writes it (12.3). |
| `hypothesisSelected { h }` | Sets the selection. |
| `accused` | Runs `check(ledger, { hypothesis, pins: visiblePins, cursor })`. On success: `current = { seq, result }`, `revealed = null`, `hintsShown = []`, `checkerError = null`, `announce.verdict = copy.verdictAnnouncement(…)`. On `CheckerInputError`: `checkerError` = `BAD_PINS_MESSAGE` for `BAD_PINS`, else its `message`; `current` and `pinSet` unchanged (14.8). |
| `revealRequested` | Requires `current` and `cursor ≥ current.result.cursor` (U11). Runs `reveal(ledger, current.result, cursor)`; on success `revealed = { forSeq: current.seq, report }`. |
| `hintShown { condition }` | Adds to `hintsShown`. |
| `detailOpened { id }` / `detailClosed` | Opens only if `isVisible(id, cursor)` (10.2). |

Actions that need the case data are ignored while `load.status !== 'ready'`.

### Derived selectors (`state/selectors.ts`)

All are pure functions of `(state, index)`; components call them through `useMemo` keyed on the fields they read.

| Selector | Definition |
|---|---|
| `visiblePins` | `pinSet` filtered by `isVisible(id, cursor)`, sorted by (t, ID). This is Visible_Pins; it is recomputed in the same render as any cursor change (13.6, 13.8). |
| `hiddenPinCount` | `pinSet.length − visiblePins.length` |
| `effectiveResult` | `current` when `current.result.cursor ≤ cursor`, else null (Effective_Verdict) |
| `verdictContext` | `effectiveVerdict({ verdict: current && { hypothesis, verdict, accusationCursor }, cursor })` |
| `shownReport` | `revealed` (if `revealed.forSeq === current.seq`) else `current.result.report` (supported only); null when its `cursor > cursor` (15.5, 15.7) |
| `shownTestimony(witness)` | Records for the witness; those with `cursor > state.cursor` are replaced by the hidden placeholder (9.10) |
| `effectiveOffline` | `seanceOffline \|\| endpoint !== 'available'` |

### Keeping cursor changes cheap

- The cursor lives in the reducer; `Scrubber` dispatches. `InvestigationLayer` passes each panel only the props it needs. Panels are `React.memo`.
- Cursor-independent panels receive no cursor prop and stable props: `TrendChart`, `WitnessPanel`'s list and intent buttons, `SeanceSwitch`, `SceneSlot` (null), the hypothesis `RadioGroup`. `dispatch` is stable. 21.2 is tested with React `<Profiler>` render counts.
- Cursor-dependent work per frame: four `pts.slice(0, c + 1).join(' ')` calls (≤ 901 short strings each), eight marker joins, a handful of array lookups, and slices of at most 7 events.

## Screens and panels

### Cold open (Requirement 3)

- Static text from `copy.coldOpen`: "ALARM" with a beacon icon, "Line 3 stopped 02:00:05", "The 2:00 AM Line Stop", "Simulated incident", button "Open the case file" (focused on mount).
- Dismiss: the button (Enter or Space on it), plus a `keydown` listener on `document` for Escape, Enter and Space while the cold open is mounted. No minimum time.
- Beacon: a CSS rotation of a gradient wedge with a 2 s period, which passes the viewer once per 2 s, below the three-flashes-per-second limit (3.7). Under Reduced_Motion the beacon is static (3.5).
- After dismissal: `ready` → Investigation_Layer with cursor 660 and focus moved to the Scrubber in an effect; `loading` → LoadingScreen, then the same (3.3, 3.4). Nothing on the cold open reads the ledger (3.6).
- Scene (Should): `SceneSlot` renders on this screen with phase `cold-open` only when `load.status === 'ready'` the first time the screen renders (latched, so a late load does not make the scene appear). Otherwise the cold open stays 2D. `ColdOpen` itself still reads no ledger; only the scene model derivation does, at `INITIAL_CURSOR`. The scene offers no selectable part in this phase, so its `onSelectWitness` is a no-op here. See Scene model and SceneSlot.

### Loading screen (Requirement 2)

`role="status"` text "Loading the case file…" and the Simulated label. On error: `copy.loadError`, a Retry button, and no investigation panels.

### Scrubber (Requirement 4)

- Element: `div role="slider" tabIndex=0 aria-label="Scrub time" aria-valuemin=0 aria-valuemax=900 aria-valuenow={c} aria-valuetext={wallClock(c)}`, with the time as visible text and the window bounds 01:50:00 and 02:05:00 as Static_Text.

| Key (Scrubber focused) | Effect |
|---|---|
| Left, Down | −1 s |
| Right, Up | +1 s |
| Shift + any arrow | ±10 s |
| Page Down / Page Up | −60 s / +60 s |
| Home / End | 0 / 900 |
| `[` | Previous event |

All keys call `preventDefault`. Single-key shortcuts are bound on the slider element only (18.2).
- Buttons: "−1 s", "+1 s", "Previous event" (disabled when none).
- Pointer: `pointerdown` on the track calls `setPointerCapture`; `pointermove` stores `round((x − left) / width × 900)` in a ref; one `requestAnimationFrame` callback per frame dispatches `cursorSet` if the value changed; `pointerup`/`pointercancel` flush and release (4.5).
- Event list (`EventList`): `index.eventsUpTo(c)` as buttons "HH:MM:SS · summary"; activation dispatches `eventJump`. There is no "next event" control (4.8).

### Charts (Requirement 5)

**Geometry.** `viewBox="0 0 920 160"`, uniform scaling. Plot x = 10 + t (t = 0…900), plot y from 10 to 150. `y(raw) = 150 − 140 × (clamp(raw, lo, hi) − lo) / (hi − lo)`, rounded to 0.1. A clamped value keeps its out-of-band marker; the Readout always shows the real value.

**Fixed axis ranges** (`panels/charts/axes.ts`, Static_Text, raw units):

| Chart | Axis lo–hi (raw) | Engineering units | Ticks | Band (`CASE_1_BANDS`) |
|---|---|---|---|---|
| CUR | 0–450 | 0–45.0 A | 0, 10, 20, 30, 40 A | 100–140 |
| TMP | 400–1300 | 40.0–130.0 °C | 50, 75, 100, 125 °C | 630–670 |
| SPD | 0–1500 | 0–1500 rpm | 0, 500, 1000, 1500 rpm | 1150–1250 |
| VIB | 0–1600 | 0–16.00 mm/s RMS | 0, 4, 8, 12, 16 mm/s | 180–240 |
| Trend VIB | 100–300 | 1.00–3.00 mm/s RMS | 1, 2, 3 mm/s | 180–240 |
| Trend TMP | 550–750 | 55.0–75.0 °C | 55, 65, 75 °C | 630–670 |

A unit test asserts the default-seed values fit these ranges (documented in A2). Nothing at runtime derives a range from the ledger (5.3).

**Per chart, at cursor c:**
- Band: a `rect` filled with `bandFill` plus two dashed `line`s in `bandEdge` at lo and hi, and the text "normal" at the right edge (5.4).
- Data: `<polyline points={linePoints(code, c)}>` in the signal's line colour, 2 px, `vector-effect: non-scaling-stroke` (5.2).
- Out-of-band markers: `above` holds `"M x y-4 l3 5 h-6 z"`-style up-triangles and `below` down-triangles for each out-of-band sample; two `<path>`s in `marker` colour (5.5).
- Alarm markers: for each `alarmsUpTo(c)` a vertical `line` in `alarmMarker` colour, dashed, with a text label from the ID without `EV-` ("ALM-1"); alarms with the same t share one line labelled "ALM-2, ALM-3" (5.7).
- Cursor line at x = 10 + c in `cursor` colour.
- Readout (HTML below the SVG): `formatValue(code, raw)` + unit, band status text, the ID, and a Pin_Control (5.6). Band status: `raw < lo` "below normal", `raw > hi` "above normal", else "normal".
- Accessible name: the SVG has `role="img"` and `aria-labelledby` pointing at the chart title and the Readout, so the value and band status are read without the plot (5.8). The plot itself has no other text alternative.

**Trend charts** (5.9): same band rendering, all points (always visible), no cursor line, and a visible text summary from `copy.trendSummary(lowest, highest)`.

### Wire tap (Requirement 6)

`index.pollAt(c)` gives the Cursor_Poll (6.4). Byte groups (`wire-fields.ts`):

| Frame | Fields (byte offsets) |
|---|---|
| Request (12 B) | Transaction ID 0–1 · Protocol ID 2–3 · Length 4–5 · Unit ID 6 · Function code 7 · Starting address 8–9 · Quantity 10–11 |
| Response (19 B) | Transaction ID 0–1 · Protocol ID 2–3 · Length 4–5 · Unit ID 6 · Function code 7 · Byte count 8 · Register values 9–18 (5 × 2) |

Each group renders `toHex(bytes.subarray(a, b + 1))` as selectable monospace text with its label. `decodeRequest`/`decodeResponse` feed an HTML table: Address (40001 + offset), Signal (CUR, TMP, SPD, STS, VIB), Raw (decimal), Value (`formatValue` + unit; STS as the names of set bits, or "none") (6.2, 6.5). A decode failure, an exception reply, or a response with a register count ≠ 5 shows the raw hex and "Malformed frame" (6.3); an exception reply also shows its code with `copy.modbusException`.

### Alarm log, status panel, notes (Requirements 7, 8)

- **AlarmLog:** `index.logRowsUpTo(c)` as a table (Time, ID, Entry, Pin). The `EV-ALM-1` row gets the "LATCHED · NOT ACKNOWLEDGED" tag while bit 1 is set in the status word at c from `statusWordAt(index, c)` (7.3; see the status-word rule below). Severity uses text plus a shape glyph: ▲ for alarms, ◆ for status changes.
- **StatusPanel:** decodes `statusWordAt(index, c).raw` (`panels/status-word.ts`) into Run, Torque warning, Thermal trip, E-stop. ON is ■ with "ON"; OFF is □ with "OFF"; a fault bit that is ON (bits 1–3) also gets a ▲ (7.2, 7.4). Shows the ID of the entry the word came from (the STS sample, or the status change at exactly c) and its Pin_Control.
- **Status-word rule (all code that needs the status bits at the cursor).** The historian polls each second before the PLC scan of that second, so the STS poll sample at t still holds the word from before a change at t (the sample at t=380 reads `0x0001` although bit 1 sets at 380). `panels/status-word.ts` resolves the status word at t from the status-change entry at exactly t when one exists, and from the STS sample otherwise; from t + 1 the sample agrees again. The AlarmLog latched tag, the StatusPanel, the Verdict_Panel and the scene model (`deriveSceneViewModel`: `status`, `beaconOn`, `lightsOn`) must take the status bits from `status-word.ts` and never from `sampleAt('STS', c)` or the raw STS sample alone.
- **NotesPanel:** `index.notesUpTo(c)` as `<blockquote>` with the verbatim `text`, the author's witness name, the ID, a Pin_Control, and the time; t < 0 adds "before this shift" (8.2). The notes font is a system handwritten stack (`"Segoe Print", "Bradley Hand", "Chalkboard SE", sans-serif`) at 1.05 rem on `noteBg` with `notesInk` (8.3).

### Witness panel and question flow (Requirement 9)

- `RadioGroup` of `WITNESSES` with `WITNESS_NAMES` and descriptions from the copy table (9.1). Arrow keys, Home and End move and select; Tab leaves the group.
- Intent buttons for every `QUESTION_INTENTS` entry except `other`, labels from the copy table (9.2).
- Free-text: `<textarea maxLength=200>` (component state only, never in the reducer or testimony history, 9.11), a live count "n/200", "Ask" disabled while `text.trim() === ''` (9.3).
- `useQuestions().ask(question)`:
  1. `seq = ++seqRef.current`; abort the previous live request's `AbortController` (its outcome is reported as `aborted`).
  2. `dispatch(questionSent { seq, witness: selected, cursor })`. Focus stays on the control used (18.4).
  3. `routeQuestion(...)` with the Visible_Pins and verdict context at send time.
  4. `dispatch(narrationReceived { seq, body, live })`. The reducer drops `body` when `seq` is no longer the pending one (9.5).
- **TestimonyView** (selected witness, newest record): label `"<name> at HH:MM:SS"`; silent → `copy.silent(name, time)`; testimony → each claim's text as a text node followed by its IDs as `EvidenceLink` buttons that open the Evidence_Detail (9.7); `unsupported` → the "UNSUPPORTED" stamp (text in a bordered box with ✕ glyph) plus "This witness cannot back that up." (9.8); source line `copy.source[source]` with a visually hidden expansion (9.9); `no-answer` → "The witness does not answer." only (11.8); while pending → `copy.pending(name)`; a record with `cursor > c` → "Testimony from a later time is hidden." (9.10). The Should history shows up to three records, each gated the same way.
- No HTML injection: text is rendered as React text children; no `dangerouslySetInnerHTML` anywhere in `src/ui` (a lint rule, `react/no-danger`, is not available without a plugin, so a unit test greps `src/ui` for the string) (9.11).

### Narration router (Requirement 11)

```ts
interface RouterDeps { fetch: typeof fetch; ledger: EvidenceLedger; cache: TestimonyCache | null;
                       probeTimeoutMs: number; liveTimeoutMs: number }
probeEndpoint(deps): Promise<boolean>
routeQuestion(input: { req: NarrateRequest; body: NarrateBody; offline: boolean; signal: AbortSignal }, deps)
  : Promise<{ body: Narration | { kind: 'no-answer' }; live: 'skipped' | 'ok' | 'failed' | 'aborted' }>
```

- **Probe:** `GET /api/narrate` with `AbortSignal.timeout(3000)`; available only if `status === 405` and `content-type` starts with `application/json` (11.3). Anything else, including Vite's HTML fallback under plain `npm run dev`, is unavailable (11.13). It runs per U5.
- **Request:** `req` is `{ caseId: 'case-1', witness, cursor, pins: visiblePins, question, verdict: verdictContext }` (Local_Narrate input). `body` from `buildNarrateBody` is exactly `{ caseId, witness, cursor, pins, question }` plus `accusation: { hypothesis, pins: result.pins, cursor: result.cursor }` only when `effectiveResult` exists (11.2, 11.12). Worst-case body size: 2 × 64 pins × 19 bytes + a 200-character question at 6 bytes per escaped character + about 150 bytes of keys ≈ 3.8 KB, under 4096.
- **Offline** (`offline === true`): `narrate(req, { ledger, config: CASE_1_ENGINE, cache })`, `live: 'skipped'`, no `fetch` call (11.1).
- **Online:** `fetch('/api/narrate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: any(input.signal, AbortSignal.timeout(9000)) })` (11.6). The reply is accepted only through `acceptLiveReply` (11.4):
  - JSON body; `kind` is `testimony` or `silent`; `witness` and `cursor` equal the request's;
  - `testimony`: `source ∈ {live, cache, template}` and `validateResponse({ claims, unsupported }, { ledger, cursor, witness, pins: new Set(pins), supportedState: verdictContext?.verdict === 'supported' })` is ok; the displayed claims are the validator's parsed copy;
  - `silent`: `index.isSilent(witness, cursor)`.
  Accepted → `live: 'ok'`. Any other outcome (network error, timeout, non-200, bad JSON, rejection) → Local_Narrate with the same `req`, `live: 'failed'`, nothing shown to the player (11.5). External abort → `live: 'aborted'` and the result is discarded by the reducer anyway.
- Local_Narrate input error → `{ kind: 'no-answer' }` (11.8). Local_Narrate output is already validated by the engine (11.7).

### Séance offline (Requirement 12)

- `SeanceSwitch`: `button role="switch" aria-checked aria-describedby` → "Use offline testimony only". Native button handles Space and Enter.
- `storage.ts`:
  ```ts
  createPreferenceStore(getStorage: () => Storage = () => window.localStorage): { read(): boolean | null; write(v: boolean): void }
  ```
  Every access, including `getStorage()` itself, is inside `try/catch`; on any throw the store keeps the value in memory and reports nothing (12.4). Values: `'on'` → true, `'off'` → false, anything else → null (default off, 12.2).
- The initial state reads the store once; an effect writes on every `seanceToggled` (12.3).
- "Séance unreachable: offline testimony" shows while `!seanceOffline && endpoint !== 'available'` (12.5).

### Evidence board and detail (Requirements 10, 13)

- `PinControl({ id })`: `button aria-pressed={visiblePins has id}` with accessible name `"Pin <id>"` or `"Unpin <id>"` and visible text "Pin"/"Unpin"; disabled for pinning while `pinSet.length ≥ 64` (13.1, 13.5). It is only ever rendered for entries with t ≤ c.
- `EvidenceBoard`: `visiblePins` as a list; each item (tabIndex 0) shows time, witness name, summary and an Unpin button. Delete or Backspace on a focused item unpins it and focuses the next item, or the board heading (tabIndex −1) if none remain (13.4). "Board full (64)" when full. While `hiddenPinCount > 0`: `copy.hiddenPins(n, wallClock(c))` and nothing else about them (13.6, 13.7).
- `EvidenceDetail` (`Dialog`): ID, time, witness name, register and raw value when `register !== null`, summary, Pin_Control, Close. Opens via `detailOpened` (visible IDs only). The opener element is stored in a ref; focus moves to the dialog heading on open and returns to the opener on close (Escape or Close) (10.3). Tab cycles inside.

### Accusation, verdict, hints (Requirement 14)

- `AccusationPanel`: `RadioGroup` of the three D8 labels in `HYPOTHESIS_IDS` order, identical styling (14.1); "Evidence attached: n pin(s)" listing the Visible_Pins IDs; "Accuse" (enabled once a hypothesis is chosen; any pin count allowed, no warning) (14.2). After `accused`, an effect keyed on `current.seq` focuses the Verdict heading (18.4).
- `VerdictPanel` from `effectiveResult`:
  - none and no `current`: "No accusation yet."
  - `current` hidden (cursor < Accusation_Cursor): `copy.verdictHidden(time)` only (14.9).
  - else: verdict word with a shape icon (✓ SUPPORTED, ✕ CONTRADICTED, ? INSUFFICIENT inside a distinct outline), the accused label, "at HH:MM:SS", the fixed text from the wording table, then:
    - contradicted: every `contradictingIds` entry as an `EvidenceLink` with time, summary, and "pinned"/"not pinned" against the current Visible_Pins (14.4);
    - insufficient H3: one hint per `missingEvidence` item in order, each with a "Show me" button; after `hintShown`, its `candidateIds` as `EvidenceLink`s or "None visible yet" (14.6);
    - `checkerError` text when set (14.8);
    - Reveal button (U11).
  The panel renders verdict words, IDs and conditions straight from the `CheckerResult`; it computes nothing about the verdict (14.11).

**Verdict wording table** (`verdict-copy.ts`)

| Hypothesis | Verdict | Fixed text |
|---|---|---|
| `H1-motor-thermal` | contradicted | If a TMP sample above its band is visible at the Accusation_Cursor: "This evidence changed before the winding temperature rose." Otherwise: "This evidence changed while the winding temperature was still inside its normal band." (U10) |
| `H1-motor-thermal` | insufficient | "Not enough visible evidence at HH:MM:SS to rule on this accusation." |
| `H2-bearing` | contradicted | One line per rule that fired, chosen by the kind of the listed IDs: trend IDs → "The 8-hour vibration trend stayed inside its normal band."; SPD samples → "The belt speed fell by more than 400 rpm within 10 seconds." |
| `H2-bearing` | insufficient | "Not enough visible evidence at HH:MM:SS to rule on this accusation." |
| `H3-jam` | supported | "Your pins show a normal belt speed, then a belt-speed drop and a drive-current rise or torque warning." |
| `H3-jam` | insufficient | "The pinned evidence is not enough yet." followed by the hints |
| `H1`, `H2` | supported | Not reachable (the checker never returns it). Renders "The checker supports this accusation." |
| `H3-jam` | contradicted | Not reachable. Renders "The checker contradicts this accusation." |

H3 hints: (a) "Missing: a belt-speed reading below its normal band." (b) "Missing: a drive-current reading above its normal band, or the torque-warning bit." (c) "Missing: a belt-speed reading still inside its normal band, from before it slowed." None names another hypothesis or gives a time or ID (14.5, 14.6).

### Coroner view and Reveal (Requirement 15)

- `shownReport` decides presence; nothing is rendered (not hidden by CSS) when it is null, so after a contradicted or insufficient verdict no step text exists in the DOM until Reveal (15.3).
- When a report exists but its `cursor > c`: `copy.reportHidden(time)` (15.5).
- Otherwise: heading "Coroner's report", the Simulated label, "For reference" on the reveal path, and an ordered list of steps: "Step n", the label, each evidence ID with time and summary as `EvidenceLink`s, "your pin" next to IDs in `pinnedIds` on the supported path, and `flavor.text` as one sentence when present (15.4). After `revealRequested`, an effect focuses the heading (18.4).
- A new accusation clears `revealed` (15.6).

### Scene model and SceneSlot (Requirement 16)

```ts
export interface SceneFlags { phase: 'cold-open' | 'investigation'; reducedMotion: boolean; selectedWitness: Witness | null }
export interface SceneViewModel {
  phase: SceneFlags['phase'];
  cursor: number;
  clock: string;                                         // wallClock(cursor)
  raw: { CUR: number | null; TMP: number | null; SPD: number | null; VIB: number | null };
  status: { run: boolean; torqueWarning: boolean; thermalTrip: boolean; eStop: boolean };
  beaconOn: boolean;                                     // status.torqueWarning
  lightsOn: boolean;                                     // !thermalTrip && !eStop
  witnesses: readonly { witness: Witness; name: string; silent: boolean }[];   // WITNESSES order
  selectedWitness: Witness | null;
  reducedMotion: boolean;
}
export interface SceneProps { model: SceneViewModel; onSelectWitness(witness: Witness): void }
export function deriveSceneViewModel(ledger: EvidenceLedger, cursor: number, flags: SceneFlags): SceneViewModel
```

`deriveSceneViewModel` reads only `ledger.visibleAt(cursor)`: it walks back from the end of the slice to the samples with `t === cursor`, and computes `silent` as "no visible entry with that witness". Its `status` flags (and so `beaconOn` and `lightsOn`) follow the status-word rule of the Status_Panel section: a status-change entry at exactly `t === cursor` wins over the STS poll sample at that t. Because the model reads a ledger slice rather than a `LedgerIndex`, task 11.1 adds an entry-based helper to `panels/status-word.ts` (same rule, input `readonly EvidenceEntry[]`) and both `statusWordAt` and the scene model use it; the 16.6 test must see `beaconOn` true at 380. It returns no IDs or summaries (16.4) and imports only types from `src/sim` and values from the engine barrel (`WITNESSES`, `WITNESS_NAMES`, `wallClock`).

`SceneSlot({ model?, onSelectWitness, loader? })`: production code passes no `loader`; it defaults to the lazy glob entry for `../scene/index.tsx` (U6), and tests pass their own. The scene component is the module's named `Scene` export wrapped with `React.lazy(() => loader().then((m) => ({ default: m.Scene })))`, inside `Suspense` (fallback null) and an error boundary that renders null (16.8). `SceneSlot` renders null unless a loader exists and a WebGL 2 context is available. The check is `canvas.getContext('webgl2')` only, made once, because three requires WebGL 2 since r163; a WebGL 1 context does not count. `InvestigationLayer` computes the model only when a loader exists. This spec renders no scene (16.7).

**Scene callback handling.** `onSelectWitness(w)` is the same handler for a click on a part and for a Witness_List button. It dispatches `witnessSelected { witness: w }`, then calls `ask` with the default intent (observe, "What do you see now?") at the current cursor. `ask` takes an optional witness argument for this call, so the question does not wait for the reducer to apply the selection. The usual Visible_Pins, verdict context and Séance offline rules apply, and a newer question aborts the pending one (question flow, step 1). The handler calls no focus API, so focus stays on the scene control that was activated, and the testimony reaches screen readers through the polite live region (18.4). On the Cold_Open screen the handler does nothing.

### Live regions and focus (Requirement 18)

- `LiveRegions` renders two visually hidden `div`s: polite (`aria-live="polite"`) and verdict (`role="status"`). Each shows `announce.*.text` and re-renders only when `seq` changes. A repeated identical event gets a new `seq`, and the component clears the region for one frame before writing, so it is announced once per event and never twice per event.
- What is announced: new testimony (`copy.testimonyAnnouncement`), silent replies, the no-answer text, hidden-pin count changes to non-zero, verdicts. Cursor changes are not announced; the slider's `aria-valuetext` covers them (18.3).
- Focus moves: cold open → Scrubber; Accuse → Verdict heading; Reveal → Coroner heading; Evidence_Detail open → dialog, close → opener; pin deleted on the board → next item or board heading; Ask → stays; scene part or Witness_List button activated → stays in the Scene (18.4).
- Every control is a native `button`, `textarea`, or an element with an explicit role and keyboard handler. Targets have `min-width`/`min-height: 24px` (18.6). A visible focus ring uses the `focus` token, 2 px solid with a 2 px offset.

## Theme (Requirement 17)

`theme/tokens.ts` is the single source. `App` injects `:root { --gs-<name>: <hex> }` from it, and `app.css` uses only `var(--gs-*)` for colour (a unit test reads `app.css` and fails on any literal colour or undeclared variable).

| Token | Hex | Use |
|---|---|---|
| `bg` | `#07090a` | Page |
| `panel` | `#0d1310` | Panels, chart plot area |
| `raised` | `#141c17` | Buttons, table headers, dialog |
| `bandFill` | `#123020` | Normal-band fill (decorative; the edges carry the meaning) |
| `noteBg` | `#17140e` | Notes |
| `text` | `#b6f2c4` | Body text |
| `muted` | `#86b894` | Secondary text (source line, axis labels) |
| `amber` | `#ffbf5e` | Warnings, latched tag; CUR line |
| `alarm` | `#ff7b72` | Alarm text, contradicted; alarm markers |
| `ok` | `#8fe3a3` | Supported |
| `focus` | `#6ad8ff` | Focus ring |
| `link` | `#9bd8ff` | Evidence links |
| `notesInk` | `#eadfb4` | Note text |
| `disabled` | `#7d9184` | Disabled control text |
| `stamp` | `#ff9a8f` | UNSUPPORTED stamp |
| `lineTMP` / `lineSPD` / `lineVIB` | `#ff8f80` / `#78d2ff` / `#d3a6ff` | Chart lines (CUR uses `amber`) |
| `bandEdge` | `#5aa673` | Band boundary lines |
| `cursor` | `#f2f7f3` | Cursor line |
| `marker` | `#ffffff` | Out-of-band markers |
| `border` | `#62876d` | Control and panel borders |

Contrast pairs (`CONTRAST_PAIRS`, computed with the WCAG relative-luminance formula; values measured for this design):

| Foreground | On `bg` | On `panel` | On `raised` | On `bandFill` | Threshold |
|---|---|---|---|---|---|
| `text` | 15.66 | 14.75 | 13.65 | 11.22 | 4.5 |
| `muted` | 8.83 | 8.32 | 7.70 | 6.33 | 4.5 |
| `amber` | 12.22 | 11.51 | 10.65 | 8.76 | 4.5 |
| `alarm` | 7.91 | 7.45 | 6.89 | 5.67 | 4.5 |
| `ok` | 13.00 | 12.24 | 11.33 | — | 4.5 |
| `focus` | 12.24 | 11.52 | 10.66 | — | 3 (non-text) |
| `link` | 12.98 | 12.22 | 11.31 | — | 4.5 |
| `disabled` | 5.94 | 5.60 | 5.18 | — | 4.5 |
| `stamp` | 9.76 | 9.19 | 8.50 | — | 4.5 |
| `notesInk` on `noteBg` | 13.75 | | | | 4.5 |
| `lineTMP` / `lineSPD` / `lineVIB` | — | 8.49 / 11.15 / 9.54 | — | 6.46 / 8.48 / 7.26 | 3 (non-text) |
| `bandEdge` | — | 6.38 | 5.91 | 4.86 | 3 |
| `cursor` | — | 17.33 | — | 13.19 | 3 |
| `marker` | — | 18.79 | — | 14.29 | 3 |
| `border` | 4.95 | 4.66 | 4.31 | 3.54 | 3 |

`theme/tokens.test.ts` recomputes every pair and fails below its threshold (17.3). Only the pairs listed are used; any new pair must be added to `CONTRAST_PAIRS` first.

Effects: scanlines are a `repeating-linear-gradient` in the panel background (behind the text, darkening only the background, which raises contrast for light text). A soft `text-shadow` glow is used on headings of 24 px and larger only. Overlays have `pointer-events: none`. There is no flicker animation in the 2D layer; the only animation is the cold-open beacon (17.4). `@media (prefers-reduced-motion: reduce)` sets `animation: none`, `transition: none`, `scroll-behavior: auto` on everything; `useReducedMotion()` feeds the scene flags and the Should "Reduce effects" switch (17.5).

Fonts: data, IDs and hex use `ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace` (U9).

## Local dev route for `/api/narrate` (11.13)

`vite.config.ts` adds a plugin, inline in that file:

```ts
function devNarrateRoute(mode: string): Plugin {
  return {
    name: 'ghost-shift-dev-narrate',
    apply: 'serve',                                   // never part of `vite build`
    configureServer(server) {
      const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }; // server process only
      if (env.NARRATE_DEV_ROUTE !== 'on') return;     // default `npm run dev`: no route
      server.middlewares.use('/api/narrate', (req, res) => {
        void (async () => {
          const mod = await server.ssrLoadModule('/api/_lib/handler.ts');
          const handle = mod.handleNarrate as (r: Request, c: { clientId?: string; env: Record<string, string | undefined> }) => Promise<Response>;
          const url = new URL(req.originalUrl ?? '/api/narrate', 'http://localhost');
          const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
          const request = new Request(url, { method: req.method, headers: req.headers as HeadersInit,
            body: hasBody ? (Readable.toWeb(req) as ReadableStream) : undefined, duplex: 'half' } as RequestInit);
          const response = await handle(request, { clientId: req.socket.remoteAddress?.slice(0, 64), env });
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        })().catch(() => { res.statusCode = 500; res.end(); });
      });
    },
  };
}
```

How to use it: `NARRATE_DEV_ROUTE=on` (plus `NARRATE_LIVE=on` for real model calls) in the shell or `.env.local`, then `npm run dev`. The probe then gets the handler's JSON 405 and the game goes online. Without the variable the route does not exist, the probe sees Vite's HTML fallback, and the case runs offline.

Why the key stays server-side and `check-bundle` still passes:
- `GEMINI_API_KEY` and `GEMINI_MODEL` are read by `loadEnv` into a closure in the config process and passed only to `handleNarrate`. They have no `VITE_` prefix, there is no `define`, `envPrefix` stays at its default, and nothing writes them to a response or a log (the handler's log line is allow-listed by `api/_lib/log.ts`).
- The handler is loaded with `ssrLoadModule` at request time, so `vite.config.ts` has no static import of `api/` and `@google/genai` never enters the config bundle or the client graph.
- `apply: 'serve'` keeps the plugin out of `npm run build`; `vite.config.ts` is never emitted to `dist/`. The client code contains no `GEMINI_API_KEY` string and no SDK, so the four `BUNDLE_RULES` find nothing.
- Vitest also starts a Vite server, but the plugin does nothing unless `NARRATE_DEV_ROUTE=on`.

## Tooling changes

### ESLint (`eslint.config.js`, UI blocks; D4)

New blocks appended after the existing ones (later blocks override `no-restricted-imports` for their files; every other existing ban stays):

1. **UI app code** `src/ui/**/*.{ts,tsx}`, `src/main.tsx`: `no-restricted-imports` with `paths: ['@google/genai']` and patterns: group `['**/api/**', '**/scripts/**', '**/planning/**', '**/scene/**', '**/tests/**', '@google/genai/*', 'react/*']`; regex `(^|/)sim/(?!index$).+` and `(^|/)engine/(?!index$).+` (barrels only); regex `(^|/)test-support(/|$)` for non-test files. `react`, `react-dom` and `react-dom/client` are allowed. Dynamic `import()` is not covered by the rule, which is how `SceneSlot` reaches `src/scene` (19.1, 19.2).
2. **UI test files** `src/ui/**/*.test.{ts,tsx}`: the same, except the sim regex also allows `plc/worker-handler` (needed by the worker-equivalence test, 2.9) and `test-support` is allowed.
3. **Scene** `src/scene/**`: not written here. The `investigation-scene` spec owns that ESLint block and its `lint-rules.test.ts` cases (scene D8); this spec only makes sure its UI blocks do not match `src/scene/**`.
4. **Contract tests** `tests/**/*.ts`: may import `src/sim`, `src/engine`, `src/ui/narration/request-body`, `src/ui/test-support/*` and `api/_lib/request`; any other `src/ui` or `api` path is banned (U7).

New cases in `scripts/lint-rules.test.ts`:

| Case | Expect |
|---|---|
| `import { useState } from 'react'` in `src/ui/x.tsx`; `import { createRoot } from 'react-dom/client'` in `src/main.tsx` | 0 errors |
| `import '../../api/_lib/request'` in `src/ui/x.ts` | error |
| `import { S } from '../scene/x'` in `src/ui/x.tsx` | error |
| `export const load = () => import('../scene/index');` in `src/ui/x.tsx` | 0 errors |
| `import { plc } from '../sim/plc/plc'` and `'../engine/checker/check'` in `src/ui/x.ts` | error |
| `import { runCase } from '../sim'` and `'../sim/index'` in `src/ui/x.ts` | 0 errors |
| `import { createWorkerHandler } from '../../sim/plc/worker-handler'` in `src/ui/data/x.test.ts` / in `src/ui/data/x.ts` | 0 / error |
| `import 'react'` in `src/sim/x.ts` and `src/engine/x.ts` (unchanged) | error |
| `import type { SceneProps } from '../ui/scene-model'` in `src/scene/x.tsx` | 0 errors |
| `import { deriveSceneViewModel } from '../ui/scene-model'` in `src/scene/x.tsx` | error |
| `import type { X } from '../ui/App'` and `import '../engine'` in `src/scene/x.tsx` | error |
| `import { parseNarrateBody } from '../../api/_lib/request'` in `tests/contract/x.ts`; `'../../api/_lib/handler'` there | 0 / error |

### Vitest and Vite (`vite.config.ts`)

```ts
export default defineConfig(({ mode }) => ({
  plugins: [react(), devNarrateRoute(mode)],
  worker: { format: 'es' },
  test: {
    projects: [
      { extends: true, test: { name: 'node', environment: 'node',
          include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', 'api/**/*.test.ts', 'tests/**/*.test.ts'] } },
      { extends: true, test: { name: 'ui', environment: 'jsdom',
          include: ['src/ui/**/*.test.tsx'], setupFiles: ['src/ui/test-support/setup.ts'] } },
    ],
  },
}));
```

`.test.tsx` (including `.pbt.test.tsx` and `.scenario.test.tsx`) runs in jsdom; everything else, including `src/ui/**/*.test.ts`, stays in Node, so existing tests keep their environment (19.3). `npm run test:scenario` (`vitest run .scenario.test`) picks up the new `.scenario.test.tsx` file through the `ui` project. `setup.ts` imports `@testing-library/jest-dom/vitest` and calls RTL `cleanup` in `afterEach`.

`tsconfig.app.json`: add `"tests"` to `include`. No other tsconfig change.

### Dependencies

No runtime dependency is added (19.5). Dev dependencies:

| Package | Reason |
|---|---|
| `@testing-library/user-event` | Real keyboard sequences, including Tab focus movement, for the keyboard-only solve (22.3); `fireEvent` cannot move focus. |
| `@testing-library/jest-dom` | DOM matchers (`toHaveFocus`, `toHaveAccessibleName`, `toHaveAttribute`) for the accessibility assertions. |

No `axe-core`, no ESLint React plugins.

## Testing strategy

- **Unit and RTL example tests** (`*.test.ts` in Node for pure modules, `*.test.tsx` in jsdom for components) cover every example and the 22.1 list.
- **Property tests** (`*.pbt.test.ts(x)`) with fast-check. fast-check's failure report prints the seed and path; properties that also draw a simulation seed include it in the assertion message.
- **Ledger in tests:** `test-support/ledgers.ts` memoizes `runCase` per seed (module scope), so each file builds the default ledger once. `truncated(ledger, c) = ledgerFromEntries(ledger.visibleAt(c), ledger.wireTapAt(c))`.
- **State arbitrary** (`test-support/arbitraries.ts`): sequences of actions (`cursorSet`, `cursorStepped`, `previousEvent`, `eventJump`, `pin` drawn from IDs visible at the current cursor plus random and future IDs, `unpin`, `accused` with each hypothesis, `revealRequested`, `hintShown`, `witnessSelected`, `narrationReceived` built by Local_Narrate), folded through the real reducer. Boundary cursors: 339, 340, 369, 370, 371, 379, 380, 381, 402, 403, 604, 605, 659, 660, 900.
- **Default `numRuns`** for UI properties: 200 for pure functions, 100 for single-component renders. Default timeout 60 s per property test; the expensive ones are listed below.

### Correctness properties

| # | Property | Requirements | Test file | numRuns | Timeout |
|---|---|---|---|---|---|
| P1 | Cursor bounds: after any action sequence the cursor is an integer in [0, 900]. | 4.1, 4.3, 4.9 | `src/ui/state/reducer.pbt.test.ts` | 200 | 60 s |
| P2 | No forward jump: `previousEvent` and `eventJump` never set a cursor greater than the one before. | 4.7, 4.8, 4.10 | `src/ui/state/reducer.pbt.test.ts` | 200 | 60 s |
| P3 | Pin visibility: Visible_Pins is a duplicate-free subset of IDs with t ≤ cursor; a cursor action leaves `pinSet` unchanged; `pin` of an unknown or future ID changes nothing; size ≤ 64. | 13.2, 13.5, 13.6, 13.9 | `src/ui/state/reducer.pbt.test.ts` | 200 | 60 s |
| P4 | Hide-and-restore: moving earlier then back to the same cursor with no pin action restores the same Visible_Pins. | 13.8, 13.11 | `src/ui/state/reducer.pbt.test.ts` | 200 | 60 s |
| P5 | Report gating (state level): `shownReport` is non-null only if (current is supported, or Reveal followed the current result) and cursor ≥ report cursor; a new accusation clears `revealed`. | 15.3, 15.5, 15.6, 15.7 | `src/ui/state/reducer.pbt.test.ts` | 200 | 60 s |
| P6 | Checker decides: for any action sequence ending in `accused`, the stored result deep-equals `check(ledger, { hypothesis, pins: visiblePins, cursor })`, and the rendered verdict word, contradicting IDs and missing conditions equal it. | 14.2, 14.11 | `src/ui/panels/VerdictPanel.pbt.test.tsx` | 100 | 60 s |
| P7 | Verdict panel no-future: rendered at c, output equals the render from `truncated(c)` and has no ID with t > c; a result with cursor > c renders only `verdictHidden`. | 14.9, 20.6 | `src/ui/panels/VerdictPanel.pbt.test.tsx` | 100 | 60 s |
| P8 | Coroner view gating and no-future (DOM): step labels are in the DOM only under P5's condition; output equals the `truncated(c)` render; a report with cursor > c renders only `reportHidden`. | 15.3, 15.5, 15.7, 20.6 | `src/ui/panels/CoronerView.pbt.test.tsx` | 100 | 60 s |
| P9 | Chart no-future: every polyline point and marker x is ≤ 10 + c; alarm markers only for alarms with t ≤ c; output equals the `truncated(c)` render; axis ranges are identical at every c. | 5.2, 5.3, 5.7, 5.10, 20.6 | `src/ui/panels/charts/SignalChart.pbt.test.tsx` | 100 | 60 s |
| P10 | Wire-tap consistency and no-future: decoded register values equal the raw values of the five samples at t = c; only the record with t = c is shown; output equals the `truncated(c)` render. | 6.4, 6.6, 20.6 | `src/ui/panels/WireTapPanel.pbt.test.tsx` | 100 | 60 s |
| P11 | Alarm log and status no-future: output equals the `truncated(c)` render and has no ID with t > c. | 7.1, 7.2, 20.6 | `src/ui/panels/AlarmLog.pbt.test.tsx` | 100 | 60 s |
| P12 | Notes no-future: as P11 for the Notes_Panel. | 8.1, 20.6 | `src/ui/panels/NotesPanel.pbt.test.tsx` | 100 | 60 s |
| P13 | Hidden-pin privacy and board no-future: the rendered board and live regions contain no Hidden_Pin ID; the notice contains no evidence ID and no time other than `wallClock(c)`; output equals the `truncated(c)` render. | 13.7, 13.10, 20.6 | `src/ui/panels/EvidenceBoard.pbt.test.tsx` | 100 | 60 s |
| P14 | Router fallback: for arbitrary fake `fetch` behaviour (status, headers, body, throw, hang), the result is either a reply accepted by `acceptLiveReply` or exactly Local_Narrate's result for the same request; claims shown always pass `validateResponse`. | 11.4, 11.5, 11.7, 11.10 | `src/ui/narration/router.pbt.test.ts` | 100 | 60 s |
| P15 | Request carries no future: for any reachable state, `body.pins` equals Visible_Pins (sorted by t, ID), the Local_Narrate request gets the same pins, and `accusation` is present only when Accusation_Cursor ≤ cursor. | 11.2, 11.12 | `src/ui/narration/router.pbt.test.ts` | 200 | 60 s |
| P16 | Request shape: for any reachable state and question, `parseNarrateBody(new Request(…, body))` returns ok. | 11.11 | `tests/contract/narrate-body.pbt.test.ts` | 200 | 60 s |
| P17 | Scene no-future: for generated seeds and cursors, `deriveSceneViewModel(ledger, c, flags)` deep-equals the result on `truncated(c)`. | 16.4, 16.5 | `src/ui/scene-model.pbt.test.ts` | **25** runs, each with 1–8 cursors on one seed (≤ 25 `runCase` calls) | 180 s |
| P18 | Truncation equivalence (full DOM of the Investigation_Layer, including states with Hidden_Pins, a selected witness and questions asked at c). | 20.1, 20.2, 20.3 | `src/ui/InvestigationLayer.nofuture.pbt.test.tsx` (holds only P18 and P19) | **15** generated, plus the 15 boundary cursors as explicit examples | 180 s per test |
| P19 | DOM no-future: after generated action sequences (scrub, pin, unpin, ask, accuse, Reveal), the DOM has no ID of an entry with t > c and no Future-only token (see below). | 20.1, 20.4 | same file as P18 | **15** | 180 s |
| P20 | Ledger index is c-bounded: every `LedgerIndex` accessor at c returns the same value for the full ledger and `truncated(c)`. | 20.2, 21.1 | `src/ui/data/ledger-index.pbt.test.ts` | 200 | 60 s |

Every property in Requirements 4, 5, 6, 11, 13, 14, 15, 16 and 20 maps to a row (22.2). The per-component properties (P7–P13, P17) are the primary no-future guard and run at the normal counts (20.6); P18 and P19 are the reduced-count full-DOM backstop in their own file, with the ledger built once at file scope (20.5).

**Future-only tokens (P19).** Tokens are taken from all text and attribute values: `\d{2}:\d{2}:\d{2}` and `\d+(\.\d+)?`. A token is Future-only if it equals `formatValue` or `wallClock` of some entry with t > c, equals neither of those for any visible entry, and is not in `STATIC_TOKENS` (all tokens of every `copy.ts` constant, axis tick labels, the window bounds, and `wallClock(c)`). Text inside `[data-player-time]` is skipped for time tokens only (see Requirement interpretation). The scan does not read numbers from SVG geometry attributes, `style` attributes or `.gs-hex` text (pixel positions and hex bytes can equal a later value by chance; P9, P10 and P18 cover them), and it counts raw register values, axis and band bounds, the cursor's own seconds value and `copy.ts` constants as static. Live-region announcements carry the cursor of the evidence they report and are cleared when the cursor moves before it; the hidden-pin notice reports none and marks its time as `<time data-player-time>`.

### Example tests (22.1, 22.3, 22.4)

| File | Covers |
|---|---|
| `src/ui/data/load-case.test.ts` (Node) | Worker path with a fake Worker that wraps `createWorkerHandler` and `structuredClone`s messages: `serializeLedger` equals `runCase(…).ledger` (2.9); fallback on `Worker` undefined, `error` reply, `onerror`, and timeout (fake timers), with `afterPaint` awaited first (2.3); both fail → rejection (2.5); cache import failure → `cache: null` (2.6) |
| `src/ui/data/ledger-index.test.ts` | Axis ranges fit the default-seed values; 5.11 readout data at 370/371; `previousEventT` |
| `src/ui/state/reducer.test.ts`, `selectors.test.ts` | Each action's rule; 14.12 and 14.13 oracles at the state level; hidden-pin announcement text |
| `src/ui/storage.test.ts` | Valid, invalid and missing values; storage that throws on access, read and write (12.4, 12.6) |
| `src/ui/narration/accept-reply.test.ts`, `router.test.ts` | Each 11.4 clause; probe 405 JSON → available, 200 HTML / 404 / throw / timeout → unavailable; two failures disable (11.9); stale-reply discard (9.5); 11.13 HTML fallback |
| `src/ui/theme/tokens.test.ts` | Contrast pairs (17.3); `app.css` uses only declared variables |
| `src/ui/scene-model.test.ts` | 16.6 examples |
| `src/ui/screens/ColdOpen.test.tsx` | 3.1, 3.2 (button, Enter, Space, Escape), focus to Scrubber, loading path (3.4), reduced motion |
| `src/ui/panels/Scrubber.test.tsx` | Every key in the key table, clamping, buttons, pointer with mocked rAF, `[`, event list |
| `src/ui/panels/charts/SignalChart.test.tsx` | 5.4–5.8, 5.11 |
| `src/ui/panels/WireTapPanel.test.tsx` | Field grouping, decoded table, "Malformed frame" (6.3) |
| `src/ui/panels/AlarmLog.test.tsx`, `NotesPanel.test.tsx` | 7.5, 8.4 |
| `src/ui/panels/EvidenceBoard.test.tsx` | Pin/unpin, Delete/Backspace focus, board full, hide-and-restore example (pin `EV-STS-015620-B1` at 380, scrub to 370, see "1 pin(s) hidden: later than 01:56:10" with no ID or summary, accuse and ask with no hidden pin attached, scrub to 380 and see it again) |
| `src/ui/panels/EvidenceDetail.test.tsx` | 10.1–10.3 |
| `src/ui/panels/WitnessPanel.test.tsx` | Intents, free text and the 200-character limit, silent (9.13 at 300), testimony at 340 citing `EV-NOTE-2`, UNSUPPORTED stamp, source text, hidden testimony |
| `src/ui/InvestigationLayer.online.test.tsx` | Fake `fetch`: valid reply shown; invalid reply, network error and timeout fall back silently; "Séance unreachable" text |
| `src/ui/panels/VerdictPanel.test.tsx`, `CoronerView.test.tsx` | Each verdict kind, 14.12, 14.13 with Show me, checker error, supported report (15.8), Reveal path and focus, hiding on scrub-back |
| `src/ui/InvestigationLayer.render-count.test.tsx` | 21.2 with `<Profiler>`: 10 cursor steps do not re-render `TrendChart` or the witness list |
| `src/ui/no-html.test.ts` | No `dangerouslySetInnerHTML` in `src/ui` (9.11) |
| `src/ui/case-1.solve.scenario.test.tsx` | 22.3 keyboard-only solve: real default ledger and committed cache through the injected `loadCase`; Séance offline stored as `on`; `fetch` stub that throws and fails the test. Steps: Enter on the cold open; Tab to the hypothesis group, choose "Motor overheated", Accuse, see "CONTRADICTED"; focus the Scrubber, Page Down ×5 and Right ×10 to 370, Tab to "Pin EV-SPD-015610", Space; back to the Scrubber, Right, pin `EV-SPD-015611`; Right ×9, pin `EV-STS-015620-B1` in the Alarm_Log; select The Belt, press "What do you see now?", read the testimony; choose "Conveyor jammed", Accuse, see "SUPPORTED"; find the step labels "The belt still runs at normal speed", "The belt slows: the jam begins", "The drive strains; the torque warning latches and is never acknowledged". Uses only `userEvent.keyboard` and `userEvent.tab`, with a `tabTo(name)` helper that presses Tab until the focused element has that accessible name (at most 300 presses). Timeout 120 s. |

### Manual checks (Should 26)

Recorded in `docs/kiro-log.md` when done: keyboard and screen-reader walk-through (26.3), the 60 fps scrub trace on an A1 machine (26.5), 1024 px and 200% zoom (26.4), and the main-thread time of the worker path (2.8).

## Copy table

All strings live in `src/ui/copy.ts`. `{time}` is a `wallClock` label; `{name}` a `WITNESS_NAMES` value.

| Key | Text |
|---|---|
| `appTitle` | Ghost Shift |
| `simulated` | Simulated incident |
| `noscript` (index.html) | Ghost Shift needs JavaScript to run this simulated investigation. |
| `panelError` | This panel failed to load. The other panels still work. |
| **Cold open** | |
| `coldOpen.alarm` | ALARM |
| `coldOpen.stopped` | Line 3 stopped 02:00:05 |
| `coldOpen.title` | The 2:00 AM Line Stop |
| `coldOpen.open` | Open the case file |
| **Loading** | |
| `loading` | Loading the case file… |
| `loadError` | The case file could not be loaded. |
| `retry` | Retry |
| **Headings** | |
| `h.timeline` / `h.events` | Timeline / Events so far |
| `h.signals` / `h.trend` | Signals / Context trend: 8 hours before 01:50:00 |
| `h.wireTap` / `h.alarmLog` / `h.status` / `h.notes` | Modbus wire tap / Alarm log / Logbook status / Shift notes |
| `h.witnesses` / `h.testimony` | Witnesses / Testimony |
| `h.board` / `h.accuse` / `h.verdict` / `h.coroner` | Evidence board / Accusation / Verdict / Coroner's report |
| **Séance** | |
| `seance.label` | Séance offline |
| `seance.description` | Use offline testimony only |
| `seance.unreachable` | Séance unreachable: offline testimony |
| **Scrubber** | |
| `scrub.label` | Scrub time |
| `scrub.start` / `scrub.end` | 01:50:00 / 02:05:00 |
| `scrub.back` / `scrub.forward` | −1 s / +1 s (accessible names: Back one second / Forward one second) |
| `scrub.previousEvent` | Previous event |
| `scrub.help` | Arrows: 1 s · Shift+arrows: 10 s · Page Up/Down: 60 s · Home/End: start/end · [ : previous event |
| `events.empty` | No events yet. |
| `events.item` | {time} · {summary} |
| **Charts** | |
| `chart.CUR` / `TMP` / `SPD` / `VIB` | Motor current (The Drive) / Winding temperature (The Stator) / Belt speed (The Belt) / Vibration (The Bearing) |
| `unit.CUR` / `TMP` / `SPD` / `VIB` | A / °C / rpm / mm/s RMS |
| `band.label` | normal |
| `band.normal` / `band.above` / `band.below` | normal / above normal / below normal |
| `readout` | {value} {unit} · {band status} · {id} |
| `trend.VIB` / `trend.TMP` | Vibration trend / Winding temperature trend |
| `trendSummary` | Lowest {value} {unit} ({id}), highest {value} {unit} ({id}). Normal band {lo}–{hi} {unit}. |
| **Wire tap** | |
| `tap.poll` | Poll at {time} |
| `tap.request` / `tap.response` | Request / Response |
| `tap.fields` | Transaction ID · Protocol ID · Length · Unit ID · Function code · Starting address · Quantity · Byte count · Register values |
| `tap.columns` | Address · Signal · Raw · Value |
| `tap.malformed` | Malformed frame |
| `modbusException` | Exception {code}: {Illegal Function \| Illegal Data Address \| Illegal Data Value \| Server Device Failure} |
| `tap.stsNone` | none |
| **Alarm log and status** | |
| `log.columns` | Time · ID · Entry |
| `log.empty` | No alarms or status changes yet. |
| `latched` | LATCHED · NOT ACKNOWLEDGED |
| `bit.0` / `bit.1` / `bit.2` / `bit.3` | Run / Torque warning / Thermal trip / E-stop |
| `on` / `off` | ON / OFF |
| `status.sample` | Status word {id} |
| **Notes** | |
| `notes.beforeShift` | before this shift |
| `notes.empty` | No notes yet. |
| **Witnesses** | |
| `source.drive` … `source.bearing` | Motor current · 40001 / Winding temperature · 40002 / Belt speed · 40003 / Status bits · 40004 / Vibration · 40005 |
| `source.day-shift`, `source.night-watch` | shift note |
| `intent.observe` | What do you see now? |
| `intent.timeline` | When did things change? |
| `intent.baseline` | What is normal for you? |
| `intent.peak` | What was your highest or lowest reading? |
| `intent.cause` | Why did this happen? |
| `intent.accuse` | Who is to blame? |
| `ask.label` / `ask.button` / `ask.count` | Ask your own question / Ask / {n}/200 |
| `testimony.empty` | Choose a witness and ask a question. |
| `pending` | Waiting for {name}… |
| `testimony.label` | {name} at {time} |
| `silent` | {name} has nothing to say at {time}. |
| `unsupported.stamp` / `unsupported.text` | UNSUPPORTED / This witness cannot back that up. |
| `source.live` / `source.cache` / `source.template` | séance / casebook / template (prefixed "Source: "; hidden expansions: live model / cached testimony / built-in text) |
| `testimony.hidden` | Testimony from a later time is hidden. |
| `noAnswer` | The witness does not answer. |
| `testimonyAnnouncement` | {name} at {time}: {claim texts joined by a space}{ " Unsupported." when flagged} |
| **Pins and board** | |
| `pin` / `unpin` | Pin / Unpin (accessible names: Pin {id} / Unpin {id}) |
| `board.empty` | No pins yet. Pin evidence from the charts, logs and notes. |
| `board.full` | Board full (64) |
| `hiddenPins` | {n} pin(s) hidden: later than {time} |
| **Evidence detail** | |
| `detail.title` | Evidence {id} |
| `detail.fields` | Time · Witness · Register · Raw value · Summary |
| `close` | Close |
| **Accusation and verdict** | |
| `accuse.legend` | Choose a root cause |
| `hyp.H1-motor-thermal` / `hyp.H2-bearing` / `hyp.H3-jam` | Motor overheated / Bearing seized / Conveyor jammed |
| `accuse.attached` | Evidence attached: {n} pin(s) |
| `accuse.button` | Accuse |
| `verdict.none` | No accusation yet. |
| `verdict.word` | SUPPORTED / CONTRADICTED / INSUFFICIENT |
| `verdict.accused` | Accused: {label} at {time} |
| `verdict.contradicting` | Contradicting evidence |
| `verdict.pinned` / `verdict.notPinned` | pinned / not pinned |
| verdict texts and hints | See the verdict wording table |
| `hint.heading` / `hint.showMe` / `hint.none` | Missing evidence / Show me / None visible yet |
| `verdictHidden` | Verdict recorded at {time}. Return to that time or later to view it. |
| `verdictAnnouncement` | Verdict: {WORD}. {label}. |
| `reveal` | Reveal |
| **Coroner** | |
| `coroner.reference` | For reference |
| `coroner.step` | Step {n} |
| `coroner.yourPin` | your pin |
| `reportHidden` | Report recorded at {time}. Return to that time or later to view it. |
| **Should (23–27)** | |
| `replayColdOpen` | Replay cold open |
| `reduceEffects` / `reduceEffects.description` | Reduce effects / Turn off animation and flicker |
| `mute` / `unmute` | Mute sound / Unmute sound |
| `returnTo` | Return to {time} |
| `reveal.confirm` / `reveal.confirmButton` / `cancel` | This shows the full causal chain. / Show it / Cancel |
| `clearPins` / `clearPins.confirm` / `clearPins.confirmButton` | Clear all pins / Remove every pin, including hidden ones? / Clear |
| `alarmCrossed` | {summary} |
| `probe.heading` / `probe.offset` / `probe.quantity` / `probe.send` | Send your own FC03 request / Starting offset (0–65535) / Quantity (1–125) / Send to PLC |
| `about` / `about.text` | About / Ghost Shift is a training and incident-review game. Every value in it is simulated. It is not industrial control, safety, or diagnostic software. |

No string gives safety advice or maintenance instructions (A8).

## Requirement traceability (summary)

| Req | Where |
|---|---|
| 1 | Component tree, `PanelBoundary`, `SimulatedLabel`, Prerequisites 3, no third-party resources (U9) |
| 2 | Data loading, A2, U4 |
| 3 | Cold open |
| 4 | Scrubber, reducer rules, P1, P2 |
| 5 | Charts, axes table, P9 |
| 6 | Wire tap, P10 |
| 7, 8 | Alarm log, status, notes, P11, P12 |
| 9 | Witness panel and question flow |
| 10 | Evidence detail |
| 11 | Narration router, U5, Local dev route, P14–P16 |
| 12 | Séance offline |
| 13 | Evidence board, reducer pin rules, P3, P4, P13 |
| 14 | Accusation and verdict, wording table, U10, U11, P6, P7 |
| 15 | Coroner view, P5, P8 |
| 16 | Scene model and SceneSlot, U6, P17 |
| 17 | Theme |
| 18 | Live regions and focus, U8 |
| 19 | Tooling changes, Prerequisites |
| 20 | U2, P7–P13, P17–P20, Requirement interpretation |
| 21 | Keeping cursor changes cheap, U2, U3, P20, render-count test |
| 22 | Testing strategy |
| 23–27 | Should strings in the copy table; state fields `maxVisited`, `pinsCleared`; worker kept alive for 25 |

## Should items as built (task group 13)

- **Shell settings.** `components/ShellControls.tsx` holds `ShellContext` (sound, Reduce effects, replay, alarm cue) and the controls. They are not part of the reducer state: sound is session-only (off by default), Reduce effects is stored under `REDUCE_EFFECTS_STORAGE_KEY` with the same try/catch store as the séance preference (`storage.ts`, `createReduceEffectsStore`). `AppDeps` gains optional `audio` and `reduceEffects`.
- **Reduce effects.** `ReduceEffectsContext` is read by `useReducedMotion()` together with the OS query, so the beacon `data-motion` and the scene flags follow either. `App` also sets `data-effects="reduced"` on `<html>`, and the style sheet mirrors its `prefers-reduced-motion` rule on that attribute.
- **Audio.** `audio/audio-engine.ts` synthesizes the klaxon (four square-wave tones) and the cue (one blip) at gain 0.05. The audio context is created only inside `setEnabled(true)`, which runs in the click handler of the sound button. The cold open hosts the sound and Reduce effects controls (keys pressed inside `[data-shell-control]` never dismiss it). The cue plays when `announce.polite.kind === 'alarm'` (see 24.7).
- **Replay cold open.** `App` keeps `replaying`; the layer unmounts while the cold open shows, the reducer state (cursor, pins) is untouched, and the layer remounts with focus on the Replay button. The cold-open scene uses `min(INITIAL_CURSOR, cursor)`, so a replay at 605 to 659 never shows 02:01:00 data.
- **Alarm crossing (24.7).** `moveCursor` announces the summaries of alarms with `t === new cursor` when the cursor moved forward by exactly one second; the announcement is stamped with `cursor: t` and `kind: 'alarm'`. Backward steps and larger moves announce nothing.
- **Probe (25).** `WireTapPanel` takes `worker` (from `CaseData.worker`). `wire-fields.ts` encodes the 12-byte request itself (the sim barrel exports only decoders) and decodes the reply with `decodeResponse`; the reply is shown only while `result.t <= cursor`. The fake worker supports `addEventListener('message')`, which the probe uses so it does not replace the loader's `onmessage`.
- **Hover (24.1).** `SignalChart` maps `clientX` through the viewBox (`timeAtPointer`) and shows a sample only when `t <= cursor`; click dispatches `detailOpened`.
- **Trend pinning (24.6).** `TrendChart` has one roving-focus slider over its points and one `PinControl` for the focused point. Nothing in it depends on the cursor. `InvestigationLayer` keys the `PinStateContext` value by the content of Visible_Pins, so cursor steps that change no pin re-render no Pin control (render-count test).
- **Testimony history (24.3).** `TestimonyView` renders every record the reducer keeps (at most three per witness, newest first); each later than the cursor is replaced by its own placeholder.
- **Confirmations (24.4, 24.5).** Reveal and Clear all pins open the existing `Dialog`. After Clear, focus goes to the board heading, because the opener may be gone.
- **About (27).** `AboutButton` opens a `Dialog` with the About text; the Dialog returns focus to the button.
- **Copy.** The Should strings stay flat keys in `copy.ts` (`copy.aboutText`, `copy.reduceEffectsDescription`). `copy.modbusException` pads the code to two digits ("Exception 02: Illegal Data Address").