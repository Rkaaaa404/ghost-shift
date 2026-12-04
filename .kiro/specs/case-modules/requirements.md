# Requirements Document: case-modules

## Introduction

Ghost Shift has one case, and the code says so in many places. `'case-1'` is a type literal in twelve modules. The checker is an if-chain over three Case 1 hypotheses, with Case 1 thresholds imported straight from `src/data/cases/case-1/scenario.ts`. The coroner's report has six Case 1 step labels written into `check.ts`. The UI reads Case 1 bands, hypothesis labels, the hint table and the answer as module constants. `loadCase` always loads `'case-1'`. Case 2 ("The Lying Stator") and Case 3 ("The Midnight Bearing") will each get their own spec. They must be able to plug in without touching those places again.

This spec builds that seam and nothing else. It adds no case content.

- **One `CaseId`.** `'case-1' | 'case-2' | 'case-3'` is defined once, with a list and a type guard. Every hard-coded `'case-1'` type is replaced by it. Only a **registered** case is accepted at runtime. After this spec that is Case 1 only.
- **One registry per layer.** `src/sim` registers the script and notes, `src/engine` registers the config, the hypotheses, the checker rule table and the coroner rows, and `src/ui` registers the words and tables the screens need. Together the three parts of one case are its **CaseModule**. No layer imports a layer above it.
- **Case 1 moves behind the registry.** The checker is driven by a per-case rule table. The UI modules that imported Case 1 constants read them from the selected case.
- **The loaded case lives in UI state.** The Menu gets a case picker that lists the registered cases and reloads the case on change.

For Case 1 this is a pure refactor. The ledger digest, every pinned count, the committed testimony cache and every verdict stay as they are. The one visible change is the picker.

Every requirement is **Must**. Ground truth: `product.md`, `tech.md`, `structure.md`, `register-map.md`, `grounding.md`, `#case-1`, and the specs `incident-sim`, `investigation-engine`, `investigation-ui`, `room-simplification` and `gameplay-clarity`.

### Decisions already made by the player (not reopened)

- **C1 · `CaseId`** is `'case-1' | 'case-2' | 'case-3'`, with a `CASE_IDS` list and a type guard, defined once.
- **C2 · Registered only.** A case that is declared in `CaseId` but not registered is rejected at runtime, by the api request validator first.
- **C3 · CaseModule** bundles the script, the notes, the default seed, the engine config, the hypotheses, the checker rules, the coroner steps, the narrator buckets and the UI copy a case needs. The layers of `structure.md` decide where each part lives.
- **C4 · Case 1 is moved, not changed.** The golden ledger digest in `src/sim/scenario/case-1.scenario.test.ts` (`594a5055…`), every pinned count and the committed testimony cache validation (`src/engine/narrator/cache-file.test.ts`) stay as they are.
- **C5 · Case state.** The loaded `caseId` lives in UI state. `load-case.ts` loads by `caseId`. The Menu gets a picker that reloads the case on change and resets pins, accusations and the cursor.
- **C6 · No new content and no new dependency.** No Case 2 or Case 3 data, no new case copy and no package change.
- **C7 · Order.** Tasks are small, test-first and ordered so the gate stays green after every task. The last task is the full gate, with a property test that every registered case round-trips through the registry and the api request validator.
- **C8 · Steering.** `structure.md` is updated in a task so it documents the case module layout (task group 1).

### Interpretations (decided by the spec writer; open to change before tasks start)

- **I1 · `CaseId` lives in `src/sim/scenario/case-id.ts`**, not in `src/data/cases/ids.ts`. The sim registry is documented as the only `src/sim` module that imports `src/data/cases/*`, so `src/sim/scenario/types.ts` could not import an id module from there. Every other layer already imports from `src/sim`.
- **I2 · "Registered" is decided by the engine registry.** `isRegisteredCase` lives in `src/engine/case-registry.ts`, because `api/`, the cache parser and the scripts import the engine and a case is usable only when the sim and the engine both have it. A test asserts that the sim, engine and UI registries list the same ids.
- **I3 · The `CaseModule` type is assembled in `src/ui/cases/`.** The three parts are `SimCase`, `EngineCase` and `UiCase`. `api/` and `scripts/` use the first two. A single object holding all three would make `src/sim` import `src/ui`.
- **I4 · `HypothesisId` stays a union of strings.** Each case lists which ids it uses, and which one is its answer. `H3Condition`, `CoronerStepId` and the Case 1 wording in `copy.ts` (hint tiers, chip rows, Lead notes) stay Case 1 shaped here. The Case 2 spec widens them when a second case needs different ones (design, "Left for later specs").
- **I5 · The testimony cache is not part of the engine module.** The UI loads it with a dynamic import so the first screen does not carry it. `UiCase.loadTestimonyCache` holds that import, and `api/_lib/committed-caches.ts` holds the server's static one.
- **I6 · The check API changes by a transitional overload.** `check` and `reveal` get `caseId` as a new first parameter. For a few tasks the old call shape keeps working, so the gate stays green. The last task removes it.
- **I7 · No persistence of the chosen case.** A reload starts on `DEFAULT_CASE_ID`. Nothing was asked for, and one registered case gives nothing to store.
- **I8 · `caseSelected` restarts the guide the way a first open does.** It keeps the stored Guide_Progress and applies the same step as `coldOpenDismissed`.

## Assumptions

1. **A1 · Registered ids today** are `['case-1']`.
2. **A2 · Window end.** Every case has the window of Case 1, 900 s, until a case says otherwise. `src/ui/constants.ts` keeps `WINDOW_END_T`. A test asserts that every registered case has `windowEndT` equal to it (design, "Left for later specs").
3. **A3 · Tools.** Tasks may use `code` tool operations (`find_references`, `rename_symbol`, `pattern_rewrite`) for mechanical signature changes, and the TypeScript compiler as the list of call sites.
4. **A4 · Not yet measured.** The number of `check` and `reveal` call sites in tests, the number of tests that read `copy.hyp`, the focus behaviour after a reload from the Menu, and whether `copy-length.test.ts` accepts "2:00" in a title. Tasks 1.2, 6.5, 6.8 and 7.1 measure them. None is assumed here.
5. **A5 · No scene or server change.** `src/scene/**`, `server/**` and `deploy/**` hold no case literal. Task 1.2 confirms it.

## Glossary

Terms of the earlier specs keep their meaning: Ledger, Cursor, Known_End, Visible_Pins, Current_Result, Menu, Settings group, Tab_Stop, Static_Text, Live_Region, Guide_Progress.

- **CaseId**: One of `'case-1'`, `'case-2'`, `'case-3'`.
- **Declared case**: A member of `CaseId`.
- **Registered case**: A declared case with an entry in the sim and engine registries (and the UI registry). Case 1 only, today.
- **SimCase**: The `src/sim` part of a CaseModule: `caseId`, `script`, `notes`. The default seed is `script.defaultSeed`.
- **EngineCase**: The `src/engine` part: `caseId`, `config` (a `CaseConfig`), the ordered `hypotheses` and the `rules` table.
- **UiCase**: The `src/ui` part: title, hypothesis labels and cause lines, the cover-story and answer hypotheses, the hint tables and the testimony cache loader.
- **CaseModule**: The three parts of one case, assembled by `getCaseModule` in `src/ui/cases/`.
- **Rule_Table** (`CaseRules`): The per-case checker rules: one refutation rule per decoy hypothesis, one answer rule, and the coroner rows.
- **Coroner_Row**: One step of the coroner's report as data: number, id, label, an entry selector and an optional pinned-condition key.
- **Characterization_Digest**: A SHA-256 over the `check` and `reveal` results of a fixed grid at the default seed, pinned before the checker is touched.
- **Transitional_Overload**: The old call shape of `check` and `reveal` (no `caseId`), kept only until task 7.1.
- **Case_Picker**: The labelled select in Menu → Settings that lists the registered cases.

## Requirements

### Requirement 1: CaseId is defined once

**User Story:** As a developer adding Case 2, I want one definition of the case ids, so that I add an id in one place and the compiler lists every place that must learn about it.

#### Acceptance Criteria

1. THE file `src/sim/scenario/case-id.ts` SHALL export `CaseId` (`'case-1' | 'case-2' | 'case-3'`), `CASE_IDS` (a readonly array of the three, in that order), `isCaseId(value: unknown): value is CaseId` and `DEFAULT_CASE_ID` (`'case-1'`). `src/sim/index.ts` SHALL re-export all four.
2. `isCaseId` SHALL return true exactly for the three strings, compared exactly (case-sensitive, no trimming), and false for every other value, including non-strings.
3. THE module `case-id.ts` SHALL import nothing, so any layer can import it.
4. EACH of these modules SHALL use `CaseId` where it used the literal type `'case-1'`: `src/engine/case-config.ts`, `src/engine/narrator/types.ts`, `src/engine/narrator/cache.ts`, `src/sim/plc/worker-protocol.ts`, `src/sim/scenario/types.ts`, `api/_lib/request.ts`, `api/_lib/ledger-memo.ts`, `src/ui/narration/request-body.ts`, `src/ui/data/load-case.ts`, `scripts/lib/eval-fixture.ts`, `scripts/lib/cache-builder.ts`, `scripts/lib/grounding-eval.ts`. THE types `CaseRun.caseId` and `runCase`'s first parameter SHALL be `CaseId` too.
5. AFTER the last task, a search for the type literal `'case-1'` in non-test source SHALL find it only in `case-id.ts`, the Case 1 entries of the three registries, `src/data/cases/case-1/**` and the default data paths of `scripts/eval-grounding.ts` and `scripts/build-testimony-cache.ts` (design, "Literal sweep").
6. DECLARING `'case-2'` and `'case-3'` SHALL add no behaviour: with only Case 1 registered, every code path behaves as before.
7. Examples: `isCaseId('case-2')` is true, `isCaseId('Case-1')` is false, `isCaseId('case-4')` is false, `isCaseId(1)` is false, `isCaseId(undefined)` is false.

### Requirement 2: Only registered cases are accepted

**User Story:** As the owner of the server, I want a declared but unfinished case to be refused at the door, so that a request can never reach code that has no data for it.

#### Acceptance Criteria

1. THE file `src/engine/case-registry.ts` SHALL export `registeredCaseIds(): readonly CaseId[]` and `isRegisteredCase(value: unknown): value is CaseId`. A value SHALL be registered if and only if it is a declared case with an `EngineCase` entry. The ids SHALL be returned in `CASE_IDS` order.
2. TODAY `registeredCaseIds()` SHALL be `['case-1']`.
3. THE api request validator SHALL answer HTTP 400 with the generic message `Bad request` for any body whose `caseId` is not registered: `'case-2'`, `'case-3'` (while unregistered), `'Case-1'`, `''`, a number, `null`, an object. THE message SHALL not list the registered ids.
4. `parseTestimonyCache` and `parseEvalFixture` SHALL return their existing `Unknown case.` failure for an unregistered `caseId`.
5. THE lookups `getCaseScript`, `getCaseNotes`, `getEngineCase` and `getUiCase` SHALL throw `RangeError` with the message `Unknown case ID: <id>` for a declared case that is not registered in that layer.
6. THE reducer SHALL ignore a `caseSelected` action for an unregistered id, and the Case_Picker SHALL list registered cases only (Requirements 10 and 11).
7. Examples: a POST with `caseId: 'case-2'` returns 400 and calls neither the ledger memo nor the narrator. `getEngineCase('case-3')` throws `RangeError`.

### Requirement 3: The sim registry

**User Story:** As a developer, I want the sim to look up a case by id from a table, so that a new case is one new entry.

#### Acceptance Criteria

1. THE file `src/sim/scenario/registry.ts` SHALL hold a table `Partial<Record<CaseId, SimCase>>` with `SimCase { caseId: CaseId; script: CaseScript; notes: readonly CaseNote[] }`, and SHALL export `getCaseScript(caseId: CaseId)`, `getCaseNotes(caseId: CaseId)` and `getSimCase(caseId: CaseId)`.
2. FOR Case 1 the lookups SHALL return the same objects as before (`CASE_1`, `CASE_1_NOTES`). The registry SHALL stay the only module in `src/sim` that imports `src/data/cases/*`.
3. `CaseScript.caseId`, `CaseRun.caseId` and the `load` message of `WorkerRequest` SHALL be typed `CaseId`. `runCase(caseId: CaseId, seed, options)` SHALL behave as before for `'case-1'`.
4. `script.defaultSeed` SHALL be the one default seed of a case. `EngineCase.config.defaultSeed` SHALL equal it (Requirement 4.6).
5. THE sim SHALL not change: the golden digest, the pinned counts (4505 samples, 960 trend entries, 4 status changes, 3 alarms, 3 notes, 5475 entries) and every `src/sim` test SHALL give the same results.

### Requirement 4: The engine registry

**User Story:** As a developer, I want everything the engine needs about a case in one entry, so that the narrator and the checker read the same facts.

#### Acceptance Criteria

1. `CaseConfig` SHALL have `caseId: CaseId`, `defaultSeed: number`, `windowEndT: number`, `bands: Bands` and `bucketStarts: readonly number[]`. It SHALL no longer fix `windowEndT` to the literal 900.
2. THE file `src/engine/case-registry.ts` SHALL define `EngineCase { caseId: CaseId; config: CaseConfig; hypotheses: readonly HypothesisId[]; rules: CaseRules }` and export `getEngineCase(caseId: CaseId): EngineCase`.
3. `CASE_1_ENGINE` SHALL keep its name, its value and its export from `src/engine/case-1.ts` and from the `src/engine` barrel. THE Case 1 registry entry SHALL use it as its `config`.
4. THE `hypotheses` list of Case 1 SHALL be `['H1-motor-thermal', 'H2-bearing', 'H3-jam']`, in the order the Accuse page lists them today.
5. THE `rules` of a case SHALL name its one **answer** hypothesis, hold one refutation rule for every other listed hypothesis, and hold its Coroner_Rows (Requirement 5).
6. FOR every registered case: `config.caseId` SHALL equal the entry's id; `config.defaultSeed` and `config.windowEndT` SHALL equal `getCaseScript(id).defaultSeed` and `.windowEndT`; `config.bands` SHALL deep-equal `getCaseScript(id).bands`; `bucketStarts` SHALL be strictly increasing, start at 0 and end at or before `windowEndT`.
7. THE engine SHALL stay free of network calls and of `src/ui` imports (Requirement 13).

### Requirement 5: The checker runs on rule tables

**User Story:** As the author of Case 2, I want to write a rule table for my hypotheses, so that I do not touch `check.ts`.

#### Acceptance Criteria

1. `check(caseId, ledger, accusation, options?)` and `reveal(caseId, ledger, prior, cursor, options?)` SHALL take the case id first and resolve the case with `getEngineCase(caseId)`. THE Transitional_Overload (the old shapes, which mean `DEFAULT_CASE_ID`) SHALL exist from task 3.5 to task 7.1 only.
2. THE cursor bound SHALL be `config.windowEndT`, not the literal 900. THE `BAD_CURSOR` message SHALL be built from it and, for Case 1, SHALL read `Cursor must be an integer from 0 to 900.` as today.
3. `check` SHALL return `BAD_HYPOTHESIS` when the accusation names an id that is not in the case's `hypotheses`, and SHALL otherwise apply that hypothesis's rule from the table. THE answer rule SHALL build the coroner's report on a supported verdict, as today.
4. THE Case 1 table SHALL hold the existing rules without change of logic or thresholds: `ruleH1` and `ruleH2` as refutation rules, `ruleH3` as the answer rule, and the helpers of `case-1-rules.ts`. Those files stay where they are.
5. THE six steps of the coroner's report SHALL be the Case 1 Coroner_Rows: the same numbers, ids, labels, selectors and pinned-condition keys as the rows now written inside `check.ts`. `reveal()` and the supported path SHALL take their step labels from the case's rows.
6. FOR Case 1, `check` and `reveal` SHALL return exactly what they returned before, for every accusation and cursor: the same verdict, `contradictingIds`, `missingEvidence`, report steps, `pinnedIds` and errors. The Characterization_Digest pinned in task 3.3 SHALL not change.
7. THE checker SHALL stay pure and shall never read evidence with `t` above the cursor. Every existing checker property (`check.pbt.test.ts` and the others) SHALL still pass with the new call shape.
8. `HypothesisId` SHALL stay a union of strings, and `HYPOTHESIS_IDS` SHALL stay as the list of every id in the union. A case's own list is `EngineCase.hypotheses`.
9. Examples: `check('case-1', ledger, { hypothesis: 'H3-jam', pins, cursor: 380 })` equals today's `check(ledger, {...})`. `check('case-1', ledger, { hypothesis: 'H9-x', pins: [], cursor: 0 })` returns `BAD_HYPOTHESIS`.

### Requirement 6: The narrator and the cache follow the case

**User Story:** As a developer, I want a testimony cache to be used only for the case it was made for, so that a second case can never be answered from Case 1 testimony.

#### Acceptance Criteria

1. `NarrateRequest.caseId` and `TestimonyCache.caseId` SHALL be `CaseId`. `buildNarratorInput` SHALL keep returning `BAD_CASE` when `req.caseId` differs from `config.caseId`.
2. `parseTestimonyCache` SHALL accept only a registered `caseId`.
3. WHEN `deps.cache` is non-null and `deps.cache.caseId` differs from `deps.config.caseId`, `narrate` SHALL treat the cache as absent: no cache hit, no error. THE other tiers SHALL run as they do with `cache: null`.
4. THE narrator buckets SHALL come from `config.bucketStarts`, as today. `CASE_1_BUCKET_STARTS` SHALL stay in `src/engine/narrator/buckets.ts`, and `buckets.test.ts` SHALL keep checking it against the ledger.
5. THE committed `src/data/cases/case-1/testimony-cache.json` SHALL not change, and `cache-file.test.ts` SHALL pass unchanged.
6. THE prompts, `blocked-terms.ts`, the validator, the templates and `grounding.md` SHALL not change. `npm run eval:grounding -- --provider=fake` SHALL pass and print the same outcome as before.

### Requirement 7: The api reads the case from the registry

**User Story:** As the owner of the server, I want the handler to pick the ledger, the config and the cache by the validated case id, so that a new case needs no handler change.

#### Acceptance Criteria

1. `ParsedNarrateBody.caseId` SHALL be `CaseId`, set only after `isRegisteredCase` accepts the request value.
2. THE cursor of the request, and the cursor of its accusation, SHALL be validated against `getEngineCase(caseId).config.windowEndT` instead of the literal 900.
3. `getLedger(caseId: CaseId)` SHALL memoize one ledger per case and build it with `runCase(caseId, getEngineCase(caseId).config.defaultSeed)`.
4. THE handler SHALL use `getEngineCase(parsed.caseId).config`, pass `parsed.caseId` to `check`, and load the committed cache of the case from `api/_lib/committed-caches.ts`. A registered case without an entry there SHALL be served with `cache: null` (template and live tiers).
5. EVERY request that was accepted before SHALL get the same status, body and log record. EVERY request that was rejected before SHALL still be rejected with the same status and message.
6. `api/` SHALL import only from `src/engine`, `src/sim` and shared types. It SHALL not import `src/ui`.

### Requirement 8: The scripts follow the case

**User Story:** As a developer, I want the evaluation and cache scripts to take the case from the config, so that a later `--case` flag is a small change.

#### Acceptance Criteria

1. `EvalFixture.caseId` SHALL be `CaseId`. `parseEvalFixture` SHALL reject an unregistered id with `Unknown case.`.
2. `grounding-eval.ts` SHALL pass `config.caseId` to `check` and to every `narrate` request, and SHALL fail the fixture check with `Fixture is for another case.` when the fixture's `caseId` differs from `config.caseId`.
3. `cache-builder.ts` SHALL use `config.caseId` in its requests and in the file it writes.
4. `scripts/eval-grounding.ts` and `scripts/build-testimony-cache.ts` SHALL still read the Case 1 data files by default and gain no flag. THE cache file built with `--provider=fake` SHALL be byte-identical to the one built before this spec.

### Requirement 9: The UI reads its case from the registry

**User Story:** As the author of Case 2, I want the screens to read labels, tables and bands from the selected case, so that Case 2 shows its own words.

#### Acceptance Criteria

1. THE file `src/ui/cases/ui-case.ts` SHALL define `UiCase` with: `caseId`, `title` (the picker label), `hyp` and `causeLine` (a string per hypothesis of the case), `coverStory` and `answer` (hypothesis ids), `storyOrder` and `situationForCondition` (the hint table), `conditionHint` (one line per missing condition) and `loadTestimonyCache(): Promise<unknown>`.
2. THE files `src/ui/cases/registry.ts` and `src/ui/cases/case-1.ts` SHALL hold the registry (`getUiCase`, `registeredUiCaseIds`) and the Case 1 value. `src/ui/cases/case-module.ts` SHALL define `CaseModule { caseId; sim: SimCase; engine: EngineCase; ui: UiCase }` with `getCaseModule(caseId)`.
3. THE Case 1 `UiCase` strings SHALL be byte-identical to the strings they replace: `copy.hyp`, `copy.causeLine`, `HINT_TEXT`, and the constants of `hint-table.ts`.
4. THE UI SHALL read bands from `getEngineCase(caseId).config.bands`, not from `src/data`. A pure function that needs them SHALL take `bands: Bands` as a parameter.
5. THESE modules SHALL read the selected case instead of Case 1 constants: `src/ui/onboarding/hint-table.ts` and `hints.ts`, `src/ui/onboarding/leads.ts`, `src/ui/notebook/proof-slots.ts`, `src/ui/panels/verdict-copy.ts`, `src/ui/panels/charts/axes.ts` (with `geometry.ts`, `SignalChart.tsx`, `TrendChart.tsx`), `src/ui/panels/AccusationPanel.tsx`, `src/ui/notebook/AccusePage.tsx`, `src/ui/panels/VerdictPanel.tsx`, the verdict announcement in `src/ui/state/reducer.ts`, and every other non-test module under `src/ui` that holds a Case 1 constant (task 7.2 finds the rest).
6. `copy.hyp` and `copy.causeLine` SHALL leave `src/ui/copy.ts`, and SHALL be listed in `REMOVED_KEYS` of `src/ui/removed-copy.test.ts`. Tests that read hypothesis labels SHALL read them from `getUiCase`.
7. THE hypothesis-keyed wording of `verdict-copy.ts` (the H1, H2 and H3 texts) MAY stay keyed by hypothesis id. THE case-bound decisions (which hypothesis is the answer, which is the cover story, which band to test) SHALL come from the selected case.
8. THE new strings (`title`, `copy.menu.caseLabel`) SHALL obey `copy-length.test.ts`: at most 20 words per sentence, no evidence ID, no hypothesis label, no safety word, and no wall-clock time except where the file already allows one.
9. FOR every registered case: `ui.hyp` and `ui.causeLine` SHALL have exactly the keys of `engine.hypotheses`; `coverStory` and `answer` SHALL be in `engine.hypotheses`; `answer` SHALL equal the rules' answer; `storyOrder` SHALL be a permutation of the conditions the answer rule can report missing.

### Requirement 10: The loaded case lives in state

**User Story:** As a player, I want switching case to give me a fresh investigation, so that no pin, accusation or reply from one case leaks into another.

#### Acceptance Criteria

1. `UiState.caseId` SHALL hold the selected case and SHALL start as `DEFAULT_CASE_ID`. `createInitialState` SHALL accept an optional `caseId`.
2. THE action `{ type: 'caseSelected', caseId: CaseId }` SHALL, for a registered id different from `state.caseId`, return a state in which every field that belongs to the case equals its value in `createInitialState`: `load` is `{ status: 'loading' }`, `cursor`, `maxVisited`, `pinSet`, `selectedWitness`, `selectedHypothesis`, `pending`, `testimony`, `current`, `checkerError`, `revealed`, `hintsShown`, `detail`, `notebook.open`, `witnessPanel.open` and `revealSeq`, `guide`, `leadsDone`, `seenAlarmT`, `hints`, `accusationCount`.
3. THE same action SHALL keep: `seanceOffline`, `endpoint`, `probeStarted`, `consecutiveFailures`, `playback.speed` and `playback.stopAtAlarms` (with `playback.status` set to `paused`), `notebook.page`, `witnessPanel.underTheHood`, `guideProgress`, and `seq` (it never goes back, so a late reply is dropped). `coldOpenDismissed` SHALL be true afterwards, and the guide SHALL restart as a first open does (I8).
4. WHEN the id equals `state.caseId`, or is not registered, `caseSelected` SHALL return the same state object.
5. `loadCase` SHALL take the case id. It SHALL send `{ type: 'load', caseId, seed: getCaseScript(caseId).defaultSeed }` to the worker, build the main-thread fallback with `runCase(caseId, that seed)`, load the cache with `getUiCase(caseId).loadTestimonyCache`, and return `CaseData` with a new `caseId` field.
6. `AppDeps.loadCase` SHALL be `(caseId: CaseId) => Promise<CaseData>`. THE browser deps SHALL memoize one case at a time. WHEN a different case is asked for, the PLC worker of the previous case SHALL be terminated, and a failed load SHALL clear the memo, as today.
7. THE `App` effect SHALL depend on `state.caseId`, so a result that arrives for a case that is no longer selected SHALL be dropped.
8. EVERY narration request SHALL carry `state.caseId` (`NarrateBody.caseId`, `NarrateRequest.caseId`).
9. FOR Case 1, loading SHALL behave as before: one load per page, the same fallbacks, the same timeouts, and the same `CaseData` plus `caseId: 'case-1'`.

### Requirement 11: The Menu case picker

**User Story:** As a player, I want to pick a case from the Menu, so that more cases can be added without a new screen.

#### Acceptance Criteria

1. THE Menu SHALL show, in its Settings group, a labelled select (label `copy.menu.caseLabel`) with one option per registered case, in `registeredCaseIds()` order, each showing `getUiCase(id).title`, and the current case selected.
2. THE select SHALL be operable by keyboard alone, have a target of at least 24×24 CSS px, and convey the current case by its selected text, never by colour alone.
3. WHEN the player chooses a registered case other than the current one, THE Menu SHALL dispatch `caseSelected` and close. WHEN the choice equals the current case, nothing SHALL change.
4. WITH only Case 1 registered, THE picker SHALL still be shown, with one option. No other part of the Room_Screen SHALL change.
5. THE picker SHALL add no Tab_Stop to the closed room and SHALL not break the border, type-scale, one-primary or contrast tests.
6. Examples: the Menu shows "Case" with the option "Case 1: The 2:00 AM Line Stop" selected. With a second case registered in a test, choosing it shows the loading screen and then a room whose cursor is at the start, with no pins.

### Requirement 12: Case 1 does not change

**User Story:** As the owner of the demo, I want the shipped case to behave exactly as before, so that this refactor costs me nothing.

#### Acceptance Criteria

1. THE golden ledger digest of `case-1.scenario.test.ts` and every pinned count SHALL not change, and that file SHALL pass without edits.
2. `src/data/cases/case-1/**` SHALL not change in any byte.
3. EVERY existing test SHALL pass. A test MAY be edited only for the signature changes of this spec (Requirement 14.5), keeping each case's intent.
4. NO text, layout or behaviour of Case 1 SHALL change, except the Case_Picker row in the Menu.
5. THE no-future-knowledge rule, the checker-decides rule and the validator rules SHALL not change.
6. `npm run build` SHALL pass and `scripts/check-bundle.ts` SHALL still find no Gemini key or SDK in the client bundle.

### Requirement 13: Layering, determinism, steering

**User Story:** As a maintainer, I want the layers of `structure.md` to hold, so that the sim stays testable alone and the client bundle stays safe.

#### Acceptance Criteria

1. `src/sim` SHALL import nothing from `src/engine`, `src/ui` or `api`. `src/engine` SHALL import nothing from `src/ui`, and no network or DOM API. `src/ui/cases/**` SHALL import only from `src/sim`, `src/engine`, `src/data` and other `src/ui` modules.
2. THE registries SHALL be plain tables built at import time. They SHALL use no `Math.random()`, `Date.now()` or wall-clock time, so `src/sim` and `src/engine` stay deterministic.
3. NO runtime or dev dependency SHALL be added, and `package.json` SHALL not change.
4. `.kiro/steering/structure.md` SHALL be updated, in task 1.1 before any source edit, with: `case-modules` in the specs list, the new files in the layout block, one dependency rule for `src/ui/cases`, and a `case-modules` row in the Spec ownership table. THE hooks of `.kiro/hooks` SHALL not change. The names `src/engine/case-registry.ts` and `src/engine/checker/**` already match the `scenario-regression` hook, and `api/_lib/handler.ts` the `grounding-guard` hook.
5. A task SHALL not change another spec's files except those the new ownership row names. If a task needs a file outside it (for example in `src/scene`, `server`, `deploy` or `package.json`), it SHALL stop and report.

### Requirement 14: Verification

**User Story:** As the owner of the demo, I want proof that adding a case needs no seam work, so that Case 2 can start from a known-good base.

#### Acceptance Criteria

1. EACH property of the design's table SHALL have a fast-check test that prints the failing seed, in the file the table names.
2. A property test SHALL show that every registered case round-trips through the registries and the api request validator: for each registered id, `getCaseScript`, `getEngineCase` and `getUiCase` agree on the id, and a body built with that id (and arbitrary valid fields) parses to the same `caseId`. For every other value of `caseId` the validator SHALL answer 400.
3. THE final task SHALL run `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario` and `npm run build`, and also `npm run eval:grounding -- --provider=fake`. All SHALL pass.
4. THE spec SHALL end with the golden digest unchanged, the Characterization_Digest unchanged, the committed cache validating, and the search results of Requirement 1.5 and task 7.2 as described.
5. THE test edits allowed by Requirement 12.3 are: the new first argument of `check` and `reveal`, the `caseId` field of the state, `CaseData` and `AppDeps.loadCase`, the new `bands` parameter of the pure UI helpers, and the removal of `copy.hyp` and `copy.causeLine`.
6. EACH task run SHALL append one row to `docs/kiro-log.md` in its existing format.
