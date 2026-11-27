# Requirements Document: room-simplification

## Introduction

The investigation room works, but a player still meets too many things at once. The Top_Bar carries four buttons beside the objective. The Replay_Deck carries ten controls, a switch, a second row of note ticks and a key list. The Notebook has four tabs, and two of them (Machines and Witnesses) repeat what the room already shows: each machine appears as a card with its own Pin and Ask buttons, and the same witness appears again in a witness list. Below the shed runs a horizontal Witness_List strip that repeats the seven machines as buttons.

This spec makes **the room the game**. The player clicks a machine in the shed and one panel for that machine opens: its reading, its conversation and its ask box. The Top_Bar shrinks to the objective, the "Simulated incident" badge, the narrator status, a Notebook button and a Menu button. The Replay_Deck keeps play/pause, one speed button, the Track with its alarm ticks and the clock. The Notebook keeps two tabs, Clues and Accuse. The Guide is rewritten for the new controls.

No capability of the game is removed. Everything that leaves the screen moves into the Menu, behind a keyboard shortcut, or into the one witness panel.

Every requirement is **Must**. Ground truth: `product.md`, `tech.md`, `structure.md`, `register-map.md`, `grounding.md`, `#case-1`, and the specs `investigation-ui`, `investigation-scene` and `investigation-room`.

### Decisions already made by the player (not reopened)

- **S1 · Top_Bar** holds the Objective_Tracker, the "Simulated incident" badge (safety copy, kept), the narrator status, the Notebook button and the Menu button, and no other button. Hint, Glossary, Keys, Replay the guide and the settings move into the Menu. *(The advisor placed the Notebook button here, next to Menu.)*
- **S2 · One Witness_Sheet.** Selecting a machine part in the room, by pointer or keyboard, opens one panel for that witness. It holds the plain-language reading with a sparkline, the conversation and ask box, and one Pin action per reading. The raw Modbus wire tap stays inside it as a collapsed disclosure. It replaces the Notebook's Machines and Witnesses tabs and the per-card Pin and Ask buttons.
- **S3 · No Witness_List strip.** All seven witnesses stay reachable by keyboard, with visible labels on focus and hover.
- **S4 · Replay_Deck** shows play/pause, the Track with alarm ticks, one speed button that cycles 1x, 4x and 16x, and the clock. Step ±1 s, start/end, previous event and stop at alarms stay as keyboard shortcuts and are listed in the Menu's Keys sheet. Stop at alarms also becomes a Menu setting.
- **S5 · Notebook** has two tabs: Clues (pinned evidence, alarm log, shift notes) and Accuse (report, verdict, coroner's report).
- **S6 · Guide** keeps seven steps, rewritten for the new controls. Each step still waits for the real action.
- **S7 · Visual pass.** One type scale, fewer borders, one clear primary action per surface. The dark PSX palette stays.
- **S8 · Reuse.** `use-playback.ts`, `room-ask.ts`, `objective.ts` and `src/ui/panels/charts` stay. `src/sim` and `src/engine` do not change.

### Relation to earlier specs

Every requirement of `investigation-ui`, `investigation-scene` and `investigation-room` stays in force unless the table below replaces it.

| Earlier criterion | What happens to it here |
|---|---|
| `investigation-room` 1.3, 1.4 (Top_Bar and Menu contents) | Replaced by Requirement 1 |
| `investigation-room` 2.2 (room ask opens the Notebook on Witnesses) | Replaced by Requirement 3.1: it opens the Witness_Sheet. The ask rule itself (one `observe` Question per witness and Cursor, `roomAskDecision`) is unchanged |
| `investigation-room` 2.5, 8.2, 24.2, 24.3 (Notebook beside or over the room) | Apply to the Witness_Sheet and the Notebook alike (Requirement 10) |
| `investigation-room` 5.2, 5.6, 5.7, 5.10 (deck controls, Jump button, Speed group, key line) | Replaced by Requirements 5 and 6 |
| `investigation-room` 7 (Tick_Strip) | Kept for alarm ticks. The shift-note tick row (`investigation-room` Should 30.3) is removed (Requirement 5.5) |
| `investigation-room` 8.3, 8.8, 8.9 (four Pages, panels per Page) | Replaced by Requirement 7 |
| `investigation-room` 9, 10, 11 (Machines page, Under_The_Hood, Witnesses page) | Move into the Witness_Sheet (Requirement 3). The Conversation_Log rules of 11.2 to 11.10 hold unchanged |
| `investigation-room` 12.1 (Clues page includes the event list) | The event list leaves the Clues page (Requirement 7.2) |
| `investigation-room` 12.4 (Pin_Control wherever an entry can be pinned) | Narrowed by Requirement 3.4: no Pin_Control inside the wire tap, one per reading |
| `investigation-room` 15.1, 16.4 (seven steps, highlight targets) | Replaced by Requirement 8 |
| `investigation-room` 18.1 (Hint button in the Top_Bar), 17.4 (Glossary button) | The same popovers open from the Menu (Requirement 1.4) |
| `investigation-room` 22.2 (tab order) | Replaced by Requirement 11.5 |
| `investigation-room` Should 30.1 (Stop at alarms switch on the deck) | Moves to the Menu and the `A` key (Requirement 6.4) |
| `investigation-room` Should 31.3 (stored Page and Under the hood) | The stored Page values become `clues` and `accuse`. The Under the hood flag keeps its key and now belongs to the Witness_Sheet (Requirement 7.1, design D12) |
| `investigation-scene` 7.3 (Witness_List "over or beside the canvas", visible) | The list stays in the DOM, one tab stop, but is visually collapsed until a button has focus or a part is hovered (Requirement 4) |
| `investigation-ui` 17.2 and 17.3 | Every colour pair stays a named token covered by the contrast test |

## Assumptions

1. **A1 · Reference laptop and browsers.** As in `investigation-room` A1 and A5.
2. **A2 · Room sizes.** The framing numbers measured in `investigation-room` design A7 hold, because this spec keeps the Top_Bar at 48 px and brings the deck to at most 120 px, the figure A7 used. The Room_View sizes are 1280×552 and 1024×600 with nothing open, 640×552 with a panel beside it at 1280 px, and 640×480 with the 72 px Foreman_Note row as well. The 34 px Witness_List row of the current build goes, so the canvas is taller than A7's.
3. **A3 · English only**, system fonts only, no new runtime or dev dependency.
4. **A4 · No safety content** in any new or changed string.
5. **A5 · Not yet measured.** The deck height, the Tab-stop count and the border count of the current build are measured in tasks 1.1 and 12.x, not assumed here.

## Glossary

Terms of the three earlier specs keep their meaning: Ledger, Cursor, Known_End, Visible_Evidence, Future_Entry, Truncated_Ledger(c), Static_Text, Pin_Set, Visible_Pins, Pin_Control, Evidence_Chip, Evidence_Detail, Observe_Exchange, Conversation_Log, Plain_Reading, Sparkline, Under_The_Hood, Printout, Incident_Report, Objective_Tracker, Guide, Guide_Step, Foreman_Note, Guide_Highlight, Hotspot, Backdrop, Room_Witness_Control, Replay_Deck, Track, Tick_Strip, Big_Clock, Playback, Manual_Cursor_Action, Menu, Player_Time, Live_Region, Reduced_Motion, Reduce_Effects.

- **Witness_Sheet**: The one panel for the selected witness. It opens beside the Room_View (or over it below 1280 px) and holds the Reading_Section, the Conversation_Log, the Ask_Box and the Under_The_Hood disclosure.
- **Reading_Section**: The top block of the Witness_Sheet. For a sensor witness it is the Plain_Reading, the normal range, the Sparkline and one Pin_Control. For The Logbook it is the four status bits. For The Day Shift and The Night Watch it is that witness's shift notes.
- **Ask_Box**: The quick-question buttons, the free-text field and the one "Ask" button of the Witness_Sheet.
- **Side_Panel**: Either the Witness_Sheet or the Notebook. At most one is open at a time.
- **Narrator_Status**: The plain text in the Top_Bar that says whether witnesses speak from the live model or from offline testimony.
- **Notebook_Button**: The one button that opens and closes the Notebook. It sits in the Top_Bar, just before the Menu button.
- **Speed_Button**: The deck button that shows the current speed and cycles to the next one.
- **Deck_Shortcut**: A key that works while focus is inside the Replay_Deck and never in a text field.
- **Keys_Sheet**: The Menu's Keys dialog.
- **Type_Scale**: The six named font sizes of Requirement 9.1.
- **Primary_Action**: The single filled button of a surface (Requirement 9.3).
- **Surface**: One of the Replay_Deck, the Witness_Sheet, a Notebook page, or the Foreman_Note.
- **Tab_Stop**: One element that Tab reaches, with a roving group counted as one.

## Requirements

### Requirement 1: Top bar and Menu

**User Story:** As a player, I want a top bar that tells me my goal and where the game stands and holds one place for everything else, so that I am not looking at four buttons I rarely need.

#### Acceptance Criteria

1. THE Top_Bar SHALL contain exactly these items, in this order: the Objective_Tracker, the "Simulated incident" badge, the Narrator_Status, the Notebook_Button and the Menu button. The banner SHALL hold exactly two buttons, Notebook and then Menu, and no other button, link or control.
2. THE Narrator_Status SHALL be plain text, not a control and not a Live_Region. It SHALL read "Séance offline" while Seance_Offline is on, "Séance live" while it is off and the endpoint is available, and "Séance unreachable: offline testimony" while it is off and the endpoint is not available (as `investigation-ui` 12.5 words it).
3. THE "Simulated incident" text SHALL stay visible on every view of the Room_Screen, with every Side_Panel open or closed, as `investigation-ui` 1.2 requires.
4. THE Menu SHALL open as a non-modal popover from the Menu button. It SHALL hold two groups. **Help**: Hint, Glossary, Keys, Replay the guide. **Settings**: Séance offline, sound (only when the browser can play sound), Reduce effects, 3D view, Stop at alarms, Replay cold open, About. It SHALL also hold a "Close menu" button.
5. WHEN the player activates Hint or Glossary in the Menu, THE UI SHALL close the Menu and open that popover. The popover SHALL keep every rule it had (`investigation-room` 17.4, 18.1, 18.9): focus moves into it, Escape closes it, and focus returns to the Menu button.
6. WHEN the player activates Keys, THE UI SHALL open the Keys_Sheet as a modal dialog. WHEN the player activates Replay the guide, THE Guide SHALL restart at step 1 and keep the case state (`investigation-room` R7).
7. THE Menu SHALL close with Escape or its close button, and focus SHALL return to the Menu button. THE Menu SHALL never cover the Replay_Deck (`investigation-room` 18.9).
8. THE Top_Bar SHALL be 48 px high at most at 1280 px width, and THE Objective_Tracker SHALL shorten itself with an ellipsis, keeping the full text as its accessible name (`investigation-room` 14.7).
9. A Cursor change SHALL not re-render the Top_Bar (`investigation-room` 25.3).

### Requirement 2: Notebook button

**User Story:** As a player, I want one obvious place to open my notebook, so that it is not lost now that the top bar is short.

#### Acceptance Criteria

1. THE Top_Bar SHALL show one Notebook_Button, labelled "Notebook", immediately before the Menu button, while the phase is `investigation`. It SHALL have `aria-expanded` and `aria-controls` for the Notebook region, and it SHALL stay visible while the Notebook or the Witness_Sheet is open.
2. WHEN the player activates it, THE UI SHALL open the Notebook (and close the Witness_Sheet), or close the Notebook if it is open.
3. THE Notebook_Button SHALL be the first Tab_Stop of the Top_Bar and the Menu button the second.
4. The cold open SHALL show no Notebook_Button.

### Requirement 3: Witness sheet

**User Story:** As a player, I want to click a machine and get one panel about it, with what it measured, what it says and a place to ask more, so that I never hunt through tabs for the same witness.

#### Acceptance Criteria

1. WHEN the player activates a Room_Witness_Control (a scene part, a scene Witness_List button or a Backdrop Hotspot), THE UI SHALL select that witness, open the Witness_Sheet for it, close the Notebook, and apply the room ask of `investigation-room` D24 unchanged: send one `observe` Question at the Cursor only when the witness has no Observe_Exchange and no pending `observe` Question at this Cursor, otherwise show the existing exchange and announce once that the answer is already shown. Focus SHALL stay on the control the player used.
2. THE Witness_Sheet SHALL be a region named "Witness: <witness name>" with a heading, and SHALL hold, in this order: a header with the witness name, a plain source line (`copy.source`) and a Close button; the Reading_Section; the Conversation_Log; the Ask_Box; the Under_The_Hood disclosure.
3. THE Reading_Section SHALL be:
   1. For The Drive, The Stator, The Belt and The Bearing: the Plain_Reading at the Cursor in the form "<short name>: <value> <unit>, <band status>" with a band shape (● ▲ ▼), the normal range, the Sparkline (the existing `SignalChart` in `sparkline` mode), and one Pin_Control for the sample at the Cursor. The Stator and The Bearing SHALL also have a "Last 8 hours" disclosure with the existing `TrendChart`.
   2. For The Logbook: the four status bits in words, each "on" or "off" as text with a shape, the "LATCHED · NOT ACKNOWLEDGED" tag with "Nobody acknowledged this warning." while the torque-warning bit is set, Term_Buttons as before, and one Pin_Control for the status sample.
   3. For The Day Shift and The Night Watch: that witness's shift notes with t ≤ Cursor, quoted verbatim with author, ID and time, one Pin_Control per note. WHEN none is visible, it SHALL show "No note from this witness yet."
4. THE Witness_Sheet SHALL offer exactly one Pin_Control per reading: one for a sensor sample, one for the status sample, one per shift note. THE Under_The_Hood disclosure SHALL contain no Pin_Control. Evidence_Chips in replies keep their own Pin_Control, because a chip cites an entry and is not a reading.
5. THE Conversation_Log SHALL hold every rule of `investigation-room` 11.2 to 11.10 for the selected witness: the question, "asked at <time>", the reply with its Evidence_Chips, UNSUPPORTED stamp and source line, "Later conversation is hidden." once, up to 20 exchanges, "Waiting for <name>…" while pending, plain text only, free text in memory only.
6. THE Ask_Box SHALL show the quick-question buttons (the existing intents), the free-text field with its 200-character limit and count, and one "Ask" button that submits the field. An Ask_Box action always sends a Question. Only the room activation of 3.1 reuses an exchange.
7. THE Under_The_Hood disclosure SHALL be collapsed by default and be a button with `aria-expanded`. WHILE expanded, it SHALL show the plain sentence "These are the raw bytes the historian read from the PLC at this second." with Term_Buttons for historian, PLC and Modbus register, then the existing `WireTapPanel` for the poll at the Cursor (and the Modbus probe where built). Its state SHALL be kept for the session and stored under the existing key (`investigation-room` Should 31.3).
8. THE Close button and Escape (while focus is inside the Witness_Sheet and no dialog or popover is open) SHALL close it, and focus SHALL return to the Room_Witness_Control of that witness. WHEN the player activates another Room_Witness_Control while it is open, THE Witness_Sheet SHALL switch to that witness in place.
9. THE Witness_Sheet SHALL update on every Cursor change, including during Playback, and SHALL announce nothing on a Cursor change.
10. FOR ALL Cursors c in [0, 900] and all seven witnesses, the Witness_Sheet rendered from the Ledger SHALL equal the one rendered from Truncated_Ledger(c), and SHALL contain no evidence ID, value, time or wire-tap record of an entry with t > c (sheet no-future property).
11. Examples (default seed): at Cursor 370 The Belt's sheet reads "Belt: 1,197 rpm, normal" with one Pin_Control for `EV-SPD-015610`; at 371 it reads "below normal" with one for `EV-SPD-015611`; at 380 The Logbook's sheet shows "Torque warning: on" and "LATCHED · NOT ACKNOWLEDGED"; at 300 The Night Watch's sheet shows "No note from this witness yet."; at 340 it shows `EV-NOTE-2`; The Day Shift's sheet shows `EV-NOTE-1` at every Cursor.

### Requirement 4: Room witness controls without the strip

**User Story:** As a keyboard user, I want to reach every machine in the room and see which one I am on, so that removing the button strip does not remove my way in.

#### Acceptance Criteria

1. THE Scene SHALL give its canvas the full height of the Room_View. The Witness_List SHALL take no row, height or width in the layout, and SHALL cover no witness part at any size.
2. THE Scene's Witness_List SHALL stay in the DOM as one toolbar and one Tab_Stop with Arrow, Home and End keys, Enter and Space activating, one button per witness in the order of `investigation-scene` 7.1, `aria-pressed` true only for the selected witness, each named "<witness name>, <part>" (`investigation-scene` 7.3 and 7.5 otherwise unchanged). Its buttons SHALL be visually collapsed (readable by assistive technology, with no visible box) until they have keyboard focus or the pointer is over their part.
3. WHEN a Witness_List button has keyboard focus, or the pointer is over a scene part or Hotspot, THE Room_View SHALL show one visible label with the witness name and the part, with a visible focus indicator that meets `investigation-ui` 17.2. The label SHALL sit at the bottom-left of the Room_View and cover no witness part (`investigation-room` design A7 measured at least 120 px of empty floor at the bottom of the view with this camera; the manual check of Requirement 14 confirms it). The Scene's existing outline on the focused or hovered part stays.
4. THE Backdrop Hotspots SHALL stay one Tab_Stop with the same keys. Their name tags SHALL be visible only while the Hotspot has focus, is hovered or is selected. Each Hotspot SHALL keep a visible outline at rest, so a pointer user can find it, and SHALL be at least 24×24 CSS px.
5. FOR the seven witnesses, in the scene and in the Backdrop, WHEN the control is focused and Enter or Space is pressed, THE UI SHALL do what 3.1 requires.
6. WHEN a Guide_Step highlights a witness (Requirement 8), THE Room_View SHALL show the static dashed frame inside its own edge and the text tag, never colour alone and never over a part.
7. WHEN the Scene reports it is unavailable while focus is in its Witness_List, focus SHALL land on the Hotspot of the selected witness (`investigation-room` 4.8), unchanged.

### Requirement 5: Replay deck

**User Story:** As a player, I want a tape deck with play, one speed button, the timeline and the clock, so that I can watch the night without learning ten controls.

#### Acceptance Criteria

1. THE Replay_Deck SHALL offer exactly these interactive items: the Play/Pause button, the Speed_Button, the Track and its alarm ticks. It SHALL show the Big_Clock and the fixed window "01:50:00–02:05:00". It SHALL contain no Rewind, Step, Jump, Previous event, Speed group or Stop-at-alarms control.
2. THE Speed_Button SHALL show the current speed as text ("1x", "4x" or "16x") and SHALL cycle 1x → 4x → 16x → 1x when activated. Its accessible name SHALL state the current speed and the next one. The speed SHALL persist while paused and SHALL follow `investigation-room` 6.8 while playing.
3. THE Play/Pause button SHALL keep its text and glyph rules (`investigation-room` 5.5, R5): "Play", "Pause", or "End of tape" and disabled at Cursor 900.
4. THE Track SHALL keep every Scrubber behaviour of `investigation-ui` 4.2, 4.3, 4.5 and 4.7, and SHALL keep its alarm ticks under the rules of `investigation-room` Requirement 7 (only ticks with t ≤ Cursor, shape plus label, one Tab_Stop with arrows, activating pauses and jumps).
5. THE Replay_Deck SHALL show no shift-note tick row. Shift notes stay on the Clues page and in The Day Shift and The Night Watch sheets.
6. THE Replay_Deck SHALL be at most 120 px high at 1280×720 and at 1024×768, in one row of controls over the Track, with no inner scroll.
7. THE Playback rules of `investigation-room` Requirement 6 SHALL hold unchanged (one second at a time, pause on every Manual_Cursor_Action, pause when the document is hidden, stop at 900, one Cursor update per frame). `use-playback.ts` SHALL not change.
8. THE visible key list line of the old deck SHALL go. The Track SHALL keep a visually hidden description of the shortcuts for assistive technology.
9. WHEN the stop-at-alarms setting is on, THE deck SHALL show the plain text "Stops at alarms" beside the clock. It SHALL show nothing while the setting is off.

### Requirement 6: Shortcuts and the Keys sheet

**User Story:** As a keyboard user, I want every control that left the deck to stay one key away, so that the plain deck costs me nothing.

#### Acceptance Criteria

1. Every Track key of `investigation-ui` 4.2 to 4.5 SHALL work as before while the Track has focus.
2. WHILE focus is on any control inside the Replay_Deck (Play/Pause, the Speed_Button, the Track, an alarm tick) and not in a text field, THE following Deck_Shortcuts SHALL work. Each SHALL cause the action of the control it replaces:

   | Key | Action | Replaces |
   |---|---|---|
   | ← and → | Cursor −1 s and +1 s | the step buttons |
   | Shift with ← or → | Cursor −10 s and +10 s | – |
   | Page Up and Page Down | Cursor +60 s and −60 s | – |
   | Home and End | Cursor 0 and 900 | the Rewind button |
   | [ | previous event | the Previous event button |
   | J | jump to Known_End | the Jump to Known_End button |
   | A | stop at alarms on or off | the Stop at alarms switch |
   | K, and Space on the Track | play or pause | – |

   Space and Enter on a button SHALL keep activating that button.
3. Each Deck_Shortcut SHALL go through the same actions as before, so every cursor rule applies: Manual_Cursor_Action pauses Playback first, and `knownEndJump` never passes Known_End.
4. THE Menu's Stop at alarms switch and the `A` key SHALL set the same state (`playback.stopAtAlarms`). Each change SHALL be announced once in the polite Live_Region ("Stop at alarms on" or "Stop at alarms off").
5. THE Keys_Sheet SHALL list every key of 6.2, the Track keys and "Escape: close the open window", in the plain words of `copy.ts`.
6. Deck_Shortcuts SHALL not work while focus is outside the Replay_Deck or in a text field (`investigation-room` R6).

### Requirement 7: Notebook

**User Story:** As a player, I want a notebook that holds my case file and my report, so that it has one job.

#### Acceptance Criteria

1. THE Notebook SHALL have two tabs, in this order: "Clues (<n>)", with n the number of Visible_Pins, and "Accuse". It SHALL open on the last active tab in the session and on Clues the first time. A stored Page value other than `clues` or `accuse` (including the old `machines` and `witnesses`) SHALL read as nothing stored.
2. THE Clues tab SHALL show, in this order: the pinned clues (`EvidenceBoard`, with its hidden-pin notice, Unpin buttons and Delete key), the alarm log as Printouts (`AlarmLog`), and the shift notes as Printouts (`NotesPanel`). It SHALL show no events list.
3. THE Accuse tab SHALL show the Incident_Report, the verdict and the coroner's report as `investigation-room` Requirement 13 defines them, unchanged, including the Cause_Lines, the plain verdict sentence and the Hint_Record line. The room SHALL hold exactly one "Accuse" button.
4. THE Notebook SHALL hold no Ask button, no Machine card and no witness list.
5. THE Notebook SHALL stay non-modal, SHALL keep its focus rules (`investigation-room` 8.4: focus to the active tab on open from the Notebook_Button, back to it on close) and SHALL close with Escape when no inner layer is open.
6. WHEN the Notebook opens, THE Witness_Sheet SHALL close. WHEN the Witness_Sheet opens, THE Notebook SHALL close. FOR ALL action sequences, the Notebook and the Witness_Sheet SHALL never both be open (side-panel property).
7. Notebook pages SHALL scroll vertically inside the panel. The Room_Screen itself SHALL not scroll (Requirement 10).

### Requirement 8: Guided first case, rewritten

**User Story:** As a first-time player, I want the foreman to point at the controls that exist, in the order I will use them, so that the guide teaches the game I am actually playing.

#### Acceptance Criteria

1. THE Guide SHALL have these seven Guide_Steps, in this order. Each step completes only on its real action, never by a timer, and never by Playback (`investigation-room` 16.3). The texts below give the meaning; the final wording is in design § Copy plan within the rules of `investigation-room` Requirement 19.

   | # | Title | The foreman says (meaning) | Completes when | Guide_Highlight on |
   |---|---|---|---|---|
   | 1 | What happened | Line 3 stopped in the night. Nobody saw it. Find out why from what the machines recorded. | The player activates "Got it" | "Got it" |
   | 2 | Play the replay | The deck replays the night like a tape. Click the left end of the track to rewind. Press the speed button until it shows 16x, then press Play. | Playback starts | the Track, the Speed_Button and Play |
   | 3 | The loudest alarm is not always the cause | The last alarm is loudest, but trouble starts earlier and quieter. Go back before the first alarm and find the reading that left normal first. | The Cursor moves earlier than the earliest alarm visible when the step began, by a Manual_Cursor_Action. With no alarm visible when the step began, any Manual_Cursor_Action that changes the Cursor | the Track |
   | 4 | Ask a machine | Click a machine in the shed. Read its panel and ask it something. | A reply is shown in the Conversation_Log (any kind), including an existing exchange shown again by 3.1 | the Room_Witness_Control |
   | 5 | Pin a clue | When a reading or an answer matters, press its Pin button. Pinned clues go into your report. | The Pin_Set gains an ID | the first Pin_Control of the open Witness_Sheet; with no Witness_Sheet open, or none with a Pin_Control, the Room_Witness_Control |
   | 6 | Open the notebook | Your notebook keeps your pinned clues, the alarm log and the shift notes. Open it. | The Notebook opens | the Notebook_Button |
   | 7 | Accuse | When your clues tell a story, open Accuse. Choose a cause, check your clues and file the report. | A verdict is shown | the Accuse tab; with the Notebook closed, the Notebook_Button |

2. THE Guide SHALL keep every rule of `investigation-room` Requirements 15 and 16 not changed above: the baseline of step 3 (formerly step 4), the variant of step 3 without "the last alarm" while no alarm is visible, the closing notes by verdict word, one polite announcement per step, "Step n of 7", Skip guide, Replay the guide keeping the case state, the Guide_Progress store under `ghost-shift.onboarding`, no animation, and a note that is never evidence.
3. WHEN a step names a control that is not on screen (the Notebook is closed, or the Witness_Sheet is closed), THE Guide_Highlight SHALL move to the control that opens it, as the table says.
4. THE Hint tier texts that name where to look SHALL use the new controls ("click The Belt in the shed", not "open Machines"). Their rules (`investigation-room` Requirement 18, R10, no future evidence) SHALL hold unchanged, and `chooseHint` SHALL not change.
5. THE Guide, Hints and Glossary SHALL name no control that no longer exists: no "Start" button, no "Machines" page, no "Witnesses" tab, no "1 s" button, no Hint button in the Top_Bar. A text test SHALL fail on those words in `copy.ts`.
6. A stored `step-n` from an earlier build resumes at step n of this order. This is accepted: the game is not released.

### Requirement 9: Visual pass

**User Story:** As a player, I want a calm screen with one thing to press, so that the room looks like a game and not a dashboard.

#### Acceptance Criteria

1. THE theme SHALL define one Type_Scale as custom properties: `--gs-fs-xs` 0.75 rem, `--gs-fs-sm` 0.875 rem, `--gs-fs-md` 1 rem, `--gs-fs-lg` 1.25 rem, `--gs-fs-xl` 1.75 rem and `--gs-fs-display` 2.25 rem (the cold open title only). EVERY `font-size` declaration in `src/ui/theme/app.css` outside the definitions SHALL use one of them. A Node test SHALL fail on any other value.
2. THE number of `border` declaration lines in `src/ui/theme/app.css` (every line that sets `border`, `border-top`, `-right`, `-bottom`, `-left`, or their `-width`, `-style` or `-color`; `outline` is not counted) SHALL be at most two thirds of the number recorded in task 1.1. Surfaces SHALL be separated by spacing and background first. A Node test SHALL count the lines with the same pattern and enforce the limit.
3. EACH Surface SHALL show at most one Primary_Action, styled as the one filled button of the Surface (`.gs-primary`). They SHALL be: Play/Pause on the Replay_Deck, "Ask" on the Witness_Sheet, "Accuse" on the Accuse tab, and "Got it" (step 1) or "Close guide" (closing note) on the Foreman_Note. Every other button SHALL be secondary. A component test SHALL count `.gs-primary` per Surface.
4. THE palette SHALL not change. No new colour token is added. The filled Primary_Action SHALL use existing tokens, and its pair SHALL be added to `CONTRAST_PAIRS` at 4.5:1.
5. THE type, border and button changes SHALL keep alarm state, band status, pin state, selected state and the Guide_Highlight conveyed by more than colour (`investigation-ui` 17.4).
6. THE selected-state double border of `button[aria-pressed='true']` MAY be replaced by a thinner mark, provided selection stays conveyed by shape or text and not colour alone.

### Requirement 10: Fit

**User Story:** As a player on a laptop, I want the whole game on one screen, so that nothing scrolls under my hand.

#### Acceptance Criteria

1. AT 1280×720 and 1024×768, WITH EACH of: nothing open; the Witness_Sheet open; the Notebook open on each tab; the Foreman_Note showing; the Menu open; the Hint popover open; the Glossary open, THE Room_Screen SHALL not scroll: `document.scrollingElement.scrollHeight ≤ innerHeight`, `.gs-room` has no scroll height or width beyond its box, and there is no horizontal scroll.
2. THE Top_Bar SHALL be at most 48 px high and the Replay_Deck at most 120 px high at both sizes.
3. WHILE the viewport is 1280 px wide or more, THE open Side_Panel SHALL sit beside the Room_View as its own grid column, at most 50% of the viewport wide, and the Room_View SHALL shrink to the rest and never be covered (`investigation-room` D7). Below 1280 px it MAY cover the Room_View, and the Replay_Deck and the Top_Bar SHALL stay usable.
4. THE Side_Panel SHALL scroll vertically inside its own box. Popovers SHALL have `max-height: calc(100dvh - 48px - var(--gs-deck-height))`.
5. THE camera framing of `investigation-room` Requirement 3 SHALL hold unchanged at the sizes of A2.

### Requirement 11: Rules that must keep holding

**User Story:** As the team, I want the simplification to break none of the product rules, so that a simpler room is still a fair one.

#### Acceptance Criteria

1. NO FUTURE. Nothing in the room SHALL show anything derived from an entry with t > Cursor. The room truncation-equivalence property (P11) and the room no-future property (P12) SHALL keep passing with the DOM they now render (Witness_Sheet views replace the Machines and Witnesses views), and the Witness_Sheet, the Tick_Strip, the Foreman_Note, the hints and the Backdrop no-future properties SHALL keep passing.
2. PRIVACY. Free-text questions SHALL stay in memory. The store property (P14) SHALL pass with the stored Page values `clues` and `accuse`: storage SHALL see writes of the six known keys with known values only.
3. TRUNCATION. The Conversation_Log SHALL keep its 20-exchange limit and its single hidden marker.
4. THE checker SHALL decide, the narrator SHALL narrate, every claim SHALL be cited, the full case SHALL be solvable offline and without WebGL, and a wrong accusation SHALL show its contradicting evidence. None of this changes.
5. KEYBOARD. Every function of the game SHALL stay reachable by keyboard with a visible focus indicator: dismiss the cold open, the deck, the Notebook_Button and the Notebook, each Witness_Sheet control, the Menu and everything in it, the Guide, the seven witnesses, pin, accuse, Reveal. THE tab order SHALL be: Top_Bar (the Notebook_Button, then the Menu button), Room_Witness_Control, Foreman_Note (while shown), the open Side_Panel, Replay_Deck. Escape SHALL close the innermost open layer first: a dialog, then a popover (Menu, Hint, Glossary, term), then the Side_Panel.
6. LABELS. Every control SHALL keep an accessible name that states its action. Targets SHALL be at least 24×24 CSS px.
7. SIMPLICITY BUDGET. WITH the Guide skipped, both Side_Panels closed, Cursor 660 and the Backdrop showing, Tab from the top of the page SHALL reach at most seven Tab_Stops: the Notebook_Button, the Menu button, the Room_Witness_Control, Play/Pause, the Speed_Button, the Track and the alarm ticks. A test SHALL count them.
8. `src/ui` SHALL use no clock inside the case logic (`investigation-ui` 19.6). The Replay_Deck and `use-playback.ts` keep the one use of the browser clock they have.

### Requirement 12: Scope and boundaries

**User Story:** As the maintainer, I want this change confined to the UI and the scene's list styling, so that the simulation, the engine and the server stay proven.

#### Acceptance Criteria

1. THIS spec SHALL own `src/ui/room/**` (including the new `src/ui/room/witness/`), `src/ui/notebook/**` and `src/ui/onboarding/**`, and MAY change any other file in `src/ui/**`, `src/main.tsx` and `index.html`, as `investigation-room` 26.1 allows.
2. In `src/scene`, THIS spec MAY change only `scene.css` (the Witness_List position and look) and the scene tests that assert it (`witness-row.test.ts`, and the `Scene.test.ts` or `WitnessList.test.ts` cases that read those rules). It SHALL not change `Scene.tsx`, `WitnessList.tsx`, `look.ts` or `witness-parts.ts`. These are within the framing exceptions already listed for `investigation-room` in `structure.md`.
3. THIS spec SHALL not change `src/sim`, `src/engine`, `src/data`, `api` or `scripts`, and SHALL add no runtime or dev dependency.
4. THE steering files `product.md` and `structure.md` SHALL be updated to the new screen before the code tasks that depend on them (design § Prerequisites).
5. `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario` and `npm run build` (with `check-bundle`) SHALL pass at the end, and `npm run typecheck`, `npm run lint` and the tests of the changed files at the end of every task.

### Requirement 13: Tests

**User Story:** As the team, I want what the old screen proved to still be proved on the new one, so that a simpler room is not a less tested one.

#### Acceptance Criteria

1. EVERY existing test that asserts the removed layout SHALL be rewritten for the new one, never deleted without the replacement named in the design's Test migration table. THE number of `*.pbt.test.ts(x)` files SHALL not go down.
2. EVERY existing property test (all `*.pbt.test.ts(x)` in `src/ui` and `src/scene`) SHALL be kept and adapted only where the DOM structure, the actions or the state shape changed. Each adapted or new property file SHALL run at least three times in a row before its task is done, SHALL print the failing seed, and SHALL keep its vacuity guards (each branch drawn from its own weighted arbitrary and counted).
3. THE keyboard-only solve (`case-1.solve.scenario.test.tsx`) and the Guide scenario (`case-1.guide.scenario.test.tsx`) SHALL be rewritten for the new controls, offline, with a `fetch` stub that fails the test if called. The solve SHALL accuse "Motor overheated" at 660 and see CONTRADICTED; reach 370 with the Track; open The Belt's sheet with the keyboard and pin `EV-SPD-015610`; step to 371 and pin `EV-SPD-015611`; reach 380 and pin `EV-STS-015620-B1` from the alarm-log Printouts; ask a witness from a Room_Witness_Control; accuse "Conveyor jammed" and see SUPPORTED; and find the coroner's report steps. The Guide scenario SHALL complete all seven steps and the closing note with keyboard input only, using the Backdrop.
4. NEW tests SHALL cover: the Top_Bar content and the Narrator_Status texts; the Menu groups and the Hint and Glossary focus return; the Notebook_Button; the Witness_Sheet for each of the seven witnesses (Reading_Section, one Pin per reading, collapsed wire tap, ask, close, switch in place); the side-panel exclusion; the deck controls, the Speed_Button cycle and each Deck_Shortcut; the stop-at-alarms setting from both places; the two Notebook tabs and the stored Page values; each rewritten Guide_Step; the type scale, border and Primary_Action rules; the simplicity budget (11.7).

### Requirement 14: Manual browser check

**User Story:** As the team, I want one recorded look at the new room in a real browser, so that fit, labels and flow are known and not assumed.

#### Acceptance Criteria

1. IN Chrome (headless through DevTools is enough, as in the `investigation-room` 14.2 check), at 1280×720 and 1024×768, a person or script SHALL record: no scroll for each state of 10.1; Top_Bar and deck heights; the Tab_Stop count of 11.7, with the Scene and with WebGL off (Backdrop); that each of the seven witnesses opens its Witness_Sheet by pointer and by keyboard; that the focus label is visible and covers no part; that the Witness_List strip is gone; that Play at 1x, 4x and 16x moves the clock with the sheet open; and that every Deck_Shortcut works.
2. THE results, with browser version and what could not be checked, SHALL be recorded in `docs/kiro-log.md`. Results that were not measured SHALL not be written down.

## Priority summary

All requirements are Must. If time runs short, the order to cut is the last items of Requirement 9 (the border budget, then the Primary_Action style), then 5.9, then 14. Requirements 1 to 8, 10 and 11 are the point of this spec.
