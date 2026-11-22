# Requirements Document: investigation-room

## Introduction

The investigation room turns Ghost Shift from a page of panels into a place. The player stands in the shed at Line 3. The 3D scene fills the screen. A replay deck at the bottom plays the night forward and backward like a tape. A notebook holds everything the old panels showed: machine readings, conversations with the machines, pinned clues, and the incident report. A night foreman, who is never seen and speaks only through shift notes, coaches first-time players through the case.

This spec exists because a player tested the finished build and reported two problems:

1. The screen had too many cards and sections. It did not feel like a game. The player expected to be in a shed or room, with a notebook for machine stats and conversations, and to play the telemetry forward and backward in real time.
2. The game mechanics were not clear. There was no tutorial. A player with some IoT knowledge but no mechanical engineering background found the terms, the data cards and the overall interaction hard to follow.

Browser testing also found that the 3D machinery sits right of centre with empty floor on the left, and that the wall note and the clipboard are hard to see with the lights out.

Every requirement is marked **Must** or **Should**. The Must requirements are what a first-time player needs to understand and solve Case 1 in the room, with every product rule kept. The Should requirements (29–33) can be cut, in the order given at the end, without breaking a Must.

Ground truth: `product.md`, `tech.md`, `structure.md`, `register-map.md`, `grounding.md`, `#case-1`, `.kiro/specs/investigation-ui/requirements.md` and `.kiro/specs/investigation-scene/requirements.md`.

### Decisions already made by the player (not reopened)

- **P1 · One screen.** Today's panels fold into a diegetic notebook. The room is the only investigation screen. The existing panel components are reused as notebook page contents. They are not rewritten from scratch, and the old dense layout is not kept as a second view.
- **P2 · Onboarding.** A guided first case coached by a night foreman (a voice in a shift note, never a visible person), a plain-language glossary, and a hint button with three tiers.

### Relation to earlier specs

Every requirement of `investigation-ui` stays in force unless this spec replaces it below. Where a panel moves into the notebook, that panel's requirements apply on its notebook page. `src/sim`, `src/engine`, `api` and `scripts` do not change.

| Earlier criterion | What happens to it here |
|---|---|
| `investigation-ui` 1.1 (named regions per panel) | Replaced by Requirement 1 (room regions) and Requirement 8 (notebook pages) |
| `investigation-ui` 3.3 (focus to the Scrubber after the cold open) | Replaced by 16.2 and 5.12 (focus to the Foreman_Note, or to Play) |
| `investigation-ui` 4.4 ("−1 s" and "+1 s" buttons) | Replaced by the deck's step buttons (5.2), same behaviour |
| `investigation-ui` 9.11 (question text not stored) | Narrowed by R9: free text is kept in memory for the page session to show in the conversation log, and is never written to storage |
| `investigation-ui` 12.1, 12.5 (Séance switch and status in the shell) | The switch moves into the Menu (1.4); the status text stays visible in the Top_Bar (1.6) |
| `investigation-ui` 16.7 (no 3D scene in that spec) | Obsolete; the scene exists |
| `investigation-ui` 17.1 (CRT styling for every panel) | Replaced by 8.10: the deck and Under the hood keep the CRT look; notebook pages may use a paper look within the same contrast rules |
| `investigation-ui` 17.7 (layout at 1280×720) | Replaced by Requirement 24 |
| `investigation-ui` 22.3 (keyboard-only solve) | Rewritten for the room by 27.3 |
| `investigation-ui` 23.2, 27 (Replay cold open, About) | Move into the Menu (1.4); behaviour unchanged |
| `investigation-ui` 24.2 ("Return to" control) | Replaced by the deck's Jump to Known_End (5.6) |
| `investigation-ui` 24.3 (last three testimonies per witness) | Replaced by 11.7: up to 20 exchanges per witness |
| `investigation-scene` 1.3 (scene sizes to its container) | Unchanged; the container is now the full Room_View (2.1), which narrows when the Notebook opens at 1280 px or wider (2.5) |
| `investigation-scene` 11.5 (focus after fallback goes to the 2D Witness_Panel) | The focus target becomes the Backdrop hotspot (4.8) |
| `investigation-scene` investigation camera preset | Re-framed by Requirement 3 |

## Assumptions

1. **A1 · Reference laptop.** Same as `investigation-ui` A1.
2. **A2 · One case.** Case 1 is the only case, so the guided first case is Case 1 itself, coached.
3. **A3 · Initial cursor.** The Cursor still opens at 660 (02:01:00), as `investigation-ui` D1 rules.
4. **A4 · English only**, system fonts only, no new runtime or dev dependency.
5. **A5 · Browsers.** Current desktop Chrome, Edge, Firefox and Safari. Mobile is not a target.
6. **A6 · No safety content.** No foreman note, hint or glossary entry gives safety advice or real maintenance instructions.

## Decisions made (override if you disagree)

- **R1 · Notebook is non-modal.** At 1280 px and wider it sits beside the room, in its own column on the right, and the room narrows to the remaining width. Below 1280 px it may cover the room. The room, the deck and the top bar stay usable while it is open. It never covers the deck.
- **R2 · Selecting a machine questions it once.** Clicking a machine part (or choosing it from the room's witness list) selects that witness, opens the notebook on the Witnesses page, and asks "What do you see now?" at the Cursor. If that witness already answered "What do you see now?" at this Cursor, the notebook shows that answer and no new question is sent. Focus stays where it was, as `investigation-scene` D13 rules.
- **R3 · Known_End is the furthest second the player has reached** (`maxVisited`, which starts at 660). "Jump to end" goes there. The End key on the track still goes to 900, as before. Neither shows evidence the player has not reached by their own scrubbing.
- **R4 · Playback moves one second at a time.** At speed *s*, the Cursor steps +1 s every 1/*s* seconds of real time. No second is skipped, so every cursor rule (alarm cues, hidden pins, flash limits) runs exactly as when stepping by hand.
- **R5 · Play is disabled at 900** and shows "End of tape". Playback never wraps to the start.
- **R6 · Deck shortcuts work only while focus is inside the deck** and never in a text field (WCAG 2.2, 2.1.4).
- **R7 · Replaying the guide keeps the case state.** Pins, conversations and verdicts stay. Each step still waits for a fresh action.
- **R8 · The foreman is not a witness.** Foreman notes are guide text, not evidence. They cannot be pinned, cited, or sent to the narrator or the checker.
- **R9 · Free-text questions are kept in memory for the page session** so the conversation log can show them. They are never written to storage or logged. This narrows `investigation-ui` 9.11. *(Confirmed by the player.)*
- **R10 · The answer hint counts as an explicit Reveal.** Tier 3 names the cause, so it asks for confirmation first, and its use is shown with every later verdict. *(Confirmed by the player.)*
- **R11 · Detecting that the scene is not showing.** The Room must know when to show the Backdrop. An optional `onUnavailable(): void` is added to `SceneProps` in `src/ui/scene-model.ts`, and `Scene.tsx` calls it once when it cannot render or applies its Fallback. This is a small change to `Scene.tsx` beyond framing and layout. *(Confirmed by the player: the preferred option. The alternative, checking for the scene's root element in the slot, is not used.)*
- **R12 · "Framing" includes lights-out visibility constants** in `src/scene/look.ts` (for example the selectable emissive floor, or a paper glow for the wall note and clipboard). They carry no evidence. *(Confirmed by the player.)*
- **R13 · Framing tests live in `src/scene`** as new test files, because `src/ui` may not import `src/scene`. Scene tests that assert the old camera preset values are updated under the same exception. *(Confirmed by the player.)*
- **R14 · Hints, the guide and the glossary are built in the browser** from Static_Text, the visible evidence and the checker's results. They make no network request and never use the narrator.

## Glossary

Terms defined in `investigation-ui` keep their meaning: Ledger, Cursor, Wall_Clock_Label, Visible_Evidence, Future_Entry, Truncated_Ledger(c), Static_Text, Cold_Open, Event, Pin_Set, Visible_Pins, Hidden_Pin, Pin_Control, Evidence_Detail, Accusation, Current_Result, Accusation_Cursor, Effective_Verdict, Narration, Narration_Router, Local_Narrate, Seance_Offline, Endpoint_Available, Effective_Offline, Live_Region, Reduced_Motion. Scene terms keep their meaning from `investigation-scene`: Scene, Model, Selectable_Part, Witness_List, Fallback, Flash.

- **Room_Screen**: The single investigation screen after the Cold_Open: Top_Bar, Room_View, Replay_Deck and Notebook.
- **Top_Bar**: The one-line bar at the top of the Room_Screen.
- **Room_View**: The area between the Top_Bar and the Replay_Deck that shows the Scene or the Backdrop. At 1280 px and wider, it is the column left of the open Notebook.
- **Backdrop**: A static 2D drawing of the shed, made in code, with seven Hotspots. Shown when the Scene is not showing.
- **Hotspot**: A button on the Backdrop that stands for one witness.
- **Room_Witness_Control**: The Scene's Witness_List or, on the Backdrop, the Hotspots.
- **Reduce_Effects**: The in-app "Reduce effects" switch (`investigation-ui` 23.3). Wherever this spec says "while motion is reduced", it means Reduced_Motion or Reduce_Effects on.
- **Replay_Deck**: The bottom bar with the transport controls, the Big_Clock, the Track and the Tick_Strip.
- **Track**: The deck's timeline slider. It is the `investigation-ui` Scrubber, with all its keyboard and pointer behaviour.
- **Big_Clock**: The large display of the Cursor's Wall_Clock_Label.
- **Playback**: The Cursor advancing by itself in real time.
- **Playback_State**: `playing` or `paused`.
- **Speed**: 1x, 4x or 16x simulated seconds per real second.
- **Manual_Cursor_Action**: Any Cursor change the player makes directly: Track keys or drag, step back or forward, rewind, Jump to Known_End, Previous event, a Tick, or an event-list item.
- **Known_End**: The furthest Cursor the player has reached in this session (`maxVisited`), at least 660 (R3).
- **Tick_Strip**: The row of alarm marks along the Track.
- **Tick**: One mark on the Tick_Strip for the alarm entries at one t.
- **Notebook**: The non-modal panel with four pages: Machines, Witnesses, Clues and Accuse.
- **Page**: One tab of the Notebook.
- **Machine_Card**: One block on the Machines page for one sensor witness or The Logbook.
- **Plain_Reading**: A Machine_Card's one-line reading at the Cursor, for example "Belt: 1,197 rpm, normal".
- **Sparkline**: A compact Signal_Chart on a Machine_Card.
- **Under_The_Hood**: The disclosure on the Machines page that shows the raw Modbus wire tap and register values.
- **Conversation_Log**: The list of questions and replies for the selected witness on the Witnesses page.
- **Evidence_Chip**: A cited evidence ID in a reply, shown with a plain label, an open action and a Pin_Control.
- **Printout**: An alarm-log or shift-note entry on the Clues page, styled as a paper slip.
- **Incident_Report**: The accusation form on the Accuse page.
- **Cause_Line**: The "What you would expect to see" line shown under one hypothesis on the Accuse page (13.7).
- **Observe_Exchange**: An exchange in the Conversation_Log whose question is the `observe` intent ("What do you see now?").
- **Objective_Tracker**: The one-line objective and progress at the top left of the Top_Bar.
- **Guide**: The guided first case.
- **Guide_Step**: One step of the Guide (Requirement 15).
- **Foreman_Note**: The note in which the night foreman speaks a Guide_Step.
- **Guide_Highlight**: The visible mark on the control a Guide_Step asks the player to use.
- **Guide_Progress**: The stored Guide state: not started, a step number, `done` or `skipped`.
- **Glossary_Panel**: The in-game list of plain-language term explanations.
- **Glossary_Entry**: One term and its explanation.
- **Term_Button**: A button next to a technical term that opens its Glossary_Entry.
- **Hint**: One piece of help from the Hint button.
- **Hint_Tier**: 1 nudge, 2 direction, 3 answer.
- **Hint_State**: The inputs a Hint is chosen from: Visible_Evidence, Visible_Pins, the Effective_Verdict, the checker's results at the Cursor, and Known_End.
- **Hint_Record**: The Hint_Tiers the player has opened, in order.
- **Menu**: The Top_Bar menu that holds the settings and help actions.
- **Player_Time**: A time that comes from the player's own action (a Known_End, an Accusation_Cursor), marked as in `investigation-ui` design (`data-player-time`).

## Requirements

### Requirement 1: Room screen and top bar

**Priority: Must**

**User Story:** As a player, I want one game screen where I stand in the shed, with a short bar for my goal and settings, so that I am not faced with a wall of cards.

#### Acceptance Criteria

1. WHEN the Cold_Open is dismissed and the Ledger is ready, THE UI SHALL show the Room_Screen: the Top_Bar, the Room_View, the Replay_Deck, and the Notebook (closed unless the Guide or the player opens it).
2. THE UI SHALL not render the old multi-column panel layout anywhere. Every `investigation-ui` panel SHALL appear only as Notebook content or Replay_Deck content.
3. THE Top_Bar SHALL show, on one line at 1280 px width: the Objective_Tracker at the left, the text "Simulated incident", the Hint button, the Glossary button and the Menu button.
4. THE Menu SHALL hold: the Séance offline switch (`investigation-ui` 12), sound (23.1), Reduce_Effects (23.3), Replay cold open (23.2), Replay the guide (16.7), Keys (the deck shortcut list), and About (27). It SHALL open from a button, close with Escape or a close button, and return focus to the Menu button.
5. THE text "Simulated incident" SHALL stay visible on the Room_Screen at all times, with the Notebook open or closed and on every Page, as visible text that needs no interaction.
6. WHILE Seance_Offline is off and Endpoint_Available is false, THE Top_Bar SHALL show "Séance unreachable: offline testimony".
7. THE Room_Screen SHALL expose the Top_Bar as a banner landmark, the Room_View as the main landmark named "Line 3", the Replay_Deck as a region named "Replay deck", and the Notebook as a region named "Notebook". Each SHALL have a heading, which may be visually hidden.
8. IF rendering the Room_View, the Replay_Deck or one Page throws, THEN THE UI SHALL show the plain panel error message in that part and keep every other part usable.

### Requirement 2: The shed

**Priority: Must**

**User Story:** As a player, I want the shed to fill the screen and the machines to answer when I click them, so that questioning feels like walking up to a witness.

#### Acceptance Criteria

1. WHILE the Scene is showing, THE Room_View SHALL give it the full width of the Room_View (the viewport width, less the open Notebook at 1280 px or wider) and the full height between the Top_Bar and the Replay_Deck.
2. WHEN the player activates a Room_Witness_Control in the investigation phase, THE UI SHALL select that witness, open the Notebook on the Witnesses page, and send one Question with intent `observe` at the current Cursor (R2). Focus SHALL stay on the control the player used. WHEN a Room_Witness_Control or a Machine_Card "Ask" is activated for a witness that already has an Observe_Exchange at the current Cursor in the Conversation_Log, or a pending `observe` Question at the current Cursor, THE UI SHALL select the witness and open the Notebook on the Witnesses page showing that exchange, SHALL announce once in the polite Live_Region that the answer is already shown, and SHALL NOT send a new Question.
3. THE Scene SHALL keep receiving the `SceneViewModel` from `deriveSceneViewModel` exactly as `investigation-ui` 16 defines it. The Room SHALL add no new field to the Model.
4. THE Room_View SHALL show nothing that the Notebook and the Replay_Deck do not also show at the same Cursor (`investigation-scene` 2.7).
5. WHILE the Notebook is open at a viewport width of 1280 px or more, THE Room_View and the Notebook SHALL sit side by side as CSS grid columns. THE Room_View SHALL shrink to the remaining width and SHALL not be covered, THE Scene SHALL resize with its container (`investigation-scene` 1.3), and THE Room_Witness_Control SHALL stay visible and operable. Below 1280 px, the Notebook MAY cover the Room_View (24.3).
6. WHILE the phase is `cold-open`, THE Room_View SHALL offer no witness selection (`investigation-scene` 7.8).

### Requirement 3: Camera framing and lights-out readability

**Priority: Must**

**User Story:** As a player, I want the whole line centred and every machine easy to pick out, even after the lights die, so that I can find each witness without hunting.

#### Acceptance Criteria

1. THE investigation camera preset SHALL place the horizontal centre of the projected union of the seven witness hit boxes within 5% of the view width from the view's centre, for every Room_View aspect ratio from 1:1 to 21:9.
2. THE investigation camera preset SHALL project every witness hit box fully inside the view, for every Room_View aspect ratio from 1:1 to 21:9.
3. Each witness hit box SHALL project to at least 32×32 CSS px when the viewport is 1280×720, with the Notebook closed and with the Notebook open beside the Room_View (2.5), and at least 24×24 CSS px when it is 1024×768, with the Room_View sized as Requirement 24 sets.
4. WHILE `lightsOn` is false (for example at Cursor 660), every Selectable_Part, including the wall note and the desk clipboard, SHALL have a luminance contrast ratio of at least 3:1 against the darkest adjacent background, computed from the `look.ts` albedo, emissive and lights-out lighting constants.
5. THE framing changes SHALL keep every other `investigation-scene` requirement: no 3D text, no change to the mapping from Model to visuals, the flash-safety and reduced-motion properties, and the draw-call, triangle and light budgets.
6. THE cold-open camera preset MAY change only so that the beacon stays in view at full-bleed aspect ratios.
7. THE checks of criteria 1–4 SHALL be Node tests that use the camera preset, the hit-box table and the `look.ts` constants, with no WebGL (R13). Criterion 4 is also checked by eye in Requirement 28.

### Requirement 4: 2D backdrop when the scene is not showing

**Priority: Must**

**User Story:** As a player without WebGL, or whose 3D view failed, I want a simple drawing of the shed with clickable machines, so that the room still works and the case stays solvable.

#### Acceptance Criteria

1. IF WebGL 2 is unavailable, the scene module is missing, the scene chunk fails to load, or the Scene applies its Fallback, THEN THE Room_View SHALL show the Backdrop within 1 s, detected as R11 decides. THE Notebook and the Replay_Deck SHALL not change.
2. WHILE the scene chunk is loading, THE Room_View SHALL show the Backdrop drawing without Hotspots, hidden from assistive technology, so the Room_View is never blank. WHEN loading fails, THE Hotspots SHALL appear.
3. THE Backdrop SHALL be a static drawing made in code (SVG primitives) of the line, the belt, the motor, the drive cabinet, the bearing housing, the control booth with the PLC cabinet, the wall note and the desk clipboard. It SHALL use no third-party art and no animation.
4. THE Backdrop SHALL show seven Hotspots, one per witness, placed over the drawn part, in the order of `investigation-scene` 7.1, each labelled with the witness name and the part (for example "The Belt, conveyor belt"), with `aria-pressed` true only for the selected witness, and at least 24×24 CSS px.
5. THE Hotspots SHALL be one tab stop. Arrow keys SHALL move between them, Home and End SHALL go to the first and last, and Enter or Space SHALL activate.
6. WHEN the player activates a Hotspot, THE UI SHALL do what 2.2 requires.
7. THE Backdrop SHALL derive any state it shows only from the `SceneViewModel` and Static_Text, and SHALL show no evidence value, time or ID.
8. Each Hotspot SHALL carry `data-gs-witness` and come before the Notebook in document order, so that WHEN the Scene falls back while focus is in its Witness_List, focus lands on the Hotspot of the selected witness.
9. THE full case SHALL be solvable with the Backdrop, by keyboard alone (27.4).

### Requirement 5: Replay deck

**Priority: Must**

**User Story:** As a player, I want tape-deck controls to rewind, step and play the night, so that I can watch the telemetry move instead of dragging a slider.

#### Acceptance Criteria

1. THE Replay_Deck SHALL stay visible at the bottom of the Room_Screen at every viewport width from 1024 px. Only modal dialogs (Evidence_Detail, confirmations) MAY cover it.
2. THE Replay_Deck SHALL offer, in this order: Rewind to start (Cursor 0), Step back (−1 s), Play/Pause, Step forward (+1 s), Jump to Known_End, a Speed group (1x, 4x, 16x), Previous event, the Big_Clock, and the Track with the Tick_Strip.
3. Each transport control SHALL be a button with a visible text label or a text label beside its icon, and an accessible name that states its action.
4. THE Big_Clock SHALL show the Cursor's Wall_Clock_Label as text at least 24 px high, with the fixed window "01:50:00–02:05:00" beside it.
5. THE Play/Pause button SHALL show "Play" while paused and "Pause" while playing, as text and as a distinct icon shape.
6. THE Jump to Known_End button SHALL be labelled "Jump to <Wall_Clock_Label of Known_End>", with the time marked as Player_Time, and SHALL be disabled while the Cursor equals Known_End.
7. THE Speed group SHALL be a single-selection group with 1x selected by default.
8. THE Track SHALL keep every Scrubber behaviour of `investigation-ui` 4.2, 4.3, 4.5 and 4.7.
9. WHILE focus is on the Track, Space or K SHALL toggle Play/Pause. Deck shortcuts SHALL work only while focus is inside the Replay_Deck, and never while focus is in a text field (R6).
10. THE Replay_Deck SHALL show a one-line key list on screen (for example "Space: play/pause · ←/→: 1 s · Shift+←/→: 10 s · Home/End: start/end · [: previous event"), and the Menu's Keys item SHALL show the full list.
11. THE Replay_Deck SHALL offer no control that moves the Cursor past Known_End except the Track keys and drag of `investigation-ui` 4.3 and 4.5, Step forward, and Play. FOR ALL Cursors, the Jump to Known_End target SHALL equal Known_End.
12. WHEN the Cold_Open is dismissed and the Guide does not start, focus SHALL move to the Play/Pause button.
13. THE properties of `investigation-ui` 4.9 (cursor bounds) and 4.10 (no forward event jump) SHALL hold for every deck action.

### Requirement 6: Real-time playback

**Priority: Must**

**User Story:** As a player, I want to press Play and watch the readings change second by second at the speed I choose, so that I see which signal moves first.

#### Acceptance Criteria

1. WHEN the player activates Play, THE UI SHALL set Playback_State to `playing` and advance the Cursor by +1 s every 1/Speed seconds of real time, one second at a time, never skipping a second (R4).
2. WHILE playing without interruption, after *n* seconds of real time the Cursor SHALL have advanced by floor(*n* × Speed) seconds, give or take 1, unless it reached 900.
3. WHEN the Cursor reaches 900 during Playback, THE UI SHALL stop Playback. WHILE the Cursor is 900, Play SHALL be disabled and show "End of tape" (R5).
4. WHEN any Manual_Cursor_Action happens during Playback, THE UI SHALL set Playback_State to `paused` before applying the action.
5. WHEN the document becomes hidden, THE UI SHALL pause Playback. It SHALL stay paused when the document is visible again.
6. WHEN Playback pauses or stops, THE UI SHALL announce "Paused at <Wall_Clock_Label>" once in the polite Live_Region. THE UI SHALL not announce each second of Playback.
7. Each Playback step SHALL go through the same cursor update as a manual one-second step, so every cursor rule applies at each second: hidden pins, verdict and report hiding, the alarm announcement of `investigation-ui` 24.7, the Scene Model and the Backdrop.
8. WHEN the player changes Speed while playing, Playback SHALL continue at the new Speed from the current second.
9. WHILE motion is reduced, Playback SHALL work the same. Only animations are turned off.
10. THE UI SHALL use the browser clock for Playback only inside `src/ui`, and SHALL never pass a clock value into `src/sim` or `src/engine` (`investigation-ui` 19.6).
11. FOR ALL sequences of deck actions and timer ticks (fake timers), the Cursor SHALL stay an integer in [0, 900]; during uninterrupted Playback each Cursor change SHALL be exactly +1; after any Manual_Cursor_Action, Playback_State SHALL be `paused`; and Playback SHALL never move the Cursor past 900 (playback property).
12. Examples: from Cursor 0 at 4x, after 10 s of fake time the Cursor is 40 (±1). From Cursor 880 at 16x, Playback stops at 900 after about 1.25 s and Play shows "End of tape".

### Requirement 7: Event tick strip

**Priority: Must**

**User Story:** As a player, I want marks on the timeline where alarms went off, but only the ones that have already happened, so that I can jump back to them without being told what comes next.

#### Acceptance Criteria

1. THE Tick_Strip SHALL show one Tick for each distinct t of an alarm entry (`EV-ALM-*`) with t ≤ Cursor, placed at that t on the Track's fixed [0, 900] scale.
2. THE UI SHALL render no Tick, label, gap or attribute for an alarm entry with t > Cursor.
3. Each Tick SHALL have a visible short label (for example "ALM-1") and a shape, not colour alone, and an accessible name made of its Wall_Clock_Label and the summaries of its alarm entries.
4. WHEN the player activates a Tick, THE UI SHALL pause Playback and set the Cursor to the Tick's t.
5. THE Ticks SHALL be reachable by keyboard as one tab stop with arrow-key movement.
6. FOR ALL Cursors c in [0, 900], the Tick_Strip rendered from the Ledger SHALL equal the Tick_Strip rendered from Truncated_Ledger(c), and SHALL contain no evidence ID of an entry with t > c (tick no-future property).
7. Examples (default seed): at Cursor 379 there is no Tick; at 380 there is one Tick (`EV-ALM-1`); at 605 there are two Ticks, the second for `EV-ALM-2` and `EV-ALM-3`.

### Requirement 8: Notebook

**Priority: Must**

**User Story:** As a player, I want a notebook I can open beside the room, with a page for each part of the job, so that the information is there when I need it and out of the way when I do not.

#### Acceptance Criteria

1. THE Room_Screen SHALL show a "Notebook" button at all times, with `aria-expanded`, that opens and closes the Notebook.
2. THE Notebook SHALL be non-modal: WHILE it is open, the Room_View, the Replay_Deck and the Top_Bar SHALL stay operable, and focus SHALL not be trapped (R1). WHILE the viewport is 1280 px wide or more, THE open Notebook SHALL sit beside the Room_View as its own grid column and SHALL not cover it (2.5, 24.2). Below 1280 px it MAY cover the Room_View (24.3).
3. THE Notebook SHALL have four Pages in this order: Machines, Witnesses, Clues, Accuse, as a tab list with one tab stop, arrow keys, Home and End. Each Page SHALL have a heading.
4. WHEN the player opens the Notebook with its button, focus SHALL move to the active tab. WHEN the player closes it with the button, or with Escape while focus is inside it and no dialog is open, focus SHALL return to the Notebook button. WHEN the Notebook opens from a Room_Witness_Control, focus SHALL stay on that control (2.2).
5. THE Notebook SHALL open on the Machines page the first time, and on the last active Page after that within the session.
6. WHILE the Notebook is closed, THE UI SHALL not render Page content.
7. WHILE the Notebook is open, its Pages SHALL update with every Cursor change, including during Playback.
8. THE Pages SHALL reuse the existing components: Machines uses `SignalChart` (as the Sparkline), `StatusPanel` and `TrendChart`; Under_The_Hood uses `WireTapPanel`; Witnesses uses `WitnessPanel` and `TestimonyView`; Clues uses `EvidenceBoard`, `AlarmLog`, `EventList` and `NotesPanel`; Accuse uses `AccusationPanel`, `VerdictPanel` and `CoronerView`. `EvidenceDetail` stays a dialog. A component MAY gain props for a compact or plain mode, but SHALL not be rewritten from scratch, and its existing tests and properties SHALL keep passing, adapted only where its props change.
9. THE Witnesses tab label SHALL name the selected witness, and the Clues tab label SHALL show the number of Visible_Pins (for example "Clues (3)").
10. THE Replay_Deck and Under_The_Hood SHALL keep the CRT-terminal look. Notebook Pages MAY use a paper look. Every colour pair used SHALL be a named theme token covered by the contrast test of `investigation-ui` 17.3.

### Requirement 9: Machines page

**Priority: Must**

**User Story:** As a player who is not an engineer, I want each machine's reading in plain words with a small trend line, so that I can tell at a glance what is normal and what is not.

#### Acceptance Criteria

1. THE Machines page SHALL show one Machine_Card per witness among The Drive, The Stator, The Belt, The Logbook and The Bearing, in `WITNESSES` order.
2. Each sensor Machine_Card SHALL show: a plain name (for example "Belt speed"), the witness name, the Plain_Reading at the Cursor in the form "<short name>: <value> <unit>, <band status>", the normal range from `CASE_1_BANDS` (for example "Normal: 1,150–1,250 rpm"), a Sparkline, a Pin_Control for the sample at the Cursor, and an "Ask" button.
3. THE value in a Plain_Reading SHALL be the `formatValue` string, with thousands grouped by a comma for values of 1000 or more. The band status SHALL be "normal", "above normal" or "below normal", as text with a shape, never colour alone.
4. THE Sparkline SHALL be the `SignalChart` in a compact mode and SHALL keep its rules: only samples with t ≤ Cursor, the shaded band with boundary lines, out-of-band markers by shape, and the cursor line.
5. THE Logbook Machine_Card SHALL show the four status bits in plain words ("Running", "Torque warning", "Thermal trip", "E-stop"), each with "on" or "off" as text and shape, and a Pin_Control for the status sample. WHILE the torque-warning bit is set, it SHALL show "LATCHED · NOT ACKNOWLEDGED" with the plain line "Nobody acknowledged this warning."
6. THE Stator and Bearing Machine_Cards SHALL each have a "Last 8 hours" disclosure that shows the `TrendChart` for TMP and VIB.
7. WHEN the player activates "Ask" on a Machine_Card, THE UI SHALL do what 2.2 requires for that witness.
8. Each Machine_Card SHALL have a Term_Button next to each glossary term in its labels (Requirement 17).
9. THE Machines page SHALL announce nothing on a Cursor change.
10. FOR ALL Cursors c in [0, 900], the Machines page rendered from the Ledger SHALL equal the page rendered from Truncated_Ledger(c), and SHALL contain no evidence ID of an entry with t > c (Machines no-future property).
11. Examples (default seed): at Cursor 370 The Belt's card reads "Belt: 1,197 rpm, normal" with a Pin_Control for `EV-SPD-015610`; at 371 it reads "below normal" with `EV-SPD-015611`; at 380 The Logbook's card shows "Torque warning: on" and "LATCHED · NOT ACKNOWLEDGED".

### Requirement 10: Under the hood

**Priority: Must**

**User Story:** As a controls student, I want the raw Modbus bytes one click away, so that I can still connect the plain readings to what travelled on the wire.

#### Acceptance Criteria

1. THE Machines page SHALL have an Under_The_Hood disclosure, collapsed by default, as a button with `aria-expanded`. Its state SHALL be kept for the session.
2. WHILE expanded, Under_The_Hood SHALL show the `WireTapPanel` for the Cursor_Poll and each register's address (40001–40005) and raw value, and SHALL meet every criterion of `investigation-ui` Requirement 6.
3. Under_The_Hood SHALL begin with one plain sentence: "These are the raw bytes the historian read from the PLC at this second." with Term_Buttons for historian, PLC and Modbus register.
4. WHERE the Modbus probe of `investigation-ui` 25 is built, it SHALL appear inside Under_The_Hood.

### Requirement 11: Witnesses page

**Priority: Must**

**User Story:** As a player, I want to talk to a machine like in a chat, see my questions and its answers in order, and pin what it cites, so that questioning feels like a conversation and not a form.

#### Acceptance Criteria

1. THE Witnesses page SHALL list the seven witnesses as the `investigation-ui` 9.1 single-selection group, each with its name and a plain source ("Belt speed sensor", "Shift note"), and each carrying `data-gs-witness`.
2. THE Witnesses page SHALL show a Conversation_Log for the selected witness: each exchange in order, oldest first, with the question (the intent label or the player's text, R9), the Wall_Clock_Label it was asked at, and the reply.
3. A reply SHALL show what `investigation-ui` 9.6–9.9 require: the silent text, each claim followed by its Evidence_Chips, the "UNSUPPORTED" stamp with its explanation, the "does not answer" text, and the source label.
4. Each Evidence_Chip SHALL show a plain label made of the entry's witness name and Wall_Clock_Label, then the evidence ID. Activating the label SHALL open its Evidence_Detail. Each chip SHALL have its own Pin_Control.
5. THE question choices SHALL be the Intent_Buttons with plain labels and the free-text field with its 200-character limit and visible count (`investigation-ui` 9.2, 9.3).
6. WHILE the Cursor is earlier than an exchange's cursor, THE UI SHALL not render that exchange and SHALL show "Later conversation is hidden." once in its place.
7. THE Conversation_Log SHALL keep up to 20 exchanges per witness (`TESTIMONY_PER_WITNESS`), dropping the oldest first, under 11.6.
8. WHILE a Question is pending, THE Conversation_Log SHALL show "Waiting for <name>…" and every other control SHALL stay usable.
9. THE Conversation_Log SHALL show only claims that passed `validateResponse` (`investigation-ui` 11.7), and SHALL render question and claim text as plain text, never as HTML.
10. Free-text questions SHALL stay in memory for the page session only and SHALL never be written to storage, logs or announcements other than the Conversation_Log itself (R9).

### Requirement 12: Clues page

**Priority: Must**

**User Story:** As a player, I want my pinned clues, the alarm log and the shift notes in one place like papers on a desk, and to pin from wherever I find something, so that building my case is simple.

#### Acceptance Criteria

1. THE Clues page SHALL show, in this order: the pinned clues (`EvidenceBoard`, with its hidden-pin notice, Unpin buttons and Delete key), the alarm log as Printouts (`AlarmLog` with `EventList`), and the shift notes as Printouts (`NotesPanel`, quoted verbatim with their authors).
2. Each pinned clue SHALL show its witness name, Wall_Clock_Label and the entry's summary, then its evidence ID.
3. Printouts SHALL be real text with the contrast of `investigation-ui` 17.2, with alarm states shown by text and shape.
4. THE UI SHALL offer a Pin_Control wherever it shows a pinnable entry: Machine_Cards, Under_The_Hood readouts, Evidence_Chips, alarm-log Printouts, shift-note Printouts and the Evidence_Detail.
5. Every criterion of `investigation-ui` Requirement 13 SHALL hold for the Clues page and for every Pin_Control in the Room_Screen.

### Requirement 13: Accuse page

**Priority: Must**

**User Story:** As a player, I want to file an incident report naming the cause and the clues behind it, and read the ruling on the same page, so that accusing feels like closing a case.

#### Acceptance Criteria

1. THE Accuse page SHALL show the Incident_Report: the question "What stopped Line 3?", the three hypotheses with the `investigation-ui` D8 labels in fixed order, each with its Cause_Line (13.7), the attached clues (the Visible_Pins, with their count), the Hint_Record line of 18.8, and the "Accuse" button.
2. THE Accuse page SHALL show the verdict, the contradicting evidence, the missing-evidence hints with "Show me", the Reveal control and the coroner's report below the Incident_Report, meeting every criterion of `investigation-ui` Requirements 14 and 15.
3. Each verdict word SHALL be followed by one plain sentence of Static_Text: for SUPPORTED, "Your clues back this cause."; for CONTRADICTED, "Some evidence does not fit this cause."; for INSUFFICIENT, "Your clues are not enough to decide yet."
4. WHEN the player accuses, focus SHALL move to the verdict heading (`investigation-ui` 18.4).
5. THE verdict and the coroner's report SHALL each show "Simulated incident" (`investigation-ui` 1.2).
6. THE Room_Screen SHALL have exactly one "Accuse" button, on the Accuse page.
7. Each of the three hypotheses on the Accuse page SHALL show one plain Cause_Line, "What you would expect to see", of Static_Text in `copy.ts`. Each Cause_Line SHALL say, in general cause-and-effect terms, which change comes first and what follows, matching what the checker's conditions for that hypothesis look for.
8. THE three Cause_Lines SHALL apply equally: one per hypothesis, of similar length and specificity, in the same style, and none marked or ordered as more likely. The hypothesis order stays the D8 order of 13.1.
9. Each Cause_Line SHALL have at most 25 words, SHALL name no evidence ID, time, value or witness reading from Case 1, SHALL contain no digit, and SHALL give no safety or maintenance advice (A6).
10. THE Cause_Lines SHALL appear only on the Accuse page. THE Glossary keeps 17.3 and never links a term to a hypothesis.
11. A unit test over `copy.ts` SHALL check that each Cause_Line has at most 25 words and contains no evidence ID, no time pattern and no digit.

### Requirement 14: Objective tracker

**Priority: Must**

**User Story:** As a player, I want one line that tells me what to do now and how far I am, so that I never wonder what the game wants from me.

#### Acceptance Criteria

1. THE Objective_Tracker SHALL be one line at the top left of the Top_Bar, visible at all times on the Room_Screen.
2. WHILE the Guide is running, THE Objective_Tracker SHALL show "Guide <n>/7: <step title>".
3. WHILE the Guide is not running and no `supported` Effective_Verdict exists, THE Objective_Tracker SHALL show "Find what stopped Line 3" with "Clues: <number of Visible_Pins> · Reports filed: <number of accusations made>".
4. WHILE a `supported` Effective_Verdict exists, THE Objective_Tracker SHALL show "Case solved" with the Hint_Record line of 18.8.
5. THE Objective_Tracker SHALL be built only from Static_Text, the Guide state, player-action counts and the Effective_Verdict, and SHALL contain no evidence value, ID or time.
6. THE Objective_Tracker SHALL not be a Live_Region. Guide steps are announced by 16.5, and verdicts by `investigation-ui` 18.3.
7. IF the text does not fit at 1024 px width, THEN THE Objective_Tracker SHALL shorten it visibly with an ellipsis and keep the full text as its accessible name.

### Requirement 15: Guided first case: the steps

**Priority: Must**

**User Story:** As a first-time player, I want the night foreman to walk me through my first case one action at a time, so that I learn the game by playing it.

#### Acceptance Criteria

1. THE Guide SHALL have these seven Guide_Steps, in order. Each step's Foreman_Note text SHALL be Static_Text in `copy.ts`. The texts below give the meaning; the final wording is set in the design within Requirement 19.

   | # | Title | The foreman says (meaning) | Completes when | Guide_Highlight on |
   |---|---|---|---|---|
   | 1 | What happened | Line 3 stopped in the night. Nobody saw it. Your job is to find out why, using what the machines recorded. | The player activates "Got it" on the note | "Got it" |
   | 2 | Play the replay | This deck replays the night. Rewind, choose 16x, then press Play. At 16x the whole night plays in under a minute. | Playback starts | Rewind, the 16x speed and Play |
   | 3 | Open the notebook | Your notebook holds every machine's readings. Open it. | The Notebook opens | Notebook button |
   | 4 | The loudest alarm is not always the cause | The last alarm is the loudest. Trouble usually starts earlier and quieter. Go back before the first alarm and see which reading left normal first. | The Cursor moves earlier than the earliest alarm entry visible when the step began. With no alarm visible when the step began, any Manual_Cursor_Action that changes the Cursor | Step back and the Track |
   | 5 | Ask a machine | Machines remember what they measured. Click one in the shed, or pick it in the notebook, and ask. | A reply is shown in the Conversation_Log (any kind), including an existing exchange shown again by 2.2 | Room_Witness_Control, or the Witnesses tab |
   | 6 | Pin a clue | When a reading or an answer matters, pin it. Pinned clues go in your report. | The Pin_Set gains an ID | The first Pin_Control on the open Page, or the Notebook button |
   | 7 | Accuse | When your clues tell a story, open Accuse, choose a cause, attach your clues and file the report. | A verdict is shown | The Accuse tab |

2. WHEN step 7 completes, THE Guide SHALL show one closing Foreman_Note chosen by the verdict word, and then end with Guide_Progress `done`. The closing notes SHALL not name or hint at the true cause. Meanings: SUPPORTED, "Case closed. You followed the quiet signal."; CONTRADICTED, "Being wrong is part of the job. Read what contradicts you and try again."; INSUFFICIENT, "Close. Your report needs more clues. The verdict says what kind."
3. A Foreman_Note text that refers to a case event (an alarm, the stop, the trip) SHALL be shown only while that event's evidence is visible at the Cursor. Otherwise THE Guide SHALL show a variant without the reference. Step 1 as written above refers to no event. Step 2 SHALL give no time of any case event.
4. THE Foreman_Notes SHALL name no evidence ID, no reading value and no hypothesis as true, and SHALL give no time other than a Player_Time.
5. Examples: with the Cursor at 300 and no alarm visible, step 4 shows the variant without "the last alarm" and completes on any Manual_Cursor_Action that changes the Cursor, but not on Playback. With the Cursor at 660, step 4 completes when the Cursor moves below 380 (the earliest visible alarm); moving to 500 does not complete it.

### Requirement 16: Guided first case: behaviour and progress

**Priority: Must**

**User Story:** As a player, I want the guide to wait for me, point at the right control, speak to my screen reader, and get out of the way when I want, so that it helps without slowing me down.

#### Acceptance Criteria

1. WHEN the Cold_Open is dismissed and Guide_Progress is not started, THE Guide SHALL start at step 1. WHEN Guide_Progress holds a step number, THE Guide SHALL resume at that step. WHEN it is `done` or `skipped`, THE Guide SHALL not start.
2. WHEN the Guide starts or resumes, focus SHALL move to the Foreman_Note's primary button.
3. Each Guide_Step SHALL complete only when its action of 15.1 happens. No step SHALL complete by a timer.
4. WHILE a Guide_Step is active, THE UI SHALL draw a Guide_Highlight on its target: an outline of at least 3:1 contrast plus a short text label (for example "Next: Play"), never colour alone. IF the target is inside the closed Notebook, THEN the highlight SHALL go on the Notebook button.
5. WHEN a Guide_Step begins, THE UI SHALL announce its title and text once in the polite Live_Region.
6. Each Foreman_Note SHALL show "Step <n> of 7" and a "Skip guide" button. WHEN the player activates "Skip guide", THE Guide SHALL end with Guide_Progress `skipped` and focus SHALL move to the Play/Pause button.
7. WHEN the player activates "Replay the guide" in the Menu, THE Guide SHALL restart at step 1 and keep the case state: pins, conversations, verdicts and Cursor (R7).
8. THE UI SHALL store Guide_Progress under the localStorage key `ghost-shift.onboarding` through `src/ui/storage.ts`, wrapping every read and write in try/catch. IF the stored value is invalid, THEN THE UI SHALL treat it as not started. IF storage throws or is unavailable, THEN THE UI SHALL keep Guide_Progress in memory and show no error.
9. THE Guide SHALL never block play: every control SHALL stay usable during every step, and the Foreman_Note SHALL be non-modal and SHALL cover neither the Replay_Deck nor the step's Guide_Highlight target.
10. WHEN a step completes, THE UI SHALL not move focus away from the control the player used.
11. WHILE motion is reduced, THE Guide SHALL use no animation. The Guide_Highlight SHALL be static at all times and SHALL never blink or pulse.
12. THE Foreman_Note SHALL be labelled "Night foreman · guide, not evidence", SHALL look different from the case's shift-note Printouts by its label and border shape, SHALL have no Pin_Control, and its text SHALL never enter the Pin_Set, a Question, a narration request or a checker call (R8).

### Requirement 17: Glossary

**Priority: Must**

**User Story:** As a player who is new to industrial terms, I want every technical word explained in one or two plain sentences that I can open from the keyboard, so that the jargon never blocks me.

#### Acceptance Criteria

1. THE Glossary_Panel SHALL hold a Glossary_Entry for at least: rpm, motor current, torque warning, winding temperature, vibration, PLC, status bits, Modbus register, historian, e-stop, thermal trip, normal band, latched and not acknowledged, wire tap, and evidence ID.
2. Each Glossary_Entry SHALL explain its term in one or two plain sentences of at most 40 words in total. Example: "rpm: Revolutions per minute. How many full turns a shaft makes in one minute."
3. Glossary_Entries SHALL be general. They SHALL name no Case 1 evidence ID, time, value or hypothesis label, and SHALL not link a term to one of the case's hypotheses. The Cause_Lines of 13.7 are not Glossary_Entries and live only on the Accuse page.
4. THE Top_Bar Glossary button SHALL open the Glossary_Panel. WHEN it opens, focus SHALL move into it; WHEN it closes (Escape, a close button), focus SHALL return to the button that opened it.
5. A Term_Button SHALL open a popover with that one Glossary_Entry, by keyboard or pointer, with the same focus rules as criterion 4. THE UI SHALL never make a Glossary_Entry reachable by hover alone.
6. Term_Buttons SHALL appear at least next to the glossary terms in Machine_Card labels, the Under_The_Hood sentence, the Logbook status bits, and the Clues page alarm-log heading.
7. Each Term_Button SHALL have the accessible name "What is <term>?" and be at least 24×24 CSS px.

### Requirement 18: Hints

**Priority: Must**

**User Story:** As a stuck player, I want to ask for a small nudge first and more help only if I need it, and to see honestly how much help I used, so that I can always finish without being handed the answer too early.

#### Acceptance Criteria

1. THE Top_Bar Hint button SHALL open a hint popover that shows the highest Hint_Tier opened so far for the current Hint_State and offers the next tier ("Another hint"). Tiers SHALL open in order: 1 nudge, 2 direction, 3 answer.
2. Tier 1 (nudge) SHALL give the method in general words, for example "Look for the reading that left normal first, not the loudest alarm."
3. Tier 2 (direction) SHALL point to a witness or a Page, chosen from the Hint_State.
4. Tier 3 (answer) SHALL ask for confirmation first ("This tells you the answer.") (R10). After confirmation, it SHALL name the hypothesis label and list, for each condition the checker needs, the candidate evidence IDs that the checker's results give at the Cursor for the Visible_Pins.
5. THE Hint text SHALL be chosen only from the Hint_State and Static_Text (R14). A Hint that refers to a case event or to a witness's change SHALL be shown only while that event's evidence is visible at the Cursor.
6. IF the evidence a Hint would point to is not visible at the Cursor, THEN THE Hint SHALL say "Not visible at this time. Return to <Known_End> and ask again.", with the time marked as Player_Time, and SHALL name no witness, value or event tied to later evidence.
7. Each Hint that refers to specific evidence SHALL show its evidence IDs as Evidence_Chips.
8. THE UI SHALL add each opened Hint_Tier to the Hint_Record, keep it in memory for the page session, and store with each accusation the Hint_Record at the moment of accusing. THE verdict SHALL show "Hints used: none" or "Hints used: <tiers in order>".
9. THE hint popover SHALL follow the focus rules of 17.4 and SHALL not cover the Replay_Deck.
10. FOR ALL Cursors c, Pin_Sets and Effective_Verdicts, the hint text and Evidence_Chips for each tier, chosen from the Ledger, SHALL equal those chosen from Truncated_Ledger(c), and SHALL contain no evidence ID of an entry with t > c (hint no-future property).
11. Examples (default seed): at Cursor 300 with no pins, no tier mentions belt speed, current, torque, a jam, or any value. At Cursor 660 with no pins, after confirmation tier 3 names "Conveyor jammed" and lists `EV-SPD-015611`, a current-rise ID and `EV-SPD-015610` as candidates.

### Requirement 19: Plain-language copy

**Priority: Must**

**User Story:** As a player, I want every word on screen to be short and plain, so that I understand what I see without an engineering background.

#### Acceptance Criteria

1. Every player-facing string on the Room_Screen, the Notebook, the Replay_Deck, the Foreman_Notes, the Hints and the Glossary_Panel SHALL come from `src/ui/copy.ts`.
2. A source test SHALL fail on any string literal rendered as player-facing text in `src/ui/room/**`, `src/ui/notebook/**` and `src/ui/onboarding/**` outside `copy.ts`.
3. Each sentence in Foreman_Notes, Hints and Glossary_Entries SHALL have at most 20 words, checked by a unit test over `copy.ts`.
4. Labels SHALL name things plainly first and technically second (for example "Belt speed" before "SPD · 40003"). Register numbers, signal codes and raw values SHALL appear only in Under_The_Hood, the Evidence_Detail and evidence IDs.
5. No string SHALL give safety advice or real-world maintenance instructions (A6).

### Requirement 20: No future knowledge anywhere in the room

**Priority: Must**

**User Story:** As a player, I want nothing in the room, the notebook, the deck, the guide or the hints to hint at what happens after the cursor, so that the investigation stays fair.

#### Acceptance Criteria

1. WHILE the Cursor is c, THE Room_Screen SHALL render nothing derived from an entry or wire-tap record with t > c: no text, attribute, accessible name or description, title, SVG coordinate, `data-*` value or Live_Region text. This covers the Notebook, the Replay_Deck, the Tick_Strip, the Backdrop, the Objective_Tracker, the Foreman_Notes, the Hints and the Glossary_Panel.
2. Playback SHALL reveal nothing ahead of the Cursor: no preview, prefetch into the DOM, or marker of a later second.
3. FOR ALL Cursors c (generated, plus the boundary cursors of `investigation-ui` 20.3) and all Room_Screen states reachable at c (Notebook open on each Page, Under_The_Hood open or closed, each Guide_Step, each Hint_Tier opened, Playback paused, the Scene showing or the Backdrop, and a Pin_Set holding Hidden_Pins), the Room_Screen DOM rendered from the Ledger SHALL equal the DOM rendered from Truncated_Ledger(c) (room truncation-equivalence property). It SHALL run with `numRuns` of at most 15, plus each boundary cursor once as an example, in its own `*.pbt.test.tsx` file.
4. FOR ALL generated action sequences (scrub, play, pause, timer ticks, open and close the Notebook, switch Page, pin, unpin, ask, ask the same witness again from the room or a Machine_Card at the same Cursor, open a Hint tier, advance the Guide, accuse, Reveal) and every resulting Cursor c, the DOM SHALL contain no evidence ID of an entry with t > c and no Future-only token (`investigation-ui` 20.4). The token list SHALL include every number format the UI shows, including the comma-grouped values of 9.3 (room no-future property, `numRuns` at most 15).
5. Player_Times (Known_End, Accusation_Cursor) SHALL be treated as in the `investigation-ui` design: marked `data-player-time`, scanned for evidence IDs and value tokens but not for Wall_Clock_Label tokens.
6. THE per-component no-future properties SHALL run at the project's normal `numRuns`: all of `investigation-ui` 20.6, plus 7.6 (Tick_Strip), 9.10 (Machines page), 18.10 (Hints), and one each for the Conversation_Log, the Foreman_Note text for each step, and the Backdrop.

### Requirement 21: Grounding, checker and offline rules

**Priority: Must**

**User Story:** As a player and as the budget owner, I want the new interface to keep every rule the old one kept, so that the game stays honest and free to play.

#### Acceptance Criteria

1. THE verdict SHALL come only from `check()`. THE Guide, the Hints, the Objective_Tracker and the Glossary SHALL compute no verdict and SHALL never say an accusation is right before a `supported` Effective_Verdict, except the tier 3 Hint after confirmation (R10).
2. THE UI SHALL show witness claims only with their evidence IDs, and only after validation (`investigation-ui` 11.4, 11.7).
3. THE full case, including the Guide, the Glossary and the Hints, SHALL be playable with Seance_Offline on, or with no endpoint, with no network request.
4. THE Guide, Hints, Glossary and Objective_Tracker SHALL make no network request and SHALL not call the narrator (R14).
5. THE coroner's report SHALL appear only after a `supported` verdict or an explicit Reveal (`investigation-ui` 15.3).
6. A wrong accusation SHALL show its contradicting or missing evidence, and SHALL never be silently corrected by the Guide or a Hint.

### Requirement 22: Keyboard and screen reader

**Priority: Must**

**User Story:** As a keyboard or screen-reader user, I want to play, question, pin and accuse in the room without a mouse, so that the game is fully mine too.

#### Acceptance Criteria

1. Every function needed to finish the Guide and solve Case 1 (dismiss the Cold_Open, every deck control, open and close the Notebook, switch Pages, select and question a witness from the room and from the Witnesses page, open evidence, pin, unpin, open a Term_Button and the Glossary_Panel, open each Hint tier, skip the Guide, choose a hypothesis, accuse, Reveal, use the Menu) SHALL work by keyboard alone with a visible focus indicator.
2. THE tab order SHALL be: Top_Bar, Room_Witness_Control, Foreman_Note (while shown), Notebook (while open), Replay_Deck.
3. THE Room_Screen SHALL have no keyboard trap except inside an open modal dialog that Escape closes.
4. Escape SHALL close the innermost open layer first: a dialog, then a popover (glossary, hint, Menu), then the Notebook.
5. THE canvas SHALL stay hidden from assistive technology (`investigation-scene` 7.6), and the Backdrop drawing SHALL be hidden from it except its Hotspots.
6. THE UI SHALL announce through Live_Regions: new replies, answers shown again instead of a repeated question (2.2), Guide_Steps, hidden-pin notices, pauses (6.6) and verdicts. It SHALL not announce every Cursor change, and SHALL not announce the same text twice.
7. Interactive targets SHALL be at least 24×24 CSS px (WCAG 2.2, 2.5.8).
8. THE UI SHALL never convey alarm state, band status, verdict, pin state, Playback_State, the selected Page or the Guide_Highlight by colour alone.

### Requirement 23: Motion and flash safety

**Priority: Must**

**User Story:** As a player sensitive to motion or flashing, I want the room to be safe and still when I ask, so that the atmosphere never harms me.

#### Acceptance Criteria

1. THE Room_Screen SHALL never show more than three Flashes in any one-second period, across the Scene, the Backdrop, the Tick_Strip, the Guide_Highlight and the theme, including during 16x Playback and fast scrubbing back and forth across 605.
2. WHILE motion is reduced, THE UI SHALL disable every animation and transition it owns (Notebook open and close, Page changes, the Guide_Highlight, popovers), and the Scene SHALL behave as `investigation-scene` 9.3 requires. Playback SHALL still work (6.9).
3. THE Notebook open and close and Page changes SHALL take at most 200 ms when motion is not reduced.

### Requirement 24: Layout and viewport

**Priority: Must**

**User Story:** As a player on an ordinary laptop, I want the room, notebook and deck to fit my screen, so that I never scroll sideways.

#### Acceptance Criteria

1. WHILE the viewport is 1280×720, THE Room_Screen SHALL fit without horizontal scroll, with the Top_Bar at most 48 px high and the Replay_Deck at most 120 px high.
2. WHILE the viewport is 1280 px wide or more, THE open Notebook SHALL take its own grid column on the right, between the Top_Bar and the Replay_Deck, at most 50% of the viewport width. THE Room_View SHALL take the remaining width, and nothing SHALL cover it (2.5).
3. WHILE the viewport is 1024 to 1279 px wide, THE open Notebook MAY cover the full Room_View width, and THE Replay_Deck and the Top_Bar SHALL stay visible and usable.
4. WHILE the viewport is 1024 px wide, every control SHALL be usable without horizontal scroll.
5. Notebook Pages SHALL scroll vertically inside the Notebook. THE Room_Screen itself SHALL not scroll.

### Requirement 25: Performance

**Priority: Must**

**User Story:** As a player on an ordinary laptop, I want playback and scrubbing to stay smooth with the notebook open, so that watching the night feels live.

#### Acceptance Criteria

1. THE Must budgets of earlier specs SHALL still hold: `investigation-ui` 21 (precomputed index, no full Ledger rescan per Cursor change, cursor-independent parts do not re-render) and `investigation-scene` 10.
2. THE UI SHALL apply at most one Cursor update per animation frame, from Playback and from dragging alike.
3. A Cursor change SHALL not re-render the Top_Bar, the Glossary_Panel, the Menu, or a closed Notebook.
4. THE Backdrop SHALL be drawn once per Model change, never per animation frame.

### Requirement 26: Scope and boundaries

**Priority: Must**

**User Story:** As the maintainer, I want this spec to change only the UI and the scene's framing, so that the simulation, the engine and the server stay untouched and proven.

#### Acceptance Criteria

1. THIS spec SHALL own `src/ui/room/**`, `src/ui/notebook/**` and `src/ui/onboarding/**`, and MAY change any other file in `src/ui/**`, `src/main.tsx` and `index.html` to build the Room_Screen.
2. In `src/scene`, THIS spec MAY change only: the camera presets and lights-out visibility constants in `look.ts` (R12); `Scene.tsx` and `scene.css` for full-bleed layout and the Witness_List's position; the hit boxes in `witness-parts.ts`; scene tests that assert those values; and new framing test files (R13). `Scene.tsx` also gains the `onUnavailable` call (R11, confirmed by the player).
3. THIS spec SHALL not change `src/sim`, `src/engine`, `src/data`, `api` or `scripts`.
4. THE dependency rules of `structure.md` SHALL hold: `src/ui` loads `src/scene` only lazily, and `src/scene` imports nothing new from `src/ui` beyond `import type` from `src/ui/scene-model.ts`.
5. THIS spec SHALL add no runtime or dev dependency (A4).
6. `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario` and `npm run build` (including `check-bundle`) SHALL pass.

### Requirement 27: Test migration and new tests

**Priority: Must**

**User Story:** As the team, I want the old tests carried over to the new shell and new tests for the room, so that nothing the old layout proved is lost.

#### Acceptance Criteria

1. Every existing test in `src/ui` that asserts the old panel layout SHALL be rewritten for the Room_Screen. THE design SHALL list each such file with what replaces it. No test file SHALL be deleted without a listed replacement.
2. Every existing property test (all `*.pbt.test.ts(x)` in `src/ui` and `src/scene`, including the no-future properties and the scene truncation property) SHALL be kept, and adapted only where a component's props or the shell change. THE number of property tests SHALL not go down.
3. THE keyboard-only solve (`case-1.solve.scenario.test.tsx`) SHALL be rewritten for the room, with Seance_Offline on and a `fetch` stub that fails the test if called. It SHALL: dismiss the Cold_Open; skip the Guide; open the Accuse page and accuse "Motor overheated" at 660 and see "CONTRADICTED"; use the deck to reach 370 and pin The Belt's reading on the Machines page (`EV-SPD-015610`); step to 371 and pin `EV-SPD-015611`; step to 380 and pin `EV-STS-015620-B1` from the alarm-log Printouts; question a witness from the room's witness control and read the reply; accuse "Conveyor jammed" and see "SUPPORTED"; and find the coroner's report steps.
4. A second `*.scenario.test.tsx` SHALL complete all seven Guide_Steps and the closing note with keyboard input only, from the Cold_Open, using the Backdrop (no WebGL), offline, and SHALL end with a SUPPORTED verdict. In order, it SHALL: acknowledge step 1; rewind, choose 16x and play (step 2), then pause; open the Notebook (step 3); move the Cursor with the deck so that step 4 completes by its rule (15.1); question a witness from a Hotspot and read the reply (step 5); pin a reading (step 6); gather the three pins of 27.3 and accuse "Conveyor jammed" (step 7).
5. Unit or component tests SHALL cover: each deck control; Playback with fake timers (speeds, stop at 900, pause on each Manual_Cursor_Action, pause when hidden); the Tick_Strip examples; the Machines examples; the Conversation_Log hiding and its 20-exchange limit; a repeated Room_Witness_Control, Hotspot or Machine_Card "Ask" at the same Cursor sending no Question and showing the existing exchange (2.2); pin from each place of 12.4; the Notebook focus rules; the side-by-side layout at 1280 px and the covering layout below it; each Guide_Step's completion and highlight target; Skip and Replay of the Guide; Guide_Progress with storage that throws and with an invalid stored value; the Glossary_Panel and Term_Button focus rules; each Hint tier, the tier 3 confirmation and the Hint_Record on the verdict; the Cause_Lines (13.7–13.11); the Backdrop Hotspots and the fallback focus target.
6. Each property named in Requirements 6, 7, 9, 18 and 20 SHALL be a fast-check test in a `*.pbt.test.ts(x)` file that prints the failing seed.

### Requirement 28: Manual check

**Priority: Must**

**User Story:** As the team, I want one recorded look at the room in a real browser, so that we know the framing and readability work where tests cannot see.

#### Acceptance Criteria

1. On the reference laptop (A1), a person SHALL check and record: the line is centred at 1280×720 and 1024×768, and at 1280×720 with the Notebook open beside it; opening and closing the Notebook resizes the Scene without a visible stall; every part can be picked out at Cursor 660 with the lights out, including the wall note and the clipboard; the Witness_List covers no part with the Notebook open; the Backdrop appears with WebGL disabled and the case is solvable; Playback at 1x, 4x and 16x looks smooth with the Notebook on the Machines page; Reduce_Effects stops every animation; and no flashing exceeds 23.1.
2. THE result, with browser and GPU, SHALL be recorded in `docs/kiro-log.md`.

### Requirement 29: Should · Room extras

**Priority: Should**

**User Story:** As a player, I want the room to adapt a little more to what I am doing, so that it feels more alive.

#### Acceptance Criteria

1. Removed: covered by side-by-side layout.
2. WHERE built, THE Backdrop SHALL show the lights off and the beacon lit from `lightsOn` and `beaconOn` as static states, within 23.1.
3. WHERE built, THE Menu SHALL offer a "3D view" switch that shows the Backdrop instead of the Scene, stored like the Reduce_Effects preference.
4. WHERE built, a "Show labels" switch SHALL show each witness name next to its part in the Scene, as DOM text positioned from the hit boxes, within the scene scope of 26.2.

### Requirement 30: Should · Deck extras

**Priority: Should**

**User Story:** As a player, I want small deck conveniences, so that watching the night takes less effort.

#### Acceptance Criteria

1. WHERE built, a "Stop at alarms" switch SHALL pause Playback when the Cursor reaches the t of an alarm entry.
2. WHERE built and sound is on, Playback SHALL play a soft tape sound, off by default.
3. WHERE built, the Tick_Strip SHALL also mark shift notes with t ≤ Cursor, with a distinct shape and label, under the rules of Requirement 7.

### Requirement 31: Should · Notebook extras

**Priority: Should**

**User Story:** As a player, I want the notebook to feel like paper and remember more, so that it is pleasant to use.

#### Acceptance Criteria

1. Moved to 11.7.
2. WHERE built, Pages SHALL look like notebook paper (ruled lines, a binding edge), within 8.10.
3. WHERE built, THE last active Page and the Under_The_Hood state SHALL be stored like the Reduce_Effects preference.

### Requirement 32: Should · Onboarding extras

**Priority: Should**

**User Story:** As the team, I want proof that a newcomer can learn the game alone, and a clearer pointer during the guide, so that onboarding really works.

#### Acceptance Criteria

1. WHERE run, one person who has not played Ghost Shift SHALL complete the Guide and try to solve the case without outside help. Where they got stuck, and their time to the first accusation, SHALL be recorded in `docs/kiro-log.md`.
2. WHERE built and motion is not reduced, THE Guide_Highlight MAY dim the rest of the Room_Screen, keeping every control operable and text contrast within `investigation-ui` 17.2.

### Requirement 33: Should · Quality budgets

**Priority: Should**

**User Story:** As the team, I want measured numbers for the new shell, so that it is proven light on a judge's laptop.

#### Acceptance Criteria

1. THE initial JavaScript for the Room_Screen, without the scene chunk, SHALL stay under 250 KB gzip (`investigation-ui` 26.2).
2. WHILE Playback runs at 16x with the Notebook on the Machines page and the Scene visible, at least 95% of frames SHALL take at most 16.7 ms on the reference laptop, from a Chrome performance trace.
3. THE Room_Screen SHALL reflow without loss of content at 200% browser zoom, with the Notebook covering the Room_View and the Room_Witness_Control still reachable.
4. THE results of 33.1–33.3 SHALL be recorded in `docs/kiro-log.md`.

## Priority summary

| Priority | Requirements |
|---|---|
| Must | 1 Room screen and top bar · 2 The shed · 3 Camera framing and lights-out readability · 4 2D backdrop · 5 Replay deck · 6 Real-time playback · 7 Event tick strip · 8 Notebook · 9 Machines page · 10 Under the hood · 11 Witnesses page · 12 Clues page · 13 Accuse page · 14 Objective tracker · 15 Guide steps · 16 Guide behaviour and progress · 17 Glossary · 18 Hints · 19 Plain-language copy · 20 No future knowledge · 21 Grounding, checker and offline rules · 22 Keyboard and screen reader · 23 Motion and flash safety · 24 Layout and viewport · 25 Performance · 26 Scope and boundaries · 27 Test migration and new tests · 28 Manual check |
| Should | 29 Room extras · 30 Deck extras · 31 Notebook extras · 32 Onboarding extras · 33 Quality budgets |

Suggested cut order inside the Should group, first to go: 29.4 → 30.2 → 31.2 → 30.3 → 31.3 → 29.3 → 30.1 → 29.2 → 32.2 → 33 → 32.1. (29.1 and 31.1 are no longer Should items.) The first-time player check (32.1) goes last, because it is the direct test of the player's second complaint.
