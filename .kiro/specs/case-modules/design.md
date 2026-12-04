# Design Document: case-modules

## Overview

Ghost Shift has three layers that already know about "a case": `src/sim` runs it, `src/engine` rules on it and narrates it, `src/ui` shows it. Each layer gets one small registry, keyed by `CaseId`, holding that layer's part of the case. The three parts of one case are its CaseModule.

```
src/sim/scenario/case-id.ts        CaseId, CASE_IDS, isCaseId, DEFAULT_CASE_ID     (imports nothing)
src/sim/scenario/registry.ts       SimCase   { caseId, script, notes }             getCaseScript, getCaseNotes, getSimCase
src/engine/case-config.ts          CaseConfig { caseId, defaultSeed, windowEndT, bands, bucketStarts }
src/engine/case-registry.ts        EngineCase { caseId, config, hypotheses, rules } getEngineCase, registeredCaseIds, isRegisteredCase
src/engine/checker/case-rules.ts   CaseRules, RefutationRule, AnswerRule, CoronerRow  (types)
src/engine/checker/case-1-table.ts CASE_1_RULES  (assembled from case-1-rules.ts, h1.ts, h2.ts, h3.ts)
src/ui/cases/ui-case.ts            UiCase { title, hyp, causeLine, coverStory, answer, ... }
src/ui/cases/case-1.ts             CASE_1_UI
src/ui/cases/registry.ts           getUiCase, registeredUiCaseIds
src/ui/cases/case-module.ts        CaseModule { caseId, sim, engine, ui }, getCaseModule
src/ui/cases/use-case-module.ts    hook: the CaseModule of the loaded case
api/_lib/committed-caches.ts       the server's static testimony caches, by CaseId
```

Dependencies point down only: `ui → engine → sim`, `api → engine, sim`, `scripts → engine, sim`. `src/data/cases/case-N/` stays a leaf of plain data.

`check()` stops being an if-chain. It looks up `getEngineCase(caseId).rules` and runs the rule of the accused hypothesis, with the window end from the config. The six coroner steps become rows of data in the table. The UI modules that imported Case 1 constants take them from the selected case. State gets `caseId`, one reducer action resets the case-scoped fields, and the Menu gets a select.

For Case 1 nothing observable changes. Before the checker is touched, a Characterization_Digest of its outputs is pinned, so "the same results" is a test and not a belief.

The work is a strangler. Each group adds the new piece next to the old one and tests it alone. One task per group switches the readers. A last group removes the transitional pieces. After every task the app runs and `npm test` passes.

### Consumed code (read for this design)

| Module | What this design relies on |
|---|---|
| `sim/scenario/registry.ts`, `run-case.ts`, `types.ts` | `getCaseScript(caseId: string)` and `getCaseNotes` return `CASE_1` and `CASE_1_NOTES` and throw `RangeError('Unknown case ID: …')` otherwise. `runCase(caseId: string, seed, options)`. `CaseScript.caseId: 'case-1'` and `script.bands`, `script.defaultSeed`, `script.windowEndT` (900) |
| `sim/plc/worker-protocol.ts`, `worker-handler.ts` | `WorkerRequest` `load` has `caseId: 'case-1'`. The handler calls `runCase(msg.caseId, msg.seed)` and `getCaseScript(msg.caseId).windowEndT` |
| `engine/case-config.ts`, `case-1.ts` | `CaseConfig { caseId: 'case-1'; defaultSeed; windowEndT: 900; bands; bucketStarts }`. `CASE_1_ENGINE` is used by `handler.ts`, `ledger-memo.ts`, both scripts, and many tests |
| `engine/checker/check.ts`, `types.ts`, `case-1-rules.ts`, `h1.ts`, `h2.ts`, `h3.ts` | `check(ledger, accusation, options?)` and `reveal(ledger, prior, cursor, options?)`. A module constant `WINDOW_END_T = 900`. `HYPOTHESIS_IDS` is the list of three. `evaluate()` is an if-chain on the three ids. `buildCoronerReport()` holds six rows whose selectors use only `visible`, with `pinned` keys `H3-c`, `H3-a`, `H3-b` on steps 2, 3, 4. The rule helpers import `CASE_1_BANDS` directly |
| `engine/narrator/types.ts`, `cache.ts`, `input-builder.ts`, `narrate.ts`, `buckets.ts` | `NarrateRequest.caseId: 'case-1'`. `parseTestimonyCache` checks `value.caseId !== 'case-1'` and returns `caseId: 'case-1'`. `buildNarratorInput` returns `BAD_CASE` when `req.caseId !== config.caseId`. `narrate` looks the cache up with `bucketFor(deps.config.bucketStarts, …)` and never compares `cache.caseId` with the config |
| `api/_lib/request.ts`, `ledger-memo.ts`, `handler.ts` | `caseId !== 'case-1'` rejects; `isCursor` is a fixed 0 to 900; `getLedger(caseId: 'case-1')` uses `CASE_1_ENGINE.defaultSeed`; the handler imports `testimony-cache.json` statically and calls `check(ledger, parsed.accusation)` |
| `scripts/lib/eval-fixture.ts`, `cache-builder.ts`, `grounding-eval.ts`, `scripts/eval-grounding.ts`, `build-testimony-cache.ts` | `EvalFixture.caseId: 'case-1'` and a `json.caseId !== 'case-1'` check. `'case-1'` in the narrate requests. `check(ledger, …)` in the eval. Default data paths under `src/data/cases/case-1/` |
| `ui/state/state.ts`, `actions.ts`, `reducer.ts` | `UiState` has no case id. `createInitialState(options)`. `loadSucceeded`, `loadFailed`, `retryRequested`. `accused` and `revealRequested` call `check(ledger, …)` and `reveal(ledger, …)`. The verdict announcement reads `copy.hyp`. A reply for a question that is no longer `pending` is dropped. `coldOpenDismissed` starts or resumes the guide |
| `ui/data/load-case.ts`, `app-deps.ts`, `App.tsx` | `loadCase(deps)` always sends `caseId: 'case-1'` with `CASE_1_DEFAULT_SEED`. The browser deps memoize one promise. The `App` effect depends on `[deps, attempt]` and has a `cancelled` flag |
| `ui/narration/request-body.ts` | `NarrateBody.caseId: 'case-1'` and the same literal in `buildNarrateRequest` |
| `ui/onboarding/hint-table.ts`, `hints.ts`, `leads.ts` | `CASE_1_ANSWER`, `STORY_ORDER`, `SITUATION_FOR_CONDITION`; `chooseHint` calls `check(ledger, { hypothesis: CASE_1_ANSWER … })`; `leads.ts` tests `'H1-motor-thermal'` for Leads 1 and 3 |
| `ui/notebook/proof-slots.ts`, `panels/verdict-copy.ts`, `panels/charts/axes.ts` | `CASE_1_BANDS` read at module level or in a function. `AxisSpec.band` is read by `geometry.ts`, `SignalChart.tsx` and `TrendChart.tsx` |
| `ui/panels/AccusationPanel.tsx`, `notebook/AccusePage.tsx`, `panels/VerdictPanel.tsx`, `copy.ts` | `COVER_STORY = 'H1-motor-thermal'`, `HYPOTHESIS_IDS.map`, `copy.hyp`, `copy.causeLine`, `result.hypothesis === 'H3-jam'` |
| `ui/room/Menu.tsx` | A Popover with a Help group and a Settings group (Séance, sound, Reduce effects, 3D view, Stop at alarms, Replay cold open, About) and a Close button |
| `ui/test-support/arbitraries.ts`, `render.tsx`, `ledgers.ts` | `caseDataFor(ledger)` builds `CaseData`; `readyState`; `renderApp` injects `loadCase`. They call `runCase('case-1', …)` |

## Assumptions

**A1 · One window.** Every case has the 900 s window of Case 1. The engine and the api read it from the config. `src/ui/constants.ts` keeps `WINDOW_END_T` for the chart and index code, and a test asserts the two agree for every registered case (Requirement 4.6 and the invariants of P2).

**A2 · A cache cycle is possible.** `cache.ts` would import `case-registry.ts`, which imports `case-1.ts`, which imports `narrator/buckets.ts`. I expect no cycle, because `buckets.ts` does not import `cache.ts`. Task 3.2 confirms it. If ESLint or the bundler reports a cycle, the task moves the id table into a leaf module and reports.

**A3 · Call sites.** The number of `check` and `reveal` call sites in tests is not counted. Task 1.2 counts them and task 7.1 migrates them with `pattern_rewrite`.

**A4 · Focus after a reload.** After `caseSelected` the room shows the loading screen. Whether focus returns well afterwards is decided by the existing load rules, the same as after Retry. Task 6.8 reads them and records the result. It adds no focus code unless a test shows a focus loss that Retry does not have.

**A5 · No scene, server or deploy literal.** Task 1.2 greps `src/scene`, `server` and `deploy` for `'case-1'` and `case-1/`. The design assumes none are found.

## Decisions

| # | Decision | Reason / alternative rejected |
|---|---|---|
| D1 | **`CaseId` lives in `src/sim/scenario/case-id.ts` and imports nothing.** | The sim registry is documented as the only `src/sim` module that imports `src/data/cases/*`, so an id file in `src/data/cases/` could not be imported by `types.ts`. A sim file can be imported by every layer. Rejected: `src/data/cases/ids.ts` |
| D2 | **Three registries, one table per layer, no object that spans layers.** `CaseModule` is the three parts assembled in `src/ui/cases/`. | A single physical object holding script, rules and UI copy would make `src/sim` import `src/ui`. Rejected: one `CaseModule` file in `src/data/cases/` (it would need to import engine and UI types) |
| D3 | **`isRegisteredCase` lives in the engine registry.** A test asserts the sim and UI registries list the same ids. | `api/`, the cache parser and the scripts all import the engine. A case works only when sim and engine both have it. Rejected: a fourth, shared id table (it would have to be kept in step with three registries) |
| D4 | **The rule table reuses `ruleH1`, `ruleH2`, `ruleH3` and the helpers of `case-1-rules.ts` where they are.** `case-1-table.ts` only assembles them. | Moving the files adds churn and risk for nothing: each of them is already "the Case 1 rules". Case 2 adds `case-2-rules.ts` and `case-2-table.ts` beside them |
| D5 | **Coroner rows are data.** A row is `{ n, id, label, select(visible), pinnedKey? }`. `buildCoronerReport` loops over the case's rows and keeps its flavor and validation code unchanged. | The six rows already depend on `visible` only (and `pinned` for steps 2 to 4), so they move without logic changes |
| D6 | **`check(caseId, ledger, …)` and `reveal(caseId, ledger, …)`, with a transitional overload until task 7.1.** The overload tells the two shapes apart by `typeof args[0] === 'string'`. | The case is not in the ledger (and adding it there would touch `ledgerFromEntries` and the worker). A default case in the final API would silently pick Case 1 for Case 2. Rejected: keep `check(ledger, …)` with an optional trailing `caseId` (the default hides mistakes) |
| D7 | **`HypothesisId` stays a union. Each case lists its ids.** `check` validates the accused id against the case's list. | Brief. A case that uses `H1-motor-thermal` and `H3-jam` can share ids with another and still differ in rules |
| D8 | **The engine config is the one source of bands for the UI.** `UiCase` has no `bands`. | `config.bands` already equals `script.bands` (a test says so). A second copy in the UI would drift. The UI may import the engine |
| D9 | **`CASE_1_ENGINE` keeps its name and export.** The registry entry points at it. | It is imported by two scripts, `handler.ts`, `ledger-memo.ts` and many tests. Renaming it is churn with no gain |
| D10 | **The testimony cache is not in `EngineCase`.** The UI holds a dynamic import in `UiCase.loadTestimonyCache`. The server holds a static table in `api/_lib/committed-caches.ts`. | A static JSON import in the engine would put the cache in the first screen's chunk. The UI already loads it lazily |
| D11 | **`narrate` ignores a cache whose `caseId` differs from the config.** | Cheap and total: it makes the case key part of "a cache match" without changing the lookup key of the file format |
| D12 | **`caseSelected` rebuilds the case-scoped state from `createInitialState`** and copies a fixed list of preserved fields over it, then applies the `coldOpenDismissed` step. | One place says what "case-scoped" means, and the property test compares against the same function. Rejected: field-by-field resets (new fields would be forgotten) |
| D13 | **Stale loads are dropped by effect cancellation.** The `App` effect gets `state.caseId` in its dependencies. | The `cancelled` flag already exists. No new action field is needed. A reply for an old `pending` question is already dropped because `seq` never resets |
| D14 | **The browser deps keep one memo, for one case.** Asking for another case terminates the old worker and drops the memo. | A kept worker for a hidden case is a leak. Going back to Case 1 reloads it, which takes about as long as a first load. Rejected: a memo per case (it would keep two ledgers and two workers alive for no gain) |
| D15 | **The picker is a native `<select>` in the Settings group.** | It is keyboard operable, announces the selected option, needs no new component, and scales to three cases. Rejected: one button per case (Menu width) and `RadioGroup` (a description line per case, which no case has) |
| D16 | **Characterization first.** Task 3.3 pins the digest before any checker edit. | A refactor of rules needs a test that was green before the change |
| D17 | **A test seam for a second case.** `src/ui/test-support/second-case.ts` exports `withSecondEngineCase(actual)` and `withSecondUiCase(actual)` for `vi.mock(…, importOriginal)`. They add `'case-2'` as a copy of Case 1 with only `caseId` changed. | The registries are static tables. The reducer, the Menu and the `App` need a second registered case to test a switch. No production code ships a fake case |
| D18 | **A `case-modules` row is added to `structure.md` first (task 1.1).** | `structure.md` says one spec must not rewrite another's files. This spec touches `src/sim`, `src/engine`, `api`, `scripts`, `tests` and `src/ui`, so the row must exist before any code task |

### Interpretations (decided here; open to change before tasks start)

1. **Only `sim`, `engine` and `ui` get a registry.** `api` and `scripts` read the engine's.
2. **`check` and `reveal` are the only functions that change shape in this way.** The other signatures change by a type (`CaseId`) or a new required `bands` parameter on a pure UI helper.
3. **The Case 1 title** is `Case 1: The 2:00 AM Line Stop`, the name used in `case-1.md`. If `copy-length.test.ts` rejects the time pattern, task 6.1 stops and reports. It does not change the test.
4. **The cover-story and answer hypotheses are named by the case** (`coverStory`, `answer`). Case 2 can choose different ones.
5. **A registered case with no committed cache** is valid. It is served from templates and the live tier. Case 1 always has one.

### Left for later specs (known Case 1 shapes kept on purpose)

- `H3Condition` (`'H3-a' | 'H3-b' | 'H3-c'`), `MissingEvidenceItem.condition` and `CoronerStepId` with `CoronerStep.n` 1 to 6 stay as they are. The Case 2 spec widens them when it knows what its answer rule needs.
- Case 1 wording in `copy.ts` that names Case 1 mechanics (hint tiers, chip rows, Lead notes, the foreman's notes, `VERDICT_TEXT`) stays. `UiCase` holds only what the brief lists.
- `src/ui/constants.ts` `WINDOW_END_T` and the 7 witnesses stay shared.
- Scripts gain no `--case` flag. Their default data paths stay Case 1.
- The chosen case is not stored (I7 of the requirements).

## Layer parts

### Sim

```ts
// src/sim/scenario/case-id.ts
export type CaseId = 'case-1' | 'case-2' | 'case-3';
export const CASE_IDS: readonly CaseId[] = ['case-1', 'case-2', 'case-3'];
export const DEFAULT_CASE_ID: CaseId = 'case-1';
export function isCaseId(value: unknown): value is CaseId;

// src/sim/scenario/registry.ts
export interface SimCase { caseId: CaseId; script: CaseScript; notes: readonly CaseNote[] }
export function getSimCase(caseId: CaseId): SimCase;      // throws RangeError('Unknown case ID: …')
export function getCaseScript(caseId: CaseId): CaseScript; // getSimCase(caseId).script
export function getCaseNotes(caseId: CaseId): readonly CaseNote[];
```

The table is `Partial<Record<CaseId, SimCase>>`, so a declared id with no entry is a type-checked "not registered". The default seed is `script.defaultSeed`. Nothing in the simulation changes, so the ledger bytes cannot change.

### Engine

```ts
// src/engine/case-config.ts
export interface CaseConfig {
  caseId: CaseId; defaultSeed: number; windowEndT: number;
  bands: Bands; bucketStarts: readonly number[];
}

// src/engine/checker/case-rules.ts
export type RefutationRule = (visible: readonly EvidenceEntry[]) => RuleOutcome;
export type AnswerRule = (visible: readonly EvidenceEntry[], pins: readonly EvidenceEntry[]) => H3Outcome;
export interface CoronerRow {
  n: CoronerStep['n']; id: CoronerStepId; label: string;
  select: (visible: readonly EvidenceEntry[]) => readonly EvidenceEntry[];
  pinnedKey?: H3Condition;            // steps 2, 3, 4 of Case 1
}
export interface CaseRules {
  answer: { id: HypothesisId; rule: AnswerRule };
  refutations: Partial<Record<HypothesisId, RefutationRule>>;
  coroner: readonly CoronerRow[];
}

// src/engine/case-registry.ts
export interface EngineCase {
  caseId: CaseId; config: CaseConfig;
  hypotheses: readonly HypothesisId[];   // accusation-list order
  rules: CaseRules;
}
export function getEngineCase(caseId: CaseId): EngineCase;
export function registeredCaseIds(): readonly CaseId[];
export function isRegisteredCase(value: unknown): value is CaseId;
```

**Case 1 table.** `refutations`: `H1-motor-thermal → ruleH1`, `H2-bearing → ruleH2`. `answer`: `{ id: 'H3-jam', rule: ruleH3 }`. `coroner`: the six rows of `check.ts`, with `select` closures written once over `visible`:

| n | id | label (unchanged) | select | pinnedKey |
|---|---|---|---|---|
| 1 | `precursor` | Precursor: a rattle near the guide rail | the latest note with `0 ≤ t ≤ H3_ORDER_T` | none |
| 2 | `normal-before-drop` | The belt still runs at normal speed | the latest entry with `isH3C` | `H3-c` |
| 3 | `belt-slows` | The belt slows: the jam begins | the earliest entry with `isH3A` | `H3-a` |
| 4 | `drive-strains` | The drive strains; the torque warning latches and is never acknowledged | the earliest torque latch, the first `TORQUE WARNING` alarm, the earliest high current at or after `H3_ORDER_T` | `H3-b` |
| 5 | `winding-heats` | The winding heats under stall current | the earliest `tmpHigh` sample | none |
| 6 | `trip` | Thermal trip and E-stop stop the line | the status changes at the first bit-2 time for bits 2, 3, 0, plus the first `MOTOR OVERTEMP TRIP` and `E-STOP` alarms | none |

**`check` and `reveal`.**

1. Resolve `getEngineCase(caseId)`. Reject a cursor outside `[0, config.windowEndT]` with `BAD_CURSOR`. The message is `Cursor must be an integer from 0 to ${windowEndT}.`, which is today's text for 900.
2. Find the accused id in `engine.hypotheses`. Not found is `BAD_HYPOTHESIS`.
3. Validate the pins as today.
4. If the id is `rules.answer.id`, run the answer rule; a supported verdict builds the report. Otherwise run `rules.refutations[id]`.
5. `buildCoronerReport(rules.coroner, ledger, cursor, path, pinned, options)` loops over the rows exactly as the six literal rows are looped today, including the empty-step skip, the `pinnedIds` on the supported path and the flavor validation.

`reveal` keeps its `NO_PRIOR_RESULT` and `BAD_CURSOR` errors. The transitional overload is declared with TypeScript overload signatures and one implementation, so each shape type-checks at its call sites.

**Narrator.** `NarrateRequest.caseId` and `TestimonyCache.caseId` become `CaseId`. `parseTestimonyCache` replaces `value.caseId !== 'case-1'` with `!isRegisteredCase(value.caseId)` and returns `value.caseId`. In `narrate`, `const cache = deps.cache !== null && deps.cache.caseId === deps.config.caseId ? deps.cache : null` is computed once and used for both lookups.

### Api

`request.ts`: after the key check, `caseId` is accepted only when `typeof caseId === 'string' && isRegisteredCase(caseId)`; then `isCursor(cursor, windowEndT)` and the accusation's cursor use `getEngineCase(caseId).config.windowEndT`. Every failure is the same `REJECT_400`. `ledger-memo.ts` keeps `Map<CaseId, EvidenceLedger>` and builds with `getEngineCase(caseId).config.defaultSeed`. `committed-caches.ts` is `Partial<Record<CaseId, unknown>>` with `'case-1'` bound to the static JSON import that `handler.ts` holds today; `loadCommittedCache(caseId)` memoizes per case. The handler takes `config` from the engine entry and passes `parsed.caseId` to `check`.

### Scripts

The three `lib` files change types and use `config.caseId`. `parseEvalFixture` validates `caseId` with `isRegisteredCase`. `runGroundingEval` fails fast with `Fixture is for another case.` when the fixture and config disagree. The entry scripts keep `runCase('case-1', CASE_1_ENGINE.defaultSeed)` and their Case 1 paths.

### UI

```ts
// src/ui/cases/ui-case.ts
export interface UiCase {
  caseId: CaseId;
  title: string;                                            // picker label
  hyp: Readonly<Partial<Record<HypothesisId, string>>>;     // labels
  causeLine: Readonly<Partial<Record<HypothesisId, string>>>;
  coverStory: HypothesisId;                                 // wears the "claim" tag, drives Leads 1 and 3
  answer: HypothesisId;                                     // the hint's answer, the "other" verdict wording
  storyOrder: readonly H3Condition[];
  situationForCondition: Readonly<Record<H3Condition, HintSituation>>;
  conditionHint: Readonly<Record<H3Condition, string>>;     // HINT_TEXT
  loadTestimonyCache: () => Promise<unknown>;               // dynamic import of the case's JSON
}
```

`registry.ts` is a `Partial<Record<CaseId, UiCase>>` with `getUiCase` (throws `RangeError`) and `registeredUiCaseIds`. `case-module.ts` joins `getSimCase`, `getEngineCase` and `getUiCase` into `CaseModule`. The hook `useCaseModule()` reads `CaseDataContext` and returns `getCaseModule(data.caseId)`. Pure code takes the pieces it needs as parameters (`bands`, `ui`, `caseId`), never the module.

**Readers.**

| Module | After |
|---|---|
| `onboarding/hint-table.ts` | Loses `CASE_1_ANSWER`, `STORY_ORDER`, `SITUATION_FOR_CONDITION`. Keeps `SITUATION_TIERS`, `staticTierText`, `chipRowLabel` |
| `onboarding/hints.ts` | `HintInput` gains `caseId`. `chooseHint(input, ui)` uses `ui.answer`, `ui.storyOrder`, `ui.situationForCondition` and `ui.hyp[ui.answer]`, and calls `check(input.caseId, …)` |
| `onboarding/leads.ts` | `getUiCase(state.caseId).coverStory` replaces `'H1-motor-thermal'` |
| `notebook/proof-slots.ts` | `buildProofBoard(visiblePinIds, index, bands)` |
| `panels/verdict-copy.ts` | `verdictLines(result, index, ui, bands)`. `highTmpVisible(index, cursor, bands)`. `HINT_TEXT` becomes `ui.conditionHint`. `hypothesis === 'H3-jam'` becomes `=== ui.answer`. The `switch` that picks the contradicted line stays keyed by hypothesis id |
| `panels/charts/axes.ts`, `geometry.ts`, `SignalChart.tsx`, `TrendChart.tsx` | `AxisSpec` loses `band`. `bandOf(bands, code)` gives it. `chartGeometry(code, samples, bands)`. The chart components read `useCaseModule().engine.config.bands` |
| `panels/AccusationPanel.tsx` | Options from `engine.hypotheses`, labels from `ui.hyp`, lines from `ui.causeLine`, tag on `ui.coverStory` |
| `notebook/AccusePage.tsx`, `panels/VerdictPanel.tsx` | `ui.coverStory` for the disproved tag, `ui.hyp`, `ui.answer` |
| `state/reducer.ts` | `getUiCase(state.caseId).hyp[r.hypothesis]` in the announcement; `check(state.caseId, …)`; `reveal(state.caseId, …)` |
| `narration/request-body.ts` | `caseId: state.caseId` in `buildNarrateBody` and `buildNarrateRequest` |

### State and loading

```ts
// state.ts
interface UiState { caseId: CaseId; … }
createInitialState({ …, caseId?: CaseId })    // default DEFAULT_CASE_ID

// actions.ts
| { type: 'caseSelected'; caseId: CaseId }
```

`caseSelected` in the reducer:

1. If `action.caseId === state.caseId` or `!isRegisteredCase(action.caseId)`, return `state`.
2. `base = createInitialState({ seanceOffline: state.seanceOffline, guideProgress: state.guideProgress, notebookPage: state.notebook.page, underTheHood: state.witnessPanel.underTheHood, caseId: action.caseId })`.
3. Copy over from `state`: `endpoint`, `probeStarted`, `consecutiveFailures`, `seq`, `playback.speed`, `playback.stopAtAlarms`.
4. Apply the `coldOpenDismissed` step to the result, so `coldOpenDismissed` is true and the guide starts or resumes by the stored progress (I8). `load` stays `{ status: 'loading' }`.

`loadCase(deps, caseId)` and `LoadDeps`: `buildOnMainThread` and `importCache` are called with the case already bound by `createBrowserDeps`; the worker request is `{ type: 'load', caseId, seed: getCaseScript(caseId).defaultSeed }`. `CaseData` gains `caseId: CaseId`. `createBrowserDeps().loadCase(caseId)` keeps `{ caseId, promise }`. For another id it waits for the old promise to settle if needed, terminates the old `data.worker`, and starts a new load. A rejected promise clears the memo.

`App` passes `state.caseId` to `deps.loadCase` and lists it in the effect dependencies; the cleanup sets `cancelled`, so an old case's data never reaches the reducer.

### Menu picker

`Menu` gets one new prop, `caseId: CaseId`. It already has `useDispatch`. The row sits first in the Settings column:

```
<li>
  <label>{copy.menu.caseLabel} <select value={caseId} onChange={…}>
    {registeredUiCaseIds().map(id => <option value={id}>{getUiCase(id).title}</option>)}
  </select></label>
</li>
```

`onChange` with a different registered id dispatches `caseSelected` and calls `onClose`. `RoomScreen` passes `state.caseId`. CSS reuses the Menu's existing row rules; the select gets the 24 px target size from the theme tokens.

## Error handling

| Situation | Behaviour |
|---|---|
| Request with an unregistered `caseId` | 400 `Bad request`, nothing else runs |
| `getSimCase`, `getEngineCase`, `getUiCase` with a declared, unregistered id | `RangeError('Unknown case ID: <id>')`. Reached only by a programming error, because every runtime entry point validates first |
| `check` with an id outside the case's `hypotheses` | `BAD_HYPOTHESIS` |
| `check` or `reveal` with a cursor outside the case window | `BAD_CURSOR` |
| `caseSelected` for the current or an unregistered case | State returned unchanged |
| A case load that fails | `loadFailed`, the existing load-error screen and Retry. Retry reloads the selected case |
| A cache whose `caseId` is not the config's | Ignored; the other tiers run |
| A registered case with no committed cache on the server | `cache: null`; template and live tiers |
| `localStorage`, worker and timeout failures | As before |

## Test migration

| Test | Change |
|---|---|
| `src/sim/scenario/case-1.scenario.test.ts`, `src/sim/**` | None. They must pass untouched |
| `src/engine/checker/*.test.ts`, `case-1.scenario.test.ts`, `src/ui/panels/CoronerView.pbt.test.tsx`, `src/ui/notebook/AccusePage.test.tsx` and every other direct `check(`/`reveal(` call | New first argument `'case-1'` (task 7.1, by `pattern_rewrite`) |
| `src/engine/narrator/cache-file.test.ts`, `buckets.test.ts` | None |
| `api/_lib/*.test.ts`, `tests/contract/**` | `caseId` type cases; new unregistered-id cases (tasks 4.1, 4.2) |
| `scripts/**/*.test.ts` | Types only; new mismatch case (task 5.1) |
| Tests that read `copy.hyp` or `copy.causeLine` (including `copy-length.test.ts`, label rules) | Read `getUiCase('case-1')` (task 6.5) |
| Tests of `buildProofBoard`, `verdictLines`, `highTmpVisible`, `SIGNAL_AXES` bands, `chooseHint` | Pass `bands`, `ui` or `caseId` (tasks 6.4, 6.6) |
| `ui/test-support/arbitraries.ts`, `render.tsx` | `caseDataFor` sets `caseId: 'case-1'`; `readyState` sets `caseId`; `renderApp`'s `loadCase` takes the id (tasks 6.2, 6.3) |
| `src/ui/removed-copy.test.ts` | `hyp` and `causeLine` added to `REMOVED_KEYS` (task 6.5) |
| `src/ui/room/Menu*.test.tsx`, `simplicity.test.tsx` | Picker cases; the Tab_Stop list is measured with the Menu closed (task 6.8) |

## Correctness properties

All property tests use fast-check and print the failing seed. A property over a finite, known set (the registered ids) is written as `it.each`, not as a generated property. Full-case ledgers come from the memoized helpers of `src/engine/test-support/ledgers.ts` and `src/ui/test-support/ledgers.ts`. Default `numRuns` is 200 for pure functions and 100 for component renders, as in `investigation-ui`.

| # | Property | Requirements | Test file |
|---|---|---|---|
| P1 | `isCaseId(v)` is true iff `v` is one of the three strings exactly; for arbitrary strings, case variants, padded strings and non-strings it is false; `CASE_IDS` has three unique members and `DEFAULT_CASE_ID` is among them | 1.1, 1.2, 1.7 | `src/sim/scenario/case-id.pbt.test.ts` |
| P2 | Registry agreement, for each registered id: the sim, engine and UI entries carry that id; `config.defaultSeed` and `config.windowEndT` equal the script's; `config.bands` deep-equals `script.bands`; `windowEndT` equals the UI `WINDOW_END_T`; `bucketStarts` are strictly increasing in `[0, windowEndT]`; the three registries list the same ids, all declared | 2.1, 3.4, 4.6, 9.9 | `src/engine/case-registry.test.ts`, `src/ui/cases/registry.test.ts` |
| P3 | Unregistered ids: for every declared id that is not registered and for arbitrary strings, `isRegisteredCase` is false and `getCaseScript`, `getEngineCase`, `getUiCase` throw `RangeError` | 2.1, 2.5 | `src/engine/case-registry.pbt.test.ts` |
| P4 | Characterization: the SHA-256 of the JSON of `check` and `reveal` results over a fixed grid (three hypotheses × pin sets of the oracle pins, the oracle pins plus noise, and none × cursors 0, 339, 340, 370, 371, 380, 381, 605, 660, 900, plus reveals after each verdict at 900 and 660) equals the digest pinned before the refactor | 5.4, 5.5, 5.6, 12.1 | `src/engine/checker/check-golden.test.ts` |
| P5 | Rule table totality, for each registered case: `hypotheses` has no duplicates; `rules.answer.id` is listed; every other listed id has a refutation rule and no refutation exists for an unlisted id; coroner rows have unique ids and `n` equal to 1..k in order; `pinnedKey`s are conditions the answer rule can report | 4.2, 4.5 | `src/engine/checker/case-rules.test.ts` |
| P6 | Case-driven validation: for every integer cursor in `[−5, windowEndT + 5]`, `check` returns `BAD_CURSOR` iff the cursor is outside `[0, windowEndT]`; for every string drawn from the listed ids and arbitrary strings, `BAD_HYPOTHESIS` iff the id is not listed | 5.2, 5.3 | `src/engine/checker/check.case.pbt.test.ts` |
| P7 | Transitional overload: `check(ledger, a)` deep-equals `check('case-1', ledger, a)` and `reveal(ledger, p, c)` deep-equals `reveal('case-1', ledger, p, c)` for arbitrary accusations (removed in task 7.1 with the overload) | 5.1 | `src/engine/checker/check.case.pbt.test.ts` |
| P8 | Cache bound to its case: for arbitrary witness, cursor, intent and pins, `narrate` with the committed cache re-labelled `case-2` and config `case-1` equals `narrate` with `cache: null`, and its source is never `cache` | 6.3 | `src/engine/narrator/narrate.case.pbt.test.ts` |
| P9 | Request validation: for arbitrary values of `caseId` the parser answers 400 unless the value is registered; for each registered id and arbitrary valid fields it parses with the same `caseId`; cursors above the case window are 400 | 2.3, 7.1, 7.2 | `api/_lib/request.pbt.test.ts` |
| P10 | Round trip: for each registered id, a body built by the UI's `buildNarrateBody` from a state with that `caseId`, serialized to JSON, parses with `parseNarrateBody` to the same `caseId`, witness, cursor, pins and question; `getCaseScript`, `getEngineCase`, `getUiCase` agree on the id; no other `caseId` value passes | 14.2 | `tests/contract/case-registry.pbt.test.ts` |
| P11 | Case reset: after arbitrary reducer action sequences, `caseSelected` to a different registered case gives a state whose case-scoped fields equal `createInitialState({ caseId })`, whose preserved fields equal the previous values, and whose `seq` is not lower; selecting the current or an unregistered case returns the same object | 10.2, 10.3, 10.4 | `src/ui/state/case-selected.pbt.test.ts` |
| P12 | Pure readers keep their no-future behaviour: `chooseHint(input, ui)` on the Ledger deep-equals `chooseHint` on `truncated(c)`; `buildProofBoard` depends only on the id set, the index and the bands | 9.5, 12.5 | the existing `hints.pbt.test.ts` and `proof-slots.pbt.test.ts`, edited for the new parameters |

Examples that are not properties: the stale-load case (`App` ignores a result for a case that is no longer selected) in `src/ui/App.case-switch.test.tsx`; the picker rows and the reset, which use the `second-case` seam (D17); the Characterization_Digest, which is one pinned value.

### Existing properties that must keep passing

The golden ledger digest and counts (`case-1.scenario.test.ts`), the cache validation (`cache-file.test.ts`), `check.pbt.test.ts` P1 to P6 of `investigation-engine` (pin-order independence, no-future, decoys never supported, H3 exact support, monotonicity, decoy pin independence) and the grounding evaluation with `--provider=fake`.

## Literal sweep

Task 7.2 runs these searches over non-test source and writes the results into its note.

- `Select-String` for `'case-1'` over `src`, `api`, `scripts`, `server`, `deploy`: allowed in `src/sim/scenario/case-id.ts`, the Case 1 entries of the three registries, `src/data/cases/case-1/**`, `src/engine/case-1.ts`, `scripts/eval-grounding.ts` and `scripts/build-testimony-cache.ts` (the `runCase('case-1', …)` and data paths), `api/_lib/committed-caches.ts`, and `src/ui/cases/case-1.ts`.
- `CASE_1_` imports outside those files and tests: none.
- `'H[123]-` in `src/ui` non-test code: allowed only in `src/ui/cases/case-1.ts` and in the hypothesis-keyed `switch` of `verdict-copy.ts` and the `H3-` condition tables.
- `copy\.hyp|copy\.causeLine`: none.

## Risks

- **A registry cycle** (A2). Detected by lint and the build. The fix is a leaf id table.
- **Many test edits in task 7.1.** The rewrite is mechanical (`pattern_rewrite` and the compiler), and the task runs the whole suite. If the count of call sites found in task 1.2 exceeds 60, task 7.1 splits by directory.
- **The `AccusePage.test.tsx` mock** spies on `check` through `vi.mock('../../engine')`. Its argument assertions change with the new first argument. The task rewrites them with the same intent.
- **The picker and the guide.** `caseSelected` restarts the guide from the stored progress. With one case it can never fire for a different case, so no player sees it before Case 2.
