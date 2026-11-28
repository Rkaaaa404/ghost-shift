# Implementation Plan: room-simplification

Conventions for every task. This spec owns `src/ui/room/**` (including the new `src/ui/room/witness/`), `src/ui/notebook/**` and `src/ui/onboarding/**`, and may change any other file in `src/ui/**`, `src/main.tsx` and `index.html` (requirement 12.1). In `src/scene` it may change only `scene.css` and the scene tests that read it (12.2). It never changes `src/sim/**`, `src/engine/**`, `src/data/**`, `api/**` or `scripts/**`, and adds no dependency (12.3). If a task needs a change there, stop and report it to the user.

React 19 + TypeScript `strict`, named exports only, every player-facing string from `src/ui/copy.ts` and every colour from `src/ui/theme/tokens.ts`. In `src/ui`, `*.test.ts` runs in Node and `*.test.tsx` runs in jsdom. Scene tests are `.ts` files. No test calls Gemini or the live endpoint: every `fetch` is a fake, and the scenario tests use a `fetch` that fails the test if called. Full-case ledgers come from `src/ui/test-support/ledgers.ts`.

**The strangler rule.** Every task ends with the app running and green. A task that adds a piece does not remove the old one. Tasks that remove something say what already replaces it. A test file that asserts a removed layout is rewritten in the task that removes the layout, never deleted without its replacement from the design's Test migration table.

**Acceptance for every task.** Run, in this order, and fix until all pass: the task's own test command (given in the task), `npm run typecheck`, `npm run lint`. A task that touches `src/scene` also runs `npx vitest run src/scene`. A task that edits a `.tsx` under `src/ui` is reviewed for cursor leaks, as the `no-future-knowledge-review` hook asks. Group checkpoints also run `npm test`.

**Property tests.** Every new or adapted `*.pbt.test.ts(x)` file is run three times in a row (`npx vitest run <file>`) before its task is done, and the task note says so. Each branch a vacuity guard counts comes from its own weighted arbitrary. A guard never relies on a generic random mix reaching the branch.

**Log.** Each task run appends one row to `docs/kiro-log.md` in its existing format (date · task · Kiro action · artifact · effect), with the real date from the system clock. Never commit. Never touch `.env` files.

Manual results (browser, GPU) are never invented. A task that needs a browser the run cannot drive stays unchecked, with the steps for the user.

## Tasks

- [x] 1. Prerequisites and baseline
  - [x] 1.1 Record the baseline (no source edits)
    - Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run test:scenario`. Write the test file and test counts into this task's note.
    - Count the border lines of `src/ui/theme/app.css` with: `(Select-String -Path src/ui/theme/app.css -Pattern '^\s*border(-(top|right|bottom|left))?(-(width|style|color))?\s*:').Count`. Write the number into this task's note as `BORDER_BASELINE`. Task 11.3 limits the count to two thirds of it.
    - List the call sites that name controls this spec removes, so later tasks know their scope: `Get-ChildItem src -Recurse -Include *.test.ts,*.test.tsx | Select-String -Pattern "copy\.room\.(hint|glossary)|copy\.deck\.(rewindName|backName|forwardName|jumpTo|previousEvent|stopAtAlarms|speeds)|openPage\(.*'(machines|witnesses)'|Witnesses:|data-notebook" -List | ForEach-Object { $_.Path }`. Write the file names into the note.
    - Note (run 2026-11-27, no source edits):
      - `npm run typecheck`: exit 0, no errors.
      - `npm run lint`: exit 0, no errors.
      - `npm test`: exit 0. Test Files 186 passed (186), Tests 1993 passed (1993). The output shows only the jsdom "HTMLCanvasElement getContext() not implemented" notices, which are not failures.
      - `npm run test:scenario`: exit 0. Test Files 4 passed (4), Tests 15 passed (15).
      - `BORDER_BASELINE` = 45 (border lines in `src/ui/theme/app.css`; task 11.3 limit is 30).
      - Call sites for removed controls (29 files, first match per file, as the command prints them): `src/scene/mapping.test.ts`, `src/scene/resources.test.ts`, `src/scene/truncation.pbt.test.ts`, `src/ui/data/ledger-index.pbt.test.ts`, `src/ui/notebook/Notebook.test.tsx`, `src/ui/notebook/pin-everywhere.test.tsx`, `src/ui/onboarding/GlossaryPanel.test.tsx`, `src/ui/onboarding/guide.test.tsx`, `src/ui/onboarding/HintPopover.test.tsx`, `src/ui/panels/charts/SignalChart.hover.test.tsx`, `src/ui/panels/EvidenceBoard.test.tsx`, `src/ui/panels/SceneSlot.test.tsx`, `src/ui/panels/SeanceSwitch.test.tsx`, `src/ui/panels/WitnessPanel.test.tsx`, `src/ui/room/privacy.pbt.test.tsx`, `src/ui/room/ReplayDeck.test.tsx`, `src/ui/room/room-ask.test.tsx`, `src/ui/room/RoomScreen.online.test.tsx`, `src/ui/room/RoomScreen.render-count.test.tsx`, `src/ui/room/RoomScreen.should.test.tsx`, `src/ui/room/RoomScreen.test.tsx`, `src/ui/room/TopBar.test.tsx`, `src/ui/App.shell.test.tsx`, `src/ui/App.test.tsx`, `src/ui/case-1.guide.scenario.test.tsx`, `src/ui/copy-rules.test.ts`. (`src/ui/panels/charts/SignalChart.hover.test.tsx` matches `openPage(user, 'machines')`, line 131. The `src/scene` files and `ledger-index.pbt.test.ts` match on `witnesses:` in lower case, because Select-String is case-insensitive by default and the `Witnesses:` alternative therefore also matches `witnesses:`. Those are false positives for this task's purpose, but the command is recorded verbatim as written.)
    - _Requirements: 9.2, 12.5_
  - [x] 1.2 Update the steering files (approved by the user; run as a normal task)
    - `.kiro/steering/product.md`: in "Core loop", step 2 reads "**Watch the replay:** the replay deck plays the night forward and backward (play/pause, one speed button for 1x/4x/16x, a timeline you can drag; step and rewind are keys). The machine readings, the Modbus wire tap and the alarm log follow the same cursor." Step 3 reads "Ask machines: click a machine in the room. Its panel opens with the reading, the conversation and an ask box. Testimony cites evidence IDs." Step 4 reads "Collect clues: pin readings and answers from the panel. The notebook's Clues page holds the pinned evidence, the alarm log and the shift notes." In "Art direction", replace the "Replay deck" bullet with "Replay deck (bottom bar): play/pause, one speed button (1x, 4x, 16x), the timeline with alarm ticks up to the cursor, and the clock. Step, start/end, previous event, jump to the furthest time and stop at alarms are keyboard shortcuts listed in the menu." Replace the "Notebook" bullet with "Notebook (opens beside the room): two pages, Clues (pinned evidence, alarm log, shift notes) and Accuse (incident report, verdict, coroner's report)." Add a bullet "Witness panel (opens beside the room when a machine is clicked): plain-language readings with a sparkline, the conversation and ask box, one Pin per reading, and the raw Modbus wire tap in a collapsed disclosure." Add "Top bar: objective, Simulated incident badge, narrator status, a notebook button and a menu button."
    - `.kiro/steering/structure.md`: add `room-simplification` to the specs line of the layout block; add the row `room-simplification` to "Spec ownership" with the same `src/ui/**` ownership as `investigation-room` and the same two scene exceptions this spec lists in requirement 12.2; add `room/witness/` under `src/ui/room/` in the layout block.
    - Change no other line. Do not touch `tech.md`, `register-map.md`, `grounding.md` or `case-1.md`.
    - Acceptance: `Select-String -Path .kiro/steering/product.md -Pattern 'Machines \(plain-language|four pages|rewind, step'` finds nothing; `Select-String -Path .kiro/steering/structure.md -Pattern 'room-simplification'` finds both lines.
    - _Requirements: 12.4, D20_

- [x] 2. Copy additions
  - [x] 2.1 Add the new copy keys (additive; nothing removed)
    - In `src/ui/copy.ts` add: `room.narrator.{offline,live,unreachable}`; `menu.{help,settings,hint,glossary,stopAtAlarms,stopAtAlarmsDescription}`; `deck.{speedName,stopAtAlarmsFlag,stopAtAlarmsAnnounce}`; `witness.{region,close,conversation,noNote,quick}`. Use the wording of the design's Copy plan. `room.narrator.unreachable` may reuse `seance.unreachable`.
    - Do not add the new guide or hint wording here (task 10).
    - Test: `npx vitest run src/ui/copy-length.test.ts src/ui/copy-rules.test.ts src/ui/no-html.test.ts`.
    - _Requirements: 1.2, 1.4, 3.3, 5.9, 6.4_
  - [x] 2.2 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test` all pass

- [x] 3. Move and extend the reading pieces (no behaviour change)
  - [x] 3.1 Move the machine pieces to `src/ui/room/witness/`
    - Move (use `git mv`, no commit) `notebook/MachineCard.tsx`, `LogbookCard.tsx`, `UnderTheHood.tsx`, `plain-format.ts`, `UnderTheHood.test.tsx` and `plain-format.test.ts` to `src/ui/room/witness/`. Fix imports. `MachinesPage.tsx` imports from the new path.
    - `MachineCard` and `LogbookCard`: make `onAsk` optional; the Ask button renders only when `onAsk` is given. `UnderTheHood`: add `pins?: boolean` (default `false`), passed to `WireTapPanel`; `MachinesPage` passes `pins` so the old page keeps its pins. Add `onToggle?: () => void`; when absent it dispatches `underTheHoodToggled` as today.
    - In `src/ui/copy-rules.test.ts` add a case showing the scan reaches files below `room/` (for example, a file under `room/witness/` is among those scanned).
    - Test: `npx vitest run src/ui/room/witness src/ui/notebook src/ui/copy-rules.test.ts`.
    - _Requirements: 3.3, 3.7, D14, D16_
  - [x] 3.2 Filter shift notes by witness
    - `panels/NotesPanel.tsx`: optional `witness?: Witness`. When set, show only that witness's notes, and show `copy.witness.noNote` when none is visible. Without it, behaviour is unchanged.
    - Add cases to `panels/NotesPanel.test.tsx` (default seed): `day-shift` at 0 shows `EV-NOTE-1` only; `night-watch` at 300 shows none; at 340 shows `EV-NOTE-2`; at 660 shows `EV-NOTE-2` and `EV-NOTE-3`.
    - Test: `npx vitest run src/ui/panels/NotesPanel.test.tsx src/ui/panels/NotesPanel.pbt.test.tsx`.
    - _Requirements: 3.3, 3.11_
  - [x] 3.3 Extract `AskBox`
    - New `src/ui/room/witness/AskBox.tsx`: the intent buttons (in a `role="group"` named `copy.witness.quick`) and the free-text form with its limit, count and Ask button, lifted unchanged from `panels/WitnessPanel.tsx`. `WitnessPanel` renders its radio group and then `<AskBox ask={ask} />`.
    - New `AskBox.test.tsx`: an intent button calls `ask({ intent })`; submitting text calls `ask({ text })` and clears the field; empty text disables Ask; the 200-character limit and count show.
    - Test: `npx vitest run src/ui/room/witness/AskBox.test.tsx src/ui/panels/WitnessPanel.test.tsx` (the second passes unchanged).
    - _Requirements: 3.6_
  - [x] 3.4 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test` all pass

- [x] 4. State: the witness panel slice
  - [x] 4.1 Add `witnessPanel` to the state (additive)
    - `state/state.ts`: `WitnessPanelState { open, underTheHood, revealSeq }`; `UiState.witnessPanel`; `createInitialState` takes the stored Under the hood flag into both `notebook.underTheHood` and `witnessPanel.underTheHood`.
    - `state/actions.ts` and `reducer.ts`: `witnessPanelClosed` (open false, `revealSeq` null); `witnessHoodToggled` (flips `witnessPanel.underTheHood`). `notebookOpened` also sets `witnessPanel.open` false and `revealSeq` null. Wherever the reducer clears `notebook.revealSeq` (cursor moves, `questionSent`), it clears `witnessPanel.revealSeq` too. `stopAtAlarmsToggled` adds one polite announcement from `copy.deck.stopAtAlarmsAnnounce(on)` with cursor 0.
    - Nothing opens the panel yet. `roomWitnessActivated` is unchanged.
    - `App.tsx`: write `witnessPanel.underTheHood` to the Under the hood store when it changes, next to the existing write.
    - Tests in `state/reducer.test.ts`: `witnessPanelClosed` and `witnessHoodToggled` examples; `notebookOpened` closes a sheet built by object spread; each cursor action clears `witnessPanel.revealSeq`; the stop-at-alarms announcement text and that it is made once per toggle.
    - Test: `npx vitest run src/ui/state src/ui/App.shell.test.tsx`.
    - _Requirements: 3.7, 6.4, 7.6, D2, D3, D12_
  - [x] 4.2 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test` all pass

- [x] 5. The witness sheet, in isolation
  - [x] 5.1 `SensorReading` and `WitnessReadings`
    - Extract `SensorReading` from `room/witness/MachineCard.tsx`: the plain name `h3` with its Term_Buttons, the Plain_Reading with the band glyph, the normal range, `SignalChart variant="sparkline"`, the one `PinControl`, and the "Last 8 hours" disclosure for TMP and VIB. `MachineCard` becomes the `article`, the witness name, `SensorReading` and the optional Ask button.
    - New `room/witness/WitnessReadings.tsx` with props `{ witness, cursor, index }`: `SensorReading` for `drive`, `stator`, `belt`, `bearing`; `StatusPanel variant="plain"` for `logbook`; `NotesPanel witness={witness}` for `day-shift` and `night-watch`.
    - New `WitnessReadings.test.tsx` (examples of requirement 3.11): Belt at 370 reads "Belt: 1,197 rpm, normal" with one Pin for `EV-SPD-015610`; at 371 "below normal" with `EV-SPD-015611`; Logbook at 380 shows "Torque warning: on" and "LATCHED · NOT ACKNOWLEDGED"; Night Watch at 300 shows "No note from this witness yet."; Day Shift shows `EV-NOTE-1` at 0 and at 900. For every witness at 370, `getAllByRole('button', { name: /^(Pin|Unpin) / })` has the length the table says (1, 1, 1, 1 for the four sensors and the Logbook; 1 for Day Shift; 1 for Night Watch, whose `EV-NOTE-2` is at t=340).
    - Test: `npx vitest run src/ui/room/witness src/ui/notebook` (the old `MachinesPage` tests pass unchanged).
    - _Requirements: 3.3, 3.4, 3.11_
  - [x] 5.2 `WitnessSheet`
    - New `room/witness/WitnessSheet.tsx` with props `{ state, data, ask, onClose }` as in the design: a `section` with `aria-label={copy.witness.region(name)}`, the header (h2 name, `copy.source[witness]` line, Close button), `WitnessReadings`, an h3 "Conversation" with `TestimonyView mode="conversation" revealSeq={state.witnessPanel.revealSeq}`, `AskBox`, and `UnderTheHood` with `expanded={state.witnessPanel.underTheHood}`, `onToggle` dispatching `witnessHoodToggled`, `pins` off. Escape on the section calls `onClose` and stops propagation.
    - New `WitnessSheet.test.tsx`: the structure and order; Close and Escape call `onClose`; the disclosure is collapsed by default, expands with `aria-expanded`, and holds no Pin button; an intent button and the Ask form send; the cases of `notebook/WitnessesPage.test.tsx` that test the Conversation_Log are copied in (hidden marker, 20-exchange limit, pending text, question labels, shown again); the sheet announces nothing when the Cursor changes.
    - Test: `npx vitest run src/ui/room/witness`.
    - _Requirements: 3.2, 3.5, 3.6, 3.7, 3.8, 3.9_
  - [x] 5.3 Property tests P-S2 and P-S3 in `room/witness/WitnessSheet.pbt.test.tsx`
    - Start from `notebook/MachinesPage.pbt.test.tsx` (it stays until task 9.3). P-S2: for all cursors (generated plus `BOUNDARY_CURSORS`) and all seven witnesses, the sheet rendered from the Ledger equals the one rendered from `truncated(c)`, and `collectDomTokens` finds no ID or value token of an entry with t > c. With the Under the hood disclosure open and closed. `numRuns` 100.
    - P-S3: for all witnesses and cursors, the Reading_Section holds exactly the Pin count of the table in task 5.1 and the wire tap holds none.
    - Vacuity guards: dedicated weighted arbitraries for the sensor, Logbook and human witnesses, and for the disclosure open and closed, each counted. Run the file three times.
    - _Requirements: 3.4, 3.10, 11.1_
  - [x] 5.4 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test` all pass

- [x] 6. Top bar and Menu
  - [x] 6.1 Hint, Glossary and Stop at alarms in the Menu (additive)
    - `room/Menu.tsx`: props `onHint`, `onGlossary`; two lists under h3 "Help" (Hint, Glossary, Keys, Replay the guide) and "Settings" (Séance offline, sound, Reduce effects, 3D view, Stop at alarms, Replay cold open, About), then "Close menu". Each of Hint and Glossary calls `onClose()` and then its handler. Add a `StopAtAlarmsSwitch` (`role="switch"`, bound to `state.playback.stopAtAlarms` through the existing action). `TopBar` passes its `onHint` and `onGlossary` to the Menu. The old buttons stay for now.
    - `test-support/room.ts`: add `openMenu(user)` and `openFromMenu(user, name)`.
    - Tests in `Menu.test.tsx`: the two groups and their items; choosing Hint closes the Menu and opens the Hint popover; Escape on the popover returns focus to the Menu button (decision D11); the same for Glossary; the Stop at alarms switch toggles `playback.stopAtAlarms` and shows `aria-checked`.
    - Test: `npx vitest run src/ui/room/Menu.test.tsx src/ui/room/TopBar.test.tsx`.
    - _Requirements: 1.4, 1.5, 1.6, 1.7, 6.4_
  - [x] 6.2 Slim the Top_Bar to two buttons
    - `room/TopBar.tsx`: render the Objective_Tracker, `SimulatedLabel`, `NarratorStatus` (a `span` with `copy.room.narrator.*`), the existing Notebook button (keep `aria-expanded`, `aria-controls={NOTEBOOK_ID}`, `useGuideTarget('notebook-button')` and its `GuideTag`) and the Menu button, in that order. Remove only the Hint and Glossary buttons. Keep `onHint`, `onGlossary` as props for the Menu. `RoomView.tsx` and `app.css` get no Notebook button and no new rule for it.
    - `RoomScreen.tsx`: pass the narrator props; keep Hint and Glossary state where it is. Remove `copy.room.hint` and `copy.room.glossary` once no reader is left.
    - Update every test that clicks a removed button, through the new helpers. Change `openHintPopover` in `test-support/room.ts` to use `openFromMenu`; `openNotebook(user)` (add it if absent) clicks the Notebook button. Files to update are those listed in task 1.1 for `copy.room.hint` and `copy.room.glossary` (expected: `room/TopBar.test.tsx`, `room/RoomScreen.*.test.tsx`, `App.shell.test.tsx`, `onboarding/guide.test.tsx`, `onboarding/HintPopover*.test.tsx`, `onboarding/GlossaryPanel.test.tsx`, both scenario tests, `room/RoomScreen.render-count.test.tsx`). Tests that already click the Notebook button by its name keep working.
    - New and changed cases in `TopBar.test.tsx`: the banner holds the Objective_Tracker, the badge, the Narrator_Status and exactly two buttons, Notebook then Menu, in that order; the Notebook button has `aria-expanded` (false, then true after a click) and `aria-controls={NOTEBOOK_ID}`, and a click dispatches `notebookOpened`; no Hint or Glossary button; the three Narrator_Status texts (offline on; off with the endpoint available; off with it not available); "Simulated incident" stays visible with the Notebook open. `RoomScreen.render-count.test.tsx` still shows the Top_Bar does not re-render on a Cursor step.
    - Test: `npx vitest run src/ui`.
    - _Requirements: 1.1, 1.2, 1.3, 1.8, 1.9, 2.1, 2.2, 2.3, 2.4_
  - [x] 6.3 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test` all pass

- [x] 7. Replay deck
  - [x] 7.1 Deck shortcuts (additive)
    - New `room/deck-keys.ts`: `deckKeyAction(event)` as in the design's table. It returns `null` for modified keys, for a text-field target and for Space or Enter on a button.
    - `room/ReplayDeck.tsx`: its `onKeyDown` calls `deckKeyAction` when `!e.defaultPrevented`, prevents default and dispatches. K keeps working. The old buttons stay.
    - New `room/deck-keys.test.ts` (Node): every row of the table, the `null` cases, and that Shift changes arrows to 10.
    - New `room/deck-keys.pbt.test.tsx` (P-S4): for all sequences of keys from the table, the state after sending them to the Track equals the state after sending them to the Play button, on a rendered deck over the real reducer. `numRuns` 100; dedicated arbitraries for step keys, jump keys (`J` after a backward scrub, so it moves the Cursor), and `A`; each counted. Run three times.
    - Test: `npx vitest run src/ui/room/deck-keys.test.ts src/ui/room/deck-keys.pbt.test.tsx src/ui/room/ReplayDeck.test.tsx`.
    - _Requirements: 6.1, 6.2, 6.3, 6.6, D7, D9_
  - [x] 7.2 Simplify the deck
    - `room/ReplayDeck.tsx`: keep Play/Pause, add `SpeedButton` (text from `copy.deck.speeds`, `aria-label` from `copy.deck.speedName(current, next)`, cycles with `speedSet`), the Big_Clock and window, the Track and `TickStrip`. Remove the Rewind, Step back, Step forward, Jump, Previous event, Stop at alarms and `RadioGroup` controls. Show `copy.deck.stopAtAlarmsFlag` beside the clock only while `playback.stopAtAlarms`. The key list becomes a visually hidden `p#gs-deck-keys` with the text of `copy.deck.keys`.
    - `copy.deck.keysFull` gains "J: jump to the furthest time you reached" and "A: stop at alarms on or off". Remove the dead `copy.deck` keys of the design's removed list that now have no reader.
    - Guide wiring for the removed controls (minimal; task 10 rewrites the guide): in `onboarding/guide.ts` rename `GuideTarget` `speed-16` to `speed`, drop `rewind` and `step-back`; step 2 targets `track`, `speed`, `play`; step 4 target `track`. Change the text of step 2 and step 4 in `copy.foreman` so they name the speed button, the track and the left arrow, not the removed buttons, and update `copy.foreman.tags`.
    - `theme/app.css`: one row of controls over the Track; remove the rules of removed items.
    - Rewrite `room/ReplayDeck.test.tsx` for the new deck. Update the tests listed in task 1.1 that use `copy.deck.*Name`, `jumpTo`, `previousEvent` or `speeds` (expected: `RoomScreen.*.test.tsx`, `onboarding/guide.test.tsx`, `case-1.guide.scenario.test.tsx`, `case-1.solve.scenario.test.tsx`, `room/Menu.test.tsx`).
    - New cases: the deck's interactive items are exactly Play, the Speed_Button, the slider and the alarm toolbar; the Speed_Button cycles 1x → 4x → 16x → 1x and its name states current and next; the "Stops at alarms" text shows only while on.
    - Test: `npx vitest run src/ui`.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.7, 5.8, 5.9, 6.5_
  - [x] 7.3 Remove the note tick row
    - `room/TickStrip.tsx`: drop the note `MarkerRow` and its code. `copy.deck.noteTicks` goes. Update `TickStrip.test.tsx` and `TickStrip.pbt.test.tsx` (note cases removed, alarm cases and the tick no-future property kept; vacuity guards still counted). Run the pbt file three times.
    - Test: `npx vitest run src/ui/room/TickStrip.test.tsx src/ui/room/TickStrip.pbt.test.tsx`.
    - _Requirements: 5.4, 5.5_
  - [x] 7.4 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test` all pass

- [x] 8. Room controls and the switch to the witness sheet
  - [x] 8.1 Collapse the scene's Witness_List (`src/scene/scene.css` and its tests only)
    - `scene.css`: `.gs-scene` is one area (`position: relative; width: 100%; height: 100%`, no grid rows); `.gs-scene-canvas` fills it (`position: absolute; inset: 0`); `.gs-scene-witnesses` is `position: absolute; left: .5rem; bottom: .5rem; z-index: 2; display: flex; gap: 4px; pointer-events: none`; its buttons are visually hidden (1 px, `clip-path: inset(50%)`, `white-space: nowrap`) and become the label chip (auto size, `min-width` and `min-height` 24px, `var(--gs-raised, #141c17)` background, border, nowrap) on `:focus-visible` and `[data-hover]`; `:focus-visible` keeps a 2px outline. Do not touch `Scene.tsx` or `WitnessList.tsx`.
    - `src/ui/theme/app.css`: the Guide_Highlight rule for `room-witness` becomes `.gs-room-view[data-guide-target='room-witness'] { outline: 3px dashed var(--gs-guide); outline-offset: -3px }`. Update the CSS case in `onboarding/guide.test.tsx` (about line 465) to match.
    - Rewrite `src/scene/witness-row.test.ts` for the collapsed rules (list absolutely positioned, canvas fills, buttons clipped until focus or hover, chip on both states, focus outline). `src/scene/framing.test.ts` subtracts the 34 px list row from its Room_View heights: remove that subtraction (the canvas is now the whole Room_View) and keep its size checks at the sizes of A2. `Scene.test.ts` keeps passing (the DOM is unchanged).
    - Test: `npx vitest run src/scene src/ui/onboarding/guide.test.tsx`.
    - _Requirements: 4.1, 4.2, 4.3, 4.6, D5_
  - [x] 8.2 Backdrop tags on hover, focus and selection
    - `theme/app.css`: `.gs-hotspot-tag` is visually hidden by default and shown on `.gs-hotspot:hover`, `.gs-hotspot:focus-visible` and `.gs-hotspot[aria-pressed='true']`; the dashed outline at rest stays; each Hotspot stays at least 24×24 px. No TSX change.
    - `room/Backdrop.test.tsx`: a CSS-rule case that reads `app.css` and checks those three selectors; the DOM still holds each tag text and each `aria-label`.
    - Test: `npx vitest run src/ui/room/Backdrop.test.tsx src/ui/room/Backdrop.pbt.test.tsx`.
    - _Requirements: 4.3, 4.4_
  - 8.3 (removed). The Notebook button is in the Top_Bar, so no scene test for an overlay is needed. The numbers after it are unchanged.
  - [x] 8.4 The switch: a room click opens the Witness_Sheet
    - `state/reducer.ts`, `roomWitnessActivated`: select the witness, set `witnessPanel.open` true, `notebook.open` false, `witnessPanel.revealSeq` as the old rule set `notebook.revealSeq`, and make the same announcement. It no longer touches `notebook.page`.
    - `constants.ts`: `WITNESS_SHEET_ID = 'gs-witness-sheet'`.
    - `room/RoomScreen.tsx`: `data-side="none|witness|notebook"` replaces `data-notebook`; render `<PanelBoundary><WitnessSheet …/></PanelBoundary>` while `state.witnessPanel.open`, with `onClose` dispatching `witnessPanelClosed` and then focusing `[data-gs-witness="<witness>"]` in the Room_View, else the Notebook_Button. Remove the tab-focus effect, `tabFocus`, `roomOpened` and the Notebook's `moveFocus` prop (the Notebook now only opens from its button). `MachinesPage` Ask buttons still call `askMachine`; that now opens the sheet.
    - `theme/app.css`: `.gs-side` shared by `.gs-notebook` and the new `.gs-sheet`; at 1280 px and wider `.gs-room[data-side='witness'], .gs-room[data-side='notebook']` take the two-column grid; below that the panel takes the `room` area. `.gs-side-body` scrolls; the sheet header and section spacing use no border.
    - `test-support/room.ts`: add `openWitness(user, witness)` (keyboard: Tab to the Room_Witness_Control, arrow to the witness, Enter) and `sheet()` (the region named `copy.witness.region(name)`).
    - Update the tests that expect the Witnesses tab after a click: `room/room-ask.test.tsx`, `room/room-ask.pbt.test.ts` (use `witnessPanel.revealSeq`), `room/RoomScreen.test.tsx` (`data-side`), `room/RoomScreen.should.test.tsx`, `App.shell.test.tsx`, `onboarding/guide.test.tsx`, `state/reducer.test.ts`, `state/reducer.pbt.test.ts`. Keep each case's intent; change only where the answer shows (the sheet's Conversation_Log) and the focus rule (focus stays on the control; Escape returns it to the control).
    - Run `npx vitest run src/ui` and then the room-ask property file three times.
    - _Requirements: 3.1, 3.8, 7.6, 10.3, 11.5, D3_
  - [x] 8.5 Property test P-S1 in `state/side-panels.pbt.test.ts`
    - For all action sequences from the step arbitrary (extended with `roomWitness`, `sheetClose` and `notebook` steps): `!(notebook.open && witnessPanel.open)`; `witnessPanel.revealSeq` is `null` or names a kept record of `selectedWitness` whose cursor equals the Cursor. `numRuns` 200. Dedicated weighted arbitraries for: sheet open then Notebook opened; Notebook open then a room click; repeated room ask at one Cursor. Count each. Run three times.
    - _Requirements: 7.6, D3_
  - [x] 8.6 Adapt P11 and P12 (`room/RoomScreen.nofuture.pbt.test.tsx`)
    - Replace `NOTEBOOK_VIEWS` by seven side views: closed; sheet of a sensor witness; sheet of The Logbook; sheet of a human witness; a sheet with Under the hood open; Clues; Accuse. The old Machines and Witnesses views are removed. Draw the witness for each sheet view from its own arbitrary. Keep `FLOOR` at 12 and raise `NUM_RUNS` so each branch averages at least 35. Keep the pinned counterexamples. Keep the timeouts (180 s).
    - Run the file three times and write the branch counts into the task note.
    - _Requirements: 11.1_
  - [x] 8.7 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario` all pass

- [x] 9. Notebook with two tabs
  - [x] 9.1 Move the tests off the Machines and Witnesses tabs
    - `test-support/room.ts`: `pin(user, id)` finds a `Pin <id>` button anywhere; if none, it opens the sheet of the entry's witness (`ledger.byId(id).witness`) with `openWitness` and retries, then tries the Clues page. `openPage` keeps its four-name type for now.
    - Replace every `openPage(user, 'machines')` and `openPage(user, 'witnesses')` call, and every `/^Witnesses:/` tab query, with `openWitness` and `sheet()`. Call sites are in the list of task 1.1 (expected: `App.shell.test.tsx`, `room/RoomScreen.should.test.tsx`, `onboarding/guide.test.tsx`, `room/room-ask.test.tsx`, `case-1.guide.scenario.test.tsx`). The Under the hood and Last 8 hours cases of `RoomScreen.should.test.tsx` now open a sheet.
    - Test: `npx vitest run src/ui`. After this task, no test outside `notebook/MachinesPage*`, `notebook/WitnessesPage*` and `notebook/Notebook.test.tsx` names those two tabs.
    - _Requirements: 13.1_
  - [x] 9.2 Show two tabs
    - `notebook/NotebookTabs.tsx`: `NOTEBOOK_PAGES = ['clues', 'accuse']`; labels from `copy.notebook`. `notebook/Notebook.tsx` renders only those pages. `state` initial page `'clues'`; `App.tsx` default `'clues'`. `storage.ts` `PAGES` narrows to `clues` and `accuse`. `notebook/CluesPage.tsx` no longer renders `EventList` (the component stays; `Scrubber.test.tsx` uses it).
    - Update `Notebook.test.tsx` (two tabs; opens on Clues first; arrows and Home/End over two tabs), `CluesPage.test.tsx`, `storage.test.ts` and `App.shell.test.tsx` (stored `machines` and `witnesses` read as nothing stored; `clues` and `accuse` round-trip), and `room/privacy.pbt.test.tsx` (`KNOWN_VALUES` page `/^(clues|accuse)$/`, `PAGES` of two). Run the privacy property file three times.
    - Test: `npx vitest run src/ui`.
    - _Requirements: 7.1, 7.2, 7.4, 11.2, D13, D15_
  - [x] 9.3 Delete what the sheet replaced
    - Delete `notebook/MachinesPage.tsx`, `WitnessesPage.tsx`, their tests (`MachinesPage.test.tsx`, `MachinesPage.pbt.test.tsx`, `WitnessesPage.test.tsx`), `panels/WitnessPanel.tsx` and `panels/WitnessPanel.test.tsx`. Before each deletion, confirm with `Get-ChildItem src -Recurse -Include *.ts,*.tsx | Select-String -Pattern '<name>' -List` that nothing else imports it, and that its replacement tests exist and pass (tasks 3.3, 5.1 to 5.3).
    - Narrow `NotebookPage` to `'clues' | 'accuse'`; remove `notebook.underTheHood`, `notebook.revealSeq`, the `underTheHoodToggled` action, the `onAsk`/`onAskMachine` props, `UnderTheHood`'s `pins` and default `onToggle`, `Notebook`'s `onAskMachine` prop, `useRoomAsk` use in `Notebook`, and the `TAB_NAMES` entries and `arbitraries.ts` steps that named them (`underTheHood` step becomes `witnessHood`). Remove the `copy` keys whose last reader is gone: `copy.notebook.machines`, `witnessesTab`, `pageHeadings.machines`, `pageHeadings.witnesses`, `copy.machines.ask`.
    - Test: `npx vitest run src/ui`, then `npm run typecheck` (the compiler finds any leftover reader).
    - _Requirements: 7.4, D2_
  - [x] 9.4 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario` all pass

- [x] 10. Guide and hints
  - [x] 10.1 Rewrite the seven steps
    - `onboarding/guide.ts`: step table in the design's order. Move the baseline logic from step 4 to step 3 (`beginStep`, the `loadSucceeded` branch of `advanceGuide`, `foremanNoteFor`, `stepCompleted`). `stepCompleted`: 1 acknowledged; 2 paused → playing; 3 a Manual_Cursor_Action below `baselineT` or any change when `baselineT` is null; 4 a reply added or a `reuse-exchange` shown again; 5 a new pin; 6 `!prev.notebook.open && next.notebook.open`; 7 a new `current.seq`. `highlightTargets(guide, { notebookOpen, sheetOpen })` as the design's table, including the redirects. `GuideTarget` loses `witnesses-tab`.
    - `copy.ts`: the seven titles, texts and `tags` of the design's Copy plan; `step4NoAlarm` becomes `step3NoAlarm`. Each sentence at most 20 words, no evidence ID, no time, no hypothesis label, no removed control name.
    - `room/witness/WitnessSheet.tsx` marks its first `.gs-pin` with `data-guide-active` while `first-pin` is a target and reports `onFirstPinMissing` as the Notebook did; `Notebook.tsx` loses that code. `RoomScreen.tsx` passes the new arguments.
    - Update `onboarding/guide.test.tsx`, `onboarding/guide.pbt.test.ts` (P7: each of the seven steps and closing notes has no future leak; P8: step changes only on the predicate; the step-3 vacuity guards for "alarm visible" and "none"), the `guide` describe in `state/reducer.test.ts`, `room/objective.test.ts` (titles in the new order) and `onboarding/ForemanNote` tests. Run the guide property file three times.
    - Test: `npx vitest run src/ui/onboarding src/ui/state src/ui/room/objective.test.ts src/ui/copy-length.test.ts`.
    - _Requirements: 8.1, 8.2, 8.3, 8.5_
  - [x] 10.2 Hint wording for the new controls
    - `copy.hints.tiers`: tier 2 of `find-change`, `find-strain` and `ready` as in the design's Copy plan; reword `find-normal` only if it names a removed control. `chooseHint` and `hint-table.ts` logic do not change.
    - Update `onboarding/hints.test.ts`, `hints.pbt.test.ts`, `HintPopover.test.tsx` and `HintPopover.pbt.test.tsx` where they match text. Run both property files three times.
    - Test: `npx vitest run src/ui/onboarding src/ui/copy-length.test.ts`.
    - _Requirements: 8.4_
  - [x] 10.3 Rewrite the two scenario tests
    - `case-1.solve.scenario.test.tsx`: the keyboard-only solve of requirement 13.3, with `openWitness` for the pins and the question. `case-1.guide.scenario.test.tsx`: all seven steps and the closing note by keyboard, from the cold open, with the Backdrop, offline, ending SUPPORTED. In order: acknowledge step 1; click the left end of the track by keyboard (Home), set 16x with the Speed_Button and Play (step 2); pause; move the Cursor before the first alarm (step 3); open a witness from a Hotspot and read the reply (step 4); pin from the sheet (step 5); open the Notebook (step 6); gather the three pins and accuse "Conveyor jammed" (step 7). Both use a `fetch` that fails if called.
    - Test: `npx vitest run src/ui/case-1.solve.scenario.test.tsx src/ui/case-1.guide.scenario.test.tsx` and `npm run test:scenario`.
    - _Requirements: 13.3_
  - [x] 10.4 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario` all pass

- [ ] 11. Visual pass
  - [ ] 11.1 One type scale
    - `theme/app.css`: define the six `--gs-fs-*` properties in a `:root` block. Replace every `font-size` value with the nearest token (body 1rem; `h1` and `.gs-bigclock` `xl`; sheet and page titles `lg`; tags, muted labels, hotspot tags and the deck window `xs`). The cold open title uses `display`.
    - New Node test `src/ui/theme/type-scale.test.ts`: reads `app.css`, finds every `font-size:` declaration, and fails on any that is not `var(--gs-fs-xs|sm|md|lg|xl|display)` outside the `:root` definitions; a self-check on an in-memory sample proves it can fail.
    - Test: `npx vitest run src/ui/theme src/ui/room/RoomScreen.test.tsx`.
    - _Requirements: 9.1, D17_
  - [ ] 11.2 One primary action per surface
    - Add `.gs-primary` (background `var(--gs-text)`, text `var(--gs-bg)`, no border, bold) in `app.css`, and the class on: the Play/Pause button, the Ask button in `AskBox`, the Accuse button in `panels/AccusationPanel.tsx`, and the "Got it" or "Close guide" button in `ForemanNote.tsx` (not "Skip guide"). Add the `bg` on `text` pair to `CONTRAST_PAIRS` in `theme/tokens.ts` at 4.5 and let `theme/tokens.test.ts` check it.
    - New `src/ui/room/primary-action.test.tsx`: for the deck, a sheet, the Accuse page and the Foreman_Note (step 1 and closing), `container.querySelectorAll('.gs-primary')` has length 1 (0 for a Surface with none visible); no Surface has two.
    - Test: `npx vitest run src/ui/room/primary-action.test.tsx src/ui/theme`.
    - _Requirements: 9.3, 9.4, D19_
  - [ ] 11.3 Fewer borders
    - Reduce the border lines of `app.css` to at most `floor(BORDER_BASELINE * 2 / 3)` (the number recorded in task 1.1): panel edges become a background step, list items separated by spacing, sheet sections without a box, the card box gone. Keep printout paper edges, the dashed guide frame and the dashed foreman note, and replace the pressed-state double 4 px border by a bottom bar plus bold text.
    - New Node test `src/ui/theme/borders.test.ts`: counts lines with the pattern of task 1.1 and fails above the limit (write the limit as a named constant with a comment giving the baseline and the date). Self-check on a sample.
    - Check by hand that selected tabs, pressed buttons and pinned state still differ by more than colour (the existing tests for `aria-pressed` styling in `RoomScreen.should.test.tsx` and `Notebook.test.tsx` pass).
    - Test: `npx vitest run src/ui/theme src/ui/room src/ui/notebook`.
    - _Requirements: 9.2, 9.5, 9.6, D18_
  - [ ] 11.4 Words that must not come back
    - New `src/ui/removed-copy.test.ts` (Node): fails if `copy` has any of the removed keys of the design's Copy plan; fails if any text in `copy.foreman`, `copy.hints` or `copy.glossary` contains a removed control name (`Start`, `Machines`, `Witnesses`, `1 s`, `Hint button`, `Rewind`).
    - Test: `npx vitest run src/ui/removed-copy.test.ts src/ui/copy-length.test.ts src/ui/copy-rules.test.ts`.
    - _Requirements: 8.5_
  - [ ] 11.5 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test` all pass

- [ ] 12. Budgets, gate and browser check
  - [ ] 12.1 Simplicity budget tests
    - New `src/ui/room/simplicity.test.tsx`: with `openRoom()` (guide skipped, Backdrop, Cursor 660), press Tab from the top of the page and count distinct stops until focus wraps: at most 7, and the list is exactly Notebook_Button, Menu, Room_Witness_Control, Play, Speed_Button, Track, alarm toolbar. The banner has exactly two buttons, Notebook then Menu. The deck has the four interactive items. The Notebook has two tabs. Each failing assertion prints the stops it found.
    - Test: `npx vitest run src/ui/room/simplicity.test.tsx`.
    - _Requirements: 11.7, 5.1, 7.1, 1.1_
  - [ ] 12.2 Full gate
    - Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario` and `npm run build` (this runs `check-bundle`); delete `dist/` after. Run every `*.pbt.test.ts(x)` file this spec added or changed once more, one at a time.
    - Write the file and test counts next to the baseline of task 1.1, and the property file count (it must not be lower than the baseline).
    - _Requirements: 12.5, 13.1, 13.2_
  - [ ] 12.3 Browser verification (left unchecked if the run cannot drive Chrome)
    - Build and serve: `npm run build`, then `npx vite preview` in the background. Drive headless Chrome through DevTools (as in the `investigation-room` 14.2 check) with throwaway scripts in the OS temp directory, not in the repo.
    - For each of 1280×720 and 1024×768, and each state of requirement 10.1 (nothing open; sheet open on a sensor, on The Logbook and on The Day Shift; Notebook open on Clues and on Accuse; Foreman_Note showing; Menu open; Hint open; Glossary open) evaluate the snippet of the design's Verification plan. Record `doc`, `room`, `top` and `deck`. Pass when `doc` and `room` are true, `top` is at most 48 and `deck` at most 120.
    - Press Tab from the top of the page and count the stops until focus wraps, with the scene and with `--disable-3d-apis` (Backdrop). Pass at seven or fewer.
    - For each of the seven witnesses, activate it by pointer and by keyboard: the region named "Witness: <name>" appears, focus stays on the control, and by eye in a screenshot the label chip covers no witness part. Press Escape: the sheet closes and focus is back on the control. Check that, with nothing focused, the `.gs-scene-witnesses` buttons have no box over 1 px.
    - Play at 1x, 4x and 16x with a sheet open: the clock advances by about 5, 20 and 80 seconds in 5 s of real time. Press each Deck_Shortcut of requirement 6.2 with focus on Play and check the Cursor, the pause and the "Stops at alarms" text.
    - Write the results, the Chrome version and everything not checked into `docs/kiro-log.md`. Do not write a number that was not measured. If the deck is over 120 px, reopen task 11.1 (design Risks, item 2).
    - _Requirements: 10.1, 10.2, 11.7, 14.1, 14.2_
