# Requirements Document: gameplay-clarity

## Introduction

`room-simplification` made the room small. A first-time player can now see everything, but still has to guess three things: which machines they have already questioned, what a good case file looks like, and what to do next. The screen also still carries meta clutter that the game does not need: a "Simulated incident" badge and a "Séance live" status word sit in the Top_Bar on every view, and the guide is a seven-step script that waits for one action at a time.

This spec fixes that in four moves and one tone rule.

- **Erase the meta clutter.** The "Simulated incident" label and the Narrator_Status text leave every view. The Séance switch stays in the Menu. A static hook line joins the cold open.
- **Show which witnesses are done.** Seven diegetic Witness_Markers sit over the seven machines, in the 3D scene and on the 2D backdrop: an empty diamond until the player has questioned that witness at the cursor, a check mark after. The Replay_Deck gets back Rewind and −1 s / +1 s as small secondary buttons.
- **Make the case file a detective board.** The Clues and Accuse pages show a Two-Act board: Act 1 checks the night shift's story, Act 2 is a three-slot Proof_Chain (normal before, first change, resulting strain) with a list of supporting notes and alarms.
- **Make the guide four live leads.** The seven steps become four non-linear Leads, each judged from what the player has actually done and each skipped when already done. The Witness_Sheet keeps three quick questions.
- **Tone: "Scare me, then make it easy."** The ColdOpen hook, the foreman's notes, the empty proof-slot prompts, the contradicted and insufficient feedback, and the panel-error and no-answer lines get a dry graveyard-shift voice. Every one of them also says what to tap next.

No capability of the game is removed. `src/sim/**`, `src/engine/**`, `src/data/**`, `api/**`, `server/**` and `scripts/**` stay 100% untouched. The checker still decides every verdict: the board and the leads only show and sort what the player pinned, and every Visible_Pin still goes to `check()` unchanged.

Every requirement is **Must**. Ground truth: `product.md`, `tech.md`, `structure.md`, `register-map.md`, `grounding.md`, `#case-1`, and the specs `investigation-ui`, `investigation-scene`, `investigation-room`, `room-simplification` and `scene-assets`.

### Decisions already made by the player (not reopened)

- **G1 · Top_Bar** holds the Objective_Tracker, the Notebook button and the Menu button, and nothing else. The "Simulated incident" badge and the Narrator_Status text are deleted. The Séance switch stays in Menu → Settings, and About stays in the Menu.
- **G2 · Product rule change.** The rule that every incident view shows a "Simulated incident" label is removed from `product.md`. "Never generate safety advice" stays, and the About dialog still says the game is simulated.
- **G3 · Seven Witness_Markers**, one per witness, in the 3D scene (projected over the part) and on the 2D backdrop (on each Hotspot). A marker is "checked" when the player has a reply from that witness at or before the cursor.
- **G4 · Replay_Deck** shows Rewind, −1 s, Play/Pause, +1 s, the Speed_Button, the Track and the clock. Play/Pause stays the only `.gs-primary` on the deck. The deck stays at most 120 px high.
- **G5 · Two-Act Detective Board.** Act 1 is the cover story: the night shift's claim, which the checker can disprove. Act 2 is the Proof_Chain: three Proof_Slots plus a supporting list. The board is hypothesis-neutral and cursor-safe, and it never replaces the checker.
- **G6 · Four Leads**, non-linear, each satisfied by live state, with satisfied leads skipped. `GUIDE_STEP_COUNT` is 4. A stored `step-5`, `step-6` or `step-7` reads as `step-4`.
- **G7 · Witness_Sheet** keeps three quick questions (timeline, peak, cause) and a one-row text field. Ask stays the only `.gs-primary` of the sheet.
- **G8 · Tone.** "Scare me, then make it easy." All new and changed copy obeys the `copy-length.test.ts` rules: every sentence at most 20 words, no `EV-` ID, no `HH:MM` time, no hypothesis label, no safety word.
- **G9 · Scope.** `src/ui/**`, `src/main.tsx` and `index.html` are owned. In `src/scene` only `WitnessList.tsx`, `projection.ts` (new), `scene.css`, `model.ts` and their tests (`WitnessList.test.ts`, `witness-row.test.ts`, `projection.test.ts`, `Scene.test.ts`) may change.
- **G10 · Prerequisite order.** `product.md` and `structure.md` are updated first, as task group 1.
- **G11 · Gate.** The spec ends with `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, `npm run build` (with `check-bundle`) and `npm run eval:grounding -- --provider=fake` all passing.

### Interpretations (decided by the spec writer; open to change before tasks start)

- **I1 · The Case_Briefing is the cold open.** Its title, stop line and new hook line are the briefing. The old step 1 ("What happened") and its "Got it" button go, because the briefing is read before the room opens and the first Lead is shown at once.
- **I2 · Each Lead has a state predicate** (design § The four Leads). Leads are latched in a `leadsDone` list, so a Lead that was true stays done, in any order.
- **I3 · The Objective_Tracker shows the first open Lead** whether or not the guide is skipped, and drops the "Clues" and "Reports filed" counters.
- **I4 · "Night shift's claim" on the motor-heat cause is Static_Text.** It restates the case premise that opens the file, not a ledger fact. "Disproved" comes from the checker's result at the cursor.
- **I5 · `Disproved` follows the latest verdict only.** The state keeps one current result, so after a later accusation of another cause the tag goes back to "Night shift's claim". Fixing this needs history in state and is out of scope.
- **I6 · Tab_Stops go from seven to ten**, because three small deck buttons return. Every one of them has a plain name and a keyboard route that already existed.

### Relation to earlier specs

Every requirement of the earlier specs stays in force unless the table below replaces it.

| Earlier criterion | What happens to it here |
|---|---|
| `investigation-ui` 1.2 and `room-simplification` 1.3 (the "Simulated incident" text on every view) | Removed (Requirement 1.2, G2) |
| `room-simplification` 1.1, 1.2 (Top_Bar contents, Narrator_Status text) | Replaced by Requirement 1.1 |
| `investigation-room` 14.2 to 14.4 (Objective_Tracker text) | Replaced by Requirement 8.6 |
| `room-simplification` 4.1 to 4.3 (Witness_List takes no room and covers no part; collapsed buttons; one label chip at the bottom-left) | Replaced by Requirements 3 and 4: the buttons are small badges over their parts, and the chip becomes a label that opens beside the badge |
| `room-simplification` 4.4 (Backdrop tags only on focus, hover or selection) | Extended: each Hotspot also shows its badge at rest (Requirement 3.6) |
| `room-simplification` 5.1, 5.5 (deck holds only Play, Speed_Button, Track and ticks) | Replaced by Requirement 5.1 |
| `room-simplification` 6.2 (Deck_Shortcuts) | Hold unchanged. The three new buttons run the same actions as Home, ← and → (Requirement 5.3) |
| `room-simplification` 3.6 (Ask_Box shows all quick intents) | Replaced by Requirement 9.1 |
| `room-simplification` 7.2, 7.3 (Clues page content, Accuse page content) | Replaced by Requirement 7 |
| `room-simplification` 8 (the seven-step guide) and its tag texts | Replaced by Requirement 8 |
| `room-simplification` 9.3 (Primary_Action per Surface, "Got it" on the Foreman_Note) | The Foreman_Note primary is now only "Close guide" on the closing note (Requirement 10.3) |
| `room-simplification` 11.7 (at most seven Tab_Stops) | Replaced by Requirement 11.5 (at most ten) |
| `investigation-room` 15 and 16 (guide steps and highlights) | Replaced by Requirement 8 |
| All checker, narrator, no-future, privacy, offline and keyboard rules | Hold (Requirement 11) |

## Assumptions

1. **A1 · Reference laptop, browsers and room sizes** are those of `room-simplification` A1 and A2: 1280×720 and 1024×768, Top_Bar 48 px, deck at most 120 px, Room_View sizes 1280×552, 1024×600, 640×552 and 640×480.
2. **A2 · English only**, system fonts only, no new runtime or dev dependency.
3. **A3 · No safety content** in any new or changed string.
4. **A4 · Not yet measured.** The deck height with five buttons, the Tab_Stop count, the border count, the distance between projected markers, and which existing tests name the removed strings. Tasks 1.1, 6.3 and 3.2 measure them; none is assumed here.
5. **A5 · The camera path is a pure pose.** The scene sets position, target and field of view from `CAMERA_PRESETS.investigation` and lets react-three-fiber set the aspect from the canvas size. Task 3.2 confirms this in `applyFrame` before the projection is written.

## Glossary

Terms of the earlier specs keep their meaning: Ledger, Cursor, Known_End, Visible_Pins, Pin_Control, Effective_Verdict, Objective_Tracker, Top_Bar, Guide, Foreman_Note, Guide_Highlight, Room_Witness_Control, Witness_List, Hotspot, Backdrop, Witness_Sheet, Conversation_Log, Ask_Box, Notebook, Clues page, Accuse page, Incident_Report, Menu, Replay_Deck, Track, Deck_Shortcut, Live_Region, Tab_Stop, Surface, Primary_Action, Type_Scale, Static_Text.

- **Case_Briefing**: The cold open: title, stop line and hook. It is Static_Text.
- **Witness_Marker**: The 24×24 px badge over a witness's part (3D) or Hotspot (2D). It is the one control the Witness_List button or Hotspot button is drawn as.
- **Checked_Witness**: A witness with at least one exchange in `state.testimony` whose `cursor` is at or before the Cursor.
- **Marker_Label**: The pill with the witness name that opens beside a marker on hover, focus or selection.
- **Proof_Board**: The Act 2 area: three Proof_Slots and the Supporting_List.
- **Proof_Slot**: One of three places for a pinned entry: **Normal before**, **First change**, **Resulting strain**.
- **Supporting_List**: The pinned entries that fill no Proof_Slot.
- **Strain_Tip**: The line shown when an alarm is pinned and the third slot is empty.
- **Cover_Story_Tag**: The tag on the motor-heat cause: "Night shift's claim", or "✕ Disproved" once the checker has contradicted it at the Cursor.
- **Next_Line**: The one line the Verdict panel shows after a contradicted or insufficient verdict, saying what to do before filing again.
- **Lead**: One of four live goals, numbered 1 to 4: Check the cover story, Rewind before the warning, Fill the three proof slots, File the report.
- **Lead_Predicate**: The pure test that says whether a Lead is satisfied by the state and the ledger index at the Cursor.
- **Leads_Done**: The sorted list of Leads that have been satisfied, kept in state.
- **Open_Lead**: The lowest-numbered Lead not in Leads_Done.
- **Deck_Step_Button**: One of Rewind, −1 s and +1 s.

## Requirements

### Requirement 1: No badge, no narrator text, one case hook

**User Story:** As a player, I want a top bar that holds my goal and two buttons and nothing else, so that I read the room and not the meta.

#### Acceptance Criteria

1. THE Top_Bar SHALL contain exactly these items, in this order: the Objective_Tracker, the Notebook button and the Menu button. The banner SHALL hold exactly two buttons, Notebook then Menu, and no badge, status text or other control.
2. NO view SHALL show the text "Simulated incident": not the Top_Bar, the ColdOpen, the LoadingScreen, the Accuse page (verdict and coroner panels) or any other Surface. THE file `src/ui/components/SimulatedLabel.tsx` and the class `.gs-simulated` SHALL not exist. `copy.simulated` and `copy.room.narrator` SHALL not exist, and `simulated` and `room.narrator` SHALL be listed in `REMOVED_KEYS` of `src/ui/removed-copy.test.ts`.
3. NO Narrator_Status text ("Séance live", "Séance offline", "Séance unreachable: offline testimony") SHALL show in the Top_Bar. THE Séance offline switch and its endpoint line SHALL stay in Menu → Settings with their rules unchanged (`investigation-ui` 12.5).
4. THE Menu SHALL keep About. THE About text (`copy.aboutText`) SHALL keep saying that every value is simulated and that the game is not industrial control, safety or diagnostic software.
5. THE ColdOpen SHALL show, in this order: the alarm cue, the stop line, the title, the hook `copy.coldOpen.hook` and the open button. THE hook SHALL be Static_Text: the ColdOpen reads nothing from the Ledger (`investigation-ui` 3.6).
6. NO string SHALL give safety advice, and no string SHALL claim to be industrial control or a diagnostic product (`product.md`).
7. Examples: the hook is "Night shift says the motor cooked itself. The machines stayed up all night and saw everything. One of them is lying." The banner in the investigation phase has the buttons "Notebook" and "Menu" and no element whose text contains "Simulated".

### Requirement 2: Tone, "Scare me, then make it easy"

**User Story:** As a judge or a first-time player, I want the game to have a dry graveyard-shift voice, and I want every line to tell me what to tap next, so that the mood never costs me a step.

#### Acceptance Criteria

1. THE following strings SHALL be written in a dry graveyard-shift voice with a little mischief: the ColdOpen hook, the Lead notes and closing notes, the three empty Proof_Slot prompts, the Strain_Tip, the contradicted and insufficient plain sentences and Next_Lines (7.9, 7.10), `copy.panelError` and `copy.noAnswer`. Their texts are in the design's Copy plan.
2. EACH of those strings SHALL leave the next tap unmistakable: the empty slot prompts name what to pin, the Next_Lines name what to do before filing again, `copy.panelError` says the other panels still work and to carry on, and `copy.noAnswer` says to try a different question.
3. EVERY new or changed sentence SHALL obey the rules of `copy-length.test.ts`: at most 20 words, no evidence ID (`EV-`), no wall-clock time (`HH:MM`), no hypothesis label (the three of `copy.hyp`) and no safety word (`safe`, `danger`, `hazard`, `lockout`, `caution`). THE ColdOpen stop line "Line 3 stopped 02:00:05" is the one existing Static_Text with a time and is not changed.
4. THE test SHALL list the new strings so that a rule break fails it (Requirement 13.2).
5. THE voice SHALL never hide information, slow the investigation or name a cause. No string SHALL say which hypothesis is right or wrong.

### Requirement 3: Seven Witness_Markers

**User Story:** As a player, I want a small mark on each machine that shows whether I have questioned it, so that I can see my progress in the room itself.

#### Acceptance Criteria

1. THE Scene's Witness_List SHALL stay one toolbar with one Tab_Stop and Arrow, Home and End keys, Enter and Space activating, one button per witness in the order of `investigation-scene` 7.1 and `aria-pressed` true only for the selected witness. EACH button SHALL keep the accessible name "<witness name>, <part>".
2. EACH button SHALL be drawn as a 24×24 px Witness_Marker placed over its part (Requirement 4). A marker SHALL show an unchecked diamond `◇` while its witness is not a Checked_Witness, and a check mark `✓` with `data-checked="true"` once it is. The shape SHALL differ, so the state is never conveyed by colour alone.
3. ON hover of the part or the marker, on keyboard focus, and while the witness is selected, THE marker SHALL show its Marker_Label (the witness name) beside it, inside the Room_View, covering no other marker.
4. THE checked state SHALL be available to assistive technology as a description of the button ("Asked" or "Not asked yet"), not as part of its name, so existing name-based queries still work.
5. A Checked_Witness SHALL be computed only from `state.testimony` records whose `cursor` is at or before the Cursor. THE value SHALL be carried to the scene as `SceneViewModel.witnesses[].checked`, built by `deriveSceneViewModel` from an optional `SceneFlags.checkedWitnesses`. WHILE the Cursor is before every reply of a witness, that witness SHALL show unchecked (no-future property, Requirement 13.3).
6. THE 2D Backdrop SHALL show the same marker, with the same shapes, states, description and Marker_Label rules, on each of its seven Hotspots. THE Hotspots SHALL keep their one Tab_Stop, their keys, their names and their outline at rest.
7. THE marker SHALL be a button of its own size: it SHALL not cover another marker at any Room_View size of A1 (Requirement 4.5) and SHALL be at least 24×24 CSS px.
8. FOR the seven witnesses, in the scene and in the Backdrop, WHEN a marker is focused and Enter or Space is pressed, or when it is clicked, THE UI SHALL do what `room-simplification` 3.1 requires (open the Witness_Sheet and ask or reuse the `observe` question). Focus SHALL stay on the marker.
9. WHEN the Scene reports it is unavailable while focus is in its Witness_List, focus SHALL land on the Hotspot of the selected witness (`investigation-room` 4.8), unchanged.

### Requirement 4: Projecting the markers

**User Story:** As a player on any window size, I want each marker on its own machine, so that the room reads the same wide or narrow.

#### Acceptance Criteria

1. THE module `src/scene/projection.ts` SHALL export pure functions that project `WITNESS_PARTS[w].markerAt` through `CAMERA_PRESETS.investigation` (position, target, field of view) and a given aspect ratio, and return a point in percent of the Room_View (origin top-left). It SHALL import no React and no `three` at run time.
2. FOR every aspect ratio from 0.5 to 3.0 in steps of 0.05 and for the seven witnesses, THE projected NDC point SHALL equal, within 1e-9, the point that `three`'s `PerspectiveCamera` with the same position, target, field of view and aspect gives through `Vector3.project` (verified in `projection.test.ts`).
3. THE Witness_List SHALL read the aspect ratio of the Room_View from its own box (a ResizeObserver, falling back to 16:9 where none exists), place each marker at its projected percent, and clamp the position to 2% to 98% so that a marker never leaves the view.
4. WHEN the Room_View resizes, THE markers SHALL move to the new projection at once, with no transition.
5. AT the Room_View sizes of A1, THE projected centres of any two markers SHALL be at least 24 px apart. THE test SHALL assert it. IF a size fails, the task SHALL stop and report; it SHALL not move `markerAt`, which this spec does not own.
6. THE markers SHALL not change the camera, the picking or the hit boxes. `src/scene/Scene.tsx`, `CanvasContent.tsx`, `look.ts` and `witness-parts.ts` SHALL not change.

### Requirement 5: Replay_Deck controls

**User Story:** As a player, I want rewind and one-second steps on the deck, so that I can walk the cursor back without learning keys.

#### Acceptance Criteria

1. THE Replay_Deck SHALL offer exactly these interactive items, in this order: Rewind, −1 s, Play/Pause, +1 s, the Speed_Button, the Track and its alarm ticks. It SHALL show the Big_Clock and the window "01:50:00–02:05:00".
2. Rewind, −1 s and +1 s SHALL be compact secondary buttons: no `.gs-primary`, each at least 24×24 CSS px, with the visible texts "⏮", "−1 s" and "+1 s" and the accessible names "Rewind to the start of the tape", "Back one second" and "Forward one second". Play/Pause SHALL stay the only `.gs-primary` on the deck.
3. Rewind SHALL do what Home does (`cursorSet` to 0). −1 s and +1 s SHALL do what ← and → do (`cursorStepped` −1 and +1). They SHALL use the same action values as `deckKeyAction`, so a pause on a Manual_Cursor_Action, the stop at 0 and 900 and every cursor rule are unchanged.
4. THE Rewind and −1 s buttons SHALL be disabled at Cursor 0, and +1 s at Cursor 900, with a text that says so in the accessible name ("… , at the start" or "… , at the end").
5. THE Replay_Deck SHALL be at most 120 px high at 1280×720 and 1024×768, in one row of controls over the Track, with no inner scroll.
6. THE Playback rules (`room-simplification` 5.7), the Track and alarm ticks, the Deck_Shortcuts and `use-playback.ts` SHALL not change.
7. THE keys `deck.rewind`, `deck.rewindName`, `deck.back`, `deck.backName`, `deck.forward` and `deck.forwardName` SHALL return to `copy.deck` and SHALL leave `REMOVED_KEYS`. The removed-control-name list SHALL drop "Rewind" and "1 s".

### Requirement 6: The Proof_Board classifier

**User Story:** As a player, I want my pins sorted into "normal before, first change, resulting strain", so that I can see whether my case reads as a story.

#### Acceptance Criteria

1. THE module `src/ui/notebook/proof-slots.ts` SHALL export a pure `buildProofBoard(visiblePinIds, index)` returning the three slots (each an evidence ID or `null`), the Supporting_List (IDs), `needsStrainSignalTip` and `complete`. It SHALL import no React, no checker code and no hypothesis label, and it SHALL not take the Cursor: it classifies only the pins it is given.
2. A pinned entry SHALL be a "sample" when its kind is `sample` and its code is `CUR`, `TMP`, `SPD` or `VIB`, and it SHALL be "in band" when its raw value is within `CASE_1_BANDS[code]` and "out of band" otherwise. Status-word samples, trend entries, alarms and notes SHALL fill no slot.
3. **First change** (slot 2) SHALL be the earliest out-of-band sample, ordered by `t` and then by ID.
4. **Normal before** (slot 1) SHALL be the latest in-band sample, ordered by `t`. WHEN slot 2 is filled, only in-band samples with `t` at or before slot 2's `t` SHALL count, and a tie on `t` SHALL prefer the sample of the same code as slot 2, then the lower ID.
5. **Resulting strain** (slot 3) SHALL be the earliest, by `t` and then ID, of: an out-of-band sample of another code than slot 2 with `t` at or after slot 2's `t` (only while slot 2 is filled), or a status-change entry with `value` 1.
6. EVERY visible pin that fills no slot SHALL go to the Supporting_List, ordered by `t` and then ID. Every input ID SHALL appear exactly once across the slots and the list.
7. `needsStrainSignalTip` SHALL be true exactly when slot 3 is empty and at least one pinned entry is an alarm. `complete` SHALL be true exactly when all three slots are filled.
8. THE result SHALL not depend on the order of the input IDs, and SHALL not depend on any hypothesis. THE board SHALL not decide anything: a full board is not a verdict.
9. Example (default seed): the pins `EV-SPD-015610`, `EV-SPD-015611` and `EV-STS-015620-B1` give slot 1 `EV-SPD-015610`, slot 2 `EV-SPD-015611`, slot 3 `EV-STS-015620-B1`, an empty Supporting_List and `complete` true. The pins `EV-ALM-1` and `EV-SPD-015611` give slot 2 `EV-SPD-015611`, slot 3 empty, `EV-ALM-1` in the Supporting_List and `needsStrainSignalTip` true.

### Requirement 7: The Two-Act Detective Board

**User Story:** As a player, I want the notebook to show my proof as three slots and tell me when a slot is empty, so that I know what is still missing without being told the answer.

#### Acceptance Criteria

1. THE Clues page SHALL show the Proof_Board in place of the flat pinned list: the three Proof_Slots, each with its label, then the Supporting_List, then the hidden-pin notice, Clear all pins, the alarm log and the shift notes as before. A filled slot SHALL show the witness name, the time, the summary, the evidence link and an Unpin button (with the Delete key as before). An empty slot SHALL show its prompt (Requirement 7.5).
2. THE Accuse page SHALL show two labelled acts. **Act 1** is the cause list ("What stopped Line 3?") with each cause's expectation line, as today. **Act 2** is the Proof_Board (read-only, with no Unpin), followed by the Hint_Record line and the Accuse button.
3. THE motor-heat cause SHALL carry the Cover_Story_Tag. It SHALL read "Night shift's claim" until the Effective_Verdict is that cause's contradicted verdict at or before the Cursor, and "✕ Disproved" while it is. THE tag SHALL be part of the option's description and SHALL not change the radio's accessible name, so `accuse(user, label)` still finds it by its label.
4. THE Accuse button, the verdict, the Reveal rule and the coroner's report SHALL be unchanged. EVERY Visible_Pin SHALL still go to `check()` as before: the Proof_Board changes what is shown, never what is sent. A pin in the Supporting_List SHALL count exactly as a pin in a slot.
5. THE empty-slot prompts SHALL be: slot 1 "Empty. Nobody has seen the line healthy yet. Pin a normal reading.", slot 2 "Empty. Something moved first. Pin the earliest reading outside normal.", slot 3 "Empty. Something groaned after. Pin the reading or status change that followed." THE Strain_Tip SHALL read "That alarm only shouts. Pin the reading or status change behind it to fill slot 3."
6. THE Supporting_List SHALL have the heading "Supporting notes and alarms". WHILE it is empty it SHALL show "Nothing extra pinned."
7. THE Proof_Board SHALL be built only from Visible_Pins, so a pin later than the Cursor SHALL appear nowhere in it (the hidden-pin notice keeps its rule).
8. THE Proof_Board SHALL not name a cause, a hypothesis or a verdict, and SHALL not say that a full board is enough.
9. THE Verdict panel SHALL show one Next_Line directly after the paragraph that holds the verdict word and its plain sentence. For a contradicted verdict it SHALL read "Read what contradicts you. Pin it, then file again or pick another cause." For an insufficient verdict it SHALL read "Add the clue the verdict asks for, then file again." A supported verdict SHALL show none, and so SHALL a verdict hidden by the Cursor (only its existing hidden message shows).
10. THE Next_Line SHALL be static text chosen by the verdict word alone. It SHALL hold no evidence ID, time or hypothesis label, SHALL not say which cause is right, SHALL not be announced, and SHALL not change the verdict announcement or the focus move to the Verdict heading (`investigation-room` 13.4). THE plain sentences SHALL read "The evidence is not buying that story." (contradicted) and "Your file is too thin to rule on." (insufficient). The fixed checker lines of `verdict-copy.ts` SHALL not change.

### Requirement 8: Four live Leads

**User Story:** As a player, I want a guide that follows what I actually do, in any order, so that it never asks me for something I already did.

#### Acceptance Criteria

1. THE Guide SHALL have four Leads: **1 Check the cover story**, **2 Rewind before the warning**, **3 Fill the three proof slots**, **4 File the report**. `GUIDE_STEP_COUNT` SHALL be 4.
2. EACH Lead SHALL be judged by its Lead_Predicate, a pure function of the state and the ledger index (design § The four Leads):
   1. Lead 1 is satisfied when the Effective_Verdict is a result for the motor-heat cause.
   2. Lead 2 is satisfied when the first alarm the player has seen (the earliest alarm at or before Known_End) exists and the Cursor is earlier than it.
   3. Lead 3 is satisfied when `buildProofBoard(Visible_Pins)` is `complete`.
   4. Lead 4 is satisfied when the Effective_Verdict is a result for any other cause.
3. A satisfied Lead SHALL be latched in Leads_Done and stay done in any order, whether or not the Foreman_Note is showing. THE Open_Lead SHALL be the lowest Lead not in Leads_Done. THE Foreman_Note SHALL show the Open_Lead's note. A Lead already satisfied when the Guide starts, resumes or replays SHALL be skipped.
4. NO Lead SHALL be satisfied by Playback or by any timer. A Lead_Predicate SHALL read only Visible_Pins, the Cursor, Known_End, the alarms at or before Known_End and the Effective_Verdict, so it can show nothing later than the Cursor beyond what the player has already reached.
5. WHEN Lead 4 is satisfied, THE Foreman_Note SHALL show the closing note chosen by the verdict word (supported, contradicted, insufficient), with a "Close guide" button, as today. WHEN it is closed, THE guide SHALL be off.
6. THE Objective_Tracker SHALL show, whether or not the Guide is skipped: "Case solved · Hints used: <tiers>" while the Effective_Verdict is supported; otherwise "Lead <n>/4: <title>" for the Open_Lead; otherwise (all four satisfied, not solved) "Report filed. Read the verdict, then try again." It SHALL hold no ID, time or value, SHALL be one line shortened with an ellipsis with the full text as its accessible name, and SHALL not be a Live_Region.
7. THE Foreman_Note SHALL show the counter "Lead <n> of 4", the label, the title and the text, a "Skip guide" button, and (on the closing note) "Close guide". It SHALL have no "Got it" button, is not evidence, and shows no Pin_Control.
8. THE Guide_Highlight SHALL mark: Lead 1, the Accuse tab (the Notebook button while the Notebook is closed); Lead 2, the Track and Rewind; Lead 3, the first Pin_Control of the open Witness_Sheet (the Room_Witness_Control while no sheet shows one); Lead 4, the Accuse tab (the Notebook button while the Notebook is closed). Each mark SHALL follow the existing rule: a dashed frame and a text tag, never colour alone.
9. THE Guide SHALL announce each change of Open_Lead once in the polite Live_Region. It SHALL be skippable and replayable. "Replay the guide" SHALL clear Leads_Done, keep the case state and then skip the Leads that are already satisfied.
10. THE stored progress `ghost-shift.onboarding` SHALL hold `step-1` to `step-4`, `done` or `skipped`. A stored `step-5`, `step-6` or `step-7` SHALL read as `step-4`. A stored `step-n` SHALL resume with Leads 1 to n−1 treated as done.
11. THE texts SHALL name no control that is not on screen. Lead 2's text SHALL have two variants: with an alarm visible at the Cursor ("first alarm") and without ("before any alarm"), so it names no alarm that is later than the Cursor.
12. Hint tier texts that name where to look SHALL still name controls that exist. `chooseHint` and its rules SHALL not change.

### Requirement 9: Three quick questions

**User Story:** As a player, I want three useful questions on each machine, so that I am not choosing among six near-identical buttons.

#### Acceptance Criteria

1. THE Ask_Box SHALL show exactly three quick-question buttons, in this order: the timeline question, the peak question and the cause question (`copy.intent.timeline`, `peak`, `cause`). The `baseline` and `accuse` buttons SHALL go. The `observe` question stays reachable only through the room ask.
2. THE free-text field SHALL show one row (`rows={1}`) with its 200-character limit and count. THE Ask button SHALL stay the only `.gs-primary` of the Witness_Sheet.
3. THE grounding rules SHALL not change: free text is still classified by the engine and still goes through the same route, and a baited question still gets a cited answer or `unsupported`.

### Requirement 10: Visual and fit budget

**User Story:** As a player on a laptop, I want the new marks and the board to fit without crowding, so that nothing scrolls and nothing hides.

#### Acceptance Criteria

1. AT 1280×720 and 1024×768, WITH EACH state of `room-simplification` 10.1 and with the Proof_Board filled and empty, THE Room_Screen SHALL not scroll (`document.scrollingElement.scrollHeight ≤ innerHeight`, `.gs-room` no larger than its box, no horizontal scroll).
2. THE Top_Bar SHALL be at most 48 px high and the Replay_Deck at most 120 px high at both sizes.
3. EACH Surface SHALL show at most one `.gs-primary`: Play/Pause on the deck, Ask on the sheet, Accuse on the Accuse page, and "Close guide" on a closing Foreman_Note. THE Foreman_Note SHALL show none while a Lead runs.
4. EVERY `font-size` declaration in `src/ui/theme/app.css` outside the definitions SHALL use a Type_Scale token. THE number of border-setting lines in `app.css` SHALL be at most 30 (`room-simplification` 9.2). New elements SHALL use outline, background and spacing before borders.
5. No new colour token SHALL be added. EVERY new colour pair SHALL be added to `CONTRAST_PAIRS` at 4.5:1 (text) or 3:1 (marker shapes and outlines).
6. ALARM, band, pin, selected, checked and Guide_Highlight states SHALL stay conveyed by more than colour. `prefers-reduced-motion` SHALL be respected: the markers have no animation, flicker or transition.

### Requirement 11: Rules that must keep holding

**User Story:** As the team, I want a clearer room to break none of the product rules, so that a clearer room is still a fair one.

#### Acceptance Criteria

1. NO FUTURE. Nothing the room shows SHALL derive from an entry with t > Cursor: not the markers, the Proof_Board, the Cover_Story_Tag, the Leads or the Objective_Tracker beyond Requirement 8.4. The room truncation-equivalence and no-future properties (P11, P12) SHALL keep passing with the DOM they now render.
2. THE CHECKER DECIDES. The Proof_Board, the Leads, the tags and every new text SHALL state or imply no verdict. Every Visible_Pin SHALL go to `check()` unchanged.
3. PRIVACY. Free-text questions SHALL stay in memory. The store property (P14) SHALL pass: the guide key SHALL hold only `step-1` to `step-4`, `done` or `skipped`. No new storage key SHALL be added.
4. OFFLINE. THE full case SHALL stay solvable with Séance offline, without WebGL and by keyboard alone. THE 3D scene SHALL never be required: the Backdrop SHALL offer the same markers.
5. TAB_STOPS. WITH the Guide skipped, both panels closed, Cursor 660 and the Backdrop showing, Tab from the top of the page SHALL reach at most ten Tab_Stops: the Notebook button, the Menu button, the Room_Witness_Control, Rewind, −1 s, Play/Pause, +1 s, the Speed_Button, the Track and the alarm ticks. THE banner SHALL hold exactly two buttons. A test SHALL count them.
6. KEYBOARD. Every function SHALL stay reachable by keyboard with a visible focus indicator. THE tab order SHALL be: Top_Bar, Room_Witness_Control, Foreman_Note (while shown), the open Side_Panel, Replay_Deck. Escape SHALL close the innermost open layer first.
7. LABELS. Every control SHALL keep an accessible name that states its action. Targets SHALL be at least 24×24 CSS px.
8. `src/ui` SHALL use no clock inside the case logic (`investigation-ui` 19.6).

### Requirement 12: Scope and boundaries

**User Story:** As the maintainer, I want this change confined to the UI and four scene files, so that the simulation, the engine and the server stay proven.

#### Acceptance Criteria

1. THIS spec SHALL own `src/ui/**`, `src/main.tsx` and `index.html`.
2. In `src/scene`, THIS spec MAY change only `WitnessList.tsx`, `projection.ts` (new), `scene.css`, `model.ts` and their tests: `WitnessList.test.ts`, `witness-row.test.ts`, `projection.test.ts` and `Scene.test.ts`. It SHALL not change `Scene.tsx`, `CanvasContent.tsx`, `look.ts`, `witness-parts.ts`, `resources.ts`, `assets/**` or any other scene file.
3. THIS spec SHALL not change `src/sim/**`, `src/engine/**`, `src/data/**`, `api/**`, `server/**`, `scripts/**`, `deploy/**`, `tests/**`, `package.json`, `package-lock.json`, `.env*` or `.kiro/hooks`, and SHALL add no runtime or dev dependency.
4. THE steering files `product.md` and `structure.md` SHALL be updated before any code task (Task group 1, design § Prerequisites). No other steering file SHALL change.
5. IF a task needs a change outside this scope, including a type error in a scene test that is not on the list of 12.2, THE task SHALL stop and report it to the user.

### Requirement 13: Tests

**User Story:** As the team, I want what the old screen proved to still be proved on the new one, so that a clearer room is not a less tested one.

#### Acceptance Criteria

1. EVERY existing test that asserts a removed or changed string, control or layout SHALL be rewritten for the new one with its intent kept, never deleted without a replacement named in the design's Test migration table. THE number of `*.pbt.test.ts(x)` files SHALL not go down.
2. `copy-length.test.ts` SHALL list every new or changed string of Requirement 2.1 and check Requirement 2.3 on each. `removed-copy.test.ts` SHALL list the removed keys of Requirements 1.2 and 8 and drop the returned deck keys of 5.7.
3. NEW tests SHALL cover: the Top_Bar content and the absence of "Simulated" (1); the ColdOpen hook (1.5); the marker shapes, states, description, Marker_Label and keyboard route in the scene and the Backdrop (3); the projection against `three` (4); the three Deck_Step_Buttons and the single `.gs-primary` (5); `buildProofBoard` by example and by property (6); the Clues and Accuse boards, the Cover_Story_Tag and the pass-through of every pin to `check()` (7); each Lead_Predicate, the latching, the auto-skip, the storage mapping and the objective (8); the three quick questions (9).
4. THE following properties SHALL exist, each run at least three times in a row before its task is done, SHALL print the failing seed, and SHALL keep a counted vacuity guard for every branch drawn from its own weighted arbitrary: **P-G1** `notebook/proof-slots.pbt.test.ts` (partition, order independence, slot rules, Tip rule); **P-G2** `onboarding/guide.pbt.test.ts` rewritten (Leads latch monotonically between replays, a Lead latches only when its predicate held, Playback alone latches none); **P-G3** `state/checked.pbt.test.ts` (a witness is checked at c exactly when it has a reply with cursor ≤ c, so scrubbing back unchecks later replies); and the carried **P11, P12, P14** and `side-panels`.
5. THE keyboard-only solve (`case-1.solve.scenario.test.tsx`) and the Guide scenario (`case-1.guide.scenario.test.tsx`) SHALL be rewritten, offline, with a `fetch` stub that fails the test if called. THE solve SHALL file the motor-heat cause at 660 and see CONTRADICTED and "Disproved"; reach 370 with the Track; open The Belt's sheet by keyboard and pin `EV-SPD-015610`; step to 371 and pin `EV-SPD-015611`; reach 380 and pin `EV-STS-015620-B1`; see the three slots full; ask a quick question; file the jam cause and see SUPPORTED; and find the coroner's steps. THE Guide scenario SHALL complete all four Leads and the closing note by keyboard with the Backdrop, once in order and once with Lead 3 done before Lead 2.
6. Tests SHALL assert what the player reads and does (rendered text, roles, names, keyboard), not component structure. Only the fixed CSS rules that earlier specs already test by reading `app.css` or `scene.css` MAY be read as text.

### Requirement 14: Gate

**User Story:** As the maintainer, I want one list of commands that proves the change is whole, so that "done" means the same thing every time.

#### Acceptance Criteria

1. AT the end of every task, `npm run typecheck`, `npm run lint` and the task's own tests SHALL pass. A task that touches `src/scene` SHALL also run `npx vitest run src/scene`.
2. AT the end of the spec, ALL of these SHALL pass: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, `npm run build` (including `check-bundle`, which SHALL print that `dist/` is clean) and `npm run eval:grounding -- --provider=fake` (no live Gemini call, no key, zero citation violations).
3. THE `git status` of the run SHALL show no file under `src/sim`, `src/engine`, `src/data`, `api`, `server`, `scripts`, `deploy`, `tests` or `.kiro/hooks`, and no change to `package.json`, `package-lock.json` or any `.env*` file.
4. THE results with counts SHALL be written next to the baseline of task 1.1.

### Requirement 15: Manual browser check

**User Story:** As the team, I want one recorded look at the new room in a real browser, so that fit, markers and flow are known and not assumed.

#### Acceptance Criteria

1. IN Chrome (headless through DevTools is enough, as in `room-simplification` 14.1), at 1280×720 and 1024×768, a person or script SHALL record: no scroll in each state of 10.1; the Top_Bar and deck heights; the Tab_Stop count of 11.5 with the scene and with WebGL off; that no element shows "Simulated"; that the seven markers sit on their parts, 24 px or more apart, and show unchecked, then checked after a question; that the Marker_Label opens on hover and focus and covers no other marker; that Rewind, −1 s and +1 s move the clock; that the Proof_Board fills as `EV-SPD-015610`, `EV-SPD-015611` and `EV-STS-015620-B1` are pinned; that "Night shift's claim" turns "Disproved" after the motor-heat accusation; and that the objective follows the Leads.
2. THE results, with the browser version and what could not be checked, SHALL be recorded in `docs/kiro-log.md`. Results that were not measured SHALL not be written down.

## Priority summary

All requirements are Must. If time runs short, the order to cut is: Requirement 15, then the 3D part of Requirements 3 and 4 (the collapsed Witness_List of `room-simplification` returns, and the Backdrop markers stay, because the 2D layer must ship), then the Strain_Tip (7.5), then Requirement 5.4. Requirements 1, 2, 6, 7, 8, 11 and 12 are the point of this spec.
