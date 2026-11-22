# Implementation Plan: investigation-room

Conventions for every task: this spec owns `src/ui/room/**`, `src/ui/notebook/**` and `src/ui/onboarding/**`, and may change any other file in `src/ui/**`, `src/main.tsx` and `index.html` to build the Room_Screen (26.1). In `src/scene` it may change only the framing exceptions of `structure.md`: the investigation camera preset, `FOG` and `SELECTABLE_EMISSIVE_FLOOR` in `look.ts`; the full-bleed layout and the single `onUnavailable` call in `Scene.tsx`; the full-bleed layout and the Witness_List position in `scene.css`; hit boxes in `witness-parts.ts` (the design changes none); the scene tests that assert those values, the `Scene.test.ts` cases for `onUnavailable`, and new framing tests (26.2, R11–R13). It never changes `src/sim/**`, `src/engine/**`, `src/data/**`, `api/**` or `scripts/**`, and adds no runtime or dev dependency (26.3, 26.5, A4). If a task needs a change there, stop and report it to the user; the owning spec makes it.

React 19 + TypeScript `strict`, named exports only, every player-facing string from `src/ui/copy.ts` (19.1) and every colour from `src/ui/theme/tokens.ts`. In `src/ui`, `*.test.ts` runs in Node and `*.test.tsx` (including `*.pbt.test.tsx` and `*.scenario.test.tsx`) runs in jsdom. Scene tests are `.ts` files; a scene DOM test starts with `// @vitest-environment jsdom`. Full-case ledgers come from the memoized `src/ui/test-support/ledgers.ts`. No test calls the live endpoint or Gemini: every `fetch` is a fake, and the scenario tests use a `fetch` stub that fails the test if called.

Property tests use fast-check, print the failing seed through fast-check's report (properties that draw a simulation seed also put it in the assertion message), and use the `numRuns` of the coverage table at the end: 200 for pure functions, 100 for single-component renders, 15 for the full-room P11 and P12, 25 for the App-level P14 render. The timeout is 60 s per property test, 180 s for P11 and P12. **Every new or adapted property test file is run at least three times** (`npx vitest run <file>` three times) before its task is marked done, and the task notes say so. **Every vacuity guard** (an assertion that a branch was exercised, such as `expect(hiddenCount).toBeGreaterThan(0)`) draws that branch from its own dedicated arbitrary, combined with `fc.oneof({ arbitrary, weight }, …)` so each branch has a fixed share of runs, and counts each branch. A guard never relies on a generic random step mix happening to reach the branch (the lesson of `investigation-ui` P7, P8 and P14).

Test migration (27.1, 27.2): a test file that asserts the old layout is rewritten, never deleted, unless the same task adds the replacement listed in the design's Test migration table and the replacement passes. The number of property test files never goes down: 12 UI files become 22 and 5 scene files become 6.

Order: every group ends in a checkpoint at which `npm run typecheck`, `npm run lint` and `npm test` pass and the app still runs. Groups 2–9 build state and components next to the old `InvestigationLayer`, tested in isolation; group 10 switches the App to the Room_Screen and migrates the old tests in one group; group 11 adds the onboarding UI; group 12 adds the room-wide properties and the guide scenario. Values, strings, tables and formulas come from `design.md`; `requirements.md`, `product.md`, `register-map.md`, `grounding.md` and `#case-1` win on any disagreement. If code must differ from the design, update `design.md` in the same task and say why. Manual results (browser, GPU, playtest) are never invented: those tasks stay unchecked with steps for the user. A task is done when its own tests pass and `npm run typecheck` and `npm run lint` stay green.

## Tasks

- [x] 1. Scope prep, constants, copy and theme
  - [x] 1.1 Confirm the scope and the consumed code (no edits)
    - Check that `.kiro/steering/structure.md` lists, for `investigation-room`, `onUnavailable` in `Scene.tsx`, `FOG` and `SELECTABLE_EMISSIVE_FLOOR` in `look.ts`, and the `SceneProps.onUnavailable` field in `src/ui/scene-model.ts` (design Prerequisites 1).
    - Check that the consumed code of the design's table exists with the names it uses: `src/ui/screens/InvestigationLayer.tsx` (`onSelectWitness`, `PinStateContext`, alarm cue effect), `state/reducer.ts` (`moveCursor`, `addTestimony`), `narration/use-questions.ts` (`Ask`), `panels/SceneSlot.tsx` (glob `'../../scene/index.tsx'`, `SceneBoundary`), `test-support/layer.ts`, `render.tsx`, `arbitraries.ts`, `dom-tokens.ts`, and in `src/scene` `CAMERA_PRESETS`, `FOG`, `SELECTABLE_EMISSIVE_FLOOR`, `AMBIENT_BASE`, `COLORS`, `WITNESS_PARTS` and `failOnce`.
    - Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run test:scenario` once and note the file and test counts as the baseline for later checkpoints.
    - If anything is missing or differs from the design, stop and report it to the user before group 2.
    - _Requirements: 26.1, 26.2, 26.3, 26.4_
  - [x] 1.2 Add `onUnavailable?(): void` to `SceneProps` in `src/ui/scene-model.ts`
    - Optional field with the design's doc comment ("Called at most once per mount when the scene cannot render or applies its Fallback."). No other field changes; `SceneViewModel` and `deriveSceneViewModel` stay as they are (2.3). `src/scene/model.ts` re-exports the type, so the scene picks it up with no edit.
    - `scene-model.test.ts` and `scene-model.pbt.test.ts` pass unchanged.
    - _Requirements: 2.3, 4.1, 26.4, R11_
  - [x] 1.3 Update `src/ui/constants.ts` and keep the three-record view
    - Add `ONBOARDING_STORAGE_KEY = 'ghost-shift.onboarding'`, `PLAYBACK_SPEEDS = [1, 4, 16] as const` and `GUIDE_STEP_COUNT = 7`. Change `TESTIMONY_PER_WITNESS` from 3 to 20 (D12).
    - In `panels/TestimonyView.tsx`, add a local `LATEST_SHOWN = 3` and use it in the existing `latest` view, so the old layer still shows three records per witness.
    - Adapt the "keeps the newest three records per witness" case in `state/reducer.test.ts` to 21 records keeping the newest 20, in order. `InvestigationLayer.should.test.tsx` (testimony history) passes unchanged.
    - _Requirements: 11.7, D12_
  - [x] 1.4 Add the new copy sections to `src/ui/copy.ts`
    - Every section of the design's Copy plan with its final wording: `room`, `menu`, `deck` (including `pausedAt`, `jumpTo`, `tickName`, `keys`, `keysFull`), `notebook`, `machines`, `conversation`, `accuse.expectLabel`, `verdictPlain`, `hintsUsed`, `objective`, `backdrop` (part words with a comment naming their twin, the `WITNESS_PARTS` labels), `foreman` (label, counter, buttons, tags, the seven step notes with both step 4 variants and the three closing notes), `glossary` (the 15 entries, term and explanation) and `hints` (the tier table, chip row labels and popover strings).
    - Not in this task: `causeLine` (task 8.4), and the three changed existing keys `copy.source` (7.1), `copy.h.board` (8.1) and `copy.accuse.legend` (8.4), which change together with the tests that read them.
    - Typed so a missing key is a compile error. No string gives safety advice or maintenance instructions (A6).
    - _Requirements: 15.1, 15.2, 17.1, 17.2, 18.2, 19.1, 19.4, 19.5_
  - [x] 1.5 Source test `src/ui/copy-rules.test.ts` (Node)
    - Parses every `.tsx` under `src/ui/room/`, `src/ui/notebook/` and `src/ui/onboarding/` with `ts.createSourceFile` and fails on a `JsxText` node containing a letter or digit, and on a string literal passed to `aria-label`, `title`, `alt`, `placeholder` or `label` (D21).
    - The folders are empty now, so the test includes self-checks: in-memory sources with JSX text, a literal `aria-label` and a literal `title` are each reported, and a source that uses only `copy.*` is clean. It also asserts that, once a folder exists, at least one file was scanned, so it cannot pass by finding nothing.
    - _Requirements: 19.1, 19.2_
  - [x] 1.6 Copy length and safety test `src/ui/copy-length.test.ts` (Node)
    - Splits every foreman, glossary and hint string on `. `, `? ` and `! ` and fails on a sentence over 20 words; fails on a glossary entry over 40 words in total; fails on the scene's safety regex (`safe|danger|hazard|lockout|caution`) in any of them.
    - Also checks 15.4 and 17.3 on the static text: no foreman note, glossary entry or tier 1 and 2 hint contains an evidence ID (`/EV-[A-Z]+-/`), a wall-clock time (`/\d{1,2}:\d{2}/`) or a hypothesis label from `copy.hyp`.
    - _Requirements: 15.4, 17.2, 17.3, 19.3, 19.5, A6_
  - [x] 1.7 Add the theme tokens and contrast pairs
    - `theme/tokens.ts`: `paper`, `paperInk`, `paperMuted`, `paperEdge`, `foremanBg`, `foremanInk`, `foremanEdge`, `guide`, `shedBg`, `shedWall`, `shedMachine`, `shedPaper`, `shedPlc`, `shedEdge` with the design's hex values, emitted as CSS custom properties the same way as the existing tokens.
    - Add every row of the design's new `CONTRAST_PAIRS` table. Adapt `theme/tokens.test.ts` so each new pair meets its threshold (4.5 or 3).
    - _Requirements: 8.10, 16.4, 22.8_
  - [x] 1.8 Read comma-grouped numbers in `src/ui/test-support/dom-tokens.ts`
    - The number token reads `\d{1,3}(,\d{3})+` as one token and normalises it (`1,197` → `1197`) before comparing with ledger values; a comma followed by a space (for example "ALM-2, ALM-3") still separates tokens (D19).
    - `dom-tokens.test.ts` gains cases: `1,197` gives one token `1197`; `2, 3` gives two; the existing cases pass. `InvestigationLayer.nofuture.pbt.test.tsx` still passes; run it once.
    - _Requirements: 9.3, 20.4_
  - [x] 1.9 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 26.6_

- [x] 2. Reducer: playback, Known_End, notebook, conversation log and room asks
  - [x] 2.1 Add the new state types and initial values in `src/ui/state/state.ts`
    - `PlaybackSpeed`, `PlaybackState`, `NotebookPage`, `NotebookState` (with `revealSeq`), `GuideStep`, `GuideProgress`, `GuideState`, `HintTier`, `HintSituation`, `HintsState`, `ButtonIntent` and `QuestionLabel` exactly as in the design. `pending` and `TestimonyRecord` gain `question: QuestionLabel`; `current` gains `hintRecord`; the state gains `playback`, `notebook`, `guide`, `guideProgress`, `hints` and `accusationCount`.
    - `createInitialState({ seanceOffline, guideProgress })` sets `playback { paused, 1 }`, `notebook { open: false, page: 'machines', underTheHood: false, revealSeq: null }`, `guide { status: 'off' }`, `hints { opened: {}, record: [] }`, `accusationCount: 0`; `guideProgress` defaults to `{ kind: 'not-started' }` when not given. Update every caller (`App.tsx`, `test-support/render.tsx`) so existing tests compile unchanged.
    - _Requirements: 6.1, 8.5, 11.2, 14.3, 16.8, 18.8, D2, D16_
  - [x] 2.2 Change `Announcement.playerTime` to `playerTimes: readonly string[]` (D5)
    - Update every reducer rule that sets a Player_Time, and `a11y/LiveRegions.tsx`, which wraps each time in `playerTimes` in `<time data-player-time>`. Adapt `a11y/LiveRegions.test.tsx` (one time and two times); `dom-tokens` still skips Wall_Clock_Label tokens inside `[data-player-time]`.
    - _Requirements: 6.6, 20.5, 22.6_
  - [x] 2.3 Playback and Known_End actions in `src/ui/state/actions.ts` and `reducer.ts`
    - `playToggled`, `playbackTick`, `speedSet`, `playbackPaused` and the new `knownEndJump` with the rules of the design's action table: no play at 900 (R5); `playbackTick` is ignored unless playing, goes through `moveCursor(cursor + 1)` (6.7), and pauses with "Paused at 02:05:00" at 900.
    - `pauseFirst(state)` runs before `cursorSet`, `cursorStepped`, `previousEvent`, `eventJump` and `knownEndJump` (D4), with the pause announcement `{ text: copy.deck.pausedAt(…), cursor: 0, playerTimes: [time] }`, joined with a hidden-pin notice into one announcement when both happen (D5).
    - Selectors `knownEnd`, `canPlay` and `visibleAlarmTicks(index, c)` (alarm entries up to c grouped by t, in order).
    - Example tests in `state/reducer.test.ts` and `state/selectors.test.ts`: toggle at 899 and 900; tick at 899 pauses at 900 with one announcement; each Manual_Cursor_Action pauses first; `knownEndJump` goes to `maxVisited`; speed change keeps the status; `visibleAlarmTicks` at 379, 380 and 605 (the 7.7 groups).
    - _Requirements: 5.6, 5.11, 6.1, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 7.1, R3, R4, R5_
  - [x] 2.4 Notebook actions
    - `notebookOpened { page? }`, `notebookClosed`, `pageSelected` (clears `revealSeq`) and `underTheHoodToggled`, as in the design. The first open lands on Machines, later opens on the last page (8.5); Under_The_Hood is kept for the session (10.1).
    - Example tests in `state/reducer.test.ts`.
    - _Requirements: 8.4, 8.5, 10.1_
  - [x] 2.5 Question labels and the 20-exchange log
    - `questionSent` carries `question: QuestionLabel` and clears `revealSeq`; `narrationReceived` copies `pending.question` into the record; `addTestimony` keeps the newest `TESTIMONY_PER_WITNESS` (20) per witness.
    - `narration/use-questions.ts` derives the label from the Question it sends (an intent button gives `{ kind: 'intent' }`, free text gives `{ kind: 'text' }`), so existing callers of `ask` keep compiling; the `WitnessPanel` prop change of the panel table follows in task 7.1.
    - Selector `shownConversation(state, witness)`: the witness's records oldest first, the first record with cursor > `state.cursor` replaced by one `{ hidden: true }` marker and later hidden ones dropped (11.6).
    - `accused` stores `hintRecord: hints.record` on `current` and adds 1 to `accusationCount` on success (D16).
    - Example tests: 21 questions to one witness keep the newest 20 in order; text labels stay in memory and in no announcement; `shownConversation` gives one marker; `accusationCount` counts only successful accusations.
    - _Requirements: 11.2, 11.6, 11.7, 11.10, 14.3, 18.8, R9_
  - [x] 2.6 Room asks: `src/ui/room/room-ask.ts` and `roomWitnessActivated`
    - Pure `roomAskDecision(state, witness)`: `'reuse-pending'` when `pending` is an `observe` Question for that witness at `state.cursor`; else `'reuse-exchange'` when a kept record of the witness has `cursor === state.cursor` and the `observe` label; else `'send'` (D24). It reads only records whose cursor equals the Cursor.
    - `roomWitnessActivated { witness, reuse }`: always selects the witness and opens the Notebook on Witnesses; `'reuse-exchange'` sets `revealSeq` to the newest matching record and announces `copy.conversation.shownAgain(name)` once, with that cursor; `'send'` and `'reuse-pending'` set `revealSeq = null`. The reducer recomputes the decision and, if it differs from `reuse`, sets no `revealSeq` and makes no announcement.
    - Example tests in `state/reducer.test.ts`: send, reuse after a reply, reuse while pending, a new send after one step, and the mismatch guard.
    - _Requirements: 2.2, 22.6, R2, D24_
  - [x] 2.7 Room steps in `src/ui/test-support/arbitraries.ts`
    - Add `play`, `pause`, `speed`, `knownEnd`, `notebook` (open, close, page), `underTheHood`, `roomWitness` and `machineAsk` (both through `roomAskDecision`, as the handlers will call it), and `askText` (letters and spaces only), mapped to actions in `stepActions`. The `tick` step comes in task 5.7 and the `hint` and `guide` steps in task 3.7.
    - Draw `roomWitness` and `machineAsk` often enough that repeats at the same Cursor occur in most runs. Existing properties that use the step arbitrary still pass.
    - _Requirements: 20.4, 27.6_
  - [x] 2.8 Property tests P2 and P14 (announcement part) in `src/ui/state/reducer.pbt.test.ts`
    - P2 (new `describe`): for all action sequences, `maxVisited ≥ 660` and never decreases; `knownEndJump` sets the cursor to `maxVisited`; `previousEvent`, `eventJump` and `knownEndJump` never raise the cursor above `maxVisited`, and the first two never above the cursor before. `numRuns` 200.
    - P14, first part: for all sequences with free-text questions, no announcement text contains a question's text. `numRuns` 200.
    - Vacuity guard for P2: one dedicated arbitrary ends with `knownEndJump` after a backward scrub, so the jump moves the cursor in a fixed share of runs; count it. Run the file three times; the existing P1–P5 still pass.
    - Done: `reducer.pbt.test.ts` run three times in a row, 14 of 14 tests passing each time. The jump branch is counted (more than 10 runs, and every one moved the cursor).
    - _Requirements: 5.6, 5.11, 5.13, 11.10, R3, R9_
  - [x] 2.9 Property test P15 in `src/ui/room/room-ask.pbt.test.ts`
    - For all sequences of room activations, Hotspot and Machine_Card asks, cursor moves and narrator replies (a synchronous fake narrator), driven through `roomAskDecision` as the handlers do: at most one `observe` Question per (witness, cursor) pair while an exchange or pending Question for it is kept; every reuse leaves `testimony` and `pending` unchanged; a set `revealSeq` names a kept record whose cursor equals the Cursor. `numRuns` 200.
    - Vacuity guards: three dedicated weighted arbitraries, one per branch (`send`; a reply then a repeat, giving `reuse-exchange`; a repeat while pending, giving `reuse-pending`), each counted. Run the file three times.
    - Done: `room-ask.pbt.test.ts` run three times in a row, 2 of 2 passing each time. Each branch is counted and reached its decision. A mutation check (removing the `revealSeq` clear on a cursor move) made it fail, so the guard bites. The test showed that `revealSeq` had to be cleared on any Cursor change; `moveCursor` and `design.md` (action table) now say so.
    - _Requirements: 2.2, R2, D24_
  - [x] 2.10 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 26.6_

- [x] 3. Onboarding logic: guide, hints, objective and progress store
  - [x] 3.1 Implement `src/ui/onboarding/guide.ts` and the guide actions
    - The step table with titles and completion predicates exactly as in the design (step 2 on paused → playing; step 4 on a Manual_Cursor_Action that changes the Cursor and, when `baselineT` is set, goes below it; step 5 on an added record or a `roomWitnessActivated` with `'reuse-exchange'`; step 6 on a new pin; step 7 on a new `current.seq`).
    - `advanceGuide(prev, next, action, data)` as the reducer post-step: completes the active step only when its predicate holds, starts the next step, sets `baselineT = index.alarmsUpTo(cursor)[0]?.t ?? null` when step 4 starts or resumes, moves to `closing` with the verdict word after step 7, and writes `guideProgress` whenever `guide` changes. Use the same data access `moveCursor` already uses. No predicate reads a clock (16.3).
    - When a step begins, one polite announcement "Night foreman, step {n} of 7: {title}. {text}" with cursor `cursorRef` (16.5).
    - `foremanNoteFor(step, state, index)` returning `{ title, text, cursorRef }`: step 4 gives the alarm variant only while an alarm entry is visible, with `cursorRef` its t. `highlightTargets(guide, notebook)` as in the step table, with the closed-Notebook redirects.
    - Actions `guideAcknowledged`, `guideSkipped`, `guideReplayed` (keeps pins, testimony, verdicts and Cursor, R7), and the start or resume in `coldOpenDismissed` (16.1). `progressToStorage` and `progressFromStorage` for `step-1` … `step-7`, `done`, `skipped`.
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 16.1, 16.3, 16.5, 16.6, 16.7, R7, R8_
  - [x] 3.2 Example tests for the guide logic in `src/ui/state/reducer.test.ts` (new `describe('guide')`)
    - Each step completes only on its action; the 15.5 examples (at 660, `baselineT` is 380, moving to 500 or 604 does not complete step 4 and 379 does; at 300 a manual step completes it and a `playbackTick` does not); step 5 completes on a reused exchange; closing notes per verdict word; Skip and Replay keep the case state; one announcement per step start; resume at a stored step.
    - _Requirements: 15.1, 15.2, 15.5, 16.1, 16.3, 16.5, 16.6, 16.7_
  - [x] 3.3 Implement `src/ui/onboarding/hint-table.ts` and `hints.ts`
    - `CASE_1_ANSWER = 'H3-jam'` and the static tier table from the design (situations `solved`, `not-visible`, `find-change`, `find-normal`, `find-strain`, `ready`).
    - `chooseHint(input)`: steps 1–4 of the design, with candidates only from `check(ledger, { hypothesis: CASE_1_ANSWER, pins: visiblePins, cursor })`; missing conditions in story order a, c, b; tier 3 lists candidate chips per missing condition, "Already pinned." for met ones, and the not-visible text with `{known}` as a Player_Time when any missing condition has no visible candidate. If `check()` returns an error, only tier 1 is offered (Error handling). No network, no narrator (R14).
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 21.1, 21.4, R10, R14_
  - [x] 3.4 Hint actions and examples
    - `hintTierOpened { tier: 1 | 2 }` applied only when it is the next tier for the current situation; `hintAnswerConfirmed` as tier 3 (dispatched only from the confirmation dialog in task 11.6). Both append to `hints.record`.
    - Example tests (Node, `src/ui/onboarding/hints.test.ts`): the 18.11 examples (at 300 with no pins, `not-visible`, and no tier mentions belt speed, current, torque, a jam or a value; at 660 with no pins, `find-change`, and tier 3 names "Conveyor jammed" and lists `EV-SPD-015611`, a current-rise ID or `EV-STS-015620-B1` as `check()` returns it, and `EV-SPD-015610`); tiers open in order; a skipped tier is ignored; `solved` after a supported verdict.
    - _Requirements: 18.1, 18.4, 18.8, 18.11, R10_
  - [x] 3.5 Implement `src/ui/room/objective.ts`
    - Selector `objectiveInput(state, index)` and pure `objectiveText(input)` giving "Guide {n}/7: {title}", "Find what stopped Line 3" with "Clues: {n} · Reports filed: {n}", or "Case solved" with the Hint_Record line. Built only from Static_Text, the guide state, counts and the Effective_Verdict (14.5).
    - Example tests in `src/ui/room/objective.test.ts`: the three texts and the seven guide texts in the step order.
    - _Requirements: 14.2, 14.3, 14.4, 14.5_
  - [x] 3.6 Guide progress store
    - `createOnboardingStore(getStorage?)` in `src/ui/storage.ts` with `read()` and `write()`, every access in try/catch; invalid or missing values and a throwing storage read as `not-started` (or the in-memory value after a write), with no error (16.8).
    - `App.tsx`: `AppDeps.onboarding?: OnboardingStore` (default `createOnboardingStore()`), read once into `createInitialState`, written from an effect when `guideProgress` changes, like the séance preference. `test-support/render.tsx` passes an in-memory store by default so tests never share `localStorage` progress.
    - Tests in `src/ui/onboarding/onboarding-store.test.ts`: valid values, invalid → not started, storage that throws on get, on read and on write. Adapt any existing storage-spy assertion (`storage.test.ts`, `App.shell.test.tsx`) to allow the onboarding key.
    - The old layer ignores the guide state, so the app behaves as before.
    - _Requirements: 16.1, 16.8_
  - [x] 3.7 Hint and guide steps in `src/ui/test-support/arbitraries.ts`
    - Add `hint` (tier 1, tier 2, or the confirmed tier 3) and `guide` (acknowledge, skip, replay), mapped in `stepActions`. Existing properties still pass.
    - _Requirements: 20.4, 27.6_
  - [x] 3.8 Property tests P7 and P8 in `src/ui/onboarding/guide.pbt.test.ts`
    - P7: for all steps (1–7 and the three closing notes) and all c in [0, 900] plus `BOUNDARY_CURSORS`, `foremanNoteFor` on the Ledger equals the result on `truncated(c)`; its text has no evidence ID, no value token and no wall-clock time; the step 4 alarm variant appears only when an alarm with t ≤ c exists. `numRuns` 200.
    - P8: for all action sequences, the step changes only on an action whose predicate holds; `playbackTick`, `speedSet`, `hintTierOpened` and `detailOpened` never complete a step; step 4 completes only below the baseline, or on a manual cursor change when there was none; skip and replay keep `pinSet`, `testimony`, `current` and `cursor`. `numRuns` 200.
    - Vacuity guards: dedicated weighted arbitraries for step 4 started with an alarm visible and with none, and for a skip and a replay mid-guide, each counted. Run the file three times.
    - Done: `guide.pbt.test.ts` run three times in a row, 3 of 3 tests passing each time. Every branch is counted (step 4 with an alarm, step 4 with none, skip and replay mid-guide, each more than 10 runs). A mutation check (step 4 ignoring the baseline) made P8 fail. P7 strips the line's name Line 3 before scanning for value tokens.
    - _Requirements: 15.1, 15.3, 15.4, 15.5, 16.3, 16.7, 20.6, R7_
  - [x] 3.9 Property tests P6 (pure part) and P10 in `src/ui/onboarding/hints.pbt.test.ts`
    - P6: for all c, Pin_Sets drawn from entries visible at c and from later entries (Hidden_Pins), and Effective_Verdicts, `chooseHint` on the Ledger deep-equals `chooseHint` on `truncated(c)` (situation, every tier's text and chips), and no chip or text holds an ID of an entry with t > c. `numRuns` 200.
    - P10: for all states, `objectiveText` says "Case solved" iff the Effective_Verdict is supported; no tier 1 or 2 text and no foreman note contains a hypothesis label; tier 3 contains `copy.hyp[CASE_1_ANSWER]` only in `find-*` and `ready`, and only after `hintAnswerConfirmed`; no onboarding function changes `current`. `numRuns` 200.
    - Vacuity guards: one dedicated weighted arbitrary per Hint_Situation (six), built to reach it (for example `ready` from the three solving pins at c ≥ 380), each counted; and one each for tier 3 confirmed and not confirmed. Run the file three times.
    - Done: `hints.pbt.test.ts` run three times in a row, 4 of 4 tests passing each time. The six situations, tier 3 confirmed and not confirmed, and hidden pins are each counted (more than 10). A mutation check (condition H3-c mapped to the wrong situation) made P6 and P10 fail.
    - _Requirements: 14.5, 18.5, 18.6, 18.10, 21.1, 21.6, R10_
  - [x] 3.10 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 26.6_

- [x] 4. Scene framing and scene availability (`src/scene` exceptions only)
  - [x] 4.1 Change the framing constants in `src/scene/look.ts`
    - `CAMERA_PRESETS.investigation`: position (7.9, 4.5, 4.3), target (1.5, 1.5, −2.3), fov 57. `SELECTABLE_EMISSIVE_FLOOR` 0.04 → 0.13. `FOG` near/far 6/24 → 9/30. The cold-open preset, colours, lights and hit boxes do not change (D18, 3.6).
    - Run `npx vitest run src/scene`: `animation.test.ts`, `animator.test.ts`, `mapping.test.ts` and both `picking.test.ts` suites pass with no value edit (A7). If a picking suite fails, stop and report to the user; do not tune hit boxes or other constants.
    - Done: all 25 scene test files (194 tests) passed with no value edit and no hit-box change.
    - _Requirements: 3.1, 3.2, 3.4, 3.5, 3.6, 26.2, R12_
  - [x] 4.2 Property test P13 in `src/scene/framing.pbt.test.ts`
    - Builds a `PerspectiveCamera` from `CAMERA_PRESETS.investigation` (near 0.1, far 40) and projects the eight corners of every `WITNESS_PARTS` hit box. For all aspect ratios a in [1, 21/9] (`fc.double`, no NaN), plus 1, 640/552, 640/480, 640/456, 4/3, 16/10, 16/9, 1024/600, 1280/552 and 21/9 as examples: the union's centre `|(minX + maxX) / 2| / 2 ≤ 0.05` (3.1), and every corner has |x|, |y| ≤ 1 (3.2). `numRuns` 200.
    - No vacuity guard is needed (one branch). Run the file three times.
    - Done: `framing.pbt.test.ts` run three times in a row, 4 of 4 tests passing each time (10 example aspects, 200 random aspects, a self-check that the old camera fails).
    - _Requirements: 3.1, 3.2, 3.7, R13_
  - [x] 4.3 Example tests in `src/scene/framing.test.ts`
    - At 1280×552, 1280×480, 640×552, 640×480 and 640×456 every hit box spans at least 32 × 32 CSS px; at 1024×600 and 1024×528 at least 24 × 24 (3.3).
    - The camera position is at least 0.05 m inside the room bounds of `geometry/builders.ts` (x and z walls, ceiling beams), read as constants copied into the test with a comment naming their source.
    - _Requirements: 3.3, 3.5, 3.7, R13_
  - [x] 4.4 Lights-out contrast test `src/scene/lights-out.test.ts`
    - For each part, the design's formula: `L_part = (1 − f)·(ρ_part·A/π + e) + f·L_fog`, `L_bg = (1 − f)·(ρ_bg·A/π) + f·L_fog`, with ρ the WCAG relative luminance of the `COLORS` hex (belt: mean of the two stripe colours), `A = AMBIENT_BASE`, `e = SELECTABLE_EMISSIVE_FLOOR`, f from the fog distance to the hit-box centre. The ratio is at least 3 against the brightest background in the design's adjacency table (interpretation 3).
    - A self-check: with the old values (0.04, 6/24) the lowest ratio is below 3, so the test can fail.
    - _Requirements: 3.4, 3.7, R12, R13_
  - [x] 4.5 Add the notebook-open size to `src/scene/picking.test.ts`
    - One added case that repeats the existing checks at the 278 × 240 internal size (centre picks, empty corners, clickable pixels, visible own-geometry pixels and the 50% occlusion limit). No existing case changes.
    - _Requirements: 2.5, 3.3, R13_
  - [x] 4.6 Add the `onUnavailable` call to `src/scene/Scene.tsx`
    - Exactly the design's three changes: keep `onUnavailable` in a ref with a `reported` guard; `useEffect(() => { if (!canRender) report(); }, [])`; in `failOnce`, after the `unmounting` guard and before `moveFocusToWitnessPanel`, `report()`. A normal unmount never reports. Nothing else in the file changes.
    - `src/scene/Scene.test.ts` gains cases: called once without WebGL 2; called once on failure, before focus moves; never on a normal unmount or a healthy render; a missing callback is fine.
    - _Requirements: 4.1, 26.2, R11_
  - [x] 4.7 Full-bleed layout in `src/scene/scene.css`, and the UI containers in `src/ui/theme/app.css`
    - `scene.css`: `.gs-scene { position: relative; width: 100%; height: 100% }`, `.gs-scene-canvas { position: absolute; inset: 0 }` (the `aspect-ratio` and `max-height` rules go), and `.gs-scene-witnesses` at the bottom left with `max-width: calc(100% - 16px)` and the `raised` background, as in the design.
    - `app.css`: the cold open's scene container gets `aspect-ratio: 16 / 9; max-height: min(45vh, 480px)`, so the cold open keeps its size. Until task 10.1, the old layer's scene container gets a temporary 16:9 box rule with a comment "removed in investigation-room 10.1", so the scene keeps a height in the old layout.
    - `src/scene/imports.test.ts` and `source-rules.test.ts` still pass.
    - _Requirements: 2.1, 3.6, 26.2_
  - [x] 4.8 `onUnavailable` and `placeholder` in `src/ui/panels/SceneSlot.tsx`
    - `placeholder` is the `Suspense` fallback. `onUnavailable` is called once from an effect when no loader exists, WebGL 2 is missing or the model is undefined; from `SceneBoundary.componentDidCatch`; and is passed to `Scene` for its own fallbacks (design SceneSlot section).
    - `panels/SceneSlot.test.tsx` gains the non-layer cases: `onUnavailable` once for each failure path, never on success, and the placeholder shown while loading. Its layer cases stay until task 10.9.
    - Done: 9 added cases (reports once for no WebGL 2, no model, a rejected loader, a missing Scene export and a scene that calls back twice; never on success; placeholder while loading; no callback). The no-loader path is unreachable through the prop (loader = undefined takes the default), so it has no case.
    - _Requirements: 4.1, 4.2, R11_
  - [x] 4.9 Checkpoint: run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`; all pass
    - `build` is included because the scene chunk changed; `check-bundle` stays clean. Delete `dist/` afterwards.
    - _Requirements: 26.4, 26.6_

- [x] 5. Replay deck, playback timer and tick strip
  - [x] 5.1 Adapt `src/ui/panels/Scrubber.tsx`
    - `chrome?: 'full' | 'track'` (default `'full'`): `'track'` renders only the slider. New `onTogglePlay?()`: Space and K on the slider call it (5.9). Keys and the rAF-batched drag are unchanged.
    - `panels/Scrubber.test.tsx`: the key cases are repeated for `chrome="track"`, plus Space and K calling `onTogglePlay`. The `'full'` cases stay as they are until task 10.9.
    - _Requirements: 5.8, 5.9, 25.2_
  - [x] 5.2 Implement `src/ui/room/ticker.ts` and `src/ui/test-support/ticker.ts`
    - `Ticker { now(); request(cb); cancel(id) }` and `browserTicker()` (`performance.now` and `requestAnimationFrame`). `fakeTicker()`: `now = () => Date.now()`, `request = (cb) => setTimeout(cb, 16)`, for use with `vi.useFakeTimers()`.
    - The browser clock appears only in `src/ui/room` (6.10).
    - _Requirements: 6.10, D3_
  - [x] 5.3 Implement `src/ui/room/use-playback.ts`
    - Pure `dueCursor(origin, nowMs, speed) = min(900, origin.cursor + floor((nowMs − origin.ms) × speed / 1000))`.
    - `usePlayback({ playback, cursor, dispatch, ticker })`: while playing, keeps an origin set on play start, on a speed change and when the cursor differs from what playback expects; each frame dispatches at most one `playbackTick` when `dueCursor > cursor`; cancels on pause, unmount and at 900; a `visibilitychange` listener dispatches `playbackPaused` when hidden and nothing on return. No clock value enters an action.
    - _Requirements: 6.1, 6.2, 6.5, 6.8, 6.10, 25.2, R4, D3_
  - [x] 5.4 Fake-timer tests in `src/ui/room/use-playback.test.tsx`
    - With `fakeTicker()` and `vi.useFakeTimers()`: 4x from 0 for 10 s → 40 ± 1; 16x from 880 stops at 900 after about 1.25 s and Play shows "End of tape"; a speed change continues from the current second; each Manual_Cursor_Action pauses; a hidden document pauses and stays paused when visible again; one "Paused at" announcement per pause and none per second; playback works with Reduce_Effects on (6.9).
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.8, 6.9, 6.12_
  - [x] 5.5 Implement `src/ui/room/TickStrip.tsx` with `src/ui/room/TickStrip.test.tsx`
    - `role="toolbar"` "Alarms so far", one button per `visibleAlarmTicks` group at `left: t / 900 × 100%`, a visible label ("ALM-1", "ALM-2, ALM-3") with a ▲ shape, accessible name "{time}: {summaries}", one tab stop with arrow keys; activation dispatches `eventJump { t }`, which pauses first. Nothing is rendered for an alarm with t > Cursor (7.2).
    - Tests: the 7.7 examples at 379, 380 and 605; names; one tab stop; activation pauses and jumps.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.7, 22.8_
  - [x] 5.6 Implement `src/ui/room/ReplayDeck.tsx` with `src/ui/room/ReplayDeck.test.tsx`
    - The design's control table in the 5.2 order: Start, 1 s back, Play/Pause (glyph plus text; "End of tape" and disabled at 900), 1 s forward, "Jump to {time}" with `<time data-player-time>` and disabled at Known_End, Speed `RadioGroup` (1x default), Previous event, Big_Clock (28 px, window line beside or below), Track (`Scrubber chrome="track"` with `onTogglePlay`) over the Tick_Strip, and the key list line. The root `onKeyDown` handles K from any deck control; the deck holds no text field (R6). Calls `usePlayback` with a `ticker` prop. CRT styling as today (8.10).
    - Tests (with `renderWithReducer`): every control, the order, labels and accessible names, Play shape and text, "End of tape", the Jump label as Player_Time and disabled at Known_End, the speed group, K and Space only inside the deck, the key list.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 8.10, 22.7, 22.8, R5, R6_
  - [x] 5.7 Property test P1 in `src/ui/room/playback.pbt.test.ts`
    - Add the `tick` step (advance a fake ticker by 0–2000 ms, with `dueCursor` driving `playbackTick` one per frame, as the hook does) to `test-support/arbitraries.ts`.
    - For all sequences of deck actions, manual cursor actions, `notebook*` actions and ticks: the cursor is an integer in [0, 900]; during uninterrupted playback each change is exactly +1; after any Manual_Cursor_Action the status is `paused`; playback never passes 900 and is `paused` there; after n ms of uninterrupted play from c0 at speed s the cursor is `min(900, c0 + floor(n·s/1000))` ± 1. `numRuns` 200.
    - Vacuity guards: dedicated weighted arbitraries for an uninterrupted play run, a play run interrupted by a Manual_Cursor_Action, and a play run that reaches 900, each counted. Run the file three times.
    - _Requirements: 5.13, 6.1, 6.2, 6.3, 6.4, 6.8, 6.11_
  - [x] 5.8 Property test P3 in `src/ui/room/TickStrip.pbt.test.tsx`
    - For all c in [0, 900] plus `BOUNDARY_CURSORS`, the Tick_Strip rendered from the Ledger equals the render from `truncated(c)` (`innerHTML`), and contains no ID of an entry with t > c. `numRuns` 100.
    - Run the file three times.
    - Done: run three times in a row, 1 of 1 passing each time.
    - _Requirements: 7.2, 7.6, 20.6_
  - [x] 5.9 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 26.6_

- [x] 6. Notebook shell, Machines page and Under the hood
  - [x] 6.1 Implement `src/ui/a11y/Popover.tsx` with `src/ui/a11y/Popover.test.tsx`
    - Non-modal: `role="dialog"`, `aria-modal="false"`, `aria-labelledby`; focus moves in on open and back to the opener on close; Escape closes it and calls `stopPropagation` (D20); no focus trap.
    - Tests: focus in and back, Escape closes only the innermost layer, Tab can leave the popover.
    - _Requirements: 17.4, 22.3, 22.4_
  - [x] 6.2 Implement `src/ui/onboarding/glossary.ts` and `TermButton.tsx`
    - `glossary.ts` reads the entries from `copy.glossary`. `TermButton`: visible "?", accessible name "What is {term}?", at least 24 × 24 CSS px, opens a `Popover` with that one entry by click or keyboard, never by hover alone.
    - Start `src/ui/onboarding/GlossaryPanel.test.tsx` with a Term_Button `describe`: name, size class, focus in on open and back on close, Escape, no hover-only path. Task 11.5 adds the panel cases.
    - _Requirements: 17.5, 17.7, 22.7_
  - [x] 6.3 `Panel` `level?: 2 | 3` and `src/ui/notebook/plain-format.ts`
    - `Panel` renders its heading at the given level (default unchanged), so panels inside a Page are h3 (D23).
    - `plainValue(code, raw)` (`formatValue` with a comma between thousands), `plainRange(code)` from `SIGNAL_AXES[code].band` ("Normal: 1,150–1,250 rpm") and `plainReading(code, raw)` ("Belt: 1,197 rpm, normal", band "normal", "above normal" or "below normal").
    - Tests in `src/ui/notebook/plain-format.test.ts`: 1197 → "1,197", 999 → "999", the range text, each band word, and the 9.11 readings at 370 and 371.
    - _Requirements: 9.2, 9.3, 9.11, 19.4, D19, D23_
  - [x] 6.4 Sparkline variant of `src/ui/panels/charts/SignalChart.tsx`
    - `variant?: 'full' | 'sparkline'` and `labelledBy?: string`. Sparkline hides the title, tick and alarm text labels and the readout row, and keeps the band with edge lines, out-of-band markers by shape, alarm lines, the cursor line and hover; only samples with t ≤ Cursor (9.4).
    - `SignalChart.test.tsx` gains sparkline cases. `SignalChart.pbt.test.tsx` (`investigation-ui` P9) gains the sparkline as a second render mode, drawn from its own weighted arbitrary next to the full mode; run the file three times.
    - _Requirements: 9.4, 20.6, 27.2_
  - [x] 6.5 Plain variant of `src/ui/panels/StatusPanel.tsx`
    - `variant?: 'full' | 'plain'`. Plain shows "Running / Torque warning / Thermal trip / E-stop: on|off" with the ■/□ shapes, "LATCHED · NOT ACKNOWLEDGED" plus "Nobody acknowledged this warning." while bit 1 is set, Term_Buttons for status bits, e-stop, thermal trip and latched, and the Pin_Control for the status sample; no status-word ID text. The full variant is unchanged.
    - Tests go in `notebook/MachinesPage.test.tsx` (task 6.9).
    - _Requirements: 9.5, 17.6, 22.8_
  - [x] 6.6 Implement `src/ui/notebook/MachineCard.tsx`, `LogbookCard.tsx` and `MachinesPage.tsx`
    - `MachineCard` per the design sketch: h3 plain name with Term_Buttons, witness name, Plain_Reading with the band glyph and text, normal range, Sparkline (`labelledBy` the title and reading), `PinControl` for the sample at the Cursor, "Ask {name}"; TMP and VIB cards get the "Last 8 hours" disclosure with `TrendChart`.
    - `LogbookCard`: `StatusPanel variant="plain"` and "Ask The Logbook". `MachinesPage`: cards in `WITNESSES` order (Drive, Stator, Belt, Logbook, Bearing), then Under_The_Hood. Renders nothing into a live region (9.9).
    - "Ask" calls an `onAsk(witness)` prop. The Room wires it in task 10.1 to `roomAskDecision`, `roomWitnessActivated` and `ask` only for `'send'`, then focuses the Witnesses tab (D17).
    - _Requirements: 9.1, 9.2, 9.5, 9.6, 9.7, 9.8, 9.9, 12.4, D17_
  - [x] 6.7 Implement `src/ui/notebook/UnderTheHood.tsx` with `src/ui/notebook/UnderTheHood.test.tsx`
    - A button with `aria-expanded` bound to `notebook.underTheHood` (collapsed by default, kept for the session); while expanded, the plain sentence with Term_Buttons for historian, PLC and Modbus register, the `WireTapPanel` for the Cursor_Poll with addresses 40001–40005 and raw values, and the Modbus probe inside when `CaseData.worker` exists. Keeps the CRT look on the paper page (8.10).
    - Tests: collapsed by default, `aria-expanded`, kept across page switches, the sentence and its Term_Buttons, the wire tap inside, the probe inside when a worker exists.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 8.10_
  - [x] 6.8 Implement `src/ui/notebook/Notebook.tsx` and `NotebookTabs.tsx` with `src/ui/notebook/Notebook.test.tsx`
    - Region "Notebook" with a visually hidden h2; `role="tablist"` with four tabs (roving `tabIndex`, arrows, Home, End, selection follows focus), labels "Machines", "Witnesses: {name}", "Clues ({n})" and "Accuse", the selected tab marked by `aria-selected`, a solid underline and bold text; "Close notebook"; one `role="tabpanel"` with only the active Page, each in its own `PanelBoundary`; nothing rendered while closed; Escape on the root closes it when no inner layer handled it (D20).
    - Create first versions of `WitnessesPage.tsx`, `CluesPage.tsx` and `AccusePage.tsx` that wrap the existing panels unchanged with their page heading (`WitnessPanel` and `TestimonyView`; `EvidenceBoard`, `AlarmLog`, `EventList` and `NotesPanel`; `AccusationPanel`, `VerdictPanel` and `CoronerView`). Groups 7 and 8 complete them. No placeholder content.
    - Tests (with `renderWithReducer`): tab keys, labels and counts, first open on Machines and the last page after, focus to the active tab on open and back to the opener on close or Escape, closed renders no page, the page error message for a throwing page (1.8). The non-modal and side-by-side checks need the room and are in task 10.4.
    - _Requirements: 1.8, 8.3, 8.4, 8.5, 8.6, 8.7, 8.9, 22.4, 22.8, D20, D23_
  - [x] 6.9 Tests for the Machines page and property P4
    - `src/ui/notebook/MachinesPage.test.tsx`: the 9.11 examples (370: "Belt: 1,197 rpm, normal" with a Pin for `EV-SPD-015610`; 371: "below normal" with `EV-SPD-015611`; 380: "Torque warning: on" and "LATCHED · NOT ACKNOWLEDGED"), range text, comma grouping, card order, Last 8 hours, Ask calls `onAsk`, Term_Buttons in card labels, nothing announced on a cursor change.
    - P4 in `src/ui/notebook/MachinesPage.pbt.test.tsx`: for all c in [0, 900] plus `BOUNDARY_CURSORS` and Under_The_Hood open or closed, the page render from the Ledger equals the render from `truncated(c)` and names no later entry. `numRuns` 100. Vacuity guard: open and closed Under_The_Hood each from its own weighted arbitrary, counted. Run the file three times.
    - _Requirements: 9.1, 9.2, 9.3, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 10.2, 20.6_
  - [x] 6.10 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 26.6_

- [x] 7. Witnesses page and conversation log
  - [x] 7.1 Plain sources and the `WitnessPanel` question label
    - Change `copy.source` to the plain descriptions of the design ("Belt speed sensor", "Shift note", …) (D22). `WitnessPanel`'s `ask` passes the question label (D12); free text stays in component state until sent; every witness option keeps `data-gs-witness`.
    - Adapt `panels/WitnessPanel.test.tsx`: plain sources instead of register numbers; its `TestimonyView` `latest` cases still show three. Its `renderApp` cases keep working on the old layer until task 10.9.
    - _Requirements: 11.1, 11.5, 19.4, D12, D22_
  - [x] 7.2 Implement `src/ui/components/EvidenceChip.tsx` with `src/ui/components/EvidenceChip.test.tsx`
    - A plain label "{witness name}, {time}" that opens the Evidence_Detail, then the evidence ID, then a `PinControl` (11.4). The label is built from the entry, which is always visible when a chip is shown.
    - Tests: label text, activation opens the detail, Pin toggles, accessible names.
    - _Requirements: 11.4, 12.4_
  - [x] 7.3 Conversation mode of `src/ui/panels/TestimonyView.tsx`
    - `mode?: 'latest' | 'conversation'`. Conversation: the `shownConversation` list oldest first, up to 20; each exchange shows the question (intent label or the player's text, as plain text), "asked at {time}" and the reply (silent text, claims with Evidence_Chips, the "UNSUPPORTED" stamp, "does not answer", source label, as `investigation-ui` 9.6–9.9); one "Later conversation is hidden." marker; "Waiting for {name}…" at the end while pending.
    - `revealSeq?: number`: that exchange is scrolled into view (`block: 'nearest'`) and tagged "Shown again" in text, without moving focus (D24). `latest` mode is unchanged.
    - Only validated claims are shown (11.9); nothing is rendered as HTML (`no-html.test.ts` still passes).
    - _Requirements: 11.2, 11.3, 11.6, 11.7, 11.8, 11.9, 2.2_
  - [x] 7.4 Complete `src/ui/notebook/WitnessesPage.tsx`
    - `WitnessPanel` (seven witnesses, plain sources, Intent_Buttons and the free-text field with its 200-character count) then `TestimonyView mode="conversation" revealSeq={notebook.revealSeq}`. The page's own intent buttons and free text always send a Question (D24). Other controls stay usable while pending (11.8).
    - _Requirements: 11.1, 11.2, 11.5, 11.8, D24_
  - [x] 7.5 Tests in `src/ui/notebook/WitnessesPage.test.tsx`
    - Plain sources and `data-gs-witness`; exchange order, question labels and "asked at" times; Evidence_Chip label, open and Pin; the hidden marker once after scrubbing back; the pending text; plain-text rendering of a question containing `<b>`; 21 questions to one witness keep the newest 20 in order; `revealSeq` marks exactly one exchange "Shown again"; "What do you see now?" on this page sends even when an exchange exists at the Cursor.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.6, 11.7, 11.8, 11.9, D24_
  - [x] 7.6 Property test P5 in `src/ui/notebook/ConversationLog.pbt.test.tsx`
    - For all action sequences with questions (intents, free text from letters and spaces, and repeated room asks of the same witness at the same Cursor) and every resulting cursor c: the Conversation_Log render from the Ledger equals the render from `truncated(c)`; it shows no exchange with cursor > c; the hidden marker at most once; at most 20 exchanges; at most one "Shown again", and only on an exchange with cursor = c; no later ID. `numRuns` 100.
    - Vacuity guards: dedicated weighted arbitraries for "asked late, then scrubbed back" (hidden marker shown), "repeat room ask at the same Cursor" (Shown again), and "more than 20 questions to one witness" (cap reached), each counted. Run the file three times.
    - Done: `ConversationLog.pbt.test.tsx` run three times in a row, 1 of 1 passing each time. The three branches are each counted, and each reached its goal (marker shown, "Shown again" shown, cap of 20 reached). A mutation check (`shownConversation` adding a marker for every hidden record) made it fail with seed 2118119060, so the guard bites.
    - _Requirements: 2.2, 11.6, 11.7, 11.9, 20.6_
  - [x] 7.7 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - Done: typecheck and lint clean; `npm test` 133 files, 1493 tests passed. The run printed Vitest's "Resolve unhandled errors" warning; its details could not be read because the shell stopped starting processes right after (see group 8).
    - _Requirements: 26.6_

- [x] 8. Clues and Accuse pages, cause lines
  - [x] 8.1 Pinned clues order in `src/ui/panels/EvidenceBoard.tsx`
    - `copy.h.board` becomes "Pinned clues". Each item shows witness name, Wall_Clock_Label and summary, then the ID (12.2). Hidden-pin notice, Unpin and Delete key unchanged.
    - Adapt `EvidenceBoard.test.tsx` (item order) and `EvidenceBoard.pbt.test.tsx` (`investigation-ui` P13, heading constant and item order); run the property file three times.
    - _Requirements: 12.1, 12.2, 12.5, 27.2_
  - [x] 8.2 Printout variant of `src/ui/panels/AlarmLog.tsx`
    - `variant?: 'table' | 'printout'`. Printout renders each row as a paper slip: time, ▲/◆, summary, latched tag, ID and Pin_Control, with a solid `paperEdge` border and a dotted top edge (12.3).
    - `AlarmLog.test.tsx` gains printout cases; `AlarmLog.pbt.test.tsx` (`investigation-ui` P11) gains the printout as a second render mode from its own weighted arbitrary; run it three times.
    - _Requirements: 12.1, 12.3, 12.4, 20.6, 22.8, 27.2_
  - [x] 8.3 Complete `src/ui/notebook/CluesPage.tsx`
    - In order: `Panel` "Pinned clues" (`EvidenceBoard`); `Panel` "Alarm log" with Term_Buttons for PLC and "latched and not acknowledged" (`AlarmLog variant="printout"`, then `EventList`); `Panel` "Shift notes" (`NotesPanel` in `.gs-printouts`, verbatim with authors). Panels at level 3.
    - Tests in `src/ui/notebook/CluesPage.test.tsx`: order, Term_Buttons, a Pin on an alarm Printout and a note Printout, hidden-pin notice after scrubbing back.
    - _Requirements: 12.1, 12.3, 12.4, 12.5, 17.6_
  - [x] 8.4 Cause lines in `copy.ts` and `src/ui/cause-lines.test.ts`
    - `copy.causeLine` with the three lines of the design, keyed by hypothesis, and `copy.accuse.legend` "What stopped Line 3?" (update any old test that reads the legend by text, including the solve scenario if it does).
    - `cause-lines.test.ts` (Node): each line has at most 25 words, no `/EV-[A-Z]+-/`, no `/\d{1,2}:\d{2}/`, no digit; exactly one line per key of `copy.hyp`; the longest has at most 1.5 times the words of the shortest; no line contains a hypothesis label, a ranking word (`likely|probably|most|best|real|true`) or the safety regex.
    - _Requirements: 13.7, 13.8, 13.9, 13.11, A6_
  - [x] 8.5 Cause lines on the form: `RadioGroup` description and `AccusationPanel`
    - `a11y/RadioGroup.tsx`: optional per-option `description`, rendered under the label and linked by `aria-describedby`; `RadioGroup.test.tsx` gains a case.
    - `panels/AccusationPanel.tsx`: legend from `copy.accuse.legend`; each hypothesis in the D8 order with its Cause_Line under "What you would expect to see"; attached clues with witness name and time beside each ID and their count; new `hintRecord` prop shown as the Hint_Record line. The verdict-heading focus effect stays (13.4).
    - _Requirements: 13.1, 13.4, 13.7, 13.8, 13.10, 18.8, D25_
  - [x] 8.6 Plain verdict sentence and hints used in `src/ui/panels/VerdictPanel.tsx`
    - After the verdict word, `copy.verdictPlain[verdict]`; "Hints used: none" or "Hints used: 1, 2, 3" from `current.hintRecord` (18.8). Everything else unchanged.
    - `VerdictPanel.test.tsx` gains the three sentences and both Hint_Record lines; `VerdictPanel.pbt.test.tsx` (P6, P7) still passes with its dedicated `resultBranchesArb`; run it three times.
    - _Requirements: 13.2, 13.3, 18.8, 27.2_
  - [x] 8.7 Complete `src/ui/notebook/AccusePage.tsx` with `src/ui/notebook/AccusePage.test.tsx`
    - In order: `Panel` "Incident report" (`AccusationPanel` with `hintRecord`), `Panel` "Verdict" with `SimulatedLabel` (`VerdictPanel`), `Panel` "Coroner's report" with `SimulatedLabel` (`CoronerView`). The only "Accuse" button in the app once the room replaces the layer (13.6).
    - Tests: Incident_Report parts, a Cause_Line under each hypothesis in D8 order with `aria-describedby`, plain verdict sentences, Hint_Record lines, focus to the verdict heading, Simulated labels, the coroner's report only after supported or Reveal, a wrong accusation listing its contradicting IDs.
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 21.5, 21.6_
  - [x] 8.8 Checkpoint: run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run test:scenario`; all pass
    - `test:scenario` is included because the legend and board heading changed under the old solve test.
    - Done 2026-11-22: typecheck and lint clean, `npm test` 172 files and 1792 tests pass, `npm run test:scenario` 14 tests pass, and the changed property files (EvidenceBoard, AlarmLog, VerdictPanel, ConversationLog) passed three runs each. Kiro wrote 8.1 to 8.7, but its shell stopped starting processes (0xC0000142) before it could run them; the checks were run after the run ended.
    - _Requirements: 26.6_

- [x] 9. Room parts: backdrop, room view, top bar and menu
  - [x] 9.1 Implement `src/ui/room/backdrop-layout.ts` and `src/ui/room/Backdrop.tsx`
    - `backdrop-layout.ts`: the static Hotspot table (witness, part word from `copy.backdrop`, left, top, width, height in percent), in `WITNESSES` order, with a comment naming its twin in `src/scene/witness-parts.ts`.
    - `BackdropDrawing`: memoized, no props, an inline `<svg viewBox="0 0 640 360" aria-hidden="true" focusable="false">` with `rect`, `polygon`, `line` and `circle` only, classes `gs-shed-*` coloured by the `shed*` tokens; the parts of the design; no text, no gradient animation, no `<animate>` (4.3, 25.4).
    - Hotspot group: `role="group"` "Line 3 witnesses" over the same 16:9 box, seven HTML buttons with `data-gs-witness`, `aria-pressed` only on the selected witness, name "{name}, {part}", a visible name tag, at least 24 × 24 CSS px, roving `tabIndex` with arrows (wrap), Home and End (4.4, 4.5). State shown only from `model.selectedWitness` (4.7). Optional `showHotspots` prop for the loading placeholder (4.2).
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.7, 4.8, 22.5, 22.7, 25.4_
  - [x] 9.2 Implement `src/ui/test-support/scene-stub.ts`
    - A scene loader whose `Scene` renders a toolbar with the class `gs-scene-witnesses` and seven `data-gs-witness` buttons that call `onSelectWitness`, and that can call `onUnavailable` on demand (moving focus to the first `[data-gs-witness]` first, as the real `failOnce` does).
    - _Requirements: 4.1, 4.8, 27.5_
  - [x] 9.3 Implement `src/ui/room/RoomView.tsx`
    - `main` landmark labelled by a visually hidden h2 "Line 3". `sceneStatus` `'trying' | 'unavailable'` in component state (start `'unavailable'` when no loader exists); `SceneSlot` with the model, `onSelectWitness`, `onUnavailable` and `placeholder={<BackdropDrawing />}` while trying; `Backdrop` with Hotspots when unavailable; the synchronous focus record and the layout effect that focuses the selected Hotspot after a fallback (D9, 4.8).
    - `onSelectWitness` and Hotspot activation run the room ask: `roomAskDecision(stateRef.current, witness)`, dispatch `roomWitnessActivated`, call `ask({ intent: 'observe' }, witness)` only for `'send'`; focus stays (2.2).
    - _Requirements: 2.1, 2.2, 2.4, 2.6, 4.1, 4.2, 4.6, 4.8, D9, D24_
  - [x] 9.4 Tests in `src/ui/room/Backdrop.test.tsx`
    - Seven Hotspots in order with names and size; `aria-pressed`; roving keys; Enter and Space activate; activation selects, opens Witnesses and sends one Question; a second activation of the same Hotspot at the same Cursor sends none; the drawing is hidden from assistive technology; the placeholder has no Hotspots while loading and they appear after a load failure; with the scene stub, focus in the Witness_List moves to the selected Hotspot after `onUnavailable`, and focus elsewhere is left alone.
    - _Requirements: 2.2, 4.1, 4.2, 4.4, 4.5, 4.6, 4.8, 22.5_
  - [x] 9.5 Property test P9 in `src/ui/room/Backdrop.pbt.test.tsx`
    - For all c in [0, 900] plus `BOUNDARY_CURSORS` and all selected witnesses, the Backdrop rendered from `deriveSceneViewModel(L, c, …)` equals the render from the truncated-ledger model, and contains no evidence ID, time or value token. `numRuns` 100.
    - Run the file three times.
    - _Requirements: 4.7, 20.6_
  - [x] 9.6 Implement `src/ui/room/ObjectiveTracker.tsx` with `src/ui/room/ObjectiveTracker.test.tsx`
    - A memo component that takes the `objectiveText` string; one line, ellipsis when it does not fit, the full text as its accessible name (14.7); not a live region (14.6).
    - Tests: the three texts, the seven guide texts in the step order, the full accessible name for the step 4 text, no `aria-live`.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.6, 14.7_
  - [x] 9.7 Implement `src/ui/room/Menu.tsx` and `src/ui/room/KeysDialog.tsx` with `src/ui/room/Menu.test.tsx`
    - Menu `Popover` from the Menu button with `SeanceSwitch`, sound, Reduce effects, Replay cold open (the existing `ShellControls`), "Replay the guide" (dispatches `guideReplayed`), "Keys" (opens `KeysDialog` with `copy.deck.keysFull`) and About. Escape or "Close menu" closes it and focus returns to the Menu button.
    - Tests: every item present, focus in and back, Escape, Keys dialog focus, Replay the guide dispatches once.
    - _Requirements: 1.4, 5.10, 16.7, 22.4_
  - [x] 9.8 Implement `src/ui/room/TopBar.tsx` with `src/ui/room/TopBar.test.tsx`
    - `header` banner with a visually hidden h1 "Ghost Shift", `ObjectiveTracker`, `SimulatedLabel`, the séance-unreachable text while `Seance_Offline` is off and the endpoint is unavailable, the Notebook button (`aria-expanded`, `aria-controls`), and the Hint, Glossary and Menu buttons. A memo component with no cursor prop (25.3). The Hint and Glossary buttons only report clicks; their popovers come in group 11.
    - Tests: parts in order, "Simulated incident" visible, the unreachable text, `aria-expanded` on the Notebook button.
    - _Requirements: 1.3, 1.5, 1.6, 1.7, 8.1, 25.3_
  - [x] 9.9 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - Done 2026-11-22: typecheck and lint clean, `npm test -- --maxWorkers=6` 177 files and 1829 tests pass, and `Backdrop.pbt.test.tsx` passed three runs (plus three more after the last edit). The scene stub reports through `onUnavailable` first and moves focus second, as the real `failOnce` does, because the room must record where focus was before it moves; the placeholder is `<Backdrop showHotspots={false} />` (design updated).
    - _Requirements: 26.6_

- [x] 10. Room screen assembly and test migration
  - [x] 10.1 Implement `src/ui/room/RoomScreen.tsx` and the room layout in `src/ui/theme/app.css`
    - Same props as `InvestigationLayer` (`state`, `data`, `ask`, `sceneLoader?`, `initialFocus?`) plus `ticker` (D1). Providers (`PinStateContext` keyed by the content of Visible_Pins, as today), the `.gs-room` grid with `data-notebook`, `TopBar`, `RoomView`, the guide row (empty until group 11), `Notebook`, `ReplayDeck`, `EvidenceDetail`, `LiveRegions`; the alarm cue effect moved from `InvestigationLayer`; a `PanelBoundary` around the Room_View, the deck and each Page (1.8); `--gs-deck-height` from a `ResizeObserver` on the deck; the Machine_Card `onAsk` wiring of task 6.6 (focus to the Witnesses tab, D17).
    - Focus after the cold open: Play/Pause (5.12); the Foreman_Note branch of 16.2 comes in task 11.2. After a Replay of the cold open, the Menu button.
    - `app.css`: the design's layout rules (grid rows and areas, the ≥ 1280 px second column `min(50vw, 44rem)`, the covering Notebook below 1280 px, page scroll, deck and guide row limits, backdrop box, the 160 ms Notebook entrance with no width transition). Remove the temporary rule of task 4.7.
    - _Requirements: 1.1, 1.2, 1.7, 1.8, 2.1, 2.5, 5.12, 8.2, 23.3, 24.1, 24.2, 24.3, 24.4, 24.5, D1, D7, D17, D23_
  - [x] 10.2 Switch `src/ui/App.tsx` to the Room_Screen
    - Render `RoomScreen` in the investigation phase; `AppDeps.ticker?: Ticker` (default `browserTicker()`) passed through. `InvestigationLayer.tsx` stays in the tree, unused, until task 10.9.
    - _Requirements: 1.1, 1.2, D1, D3_
  - [x] 10.3 Implement `src/ui/test-support/room.ts`
    - `openRoom({ guide?: 'skip' | 'run' })` renders the App with an in-memory onboarding store, dismisses the Cold_Open, and for `'skip'` (default) starts with progress `skipped` (task 11.8 changes this to pressing "Skip guide"); `openPage(user, page)`, `scrubTo` on the Track, `pin`, `accuse` on the Accuse page, `section` unchanged. `layer.ts` stays until task 10.9.
    - _Requirements: 27.1, 27.5_
  - [x] 10.4 Tests in `src/ui/room/RoomScreen.test.tsx`
    - Landmarks and headings (1.7); "Simulated incident" visible with the Notebook closed and on every Page (1.5); the Top_Bar parts (1.3); the séance text (1.6); a throwing part shows the panel error and the rest works (1.8); the scene container fills the Room_View; at 1280 px with the Notebook open, `data-notebook="open"` and the computed `grid-template-areas` put the Notebook in its own column, and below 1280 px it shares the room area (2.5, 24.2, 24.3); the deck and Top_Bar stay operable while the Notebook is open (8.2); only one "Accuse" button (13.6); the old panel layout is absent (1.2).
    - _Requirements: 1.2, 1.3, 1.5, 1.6, 1.7, 1.8, 2.1, 2.5, 8.2, 13.6, 24.2, 24.3_
  - [x] 10.5 Room ask and pin-everywhere tests
    - `src/ui/room/room-ask.test.tsx`: the design's cases with a counting `ask` spy and a counting `fetch` stub (Cursor 660: one Question from the room; after the reply, no new Question from the room, a Hotspot or the Machine_Card "Ask", the existing exchange shown and marked, `shownAgain` announced once each time; none while pending; a new one after a step to 661; the Witnesses page button still sends; in live mode the repeat makes no `/api/narrate` request).
    - `src/ui/notebook/pin-everywhere.test.tsx`: a Pin_Control on Machine_Cards, Under_The_Hood readouts, Evidence_Chips, alarm and note Printouts and the Evidence_Detail, each changing the same Pin_Set (12.4, 12.5).
    - _Requirements: 2.2, 9.7, 12.4, 12.5, D17, D24_
  - [x] 10.6 Rewrite `InvestigationLayer.nofuture.pbt.test.tsx` as `src/ui/room/RoomScreen.nofuture.pbt.test.tsx` (P11, P12)
    - P11: for generated cursors and room states reachable at c (Notebook open on each Page, Under_The_Hood open or closed, playback paused, scene stub or Backdrop, Hidden_Pins), the RoomScreen DOM from the Ledger equals the DOM from `truncated(c)`. 15 runs plus the 15 `BOUNDARY_CURSORS` as examples; 180 s.
    - P12: after generated action sequences (scrub, play, pause, ticks, Notebook open and close, Page switch, pin, unpin, ask, repeated room and Machine_Card asks at the same Cursor, accuse, Reveal), the DOM has no ID of an entry with t > c and no Future-only token, comma-grouped numbers read as one token. 15 runs; 180 s.
    - Task 12.2 adds the Guide and Hint states. Vacuity guards: Notebook pages and the scene/Backdrop choice each from dedicated weighted arbitraries, counted. Delete the old file in this task, only after the new one passes; run the new file three times.
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5, 27.1, 27.2_
  - [x] 10.7 Rewrite the other `InvestigationLayer.*` test files
    - `InvestigationLayer.online.test.tsx` → `room/RoomScreen.online.test.tsx`: same fake-`fetch` cases asked from the Witnesses page; the unreachable text in the Top_Bar.
    - `InvestigationLayer.render-count.test.tsx` → `room/RoomScreen.render-count.test.tsx`: `TrendChart` (Machines page, "Last 8 hours" open), the witness list (Witnesses page) and `SeanceSwitch` (Menu open) do not re-render over 10 cursor steps; plus 25.3 (Top_Bar shell, Menu and a closed Notebook do not re-render; the Objective_Tracker only when its text changes).
    - `InvestigationLayer.should.test.tsx` → `room/RoomScreen.should.test.tsx`: Return to → Jump to Known_End cases; testimony history → Conversation_Log cases; Reveal confirmation on the Accuse page; Clear all pins on the Clues page.
    - Each old file is deleted in this task only after its replacement passes.
    - _Requirements: 1.6, 5.6, 11.7, 21.5, 25.1, 25.3, 27.1_
  - [x] 10.8 Rewrite `src/ui/case-1.solve.scenario.test.tsx` in place for the room
    - Séance offline stored `on`, a `fetch` stub that fails the test if called, an onboarding store at `skipped` (task 11.8 adds the "Skip guide" press), keyboard only with `tabTo`. Steps: Enter on the Cold_Open; open the Notebook, Accuse tab, "Motor overheated", Accuse, "CONTRADICTED" at 660; on the Track Page Down ×5 and Right ×10 to 370; Machines tab, pin `EV-SPD-015610`; Right to 371, pin `EV-SPD-015611`; Right ×9 to 380, Clues tab, pin `EV-STS-015620-B1` in the alarm Printouts; Tab to the Room_Witness_Control (Backdrop Hotspots in jsdom), arrow to The Belt, Enter, read The Belt's reply in the Conversation_Log; Accuse tab, "Conveyor jammed", Accuse, "SUPPORTED"; the three coroner step labels. Timeout 120 s.
    - _Requirements: 4.9, 21.3, 22.1, 27.3_
  - [x] 10.9 Adapt the remaining old-layout tests, then delete `InvestigationLayer.tsx` and `layer.ts`
    - Per the design's Test migration table: `App.test.tsx` (focus on Play/Pause with progress `skipped`, room landmarks, Simulated labels on the Accuse page); `App.shell.test.tsx` (open the Menu first; focus back on the Menu button after a replay); `panels/SeanceSwitch.test.tsx` (open the Menu); `panels/VerdictPanel.test.tsx` and `panels/CoronerView.test.tsx` (`openRoom`, `openPage('accuse')`); `panels/EvidenceBoard.test.tsx` (pin from a Machine_Card and an alarm Printout); `panels/charts/SignalChart.hover.test.tsx` (hover on a Sparkline); `panels/WitnessPanel.test.tsx` (`renderApp` cases open the Witnesses page); `panels/SceneSlot.test.tsx` (layer cases through `openRoom`); `panels/Scrubber.test.tsx` (the button and help cases move to `room/ReplayDeck.test.tsx`).
    - Then delete `src/ui/screens/InvestigationLayer.tsx` and `src/ui/test-support/layer.ts`; a search finds no import of either. No other test file is deleted. The property file count in `src/ui` is unchanged by this group.
    - _Requirements: 1.2, 5.12, 27.1, 27.2, D1_
  - [x] 10.10 Checkpoint: run `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, and `npm run build`; all pass
    - `build` checks that the room code stays in the entry chunk and the scene chunk still loads lazily; delete `dist/` afterwards. The `no-future-knowledge-review` hook runs on each `.tsx` edit in this group; address any finding before the checkpoint.
    - _Requirements: 26.4, 26.6_

- [x] 11. Onboarding UI: foreman note, highlight, glossary and hints
  - [x] 11.1 Implement `src/ui/onboarding/GuideContext.ts` and `GuideTag.tsx`
    - `GuideContext` provides the target set from `highlightTargets`. `useGuideTarget(name)` returns `{ 'data-guide-active': '' }` when active. `GuideTag` renders "Next: {target}" from `copy.foreman`. `app.css`: `[data-guide-active]::after` static 3 px dashed frame in the `guide` token, no animation in any mode (16.11).
    - _Requirements: 16.4, 16.11, 22.8, D14_
  - [x] 11.2 Implement `src/ui/onboarding/ForemanNote.tsx` in the guide row
    - `<aside aria-label="Night foreman">` with "Night foreman · guide, not evidence", "Step {n} of 7", the title as h2, the `foremanNoteFor` text, the primary button ("Got it" in step 1, "Close guide" in the closing note) and "Skip guide"; 2 px dashed `foremanEdge` border with square corners; no Pin_Control; its text enters no action other than its own buttons (16.12, R8). Non-modal, in the guide row, so it covers neither the deck nor a target (16.9).
    - `RoomScreen` focus: starting or resuming the guide focuses "Got it" (step 1) or "Skip guide" (other steps) (16.2); Skip and Close guide focus Play/Pause (16.6); completing a step moves no focus (16.10).
    - _Requirements: 15.1, 15.2, 16.2, 16.6, 16.9, 16.10, 16.12, R8_
  - [x] 11.3 Wire the highlight targets
    - Deck: `rewind`, `speed-16`, `play` (one GuideTag "Next: Start, 16x, then Play"), `step-back`, `track`. Top_Bar: `notebook-button`. Tabs: `witnesses-tab`, `accuse-tab`. `first-pin`: the open Page marks its first `.gs-pin` and renders a GuideTag at the top of the page body. `room-witness`: the Backdrop marks its Hotspot group; with the scene showing, `RoomView` sets `data-guide-target="room-witness"` and `app.css` frames `.gs-room-view[data-guide-target='room-witness'] .gs-scene-witnesses` (interpretation 4). A target inside the closed Notebook, or missing from the DOM, moves the tag to the Notebook button (16.4, Error handling).
    - _Requirements: 15.1, 16.4, 16.9_
  - [x] 11.4 Tests in `src/ui/onboarding/guide.test.tsx`
    - With `openRoom({ guide: 'run' })`: each step's completion and highlight target in the step order, including the closed-Notebook redirect and the three step 2 targets; the 15.5 examples through the UI; step 5 completing on a reused exchange; closing notes per verdict; focus rules; Skip; Replay the guide from the Menu keeps pins, conversations, verdicts and Cursor; one announcement per step; the label and border; no Pin_Control in the note; the room-witness frame with the scene stub (interpretation 4); the Guide_Highlight has no animation under Reduce_Effects and without it.
    - _Requirements: 15.1, 15.2, 15.5, 16.1, 16.2, 16.4, 16.5, 16.6, 16.7, 16.9, 16.10, 16.11, 16.12_
  - [x] 11.5 Implement `src/ui/onboarding/GlossaryPanel.tsx` and complete `GlossaryPanel.test.tsx`
    - A memo `Popover` with no cursor prop listing all 15 entries; opened by the Top_Bar Glossary button; focus in on open and back to the button on close. Rendered as a sibling right after the Top_Bar.
    - Tests: all 15 entries; panel focus rules; Escape; no hover-only path; no entry names a hypothesis.
    - _Requirements: 17.1, 17.3, 17.4, 17.5, 25.3_
  - [x] 11.6 Implement `src/ui/onboarding/HintPopover.tsx` with `src/ui/onboarding/HintPopover.test.tsx`
    - A `Popover` sibling of the Top_Bar that reads the state only while open: heading "Hints", the tiers of `chooseHint` up to `hints.opened[situation]` with Evidence_Chips, "Another hint" for the next tier, "Close hints". Tier 3 opens the existing `Dialog` ("This tells you the answer.", "Show the answer", "Cancel"); only confirming dispatches `hintAnswerConfirmed`; it never dispatches `revealRequested`. `max-height` keeps it off the deck (18.9). Not-visible text shows `{known}` in `<time data-player-time>`.
    - Tests: tier order; the 18.11 examples; the confirmation and Cancel; the Hint_Record on the next verdict; the not-covering class; the not-visible text with its Player_Time; no network request (fetch spy).
    - _Requirements: 18.1, 18.4, 18.6, 18.7, 18.8, 18.9, 18.11, 21.4, R10, R14_
  - [x] 11.7 Property test P6 (render part) in `src/ui/onboarding/HintPopover.pbt.test.tsx`
    - For all c, Pin_Sets (with Hidden_Pins) and Effective_Verdicts, the popover with every available tier opened (tier 3 confirmed) gives the same DOM from the Ledger and from `truncated(c)`, and names no later ID. `numRuns` 400, so each of the six situation arbitraries (weight 2 of 16) averages 50 runs.
    - Vacuity guard: one dedicated weighted arbitrary per Hint_Situation, as in task 3.9, each counted. Run the file three times.
    - _Requirements: 18.10, 20.6_
  - [x] 11.8 Skip the guide through the UI in the shared helpers and the solve scenario
    - `openRoom` default `'skip'` now starts from a fresh store and presses "Skip guide". `case-1.solve.scenario.test.tsx` gains the "skip the Guide" step by keyboard after the Cold_Open (27.3). `App.test.tsx` gains the guide-running case: focus on the Foreman_Note primary button (16.2).
    - _Requirements: 16.2, 16.6, 27.3_
  - [x] 11.9 Checkpoint: run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run test:scenario`; all pass
    - _Requirements: 26.6_

- [x] 12. Room-wide no-future properties and scenario tests
  - [x] 12.1 Complete the room steps in `src/ui/test-support/arbitraries.ts`
    - Confirm every step of the design's Room arbitrary is mapped (`play`, `pause`, `speed`, `tick`, `knownEnd`, `notebook`, `underTheHood`, `roomWitness`, `machineAsk`, `askText`, `hint`, `guide`), and add the DOM-level drivers P11 and P12 need for the Hint popover and the Foreman_Note buttons.
    - _Requirements: 20.3, 20.4_
  - [x] 12.2 Extend P11 in `src/ui/room/RoomScreen.nofuture.pbt.test.tsx`
    - Add the remaining states of 20.3: each Guide_Step (1–7 and closing), each Hint_Tier opened (tier 3 confirmed), combined with the existing ones. Still 15 runs plus the 15 boundary cursors; 180 s.
    - Vacuity guards: Guide steps and Hint tiers each from dedicated weighted arbitraries, counted. Run the file three times.
    - _Requirements: 20.1, 20.2, 20.3_
  - [x] 12.3 Extend P12 in the same file
    - Add Hint tiers, Guide advance (acknowledge, skip, replay) and the Foreman_Note to the action sequences; the token list includes every number format the UI shows, including comma-grouped values (20.4). Still 15 runs; 180 s.
    - Vacuity guards: dedicated weighted arbitraries for "asked or pinned late, then scrubbed back" and "repeated room ask at the same Cursor", counted. Run the file three times.
    - _Requirements: 20.1, 20.2, 20.4, 20.5_
  - [x] 12.4 Property test P14 (stores) in `src/ui/room/privacy.pbt.test.tsx`
    - An App render with spy stores and generated sequences that include free-text questions: storage sees writes only of the three known keys (`ghost-shift.seance-offline`, `ghost-shift.reduce-effects`, `ghost-shift.onboarding`) with their known value sets, and no write, announcement or `console` call contains a question's text. `numRuns` 25.
    - Vacuity guard: a dedicated weighted arbitrary that always sends free text, counted. Run the file three times.
    - _Requirements: 11.10, 16.8, R9_
  - [x] 12.5 Guide scenario `src/ui/case-1.guide.scenario.test.tsx`
    - A fresh onboarding store, no WebGL (the Backdrop shows), Séance offline, a `fetch` stub that fails if called, `fakeTicker()` with fake timers, keyboard only. In order: (1) Got it; (2) Start, 16x, Play, advance the ticker a few seconds, Pause; (3) open the Notebook; (4) the Cursor is below 380 with no alarm visible when step 4 began, so one Step back completes it; (5) Hotspot The Belt, read the reply; (6) pin a Machines reading; (7) gather the three pins of 27.3 and accuse "Conveyor jammed"; read the SUPPORTED closing note; Close guide; progress stored as `done`. Timeout 120 s.
    - _Requirements: 4.9, 21.3, 22.1, 27.4_
  - [x] 12.6 Motion and flash checks in `src/ui/room/RoomScreen.test.tsx`
    - Under `data-effects="reduced"` (and with `prefers-reduced-motion` mocked), the Notebook, popovers and the Guide_Highlight have `animation: none` and `transition: none`; the Notebook entrance is at most 200 ms otherwise; the Backdrop and the Tick_Strip contain no animation element or animated class; playback still advances under reduced motion. The scene's flash properties (scene P6, P9) stay unchanged and pass.
    - _Requirements: 6.9, 23.1, 23.2, 23.3_
  - [x] 12.7 Checkpoint: run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run test:scenario`; all pass
    - Count the property files: 22 `*.pbt.test.ts(x)` in `src/ui` and 6 in `src/scene` (27.2).
    - _Requirements: 26.6, 27.2_

- [ ] 13. Should items (optional)
  - Every sub-task in this group is optional (`*`) and Should priority. They are listed in the requirements' cut order: the first listed is the first to cut (29.4 → 30.2 → 31.2 → 30.3 → 31.3 → 29.3 → 30.1 → 29.2 → 32.2 → 33 → 32.1). If time is short, implement from the bottom of the list upward. 29.4 is not built (design: it needs scene code outside 26.2); 29.1 and 31.1 were removed or moved into Must. Each task keeps every Must test, P11 and P12 green; a new storage key is added to P14's known list in the same task.
  - [x]* 13.1 Tape sound (optional, Should 30.2)
    - One synthesized loop in `audio/audio-engine.ts` while playing and sound is on, off by default. Test with a stubbed `AudioContext`: no sound while muted, paused or before a gesture.
    - _Requirements: 30.2_
  - [x]* 13.2 Paper look (optional, Should 31.2)
    - Ruled-line background on `.gs-notebook-page` behind text and a binding edge border, within the 8.10 contrast pairs. Check the tokens test still passes; no new colour pair without a `CONTRAST_PAIRS` row.
    - _Requirements: 31.2, 8.10_
  - [x]* 13.3 Note ticks (optional, Should 30.3)
    - The Tick_Strip adds shift-note entries with t ≤ c, with a ◆ shape and "NOTE-2" labels. Extend `TickStrip.test.tsx` and P3 (`TickStrip.pbt.test.tsx`) to cover notes; run it three times.
    - _Requirements: 30.3, 7.6_
  - [x]* 13.4 Stored Page and Under the hood (optional, Should 31.3)
    - A string store for the last Page and the Under_The_Hood flag, same pattern as `createBooleanStore`, with a new key in `constants.ts` and the design; tests with throwing storage; P14 known keys updated.
    - _Requirements: 31.3_
  - [x]* 13.5 "3D view" switch (optional, Should 29.3)
    - A Menu switch stored like Reduce effects; when off, `RoomView` renders the Backdrop and no `SceneSlot`. Tests: switch state, storage, Backdrop shown; P11 covers both values.
    - _Requirements: 29.3_
  - [x]* 13.6 Stop at alarms (optional, Should 30.1)
    - A deck switch; `playbackTick` pauses when `alarmsUpTo(t)` has an entry at exactly the new t. Extend P1 with the switch on (its own weighted arbitrary) and a `use-playback.test.tsx` case pausing at 380.
    - _Requirements: 30.1_
  - [x]* 13.7 Backdrop lights and beacon (optional, Should 29.2)
    - Static classes from `model.lightsOn` and `model.beaconOn` (a dark overlay rect, a lit beacon shape), no transition, within 23.1. Extend P9 and `Backdrop.test.tsx` (lights at 604 and 605, beacon at 379 and 380); run P9 three times.
    - _Requirements: 29.2, 23.1_
  - [x]* 13.8 Guide dim layer (optional, Should 32.2)
    - While motion is not reduced, a `::before` on the room at 40% `bg` with `pointer-events: none` during a Guide_Step; every control stays operable and text contrast stays within `investigation-ui` 17.2. Test: the class is absent under reduced motion and clicks pass through.
    - _Requirements: 32.2_
  - [ ]* 13.9 Quality budgets (optional, Should 33)
    - 33.1 (Kiro can do it): `npm run build`, read the entry chunk gzip size without the scene chunk (budget 250 KB gzip), give it to the user, delete `dist/`. **Done 2026-11-23:** the entry chunk `index-*.js` is 121.15 kB gzip (382.74 kB raw), plus 4.16 kB gzip of CSS; the lazy testimony-cache chunk is 11.46 kB gzip and the PLC worker 14.57 kB raw. The scene chunk (252.92 kB gzip) is not counted. That is 48% of the 250 KB budget; `check-bundle` passed and `dist/` was deleted. 33.2 and 33.3 stay for the user, so 13.9 stays unchecked.
    - 33.2, left for the user (reference laptop A1): `npm run build`, `npx vite preview`, Chrome at 1280×720, open the Notebook on the Machines page, choose 16x and press Play from 01:50:00; record a Performance trace for 30 s; in the Frames lane, at least 95% of frames take at most 16.7 ms. Record Chrome version, GPU and the percentage.
    - 33.3, left for the user: at 1280×720 set browser zoom to 200%; the Room_Screen reflows without lost content, the Notebook covers the Room_View, and the Room_Witness_Control is still reachable by Tab.
    - 33.4: the results go into `docs/kiro-log.md`.
    - _Requirements: 33.1, 33.2, 33.3, 33.4_
  - [ ]* 13.10 First-time player check (optional, Should 32.1)
    - Left for the user: one person who has not played Ghost Shift opens the production preview with a fresh browser profile, completes the Guide and tries to solve the case with no outside help. Note where they got stuck and their time from dismissing the Cold_Open to the first accusation, and record both in `docs/kiro-log.md`. This item goes last in the cut order because it tests the player's second complaint directly.
    - _Requirements: 32.1_
  - [x] 13.11 Checkpoint (only if any task in this group was done): run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run test:scenario`; all pass
    - _Requirements: 26.6_

- [ ] 14. Final verification
  - [x] 14.1 Run the full gate
    - `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, `npm run build` (including `check-bundle`) and `npm run eval:grounding -- --provider=fake` all pass. Confirm `src/sim`, `src/engine`, `src/data`, `api` and `scripts` have no change from this spec, and `package.json` has no new dependency (26.3, 26.5). Delete `dist/`.
    - _Requirements: 26.3, 26.4, 26.5, 26.6_
  - [ ] 14.2 Manual browser check (steps for the user to run and report)
    1. On the reference laptop (A1), run `npm run build`, then `npx vite preview`, and open the printed URL in Chrome. Note the date, the Chrome version and the GPU (`chrome://gpu`).
    2. Dismiss the cold open and skip the guide. At 1280×720 (DevTools device toolbar, Responsive) the whole line is centred in the room and no part is cut off. Repeat at 1024×768. At 1280×720, open the Notebook: it sits beside the room in its own column, the room narrows, the line is still centred, and the Witness_List at the bottom covers no machine part.
    3. Open and close the Notebook five times: the scene resizes once each time with no visible stall or stretched frame.
    4. At 02:01:00 with the lights out, pick out each of the seven parts by eye, including the wall note on the booth pillar and the clipboard on the desk. Click each one: the matching witness answers on the Witnesses page.
    5. Restart Chrome with `--disable-webgl` (or turn off "Use graphics acceleration when available"): the 2D Backdrop appears with seven Hotspots. Solve the case from the Backdrop, the Notebook and the deck (README spoiler steps).
    6. Open the Machines page. Rewind, then play at 1x for 10 s, at 4x for 10 s and at 16x to the end of tape: readings, Sparklines and the scene move smoothly, and Play shows "End of tape" at 02:05:00.
    7. Turn on Reduce effects in the Menu: the Notebook opens with no animation, the scene is still, the Guide highlight (Menu, Replay the guide) does not move, and Play still advances the clock.
    8. Scrub quickly back and forth across 02:00:05 for 10 s, then play through it at 16x: no more than three flashes in any one second, across the scene, the backdrop, the tick strip and the guide highlight.
    9. With a fresh profile (or after clearing site data), play the guide from the cold open to the closing note by keyboard only. Each step waits for its action, the foreman note never covers the deck, and "Skip guide" works when replayed from the Menu.
    10. Give the results with date, browser and GPU to whoever holds `docs/kiro-log.md` (28.2).
    - _Requirements: 3.1, 3.3, 3.4, 4.1, 4.9, 6.2, 16.3, 16.9, 23.1, 23.2, 24.1, 25.2, 28.1, 28.2_
  - [x] 14.3 Review coverage and close the spec
    - Confirm each requirement and property in the tables below has a passing test or a recorded manual result; confirm the property file counts (22 in `src/ui`, 6 in `src/scene`) and that every replaced test file of the migration table has its replacement; report any open item to the user; add the implementation row to `docs/kiro-log.md`. Leave 14.2 and the parent task unchecked until the user reports the manual check.
    - _Requirements: 27.1, 27.2, 28.2_

## Correctness property coverage

| Property | Task | Test file | numRuns |
|---|---|---|---|
| P1 Playback | 5.7 | `src/ui/room/playback.pbt.test.ts` | 200 |
| P2 Deck bounds and Known_End | 2.8 | `src/ui/state/reducer.pbt.test.ts` (new `describe`) | 200 |
| P3 Tick no-future | 5.8 | `src/ui/room/TickStrip.pbt.test.tsx` | 100 |
| P4 Machines no-future | 6.9 | `src/ui/notebook/MachinesPage.pbt.test.tsx` | 100 |
| P5 Conversation log no-future | 7.6 | `src/ui/notebook/ConversationLog.pbt.test.tsx` | 100 |
| P6 Hint no-future | 3.9 (pure), 11.7 (render) | `src/ui/onboarding/hints.pbt.test.ts`, `src/ui/onboarding/HintPopover.pbt.test.tsx` | 200 / 100 |
| P7 Guide no-future | 3.8 | `src/ui/onboarding/guide.pbt.test.ts` | 200 |
| P8 Guide completes only by its action | 3.8 | `src/ui/onboarding/guide.pbt.test.ts` | 200 |
| P9 Backdrop no-future | 9.5 | `src/ui/room/Backdrop.pbt.test.tsx` | 100 |
| P10 Checker decides, onboarding narrates | 3.9 | `src/ui/onboarding/hints.pbt.test.ts` | 200 |
| P11 Room truncation equivalence | 10.6 (base states), 12.2 (Guide and Hint states) | `src/ui/room/RoomScreen.nofuture.pbt.test.tsx` | 15, plus the 15 boundary cursors as examples |
| P12 Room DOM no-future | 10.6 (base actions), 12.3 (Guide and Hint actions) | `src/ui/room/RoomScreen.nofuture.pbt.test.tsx` | 15 |
| P13 Framing over aspect ratios | 4.2 | `src/scene/framing.pbt.test.ts` | 200 |
| P14 Free text stays in memory | 2.8 (announcements), 12.4 (stores) | `src/ui/state/reducer.pbt.test.ts`, `src/ui/room/privacy.pbt.test.tsx` | 200 / 25 |
| P15 No repeated room question | 2.9 | `src/ui/room/room-ask.pbt.test.ts` | 200 |

Kept properties, adapted only where props change, each file run three times in the task that touches it: `investigation-ui` P9 sparkline mode (6.4, `SignalChart.pbt.test.tsx`), P11 printout mode (8.2, `AlarmLog.pbt.test.tsx`), P13 item order (8.1, `EvidenceBoard.pbt.test.tsx`), P6 and P7 (8.6, `VerdictPanel.pbt.test.tsx`), P1–P5 (2.8, `reducer.pbt.test.ts`). `investigation-ui` P18 and P19 move into P11 and P12 (10.6). Every other `investigation-ui` property and every `investigation-scene` property P1–P14 stays unchanged in its file and runs at every checkpoint.

## Requirement coverage

Must requirements:

| Requirement | Tasks |
|---|---|
| 1 Room screen and top bar | 9.7, 9.8, 10.1, 10.2, 10.4, 10.7, 10.9 |
| 2 The shed | 1.2, 2.6, 2.9, 4.5, 4.7, 7.3, 9.3, 9.4, 10.1, 10.4, 10.5 |
| 3 Camera framing and lights out | 4.1, 4.2, 4.3, 4.4, 4.5, 14.2 |
| 4 2D backdrop | 4.6, 4.8, 9.1, 9.2, 9.3, 9.4, 9.5, 10.8, 12.5, 14.2 |
| 5 Replay deck | 2.3, 2.8, 5.1, 5.6, 5.7, 10.1, 10.9 |
| 6 Real-time playback | 2.3, 5.2, 5.3, 5.4, 5.7, 12.6, 14.2 |
| 7 Event tick strip | 2.3, 5.5, 5.8 |
| 8 Notebook | 1.7, 2.4, 6.7, 6.8, 10.1, 10.4 |
| 9 Machines page | 6.3, 6.5, 6.6, 6.9, 10.5 |
| 10 Under the hood | 2.4, 6.7, 6.9 |
| 11 Witnesses page | 1.3, 2.5, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 12.4 |
| 12 Clues page | 8.1, 8.2, 8.3, 10.5 |
| 13 Accuse page | 8.4, 8.5, 8.6, 8.7, 10.4 |
| 14 Objective tracker | 3.5, 3.9, 9.6 |
| 15 Guide steps | 1.4, 1.6, 3.1, 3.2, 3.8, 11.2, 11.3, 11.4, 12.5 |
| 16 Guide behaviour and progress | 3.1, 3.2, 3.6, 3.8, 11.1, 11.2, 11.3, 11.4, 11.8, 14.2 |
| 17 Glossary | 1.4, 1.6, 6.1, 6.2, 11.5 |
| 18 Hints | 3.3, 3.4, 3.9, 11.6, 11.7 |
| 19 Plain-language copy | 1.4, 1.5, 1.6, 6.3, 7.1 |
| 20 No future knowledge | 1.8, 2.2, 3.8, 3.9, 5.8, 6.9, 7.6, 9.5, 10.6, 11.7, 12.2, 12.3 |
| 21 Grounding, checker, offline | 3.3, 3.9, 8.7, 10.8, 11.6, 12.5 |
| 22 Keyboard and screen reader | 2.2, 5.6, 6.1, 6.8, 9.1, 9.4, 10.8, 12.5 |
| 23 Motion and flash safety | 10.1, 12.6, 14.2 |
| 24 Layout and viewport | 10.1, 10.4, 14.2 |
| 25 Performance | 5.1, 5.3, 9.1, 9.8, 10.7, 14.2 |
| 26 Scope and boundaries | 1.1, 1.2, 4.1, 4.6, 4.7, 14.1, every checkpoint |
| 27 Test migration and new tests | 10.3, 10.6, 10.7, 10.8, 10.9, 11.8, 12.5, 12.7, 14.3 |
| 28 Manual check | 14.2 |

Should requirements (optional):

| Requirement | Tasks |
|---|---|
| 29.1 | Removed (covered by the side-by-side layout, D7) |
| 29.2 | 13.7 |
| 29.3 | 13.5 |
| 29.4 | Not built (needs scene code outside 26.2) |
| 30.1 | 13.6 |
| 30.2 | 13.1 |
| 30.3 | 13.3 |
| 31.1 | Moved to Must 11.7 (1.3, 2.5) |
| 31.2 | 13.2 |
| 31.3 | 13.4 |
| 32.1 | 13.10 |
| 32.2 | 13.8 |
| 33.1–33.4 | 13.9 |
