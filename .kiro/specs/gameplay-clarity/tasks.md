# Implementation Plan: gameplay-clarity

Conventions for every task. This spec owns `src/ui/**`, `src/main.tsx` and `index.html` (requirement 12.1). In `src/scene` it may change only `WitnessList.tsx`, `projection.ts` (new), `scene.css`, `model.ts` and their tests: `WitnessList.test.ts`, `witness-row.test.ts`, `projection.test.ts` and `Scene.test.ts` (12.2). It never changes `src/sim/**`, `src/engine/**`, `src/data/**`, `api/**`, `server/**`, `scripts/**`, `deploy/**`, `tests/**`, `package.json`, `package-lock.json`, `.env*` or `.kiro/hooks`, and adds no dependency (12.3). If a task needs a change there, or a scene test outside the list above rejects a change, stop and report it to the user (12.5).

React 19 + TypeScript `strict`, named exports only, every player-facing string from `src/ui/copy.ts` and every colour from `src/ui/theme/tokens.ts`. In `src/ui`, `*.test.ts` runs in Node and `*.test.tsx` runs in jsdom. Scene tests are `.ts` files. No test calls Gemini or the live endpoint: every `fetch` is a fake, and the scenario tests use a `fetch` that fails the test if called. Full-case ledgers come from `src/ui/test-support/ledgers.ts`. Room tests use the helpers of `src/ui/test-support/room.ts` (`openRoom`, `openMenu`, `openFromMenu`, `openWitness`, `openPage`, `accuse`, `pin`, `scrubTo`, `sheet`, `pressForeman`).

**Copy rules for every string.** Each sentence at most 20 words, no evidence ID (`EV-`), no wall-clock time (`HH:MM`), no hypothesis label (the three of `copy.hyp`), no safety word (`safe`, `danger`, `hazard`, `lockout`, `caution`). Tone: "Scare me, then make it easy": dry graveyard-shift mischief, and the next tap always clear.

**The strangler rule.** Every task ends with the app running and green. A task that adds a piece does not remove the old one. Tasks that remove something say what already replaces it. A test file that asserts a removed layout is rewritten in the task that removes the layout, never deleted without its replacement from the design's Test migration table.

**Acceptance for every task.** Run, in this order, and fix until all pass: the task's own test command (given in the task), `npm run typecheck`, `npm run lint`. A task that touches `src/scene` also runs `npx vitest run src/scene`. A task that edits a `.tsx` under `src/ui` is reviewed for cursor leaks, as the `no-future-knowledge-review` hook asks. Group checkpoints also run `npm test` and `npm run test:scenario`. The last task runs the full gate, including `npm run build` and `npm run eval:grounding -- --provider=fake`.

**Property tests.** Every new or adapted `*.pbt.test.ts(x)` file is run three times in a row (`npx vitest run <file>`) before its task is done, and the task note says so. Each branch a vacuity guard counts comes from its own weighted arbitrary. A guard never relies on a generic random mix reaching the branch. The failing seed is printed, as in the other property files.

**Log.** Each task run appends one row to `docs/kiro-log.md` in its existing format (date · task · Kiro action · artifact · effect), with the real date from the system clock (for example `Get-Date -Format yyyy-MM-dd`). Never commit. Never touch `.env` files.

Manual results (browser, GPU) are never invented. A task that needs a browser the run cannot drive stays unchecked, with the steps for the user.

## Tasks

- [x] 1. Steering prerequisites and baseline
  - [x] 1.1 Update `product.md` (first, before any source edit)
    - Edit `.kiro/steering/product.md` with the lines of the design's Prerequisites item 1 and change no other line:
      - Core loop 1, 2, 3, 4 and 5 as the design words them.
      - The rule "Simulated, and labeled as such" becomes "**Not a control system.** This is a training and incident-review tool, not industrial control, not a safety system, not a diagnostic product. The About dialog in the Menu says so. Never generate safety advice." The badge sentence is removed.
      - The rule "First-time players are coached" becomes the four-live-leads wording.
      - Art direction: Cold open adds the hook; Replay deck, Notebook, Witness panel and Top bar bullets as the design words them (the Top bar bullet has no badge and no narrator status); add the **Witness markers** bullet and the **Tone** bullet.
    - Keep the file's existing line endings. Do not touch `tech.md`, `register-map.md`, `grounding.md` or `case-1.md`.
    - Acceptance: `Select-String -Path .kiro/steering/product.md -Pattern 'Simulated incident|narrator status|step and rewind are keys|seven steps'` finds nothing. `Select-String -Path .kiro/steering/product.md -Pattern 'Never generate safety advice|four live leads|Witness markers|proof chain|About'` finds each of the five.
    - _Requirements: 1.2, 1.4, 1.6, 12.4, G2, G10_
  - [x] 1.2 Update `structure.md`
    - Edit `.kiro/steering/structure.md`: add `gameplay-clarity` to the specs line of the layout block; add `proof-slots` under `src/ui/notebook/` ("gameplay-clarity: proof board") and `projection.ts` under `src/scene/` ("gameplay-clarity: marker projection") to the layout block; add the "Spec ownership" row of the design's Prerequisites item 2, with the four scene tests named. Change no other line.
    - Keep the file's existing line endings.
    - Acceptance: `Select-String -Path .kiro/steering/structure.md -Pattern 'gameplay-clarity'` finds the specs line, the two layout notes and the ownership row. `Select-String -Path .kiro/steering/structure.md -Pattern 'projection.ts'` finds the layout note and the ownership row.
    - _Requirements: 12.2, 12.4, G9, G10_
  - [x] 1.3 Record the baseline (no source edits)
    - Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, `npm run build` (delete `dist/` afterwards) and `npm run eval:grounding -- --provider=fake`. Write the exit codes, the test file and test counts, the scenario counts, the `check-bundle` result and the eval call count into this task's note.
    - Count the property files: `(Get-ChildItem src,scripts,tests,api,server -Recurse -Include *.pbt.test.ts,*.pbt.test.tsx).Count`. Write it as `PBT_BASELINE`. Task 6.1 requires at least `PBT_BASELINE + 3`.
    - Count the border lines of `src/ui/theme/app.css`: `(Select-String -Path src/ui/theme/app.css -Pattern '^\s*border(-(top|right|bottom|left))?(-(width|style|color))?\s*:').Count`. Write it as `BORDER_BASELINE`. The limit stays 30 (requirement 10.4).
    - List the files that name what this spec removes or changes: `Get-ChildItem src -Recurse -Include *.ts,*.tsx | Select-String -Pattern "SimulatedLabel|gs-simulated|copy\.simulated|Simulated incident|room\.narrator|narratorText|Séance live|copy\.foreman\.(steps|step3NoAlarm|gotIt)|Got it|GUIDE_STEP_COUNT|baselineT|copy\.objective\.(find|progress|guide)|Reports filed|copy\.verdictPlain|copy\.panelError|copy\.noAnswer|BUTTON_INTENTS|copy\.deck\.(speeds|keys)" -List | ForEach-Object { $_.Path }`. Write the file names into the note. Tasks 2 to 5 rewrite the tests among them.
    - Confirm design A2 early: read `applyFrame` in `src/scene/resources.ts` and write into the note whether it sets the camera `fov` or `zoom` from anything but `CAMERA_PRESETS` (expected: no).
    - Baseline recorded 2026-11-28 in `baseline.md` (this folder): all six gates exit 0; `PBT_BASELINE` 50; `BORDER_BASELINE` 29; 45 affected files; design A2 confirmed (`applyFrame` takes fov only from `CAMERA_PRESETS`).
    - _Requirements: 10.4, 14.4, design A2, A4_

- [x] 2. Group A: no badge, no narrator text, one hook
  - [x] 2.1 The hook and the other tone strings (additive)
    - `src/ui/copy.ts`: add `coldOpen.hook` ("The night shift says the motor cooked itself. The machines stayed up all night and saw everything. One of them is lying."). Change `panelError` ("This panel fainted. The other panels still work. Carry on without it.") and `noAnswer` ("The witness stays silent. Try a different question.").
    - `screens/ColdOpen.tsx`: render `<p className="gs-cold-open-hook">{copy.coldOpen.hook}</p>` after the title. Keep the label for now. Add `.gs-cold-open-hook` to `app.css` with a Type_Scale token and no border.
    - `copy-length.test.ts`: add `coldOpen.hook`, `panelError` and `noAnswer` to the checked lists (20-word sentences, no ID, no time, no hypothesis label, no safety word).
    - Rewrite the tests of the 1.3 list that read the old `panelError` or `noAnswer` text. Add a ColdOpen case that the hook is shown and reads nothing from the ledger.
    - Test: `npx vitest run src/ui/copy-length.test.ts src/ui/copy-rules.test.ts src/ui/screens src/ui/panels src/ui/no-html.test.ts`.
    - _Requirements: 1.5, 2.1, 2.2, 2.3, 2.4, 13.2_
  - [x] 2.2 Erase the label and the narrator text
    - Remove `<SimulatedLabel />` from `room/TopBar.tsx`, `screens/ColdOpen.tsx`, `screens/LoadingScreen.tsx` and `notebook/AccusePage.tsx` (both panel `headingExtra`s). Remove `narratorText` and its `<span>` from `TopBar.tsx`. The `seanceOffline` and `endpoint` props stay, because the Menu uses them. Keep the Séance switch in Menu → Settings and About.
    - Delete `src/ui/components/SimulatedLabel.tsx` (and its test if one exists), and `.gs-simulated` from `src/ui/theme/app.css`. Remove any contrast pair or token case that names it.
    - Delete `copy.simulated` and `copy.room.narrator` from `copy.ts`. In `removed-copy.test.ts` add `'simulated'` and `'room.narrator'` to `REMOVED_KEYS`.
    - Rewrite the tests of the 1.3 list for these names: `TopBar.test.tsx` (the banner holds the Objective_Tracker, Notebook and Menu, and no element whose text contains "Simulated"), `ColdOpen` and `LoadingScreen` tests, `AccusePage.test.tsx`, `App.test.tsx`, `App.shell.test.tsx`, `RoomScreen*.test.tsx`, `SeanceSwitch.test.tsx` (the unreachable line is in the Menu only) and the scenario tests. Keep each case's intent.
    - Acceptance: `Get-ChildItem src -Recurse -Include *.ts,*.tsx | Select-String -Pattern "SimulatedLabel|gs-simulated|copy\.simulated|room\.narrator|narratorText"` finds only `removed-copy.test.ts`. The visible words: `Get-ChildItem src -Recurse -Include *.ts,*.tsx | Select-String -Pattern "Simulated incident"` finds only the About text, `removed-copy.test.ts` or a test that asserts the words are absent.
    - Test: `npx vitest run src/ui`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.6, 1.7, 13.3_
  - [x] 2.3 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario` all pass

- [x] 3. Group B: Witness_Markers and the deck buttons
  - [x] 3.1 The checked flag (additive)
    - `state/selectors.ts`: `checkedWitnesses(state)` returns the witnesses, in `WITNESSES` order, that have at least one record in `state.testimony` with `cursor <= state.cursor`.
    - `scene-model.ts`: add `SceneWitness { witness, name, silent, checked }`, `SceneFlags.checkedWitnesses?: readonly Witness[]` and `SceneViewModel.witnesses: readonly SceneWitness[]`. `deriveSceneViewModel` sets `checked` from the flag (none when absent). `src/scene/model.ts` re-exports `SceneWitness` (type only).
    - `room/RoomView.tsx`: pass `checkedWitnesses(state)` in the flags, add `state.testimony` to the `useMemo` dependencies, and add `checked: readonly Witness[]` to `backdropModel`. `Backdrop.tsx` accepts the field and ignores it until task 3.4.
    - Update `scene-model.test.ts`, `SceneSlot.test.tsx`, `Scene.test.ts` and every scene test whose literal `witnesses` objects lack `checked` (the compiler lists them). Keep each case's intent.
    - New `state/checked.pbt.test.ts` (P-G3): for all testimony lists and cursors, `checkedWitnesses` equals the definition; scrubbing to an earlier cursor unchecks a witness whose only reply is later; `deriveSceneViewModel(...).witnesses[i].checked` equals the selector. `numRuns` 200; dedicated weighted arbitraries for no replies, replies all earlier, replies all later, mixed, and all seven witnesses; each counted. Run the file three times.
    - Test: `npx vitest run src/ui/scene-model.test.ts src/ui/state src/ui/panels/SceneSlot.test.tsx src/ui/room/RoomView* src/scene` and `npm run typecheck`.
    - _Requirements: 3.5, 11.1, 13.4 (P-G3), design D5, D7_
  - [x] 3.2 Projection (`src/scene/projection.ts`)
    - Confirm design A2 against the note of task 1.3: stop and report if the camera path adds a zoom or a field of view that is not in `CAMERA_PRESETS`.
    - New `src/scene/projection.ts`: `projectPoint(point, pose, aspect)` and `markerPercent(witness, aspect)` as in the design: the `lookAt` basis, `ndcX = x / (d · tan(fov/2) · aspect)`, `ndcY = y / (d · tan(fov/2))`, `left = (ndcX + 1) / 2 · 100`, `top = (1 − ndcY) / 2 · 100`, clamped to 2..98. It imports only `./look` and `./witness-parts` (types and constants) and no React and no `three`.
    - New `src/scene/projection.test.ts`: build `new PerspectiveCamera(fov, aspect, CAMERA_NEAR, CAMERA_FAR)` from `CAMERA_PRESETS.investigation`, `lookAt` the target, `updateMatrixWorld()`, and compare `new Vector3(...markerAt).project(camera)` with `projectPoint` within `1e-9` for the seven witnesses and for aspects 0.5 to 3.0 in steps of 0.05. Assert that every `markerPercent` is within 2..98, and that for the Room_View sizes 1280×552, 1024×600, 640×552 and 640×480 every pair of projected centres is at least 24 px apart (print the smallest distance and its pair in the failure message). Add a self-check that a wrong aspect fails the comparison.
    - If the 24 px assertion fails for a size, stop and report the pair and the distance. Do not change `witness-parts.ts`.
    - If `source-rules.test.ts` rejects the new file, stop and report (design Risk 3).
    - Test: `npx vitest run src/scene/projection.test.ts src/scene/source-rules.test.ts`. Write the smallest distance per size into this task's note.
    - _Requirements: 4.1, 4.2, 4.5, 4.6, 12.2, design A2, A3_
  - [x] 3.3 Markers in the scene's Witness_List
    - `scene/WitnessList.tsx`: as the design's `WitnessList.tsx` section: local toolbar ref merged with `toolbarRef`; `ResizeObserver` aspect (default 16/9, skipped when the class is missing, zero sizes ignored); per button `left` and `top` from `markerPercent`, `data-checked`, `data-side="left"` when `left > 65`, `aria-describedby`; a glyph span (`◇` or `✓`) and a label span inside, both `aria-hidden`; seven visually hidden description spans with static text "Asked" or "Not asked yet". Keep the roving tab stop, keys, `data-gs-scene-witness`, `aria-pressed`, `data-hover`, the handlers and the name "<name>, <part>". Do not touch `Scene.tsx`.
    - `scene/scene.css`: the rules of the design's `scene.css` block: the list fills the Room_View and takes no pointer; each button is a 24×24 px absolutely placed badge with pointer events on; checked and selected styles; the label opens on hover, focus, `data-hover` and selection; the focus outline; no transition and no animation.
    - Rewrite `scene/witness-row.test.ts` for these rules. Add to `scene/WitnessList.test.ts`: the seven names are unchanged; one Tab_Stop with Arrow, Home and End; `data-checked` and the glyph follow `model.witnesses[i].checked`; each button has a description "Asked" or "Not asked yet"; `left` and `top` equal `markerPercent` at the measured aspect and at the default; a `ResizeObserver` stub that reports a new size moves the buttons; Enter, Space and click call `onSelectWitness`; `left > 65` sets `data-side="left"`. Update `Scene.test.ts` where it reads the list or the CSS. `witness-row.test.ts` and `Scene.test.ts` keep every case about `onUnavailable` and focus rescue.
    - In `src/ui/theme/contrast.ts` add the marker pairs of the design's Visual pass if they are not covered (a test in `tokens.test.ts` checks them).
    - Test: `npx vitest run src/scene src/ui/theme`.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.7, 3.8, 3.9, 4.3, 4.4, 10.5, 10.6_
  - [x] 3.4 Markers on the Backdrop
    - `room/Backdrop.tsx`: each Hotspot gets `data-checked` from `model.checked`, a `<span aria-hidden="true" className="gs-marker-glyph">` (`◇` or `✓`), an `aria-describedby` to a visually hidden "Asked" or "Not asked yet" span (from `copy.marker`), and keeps its name tag, `aria-label`, `aria-pressed` and roving tab stop. `copy.ts` gains `marker.asked` and `marker.notAsked`.
    - `theme/app.css`: the marker style (24×24, `box-shadow` ring, ✓ and ◇ shapes, selected and checked styles, no border line, no animation). Keep each Hotspot's outline at rest and its 24×24 minimum.
    - Tests in `Backdrop.test.tsx` and `Backdrop.pbt.test.tsx`: each of the seven Hotspots shows the unchecked marker at first; after a reply it shows the checked marker; scrubbing before the reply unchecks it; the name, roving focus and keys are unchanged; no `border` line was added (task 5.4 counts). Keep every branch of the property file. Run the pbt file three times.
    - Test: `npx vitest run src/ui/room/Backdrop.test.tsx src/ui/room/Backdrop.pbt.test.tsx src/ui/room/RoomScreen.test.tsx`.
    - _Requirements: 3.2, 3.4, 3.6, 3.8, 10.4_
  - [x] 3.5 Deck buttons
    - `copy.ts`: add `deck.rewind` ("⏮"), `deck.rewindName`, `deck.back` ("−1 s"), `deck.backName`, `deck.forward` ("+1 s"), `deck.forwardName`, as in the design's Copy plan (each name says "at the start" or "at the end" when disabled). In `removed-copy.test.ts` remove `deck.rewind`, `deck.rewindName`, `deck.back`, `deck.backName`, `deck.forward`, `deck.forwardName` from `REMOVED_KEYS` and drop "Rewind" and "1 s" from `REMOVED_CONTROL_NAMES`.
    - `room/ReplayDeck.tsx`: order Rewind, −1 s, Play, +1 s, Speed_Button. Rewind dispatches `{ type: 'cursorSet', t: 0 }`, −1 s `{ type: 'cursorStepped', delta: -1 }`, +1 s `{ type: 'cursorStepped', delta: 1 }`. Disabled at 0 and 900, and the names say so. No `.gs-primary` on them. `useGuideTarget('rewind')` is added in task 5.2, not here. `theme/app.css`: the three buttons in the existing row, at least 24×24, with no new border line.
    - Rewrite `ReplayDeck.test.tsx`: the deck items are Rewind, −1 s, Play, +1 s, Speed, Track and the alarm toolbar, in that order; each new button moves the Cursor as its key does, pauses Playback first (a Manual_Cursor_Action), and is disabled at its end; Play is the only `.gs-primary`. Extend `deck-keys.pbt.test.tsx` (P-S4) so keys sent to the new buttons give the same state as keys sent to Play (they are buttons, so Space and Enter still activate them). Update `primary-action.test.tsx` (the deck has exactly one `.gs-primary`) and `simplicity.test.tsx`: the Tab_Stops are exactly `notebook, menu, witness, rewind, back, play, forward, speed, track, alarms` (ten), the banner has two buttons, and the deck items are the seven of requirement 5.1.
    - Measure: in the task note, write the deck height at 1280×720 and 1024×768 if a browser is available (otherwise write "not measured" and leave it to 6.2). If a measured height is over 120 px, shorten the visible labels to "−1" and "+1" first (design Risk 1).
    - Run `deck-keys.pbt.test.tsx` three times.
    - Test: `npx vitest run src/ui/room src/ui/removed-copy.test.ts src/ui/theme`.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 10.2, 11.5, 13.2_
  - [x] 3.6 Checkpoint: `npm run typecheck`, `npm run lint`, `npx vitest run src/scene`, `npm test`, `npm run test:scenario` all pass

- [x] 4. Group C: the Two-Act Detective Board
  - [x] 4.1 The classifier (`notebook/proof-slots.ts`)
    - New `src/ui/notebook/proof-slots.ts`: `buildProofBoard(visiblePinIds, index)` and the `ProofBoard` type as in the design, with the resolve step (`index.tOf`, `samples`, `events`, `trend`), `CASE_1_BANDS` for `CUR`, `TMP`, `SPD`, `VIB`, and the rules for slots 1 to 3, the Supporting_List, `needsStrainSignalTip` and `complete`. No React, no checker import, no hypothesis label.
    - New `proof-slots.test.ts` (Node, default-seed index from `test-support/ledgers.ts`): the two examples of requirement 6.9; no pins gives empty slots and `complete` false; an in-band `TMP` sample alone fills slot 1 only; an out-of-band `SPD` sample alone fills slot 2 only; `EV-STS-020005-B2` alone fills slot 3 (status change with value 1); `EV-ALM-1` alone leaves slot 3 empty with the Tip set; a trend entry (`EV-TRD-VIB-…`) and a note go to the Supporting_List; an in-band sample after slot 2 does not fill slot 1; two in-band samples at one `t` prefer the code of slot 2; an unresolved ID goes to the Supporting_List.
    - New `proof-slots.pbt.test.ts` (P-G1) with the properties of the design's table and the branch list there. `numRuns` 200; each branch from its own weighted arbitrary and counted. Run it three times.
    - Test: `npx vitest run src/ui/notebook/proof-slots.test.ts src/ui/notebook/proof-slots.pbt.test.ts`.
    - Run three times: proof-slots.pbt.test.ts passed in each of three runs (2026-11-28).
    - _Requirements: 6.1 to 6.9, 13.3, 13.4 (P-G1)_
  - [x] 4.2 The board on the Clues page
    - `copy.ts`: add `proof.slot`, `proof.empty`, `proof.strainTip`, `proof.supporting`, `proof.supportingEmpty` with the design's text.
    - New `notebook/ProofBoard.tsx` (presentational): the three slots with `<h4>`, filled items or prompts, the Strain_Tip, the Supporting_List with its heading and empty line; `editable` shows Unpin buttons (`aria-label="Unpin <id>"`, `aria-pressed`) and keeps `tabIndex={0}` with the Delete and Backspace keys on items.
    - `panels/EvidenceBoard.tsx`: compute `buildProofBoard(pins, index)` (`useCaseData().index`) and render `<ProofBoard editable />` in place of the flat list; keep the hidden-pin notice, Clear all pins with its dialog, the full-board line and every focus rule (`headingRef`, `focusNext`).
    - Rewrite `panels/EvidenceBoard.test.tsx`, `notebook/CluesPage.test.tsx` and `notebook/pin-everywhere.test.tsx` for slot items; keep the Unpin, Delete key, focus-after-unpin, hidden-pin and clear-all cases. Add: at 370, 371 and 380 with the three example pins the three slots show those entries and the board shows no empty prompt; with no pins each slot shows its prompt; with only an alarm pinned the Strain_Tip shows; a pin later than the Cursor shows nowhere in the board.
    - Test: `npx vitest run src/ui/notebook src/ui/panels`.
    - _Requirements: 2.1, 7.1, 7.5, 7.6, 7.7, 7.8, 13.3_
  - [x] 4.3 Act 1 and Act 2 on the Accuse page, and the verdict voice
    - `copy.ts`: add `accuse.act1`, `accuse.act2`, `accuse.coverStory`, `accuse.disproved`; change `verdictPlain.contradicted` and `verdictPlain.insufficient`; add `verdictNext` (typed `Readonly<Partial<Record<Verdict, string>>>`, no `supported` entry).
    - `a11y/RadioGroup.tsx`: optional `tag?: string` on `RadioOption`, rendered after the label span as `<span class="gs-radio-tag">` and included in the description. The accessible name stays the label.
    - `panels/AccusationPanel.tsx`: `<h3>` Act 1, the RadioGroup (the motor-heat option carries the tag), `<h3>` Act 2, `<ProofBoard board={…} />` (no Unpin), the attached line, the Hint_Record line, the Accuse button. A prop `disproved: boolean`. `AccusePage.tsx` passes `disproved` from `effectiveResult(state)` (hypothesis `H1-motor-thermal`, verdict `contradicted`). The dispatch of `accused` is unchanged, and the reducer still reads `visiblePins`.
    - `panels/VerdictPanel.tsx`: after the paragraph with the verdict word and plain sentence, render `<p>{copy.verdictNext[result.verdict]}</p>` only when the entry exists. The hidden branch is unchanged.
    - Tests: `AccusePage.test.tsx` (two Act headings; the tag reads "Night shift's claim" before any verdict, "✕ Disproved" after the motor-heat accusation at 660, and "Night shift's claim" again after another cause's verdict; the radio still has its label as its name; the board is read-only; exactly one "Accuse" button and one `.gs-primary`), `VerdictPanel.test.tsx` (Next_Line for contradicted and insufficient, none for supported, none while hidden; no ID, time or hypothesis label), `RadioGroup.test.tsx` (tag in the description, not in the name), and a case that a pin in the Supporting_List still goes to `check()` (the verdict for the three example pins plus `EV-NOTE-1` equals the verdict for the three alone). Add the new strings to `copy-length.test.ts`.
    - Test: `npx vitest run src/ui/notebook src/ui/panels src/ui/a11y src/ui/copy-length.test.ts`.
    - _Requirements: 2.1, 7.2, 7.3, 7.4, 7.9, 7.10, 11.2, 13.2, 13.3_
  - [x] 4.4 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario` all pass

- [x] 5. Group D: four live Leads and the streamlined sheet
  - [x] 5.1 The Lead predicates (additive, `onboarding/leads.ts`)
    - New `src/ui/onboarding/leads.ts` with `LEADS`, `leadSatisfied`, `openLead` and `latchLeads` as in the design (predicates of Requirement 8.2, a local `LeadStep = 1 | 2 | 3 | 4` type until task 5.2 narrows `GuideStep`). `latchLeads` returns the same object when nothing new latches, and does nothing when the case is not loaded or the index is null. It reads `effectiveResult`, `visiblePins`, `maxVisited`, `cursor` and `index.alarmsUpTo`, and nothing else.
    - New `leads.test.ts` (Node): each predicate true and false at fixed states (default seed): Lead 1 after a motor-heat result at its Cursor and not after a jam result, and not while the verdict is later than the Cursor; Lead 2 at Cursor 300 with `maxVisited` 660, false at 380 and at 660, false at 300 when `maxVisited` is 300 (no alarm seen yet); Lead 3 with the three example pins at 380 and not with two; Lead 4 after a non-motor result; `openLead` of `[]`, `[1]`, `[1, 3]`, `[1, 2, 3, 4]`.
    - Test: `npx vitest run src/ui/onboarding/leads.test.ts`.
    - _Requirements: 8.2, 8.3, 8.4, design D13 to D15_
  - [x] 5.2 Switch the guide to four Leads
    - `constants.ts`: `GUIDE_STEP_COUNT = 4`. `state/state.ts`: `GuideStep = 1 | 2 | 3 | 4`; running state `{ status: 'running'; step }` (no `baselineT`); `UiState.leadsDone: readonly GuideStep[]` (initial `[]`).
    - `onboarding/guide.ts`: rewrite as in the design's Flow: `beginLead`, `startFromProgress` (step-n marks Leads below n done), `guideReplayed` (clears `leadsDone`, then latches, then begins), `advanceGuide` (latch first, closing note on Lead 4, one announcement per change of Open_Lead), `highlightTargets` for the four Leads, `GuideTarget` without `got-it`, `speed`, `play` and with `rewind`, `foremanNoteFor` for Leads and closing notes (Lead 2 has the alarm and no-alarm variants). Delete `stepCompleted`, `MANUAL_CURSOR_ACTIONS` and the baseline branch of `loadSucceeded`. `progressFromStorage` reads `/^step-(\d+)$/` and returns `min(n, 4)` for 1 to 7.
    - `onboarding/ForemanNote.tsx`: counter "Lead n of 4", title, text, "Skip guide", and "Close guide" (`.gs-primary`) only on the closing note. No "Got it". `onboarding/GuideTag.tsx`: `TAG_INDEX` of the design. `room/ReplayDeck.tsx`: `useGuideTarget('rewind')` on Rewind with its `GuideTag`, and `useGuideTarget('track')` as today; remove `speed` and `play` targets. `room/RoomScreen.tsx`: focus "Skip guide" when a Lead starts; drop the `gotIt` ref and the baseline branch.
    - `room/objective.ts`: `ObjectiveInput { leadsDone, solved, hintRecord }`, `objectiveInput(state)`, `objectiveText` as in the design (the guide status no longer matters).
    - `copy.ts`: add `foreman.leads`, `foreman.lead2NoAlarm`, the new `foreman.closing`, `foreman.tags` (six), `foreman.counter`, `foreman.announce`, `objective.lead`, `objective.filed`. Delete `foreman.steps`, `foreman.step3NoAlarm`, `foreman.gotIt`, `objective.find`, `objective.progress`, `objective.guide`, and add them to `REMOVED_KEYS`. Update the foreman lists of `copy-length.test.ts` (`foremanTexts`) and the "static text reveals nothing" lists.
    - Reducer: `loadSucceeded`, `coldOpenDismissed`, `guideSkipped` and `guideReplayed` as the design's State model table. Update `state/reducer.test.ts` and `reducer.pbt.test.ts` (literals gain `leadsDone`; the guide describe is rewritten for the Leads).
    - Rewrite `onboarding/guide.test.tsx`: each Lead's note and highlight; satisfied Leads are skipped at the start and on replay; order independence (Lead 3 before Lead 2); the closing note by verdict word on Lead 4; Skip guide; Replay keeps the case state; resume from each stored step; `step-5`, `step-6` and `step-7` read as `step-4`; `step-0` and `step-8` read as nothing stored; Playback alone never advances; the Lead 2 text has the alarm and no-alarm variants and holds no ID or time; the tracker shows "Lead n/4: …", "Case solved · …" and the filed line. Rewrite `onboarding/guide.pbt.test.ts` (P-G2) as in the design's table and branch list. `numRuns` 200; run it three times. Update `room/objective.test.ts`, `ObjectiveTracker.test.tsx` and the `ForemanNote` tests.
    - Test: `npx vitest run src/ui/onboarding src/ui/state src/ui/room src/ui/copy-length.test.ts src/ui/removed-copy.test.ts` and `npm run typecheck` (the compiler finds every leftover reader of the removed keys and of `baselineT`; fix each by switching it, never by restoring the key).
    - _Requirements: 8.1 to 8.12, 2.1, 2.3, 10.3, 13.2, 13.4 (P-G2)_
  - [x] 5.3 Three quick questions
    - `room/witness/AskBox.tsx`: `BUTTON_INTENTS` is `['timeline', 'peak', 'cause']` (typed `ButtonIntent[]`), the textarea has `rows={1}`. Ask stays the only `.gs-primary`.
    - Rewrite `room/witness/AskBox.test.tsx` and the `WitnessSheet.test.tsx`, `room-ask.test.tsx` cases that click `baseline` or `accuse` buttons: the group has exactly three buttons in the order timeline, peak, cause; each sends its intent; free text still sends `ask({ text })`; the field has one row, the 200-character limit and the count.
    - Test: `npx vitest run src/ui/room/witness src/ui/room/room-ask.test.tsx src/ui/room/room-ask.pbt.test.ts`.
    - _Requirements: 9.1, 9.2, 9.3, 10.3_
  - [x] 5.4 Budgets and the carried properties
    - `theme/borders.test.ts`: the limit stays 30; run it and, if the new CSS added a border line, remove it (use outline, `box-shadow` or background). `theme/type-scale.test.ts`: every new `font-size` is a token. `room/primary-action.test.tsx`: the deck has one `.gs-primary`, a sheet has one (Ask), the Accuse page has one, the Foreman_Note has none while a Lead runs and one (Close guide) on the closing note. `theme/tokens.test.ts`: the new contrast pairs pass.
    - `room/RoomScreen.nofuture.pbt.test.tsx` (P11, P12): the side views gain the Clues page with a filled Proof_Board and the Accuse page with the tag in both states; add a branch where a reply is received and then the Cursor is moved earlier (the marker must show unchecked and no later token may appear) and a branch with each Lead open. Keep `FLOOR` at 12, raise `NUM_RUNS` so each branch averages at least 35, keep the pinned counterexamples and the timeouts. Run the file three times and write the branch counts into the note.
    - `room/privacy.pbt.test.tsx` (P14): the guide key values are `step-1` to `step-4`, `done`, `skipped`; no other key is written. Run it three times.
    - Test: `npx vitest run src/ui/theme src/ui/room/primary-action.test.tsx src/ui/room/RoomScreen.nofuture.pbt.test.tsx src/ui/room/privacy.pbt.test.tsx`.
    - _Requirements: 10.1, 10.3, 10.4, 10.5, 11.1, 11.3, 13.4_
  - [x] 5.5 The two scenario tests
    - Rewrite `case-1.solve.scenario.test.tsx` as requirement 13.5 says, offline, with a `fetch` that fails the test if called: file the motor-heat cause at 660 (CONTRADICTED, tag "✕ Disproved"); reach 370 with the Track; open The Belt's sheet by keyboard; pin `EV-SPD-015610`; step to 371 and pin `EV-SPD-015611`; reach 380 and pin `EV-STS-015620-B1` from the alarm-log Printouts; check that the three Proof_Slots are filled; ask one quick question from the sheet; file the jam cause (SUPPORTED); find the coroner's steps.
    - Rewrite `case-1.guide.scenario.test.tsx`: from the cold open, with the Backdrop and the guide running, complete the four Leads and the closing note by keyboard, once in order (Lead 1, 2, 3, 4) and once with Lead 3 before Lead 2. It ends SUPPORTED.
    - Run both with `npm run test:scenario`.
    - Test: `npx vitest run src/ui/case-1.solve.scenario.test.tsx src/ui/case-1.guide.scenario.test.tsx` and `npm run test:scenario`.
    - _Requirements: 13.5, 11.4_
  - [x] 5.6 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario` all pass

- [ ] 6. Gate and browser check
  - [ ] 6.1 Full gate
    - Run, in this order, and fix until all pass: `npm run typecheck`; `npm run lint`; `npm test`; `npm run test:scenario`; `npm run build` (this runs `check-bundle`; it must print that `dist/` is clean; delete `dist/` afterwards); `npm run eval:grounding -- --provider=fake` (no live Gemini call and no key; it must exit 0 with zero citation violations). Run every `*.pbt.test.ts(x)` file this spec added or changed once more, one at a time: `proof-slots.pbt`, `checked.pbt`, `guide.pbt`, `deck-keys.pbt`, `Backdrop.pbt`, `RoomScreen.nofuture.pbt`, `privacy.pbt`.
    - Write the counts next to the baseline of task 1.3 (test files, tests, scenario tests, eval calls, property files). The property file count must be at least `PBT_BASELINE + 3`. The border count must be at most 30.
    - Confirm the boundary with read-only `git status --short`: no file under `src/sim`, `src/engine`, `src/data`, `api`, `server`, `scripts`, `deploy`, `tests` or `.kiro/hooks`; no change to `package.json`, `package-lock.json` or any `.env*`; in `src/scene` only `WitnessList.tsx`, `projection.ts`, `scene.css`, `model.ts`, `WitnessList.test.ts`, `witness-row.test.ts`, `projection.test.ts` and `Scene.test.ts`. Never `git add`, `git mv`, `git rm` or `git commit`.
    - Acceptance: every command above exits 0; the three scans of task 2.2 and the Select-String checks of tasks 1.1 and 1.2 still hold.
    - _Requirements: 10.4, 11.5, 12.3, 14.1 to 14.4_
  - [ ] 6.2 Browser verification (left unchecked if the run cannot drive Chrome)
    - Build and serve: `npm run build`, then `npx vite preview` in the background. Drive headless Chrome through DevTools (as in the `room-simplification` 12.3 check) with throwaway scripts in the OS temp directory, not in the repo.
    - For each of 1280×720 and 1024×768, with the scene and with `--disable-3d-apis` (Backdrop), evaluate the snippet of the design's Verification plan. Record `doc`, `room`, `top`, `deck`, `simulated` and the marker table. Pass when `doc` and `room` are true, `top` is at most 48, `deck` at most 120, `simulated` is false and each marker is at least 24×24.
    - Press Tab from the top and count the stops: pass at ten or fewer, with the scene and with the Backdrop.
    - Hover and focus each marker and read its label; check by eye in a screenshot that no label covers another marker. Ask one question per witness and read `checked` flip from `false` to `true`. Scrub to 0 and read each marker without a reply before 0: it is unchecked.
    - Press Rewind, −1 s and +1 s and read the clock. Pin `EV-SPD-015610`, `EV-SPD-015611` and `EV-STS-015620-B1` and read the three Proof_Slots. File the motor-heat cause and read the tag, the verdict word and the Next_Line. Read the objective after each Lead.
    - Write the results, the Chrome version and everything not checked into `docs/kiro-log.md`. Do not write a number that was not measured. If the deck is over 120 px, reopen task 3.5 (design Risk 1).
    - _Requirements: 3.3, 3.5, 4.5, 5.5, 10.1, 10.2, 11.5, 15.1, 15.2_
