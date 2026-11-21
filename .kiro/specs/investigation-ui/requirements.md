# Requirements Document: investigation-ui

## Introduction

The investigation UI is the 2D investigation layer of Ghost Shift: the CRT-terminal panels where the player scrubs the replay, reads the charts, the Modbus wire tap, the alarm log and the notes, questions witnesses, pins evidence, accuses a root cause, and reads the verdict and the coroner's report. It is the critical path to a submission on **Dec 4, 2026**: this spec must make Case 1 playable end to end in the browser with the LLM off.

Every requirement is marked **Must** or **Should**. Must requirements contain only what a complete, rule-abiding Case 1 solve needs. Nice-to-haves are grouped in the Should requirements at the end (Requirements 23–27) and can be cut without breaking a Must.

Ground truth for this spec: `product.md` (product rules, Art direction 2D layer, Scope priority), `tech.md`, `structure.md`, `register-map.md`, `grounding.md`, and `#case-1`.

### Consumed API (read-only)

This spec does not modify `src/sim/**`, `src/engine/**`, `api/**`, `scripts/**`, or `src/data/**`, with the single exception of the prerequisite barrel change below.

**Prerequisite task (D2): export-only barrel additions.** Before any `src/ui` task starts, two additive changes land, each owned by its spec and each recorded as a one-line task in that spec's `tasks.md`. Neither changes behaviour: no function body, type definition, constant or test expectation is edited, and the existing exports stay as they are.

- `src/sim/index.ts` adds: `decodeRequest`, `decodeResponse`, `toHex`, and the types `Fc03Request`, `Fc03Response`, `Fc03Exception`, `WorkerRequest`, `WorkerResponse` (re-exported from `src/sim/modbus/codec.ts` and `src/sim/plc/worker-protocol.ts`). The worker entry `src/sim/plc/plc.worker.ts` is not re-exported; the UI creates it with `new Worker(new URL(...), { type: 'module' })`.
- `src/engine/index.ts` adds: `CASE_1_ENGINE`, `WITNESSES`, `WITNESS_NAMES`, `SIGNALS_BY_WITNESS`, `QUESTION_INTENTS`, `formatValue`, `wallClock`, `effectiveVerdict`.

The lists below describe the API as it stands after this prerequisite.

- **From `src/sim/index.ts`** (incident-sim, complete): `runCase`, `ledgerFromEntries`, `serializeLedger`, and the types `EvidenceLedger` (`entries`, `wireTap`, `byId`, `visibleAt`, `wireTapAt`), `EvidenceEntry` and its variants, `EvidenceId`, `WireTapRecord`, `RegisterBlock`, `SignalCode`, `Witness`. Every entry carries a fixed-format `summary` in engineering units. After the prerequisite task it also exports `decodeRequest`, `decodeResponse`, `toHex` and the Modbus and worker-protocol types listed above.
- **From `src/sim` outside the barrel:** the worker entry `src/sim/plc/plc.worker.ts`, which speaks the `load` and `fc03` messages of `src/sim/plc/worker-protocol.ts` (its types come from the barrel after the prerequisite task).
- **From `src/engine/index.ts`** (investigation-engine, complete): `check`, `reveal`, `HYPOTHESIS_IDS`, `BAD_PINS_MESSAGE`, `narrate`, `validateResponse`, `parseTestimonyCache`, and the types `Accusation`, `CheckerResult`, `CheckerInputError`, `CoronerReport`, `CoronerStep`, `MissingEvidenceItem`, `H3Condition`, `HypothesisId`, `Verdict`, `Narration`, `NarrationSource`, `NarrateRequest`, `Question`, `QuestionIntent`, `VerdictContext`, `NarratorResponse`, `Claim`, `TestimonyCache`, `ValidationContext`. After the prerequisite task it also exports `CASE_1_ENGINE` (required by `narrate()`'s `config`), `WITNESSES`, `WITNESS_NAMES`, `SIGNALS_BY_WITNESS`, `QUESTION_INTENTS`, `formatValue`, `wallClock` and `effectiveVerdict`.
- **From `src/data/cases/case-1/`:** `CASE_1_BANDS` and `CASE_1_DEFAULT_SEED` (`scenario.ts`), and `testimony-cache.json` (540 entries, about 291 KB).
- **`/api/narrate`** (`api/_lib/request.ts`, `api/_lib/handler.ts`): `POST` with a JSON body of exactly `{ caseId: 'case-1', witness, cursor, pins, question, accusation? }`, where `cursor` is an integer in [0, 900], `pins` holds at most 64 strings matching `^EV-[A-Z0-9-]{1,24}$`, `question` is `{ intent }` or `{ text }`, `accusation` is `{ hypothesis, pins, cursor }`, and the body is at most 4096 bytes. A `200` reply is a Narration body: `{ kind: 'silent', witness, cursor }` or `{ kind: 'testimony', witness, cursor, claims, unsupported, source }`. Rejections are `400`, `405` or `413` with `{ error }`. `api/narrate.ts` exports `GET`, which routes to the handler and returns a JSON `405` without building the ledger or calling the model (already implemented and tested in `api/narrate.test.ts`). The endpoint probe of Requirement 11.3 relies on this export.

Facts from the incident-sim and engine specs that the examples below rely on (default seed): `EV-NOTE-1` at t=−129000, `EV-NOTE-2` at t=340, `EV-SPD-015610` (t=370, 1197 rpm, in band), first SPD sample below band `EV-SPD-015611` (t=371), `EV-STS-015620-B1` and `EV-ALM-1` at t=380, first CUR sample above band `EV-CUR-015621` (t=381), first TMP sample above band at t=403, `EV-STS-020005-B0/B2/B3`, `EV-ALM-2` and `EV-ALM-3` at t=605, `EV-NOTE-3` at t=660. The ledger holds 5475 entries.

### Out of scope

The 3D PSX scene (spec `investigation-scene`); audio beyond the optional Requirement 23; Case 2; accounts or login; choosing a host; the local `pymodbus` mode; MCP; live coroner-report flavor sentences (the request shape has no flavor endpoint, so the report shows the checker's labels only).

## Assumptions

1. **A1 · Reference laptop.** "An integrated-GPU laptop" means a 2022-or-later laptop with integrated graphics (Intel Iris Xe or AMD Radeon 680M class) running current stable Chrome at 1920×1080. Performance criteria are verified on such a machine by a recorded manual trace.
2. **A2 · Ledger build cost.** `runCase` simulates about 297 000 ticks (8 h of trend plus the 15-minute window at 100 ms), so it may block the main thread for hundreds of milliseconds. It was not measured in this session. The worker path is therefore the default; the design measures `runCase` on the reference laptop and records the number.
3. **A3 · Browsers.** Current desktop Chrome, Edge, Firefox and Safari. Mobile is not a target; the layout must work at 1280×720 and wider.
4. **A4 · One seed.** The UI always runs `case-1` with `CASE_1_DEFAULT_SEED`, because the committed testimony cache is keyed to that ledger. There is no seed control.
5. **A5 · English only**, no localization.
6. **A6 · Pins and accusations live in memory** for the page session. Only the Séance offline preference is persisted.
7. **A7 · Fonts and assets are self-hosted** (or system fonts), so the game works offline after first load. A handwritten-style font for notes, if used, has an OFL or similar open license and falls back to a readable system font.
8. **A8 · No safety content.** No UI text gives safety advice or real-world maintenance instructions.

## Decisions made (override if you disagree)

1. **Later-cursor artifacts are hidden, not deleted.** Testimony, a verdict and a coroner's report each carry the cursor they were produced at. While the cursor is earlier, they are not rendered, and a neutral placeholder says so. Scrubbing forward again shows them. This mirrors the engine's `effectiveVerdict` rule.
2. **Pins that become future are hidden, not removed.** The Pin_Set keeps every pinned ID. The Visible_Pins (pinned IDs with t ≤ Cursor) are the only pins the Evidence_Board, the Pin_Controls, the accusation and the narration requests use. While hidden pins exist, the board shows how many, never their IDs, times or summaries, because those would be future knowledge. Scrubbing forward shows them again.
3. **No forward event jumps.** "Previous event" and the event list cover only events with 0 ≤ t ≤ cursor. A "next event" control would reveal that something happens later.
4. **Reveal uses the current cursor.** `reveal(ledger, prior, cursor)` omits evidence after the cursor (engine Decision 2), so a Reveal at 380 shows a shorter chain than a Reveal at 900.
5. **The ledger is built in the PLC worker by default**, with a main-thread fallback.
6. **Accusations and verdicts never touch the network.** `check()` and `reveal()` run in the browser.

Rulings on the decisions raised during drafting (the requirements are written against them; the criteria each affects are named):

- **D1 · Initial cursor after the cold open: 660** (02:01:00, when the case file opens and `EV-NOTE-3` is written). The investigator arrives after the stop and scrubs back, so the cold open's "Line 3 stopped 02:00:05" (t=605) is already in the past at the Initial_Cursor and is a Static_Text constant, not Ledger evidence (3.6, 3.8), and accusing H1 first gives the demo-critical contradicted verdict at once. Affects 3.1, 3.3, 3.6, 3.8, 4.1, 14.12 and 22.3.
- **D2 · Missing barrel exports: added by the owning specs.** The listed sim and engine exports are added to `src/sim/index.ts` and `src/engine/index.ts` as an export-only change, owned by `incident-sim` and `investigation-engine` respectively, recorded as a prerequisite task in the Consumed API section. It changes no behaviour. `src/ui` does not deep-import these modules. Affects 19.1.
- **D3 · Scene view-model type lives in `src/ui/scene-model.ts`.** `SceneViewModel` and `SceneProps` are defined there. `structure.md` now lets `src/scene` `import type` from that one file and from nothing else in `src/ui`, and never from `src/engine`. Affects Requirement 16 and 19.2.
- **D4 · Root config ownership: `investigation-ui`.** This spec owns the UI-specific blocks of `eslint.config.js` and `vite.config.ts` and adds UI cases to `scripts/lint-rules.test.ts`. `structure.md`'s Spec ownership table now says so. Affects Requirement 19.
- **D5 · Dev dependencies: `@testing-library/user-event` and `@testing-library/jest-dom`.** `axe-core` is not added and nothing depends on automated axe checks; accessibility is checked by the unit and property tests named in Requirements 17 and 22 and by manual checks (26.3). No new runtime dependency. Affects 19.5, 22.3 and 26.3.
- **D6 · Missing-evidence hints:** one plain hint per unmet H3 condition, with candidate IDs rendered only after the player activates "Show me" on that hint. Affects 14.6 and 14.13.
- **D7 · Endpoint probe:** `GET /api/narrate`, where a `405` JSON reply means "available". It reaches the function without running the narrator or the model and costs nothing from the LLM budget. Affects 11.3.
- **D8 · Hypothesis labels:** "Motor overheated" (`H1-motor-thermal`), "Bearing seized" (`H2-bearing`), "Conveyor jammed" (`H3-jam`), in this fixed order with no visual weighting. Affects 14.1.

## Glossary

- **UI**: Everything this spec owns: `src/ui/**`, `src/main.tsx`, `index.html`, and the UI blocks of `eslint.config.js` and `vite.config.ts` (D4).
- **Ledger**: The `EvidenceLedger` of `runCase('case-1', CASE_1_DEFAULT_SEED)`.
- **Cursor**: The shared scrub time, an integer number of seconds relative to 01:50:00, in [0, 900].
- **Initial_Cursor**: The Cursor set when the investigation opens: 660 (D1).
- **Wall_Clock_Label**: `wallClock(t)` formatted `HH:MM:SS`; t = 0 is 01:50:00.
- **Visible_Evidence**: `ledger.visibleAt(Cursor)`. Entries with t < 0 are always visible.
- **Future_Entry**: A ledger entry or wire-tap record with t > Cursor.
- **Truncated_Ledger(c)**: `ledgerFromEntries(ledger.visibleAt(c), ledger.wireTapAt(c))`.
- **Static_Text**: Fixed UI strings and constants that do not depend on the Ledger: labels, help text, hypothesis labels, witness names, `CASE_1_BANDS`, fixed chart axis ranges, the window bounds 01:50:00 and 02:05:00, and the Cold_Open line "Line 3 stopped 02:00:05" and case title "The 2:00 AM Line Stop". The Cold_Open constants appear only on the Cold_Open, never in the Investigation_Layer.
- **Investigation_Layer**: The 2D panels shown after the cold open.
- **Cold_Open**: The opening screen before the Investigation_Layer.
- **Scrubber**: The control that sets the Cursor.
- **Event**: A ledger entry of kind `alarm`, `status-change` or `note` with t ≥ 0.
- **Signal_Chart**: One SVG time-series chart for CUR, TMP, SPD or VIB over the incident window.
- **Trend_Chart**: One SVG chart of the 8-hour context trend (`EV-TRD-VIB-*`, `EV-TRD-TMP-*`), all t < 0.
- **Readout**: The per-chart row showing the sample at the Cursor.
- **Cursor_Poll**: The wire-tap record whose t equals the Cursor (one per second in [0, 900]).
- **Wire_Tap_Panel**: The panel showing the Cursor_Poll's bytes.
- **Alarm_Log**: The panel listing visible alarm and status-change entries.
- **Status_Panel**: The panel decoding the STS sample at the Cursor into named bits.
- **Notes_Panel**: The panel showing visible human notes.
- **Witness_Panel**: The list of the seven witnesses plus the question controls.
- **Intent_Button**: One button per question intent in `QUESTION_INTENTS` except `other`.
- **Question**: `{ intent }` from an Intent_Button or `{ text }` from the free-text field.
- **Testimony_View**: Where a Narration is shown.
- **Narration_Router**: The UI module that chooses the online or offline path for a Question and returns one Narration to display.
- **Live_Endpoint**: `POST /api/narrate`.
- **Local_Narrate**: `narrate(req, { ledger, config: CASE_1_ENGINE, cache })` in the browser with no `provider`.
- **Seance_Offline**: The player preference "Séance offline" (on = never call the Live_Endpoint).
- **Endpoint_Available**: The session flag set by the probe (11.3) and cleared by repeated failures (11.9).
- **Effective_Offline**: True when Seance_Offline is on or Endpoint_Available is false.
- **Pin_Set**: The set of every pinned evidence ID, including IDs whose entry is later than the Cursor. At most 64. It changes only by a pin or unpin action (or "Clear all pins", 24.5), never by a Cursor change.
- **Visible_Pins**: The IDs in the Pin_Set whose entry has t ≤ Cursor. A Pin_Set ID absent from Visible_Evidence is not in Visible_Pins.
- **Hidden_Pin**: A Pin_Set ID that is not in Visible_Pins.
- **Evidence_Board**: The panel listing the Visible_Pins and the hidden-pin notice.
- **Pin_Control**: A toggle button that pins or unpins one entry.
- **Evidence_Detail**: A small dialog for one evidence ID: Wall_Clock_Label, witness name, register and raw value where present, summary, and its Pin_Control.
- **Accusation**: `{ hypothesis, pins, cursor }` passed to `check()`.
- **Current_Result**: The latest `CheckerResult` returned by `check()`, with its Accusation.
- **Accusation_Cursor**: The `cursor` of the Current_Result's Accusation.
- **Effective_Verdict**: The Current_Result when Accusation_Cursor ≤ Cursor, otherwise none (the `effectiveVerdict` rule).
- **Verdict_Panel**: Where the Current_Result is shown.
- **Coroner_View**: Where a `CoronerReport` is shown.
- **Scene_View_Model**: The cursor-derived data the future 3D scene receives as props (Requirement 16).
- **Live_Region**: An ARIA live region that announces text changes to assistive technology.
- **Reduced_Motion**: The `prefers-reduced-motion: reduce` media query matches.

## Requirements

### Requirement 1: App shell and the "Simulated incident" label

**Priority: Must**

**User Story:** As a player, I want one clear investigation screen that always says the incident is simulated, so that I know what I am looking at and never mistake it for a real plant tool.

#### Acceptance Criteria

1. THE UI SHALL render one application from `src/main.tsx` into `#root`, with these regions, each with a heading and a landmark or region role: Scrubber, Signal_Charts and Trend_Charts, Wire_Tap_Panel, Alarm_Log and Status_Panel, Notes_Panel, Witness_Panel and Testimony_View, Evidence_Board, and Verdict_Panel with the accusation controls.
2. THE UI SHALL show the text "Simulated incident" on the Cold_Open, the loading screen, the Investigation_Layer, the Verdict_Panel and the Coroner_View, as visible text that needs no interaction and is part of the accessible text, not conveyed by colour or icon alone.
3. THE UI SHALL make no network request except same-origin static assets and the Live_Endpoint calls defined in Requirements 11 and 12. It SHALL load no third-party fonts, scripts, analytics or CDN resources.
4. `index.html` SHALL declare `lang="en"`, the title "Ghost Shift", a viewport meta tag, and a `<noscript>` message.
5. IF rendering a panel throws, THEN THE UI SHALL show a plain error message in that panel and keep the other panels usable.

### Requirement 2: Loading the precomputed case

**Priority: Must**

**User Story:** As a player, I want the case to load once without freezing the page, so that I can start investigating quickly.

#### Acceptance Criteria

1. WHEN the app starts, THE UI SHALL build the Ledger exactly once per page load.
2. THE UI SHALL build the Ledger in a Web Worker created from `src/sim/plc/plc.worker.ts` by sending `{ type: 'load', caseId: 'case-1', seed: CASE_1_DEFAULT_SEED }`, and SHALL rebuild the indexed Ledger on the main thread with `ledgerFromEntries(entries, wireTap)` from the `loaded` reply.
3. IF `Worker` is unavailable, the worker replies `error`, the worker fails to load, or no reply arrives within a timeout set in the design, THEN THE UI SHALL build the Ledger on the main thread with `runCase('case-1', CASE_1_DEFAULT_SEED).ledger`, starting only after the loading state has been painted.
4. WHILE the Ledger is loading, THE UI SHALL show a loading state whose text is in a `role="status"` region.
5. IF both the worker path and the main-thread path fail, THEN THE UI SHALL show an error message and a Retry control, and no partial Investigation_Layer.
6. THE UI SHALL parse `testimony-cache.json` once with `parseTestimonyCache`. IF parsing fails, THEN Local_Narrate SHALL run with `cache: null` (template tier) and THE UI SHALL show no error to the player.
7. THE ledger loader SHALL be injectable so that tests in jsdom, which has no `Worker`, can supply a Ledger directly.
8. WHILE the worker path is used, THE UI SHALL not block the main thread for more than 200 ms at a time during loading.
9. THE Ledger built from the worker's `loaded` message SHALL produce the same `serializeLedger` string as `runCase('case-1', CASE_1_DEFAULT_SEED).ledger` (worker-ledger equivalence, an example test that drives the worker handler directly).

### Requirement 3: Cold open

**Priority: Must**

**User Story:** As a player, I want a short, atmospheric opening that tells me the line has stopped, so that the case starts with tension, and I want to skip it at once.

#### Acceptance Criteria

1. WHEN the app opens, THE UI SHALL show the Cold_Open: a dark screen, an alarm indicator with the visible text "ALARM" and an icon, the line "Line 3 stopped 02:00:05", the case title "The 2:00 AM Line Stop", the "Simulated incident" label, and an "Open the case file" button that has focus.
2. THE Cold_Open SHALL be dismissible at once by the button, Enter, Space or Escape, with no minimum display time.
3. WHEN the Cold_Open is dismissed and the Ledger is ready, THE UI SHALL show the Investigation_Layer with Cursor = Initial_Cursor and move focus to the Scrubber.
4. WHEN the Cold_Open is dismissed while the Ledger is still loading, THE UI SHALL show the loading state, then the Investigation_Layer as in criterion 3.
5. WHILE Reduced_Motion, THE Cold_Open SHALL show no animation; the alarm indicator SHALL be static.
6. THE Cold_Open line "Line 3 stopped 02:00:05" and the case title SHALL be Static_Text constants, not derived from the Ledger, shown only on the Cold_Open. THE Cold_Open SHALL show no Ledger-derived value and no time other than 02:00:05.
7. THE Cold_Open SHALL never flash more than three times in any one-second period.
8. THE Cold_Open SHALL appear only with the Initial_Cursor of 660, which is ≥ 605 (t of 02:00:05), so the stop time it shows is never later than the Cursor. THE truncation-equivalence property (20.3) SHALL apply to the Investigation_Layer only and SHALL not cover the Cold_Open.

### Requirement 4: Shared scrub cursor

**Priority: Must**

**User Story:** As a player, I want one timeline control that drives every panel, by keyboard or pointer, so that I can step through the incident second by second.

#### Acceptance Criteria

1. THE UI SHALL hold exactly one Cursor, an integer in [0, 900], initialised to Initial_Cursor, and every panel SHALL derive its content from that Cursor.
2. THE Scrubber SHALL have `role="slider"`, `aria-valuemin="0"`, `aria-valuemax="900"`, `aria-valuenow` equal to the Cursor, and `aria-valuetext` equal to the Cursor's Wall_Clock_Label, and SHALL show the Wall_Clock_Label as visible text.
3. WHEN the Scrubber has focus, THE UI SHALL change the Cursor by: Left or Down −1 s; Right or Up +1 s; Shift with an arrow ±10 s; Page Down −60 s; Page Up +60 s; Home to 0; End to 900. Results SHALL be clamped to [0, 900].
4. THE Scrubber SHALL provide visible "−1 s" and "+1 s" buttons.
5. WHEN the player presses or drags the pointer on the Scrubber track, THE UI SHALL set the Cursor to the nearest integer second under the pointer, keep pointer capture for the drag, and apply at most one Cursor update per animation frame.
6. THE UI SHALL show an event list of every Event with 0 ≤ t ≤ Cursor, each with its Wall_Clock_Label and summary; WHEN the player activates one, THE UI SHALL set the Cursor to that Event's t.
7. WHEN the player activates "Previous event" (a button, or `[` while the Scrubber has focus), THE UI SHALL set the Cursor to the largest Event t that is less than the Cursor, and SHALL do nothing if there is none.
8. THE UI SHALL offer no control that moves the Cursor to an Event, sample or other evidence with t greater than the Cursor.
9. FOR ALL sequences of Scrubber actions, the Cursor SHALL remain an integer in [0, 900] (cursor-bounds property).
10. FOR ALL Cursors and all event-jump actions, the target t SHALL be ≤ the Cursor before the jump (no forward jump property).

### Requirement 5: Signal charts and context trend

**Priority: Must**

**User Story:** As a learner, I want synchronized charts that show what each sensor recorded up to the cursor, against its normal band, so that I can see which signal changed first.

#### Acceptance Criteria

1. THE UI SHALL render four Signal_Charts (CUR, TMP, SPD, VIB) as plain SVG, sharing one time axis over [0, 900] (01:50:00–02:05:00), each with a vertical cursor line at the Cursor.
2. Each Signal_Chart SHALL plot only samples with t ≤ Cursor. The region after the Cursor SHALL contain no data line, point, marker or extrapolation.
3. Each chart's y-axis range SHALL be a fixed per-signal constant in Static_Text, identical at every Cursor, and SHALL NOT be derived from Ledger values.
4. Each Signal_Chart SHALL shade the signal's band from `CASE_1_BANDS` with a fill plus visible boundary lines and the text label "normal", so the band does not rely on colour alone.
5. Each Signal_Chart SHALL mark samples outside the band with a marker shape that differs from in-band rendering, not only by colour.
6. Each Signal_Chart SHALL show a Readout with the sample at the Cursor: value from `formatValue` with its unit (A, °C, rpm, mm/s RMS), the band status as text ("normal", "above normal" or "below normal"), the evidence ID, and a Pin_Control for that sample.
7. FOR EACH visible alarm entry, every Signal_Chart SHALL draw a vertical marker at its t with a text label (for example "ALM-1"); THE UI SHALL draw no marker for alarms with t > Cursor.
8. Each Signal_Chart SHALL have an accessible name and SHALL expose its Readout as text, so a screen-reader user gets the current value and band status without reading the plot.
9. THE UI SHALL render two Trend_Charts for the VIB and TMP context trend over the 8 hours before 01:50:00, visible at every Cursor, with the same band shading and an accessible text summary of the lowest and highest trend value with their IDs.
10. FOR ALL Cursors c in [0, 900], every plotted data point in every Signal_Chart SHALL have t ≤ c (chart no-future property).
11. Example (default seed): at Cursor 370 the SPD Readout shows `1197 rpm`, "normal" and `EV-SPD-015610`; at Cursor 371 it shows "below normal" and `EV-SPD-015611`.

### Requirement 6: Modbus wire tap

**Priority: Must**

**User Story:** As a controls student, I want to see the raw Modbus bytes behind the cursor's poll, so that I connect the charts to what actually travelled on the wire.

#### Acceptance Criteria

1. THE Wire_Tap_Panel SHALL show the request and response bytes of the Cursor_Poll from `ledger.wireTapAt(Cursor)` as hex from `toHex`, grouped and labelled by field: transaction ID, protocol ID, length, unit ID and function code; for the request, starting address and quantity; for the response, byte count and the five register values.
2. THE Wire_Tap_Panel SHALL decode the frames with `decodeRequest` and `decodeResponse` and SHALL show, for each register value, its address (40001–40005), signal code, raw decimal value and engineering-unit value from `formatValue` (STS as the bit names that are set).
3. IF decoding fails, THEN THE Wire_Tap_Panel SHALL show the raw hex with the text "Malformed frame".
4. THE Wire_Tap_Panel SHALL show only the Cursor_Poll, never a record with t ≠ Cursor.
5. THE Wire_Tap_Panel SHALL offer an accessible table of the decoded fields in addition to the hex text, and the hex SHALL be selectable text.
6. FOR ALL Cursors c in [0, 900], the decoded register values shown SHALL equal the raw values of the five samples with t = c (wire-tap consistency property).

### Requirement 7: Alarm log and Logbook status

**Priority: Must**

**User Story:** As a learner, I want to see the alarms and the PLC status bits as they stood at the cursor, so that I can find the quiet torque warning that nobody acknowledged.

#### Acceptance Criteria

1. THE Alarm_Log SHALL list every visible alarm and status-change entry with t ≥ 0 in chronological order, each with its Wall_Clock_Label, evidence ID, summary and a Pin_Control.
2. THE Status_Panel SHALL decode the STS sample at the Cursor into four named bits (Run, Torque warning, Thermal trip, E-stop), each with its state as text ("ON" or "OFF") and a distinct shape, and SHALL show the STS evidence ID with a Pin_Control.
3. WHILE the torque-warning bit is set at the Cursor, THE Status_Panel and the `EV-ALM-1` row in the Alarm_Log SHALL show the text "LATCHED · NOT ACKNOWLEDGED".
4. THE Alarm_Log and Status_Panel SHALL convey every alarm or fault state by text and shape, never by colour alone.
5. Example (default seed): at Cursor 379 the torque-warning bit shows "OFF" and `EV-ALM-1` is absent; at Cursor 380 it shows "ON", "LATCHED · NOT ACKNOWLEDGED", and `EV-ALM-1` and `EV-STS-015620-B1` are listed.

### Requirement 8: Human notes

**Priority: Must**

**User Story:** As a player, I want to read the shift notes as their writers wrote them, so that I can weigh the human witnesses against the machines.

#### Acceptance Criteria

1. THE Notes_Panel SHALL show every visible note entry, quoted verbatim, with its author's witness name (The Day Shift or The Night Watch), its evidence ID and a Pin_Control.
2. THE Notes_Panel SHALL label a note with t < 0 with its Wall_Clock_Label and the text "before this shift" (for `EV-NOTE-1`: 14:00:00, two days earlier).
3. THE Notes_Panel SHALL render notes as real text in a handwritten-style font with a readable fallback, meeting the contrast rules of Requirement 17.
4. Example: at Cursor 339 only `EV-NOTE-1` is shown; at Cursor 340 `EV-NOTE-2` appears; at Cursor 660 all three are shown.

### Requirement 9: Witnesses and questioning

**Priority: Must**

**User Story:** As a player, I want to question one witness at a time about the moment on the timeline, and see exactly which evidence each answer rests on, so that I can test what each witness really saw.

#### Acceptance Criteria

1. THE Witness_Panel SHALL list the seven witnesses in `WITNESSES` order with their `WITNESS_NAMES` and a short source description (register address for sensors, "shift note" for humans), as a keyboard-operable single-selection group.
2. THE Witness_Panel SHALL show one Intent_Button per entry of `QUESTION_INTENTS` except `other`, each with a plain player-facing label in Static_Text.
3. THE Witness_Panel SHALL provide an optional free-text question field limited to 200 characters, with a visible character count. Submitting SHALL be disabled while the trimmed text is empty.
4. WHEN the player activates an Intent_Button or submits free text, THE UI SHALL send one Question to the Narration_Router for the selected witness at the current Cursor with the Visible_Pins and the Effective_Verdict, and SHALL show a pending status as text.
5. WHILE a Question is pending, THE UI SHALL keep every other control usable. WHEN a newer Question is sent, THE UI SHALL discard the reply to any older Question.
6. WHEN the Narration is `silent`, THE Testimony_View SHALL show "<witness name> has nothing to say at <Wall_Clock_Label>."
7. WHEN the Narration is `testimony`, THE Testimony_View SHALL show each claim's text followed by its evidence IDs as buttons; WHEN the player activates an ID, THE UI SHALL open its Evidence_Detail.
8. WHEN `unsupported` is true, THE Testimony_View SHALL show an "UNSUPPORTED" stamp as text with the explanation "This witness cannot back that up."
9. THE Testimony_View SHALL show the Narration's source as small text ("séance" for `live`, "casebook" for `cache`, "template" for `template`) that still meets the contrast rules of Requirement 17.
10. THE Testimony_View SHALL label each testimony with the Wall_Clock_Label of its Narration `cursor`. WHILE the Cursor is earlier than that `cursor`, THE UI SHALL not render the testimony and SHALL show "Testimony from a later time is hidden."
11. THE UI SHALL render question text and claim text as plain text, never as HTML, and SHALL not store question text.
12. Each Question SHALL be independent: THE UI SHALL send no conversation history.
13. Example: at Cursor 300, questioning The Night Watch gives a silent Narration; at Cursor 340 it gives testimony citing `EV-NOTE-2`.

### Requirement 10: Evidence detail

**Priority: Must**

**User Story:** As a player, I want to open any cited evidence ID to see what it is and pin it, so that testimony leads me straight to evidence.

#### Acceptance Criteria

1. THE Evidence_Detail SHALL show the entry's ID, Wall_Clock_Label, witness name, register and raw value (when the entry has a register), summary, and a Pin_Control.
2. THE Evidence_Detail SHALL open only for entries with t ≤ Cursor.
3. WHEN the Evidence_Detail opens, focus SHALL move into it; WHEN it closes (Escape, a close button), focus SHALL return to the control that opened it.

### Requirement 11: Narration routing (online and offline)

**Priority: Must**

**User Story:** As the budget owner and as a player, I want testimony to come from the live séance when it is reachable and from the committed cache otherwise, always validated, so that the game never shows ungrounded text and never stalls.

#### Acceptance Criteria

1. WHILE Effective_Offline, THE Narration_Router SHALL answer every Question with Local_Narrate, passing the Visible_Pins as `pins`, and SHALL make no request to `/api/narrate`.
2. WHILE not Effective_Offline, THE Narration_Router SHALL `POST /api/narrate` with `Content-Type: application/json` and a body containing exactly `caseId: 'case-1'`, `witness`, `cursor`, `pins` (the Visible_Pins sorted by t then ID), `question`, and `accusation` (`{ hypothesis, pins, cursor }` of the Current_Result) only when an Effective_Verdict exists.
3. THE Narration_Router SHALL probe the Live_Endpoint once at startup with `GET /api/narrate` and a timeout of at most 3 s, relying on `api/narrate.ts` exporting `GET` (Consumed API), and SHALL set Endpoint_Available to true only for a `405` reply with a JSON content type (D7). Until the probe completes, Endpoint_Available SHALL be false.
4. WHEN the Live_Endpoint replies `200`, THE Narration_Router SHALL accept the reply only if all hold: it is JSON; `kind` is `testimony` or `silent`; `witness` and `cursor` equal the request's; for `testimony`, `source` is `live`, `cache` or `template` and `validateResponse({ claims, unsupported }, ctx)` succeeds with `ctx = { ledger, cursor, witness, pins: new Set(pins), supportedState }`, where `supportedState` is true only when the Effective_Verdict is `supported`; for `silent`, the witness has no own entry in Visible_Evidence.
5. IF the request fails for any reason (network error, timeout, non-`200` status, unparseable body, or a reply rejected by criterion 4), THEN THE Narration_Router SHALL answer the Question with Local_Narrate and SHALL show no error to the player.
6. THE Narration_Router SHALL abort a Live_Endpoint request after a client timeout set in the design, no longer than 10 s.
7. THE UI SHALL never display claims that have not passed `validateResponse` (Local_Narrate output is already validated by the engine).
8. IF Local_Narrate returns an input error, THEN THE Testimony_View SHALL show "The witness does not answer." and nothing else.
9. WHEN two consecutive Live_Endpoint requests fail, THE Narration_Router SHALL set Endpoint_Available to false for the rest of the session.
10. FOR ALL Live_Endpoint replies (arbitrary status, headers and bodies from a fake `fetch`), the displayed Narration SHALL be either a reply accepted by criterion 4 or exactly the Local_Narrate result for the same request (fallback property).
11. FOR ALL reachable UI states, the body built by criterion 2 SHALL be accepted by `parseNarrateBody` (request-shape property; the design chooses a test location the lint rules allow).
12. FOR ALL Questions, the request `pins` SHALL equal the Visible_Pins, so the request carries no pin with t > Cursor, and it SHALL carry no accusation with Accusation_Cursor > Cursor. The Local_Narrate call SHALL receive the same pins.
13. WHEN the app runs under `npm run dev`, which serves no `/api` route of its own, THE probe of criterion 3 SHALL fail, Endpoint_Available SHALL stay false, and the full case SHALL run offline through Local_Narrate with no error shown. THE `design.md` SHALL state how to exercise the Live_Endpoint locally, for example a small dev-only Vite middleware (`configureServer`, serve mode only) that forwards `/api/narrate` to `handleNarrate`. Such a middleware SHALL read `GEMINI_API_KEY` and `GEMINI_MODEL` only from the server-side environment, SHALL never expose either value to the client bundle (no `VITE_` prefix, no `define`, no `import.meta.env`, no response or log output), SHALL live in `vite.config.ts` or a file imported only from it, and SHALL not be part of `npm run build`. `npm run build`, including `check-bundle`, SHALL still pass with the middleware present.

### Requirement 12: Séance offline toggle

**Priority: Must**

**User Story:** As a player, I want a switch that keeps all testimony offline, remembered between visits, so that I control whether the live model is used.

#### Acceptance Criteria

1. THE shell SHALL show a "Séance offline" switch with `role="switch"`, `aria-checked`, a plain description ("Use offline testimony only"), and keyboard operation by Space and Enter.
2. WHEN the app starts and a stored preference exists under the localStorage key `ghost-shift.seance-offline` with value `on` or `off`, THE UI SHALL use it as Seance_Offline. WHEN no valid stored value exists, Seance_Offline SHALL default to off, so the game is online only if Endpoint_Available becomes true.
3. WHEN the player toggles the switch, THE UI SHALL store the new value at once.
4. THE UI SHALL wrap every localStorage read and write in try/catch. IF storage throws or is unavailable, THEN THE UI SHALL keep the preference in memory and show no error.
5. WHILE Seance_Offline is off and Endpoint_Available is false, THE shell SHALL show the text "Séance unreachable: offline testimony" next to the switch.
6. Example: with localStorage throwing on every call, the app loads, the switch works within the session, and the case remains solvable.

### Requirement 13: Evidence board

**Priority: Must**

**User Story:** As a player, I want to pin and unpin evidence with the keyboard or pointer, and have the board stay honest when I scrub back, so that my accusation only ever rests on evidence I could see.

#### Acceptance Criteria

1. THE UI SHALL offer a Pin_Control for every pinnable entry it shows (Readouts, Alarm_Log rows, the Status_Panel sample, notes, Evidence_Detail). Each Pin_Control SHALL be a button with `aria-pressed` (true only for an ID in Visible_Pins) and an accessible name of the form "Pin EV-SPD-015610" or "Unpin EV-SPD-015610".
2. THE UI SHALL add an ID to the Pin_Set only if the ID exists in the Ledger and its t ≤ Cursor; any other pin attempt SHALL leave the Pin_Set unchanged.
3. THE Evidence_Board SHALL list the Visible_Pins sorted by t, then ID, each item with its Wall_Clock_Label, witness name, summary and an Unpin button.
4. WHEN a focused Evidence_Board item receives Delete or Backspace, THE UI SHALL unpin it and move focus to the next item, or to the board heading if none remain.
5. WHILE the Pin_Set holds 64 IDs, counting Hidden_Pins, THE UI SHALL disable pinning and show "Board full (64)".
6. WHEN the Cursor moves to c and the Pin_Set holds IDs with t > c, THE UI SHALL keep them in the Pin_Set, leave them out of Visible_Pins in the same update, and show on the Evidence_Board "<n> pin(s) hidden: later than <Wall_Clock_Label of c>" with n the number of Hidden_Pins. WHEN n changes to a non-zero value, THE UI SHALL announce the same text in the Live_Region.
7. THE hidden-pin notice, and every other part of the DOM, SHALL contain no ID, summary, time or accessible name of a Hidden_Pin's entry. THE UI SHALL offer no control that unpins or opens a Hidden_Pin while it is hidden.
8. WHEN the Cursor moves so that Hidden_Pins have t ≤ Cursor, THE UI SHALL include them in Visible_Pins again in the same update, list them on the Evidence_Board and update or remove the notice.
9. FOR ALL sequences of pin, unpin and Cursor actions, after every action the Visible_Pins SHALL be a duplicate-free subset of the IDs with t ≤ Cursor, and a Cursor action alone SHALL leave the Pin_Set unchanged (pin-visibility property).
10. FOR ALL such sequences, the rendered Evidence_Board and Live_Region SHALL contain the ID of no Hidden_Pin, and the hidden-pin notice SHALL contain no evidence ID and no Wall_Clock_Label other than the Cursor's (hidden-pin privacy property).
11. FOR ALL such sequences, WHEN the Cursor moves earlier and then moves forward again to the same value with no pin or unpin action in between, the Visible_Pins SHALL equal the Visible_Pins before the first move (hide-and-restore property).

### Requirement 14: Accusation and verdict

**Priority: Must**

**User Story:** As a learner, I want to accuse a root cause with my pinned evidence and get a clear ruling that shows what contradicts me or what is missing, without being handed the answer, so that I can be wrong and learn from it.

#### Acceptance Criteria

1. THE accusation controls SHALL offer the three hypotheses of `HYPOTHESIS_IDS` as a single-selection group with the labels of D8 in fixed order, the current Visible_Pins as the evidence to attach, and an "Accuse" button. No control or text SHALL indicate which hypothesis is true.
2. WHEN the player activates "Accuse", THE UI SHALL call `check(ledger, { hypothesis, pins: Visible_Pins, cursor: Cursor })` in the browser and SHALL make the result the Current_Result. The UI SHALL accept an accusation with any number of pins, including none, and SHALL show no warning that steers the choice.
3. THE Verdict_Panel SHALL show the verdict as text ("SUPPORTED", "CONTRADICTED" or "INSUFFICIENT") with a distinct icon shape, the accused hypothesis label, and the Accusation_Cursor's Wall_Clock_Label.
4. WHEN the verdict is `contradicted`, THE Verdict_Panel SHALL list every ID in `contradictingIds` with its Wall_Clock_Label and summary, mark each as "pinned" (in Visible_Pins) or "not pinned", and make each ID open its Evidence_Detail.
5. THE Verdict_Panel SHALL use fixed Static_Text per (hypothesis, verdict) that restates only the checker rule that fired (for H1: "This evidence changed before the winding temperature rose."), SHALL never name another hypothesis as the cause, and SHALL show no coroner's report content on a `contradicted` or `insufficient` verdict.
6. WHEN the verdict is `insufficient` for `H3-jam`, THE Verdict_Panel SHALL show one hint per `missingEvidence` item in the order a, b, c, each a fixed Static_Text that describes the kind of evidence needed without times or IDs: (a) a belt-speed reading below its normal band; (b) a drive-current reading above its normal band, or the torque-warning bit; (c) a belt-speed reading still inside its normal band, from before it slowed. Each hint SHALL render its `candidateIds` only after the player activates that hint's "Show me" control (D6), and SHALL say "None visible yet" when `candidateIds` is empty.
7. WHEN the verdict is `insufficient` for `H1-motor-thermal` or `H2-bearing`, THE Verdict_Panel SHALL show "Not enough visible evidence at <Wall_Clock_Label> to rule on this accusation."
8. IF `check()` returns a `CheckerInputError`, THEN THE Verdict_Panel SHALL show its message (for `BAD_PINS`, `BAD_PINS_MESSAGE`), keep the previous Current_Result, and leave the Pin_Set unchanged.
9. WHILE the Cursor is earlier than the Accusation_Cursor, THE Verdict_Panel SHALL not render the verdict details and SHALL show "Verdict recorded at <Wall_Clock_Label of Accusation_Cursor>. Return to that time or later to view it."
10. THE player SHALL be able to accuse again after any verdict; the new result replaces the Current_Result.
11. FOR ALL Accusations, the verdict word, the listed contradicting IDs and the listed missing conditions SHALL equal the `CheckerResult` from `check()`; THE UI SHALL compute no verdict of its own (the checker-decides property).
12. Example (default seed, demo-critical): at Cursor 660 with no pins, accusing `H1-motor-thermal` shows "CONTRADICTED" listing `EV-SPD-015611`, `EV-STS-015620-B1` and `EV-CUR-015621`.
13. Example: at Cursor 380 with pins {`EV-SPD-015611`, `EV-STS-015620-B1`}, accusing `H3-jam` shows "INSUFFICIENT" with only hint (c), and `EV-SPD-015610` appears only after "Show me".

### Requirement 15: Coroner's report and Reveal

**Priority: Must**

**User Story:** As a learner, I want the full causal chain with citations after I solve the case, or when I explicitly give up, so that I see the whole story without it spoiling a retry.

#### Acceptance Criteria

1. WHEN the Current_Result is `supported`, THE Coroner_View SHALL show its `report` below the verdict.
2. WHILE a Current_Result exists, THE UI SHALL offer a "Reveal" control. WHEN the player activates it, THE UI SHALL call `reveal(ledger, Current_Result, Cursor)` and show the resulting report labelled "For reference".
3. THE UI SHALL not render any coroner's report content in the DOM after a `contradicted` or `insufficient` verdict until the player activates Reveal; hiding with CSS alone SHALL not count.
4. THE Coroner_View SHALL list the report's steps in order, each with its number, label, and evidence IDs with Wall_Clock_Labels and summaries; on the supported path it SHALL mark each step's `pinnedIds` as "your pin". IF a step has `flavor`, THEN THE Coroner_View SHALL show it as one sentence under the step.
5. WHILE the Cursor is earlier than the report's `cursor`, THE UI SHALL not render the report and SHALL show "Report recorded at <Wall_Clock_Label>. Return to that time or later to view it."
6. WHEN a new accusation produces a non-supported result, THE UI SHALL remove any previously revealed report until Reveal is activated again.
7. FOR ALL sequences of accuse, Reveal and Cursor actions, report steps SHALL be in the DOM only if (the Current_Result is `supported` or Reveal was activated after it) and the Cursor ≥ the report's `cursor` (report-gating property).
8. Example (default seed): at Cursor 380 with pins {`EV-SPD-015610`, `EV-SPD-015611`, `EV-STS-015620-B1`}, accusing `H3-jam` shows "SUPPORTED" and a report whose steps cite only evidence with t ≤ 380.

### Requirement 16: Scene view model for the future 3D scene

**Priority: Must**

**User Story:** As the developer of the later `investigation-scene` spec, I want a ready, tested view model derived from the cursor, so that the 3D scene can mirror the evidence without ever seeing the future.

#### Acceptance Criteria

1. THE UI SHALL export the types `SceneViewModel` and `SceneProps` and a pure function `deriveSceneViewModel` from `src/ui/scene-model.ts` (D3).
2. `deriveSceneViewModel` SHALL take the Ledger, the Cursor and UI flags (phase `cold-open` or `investigation`, Reduced_Motion, selected witness) and SHALL return: the Cursor and its Wall_Clock_Label; the raw CUR, TMP, SPD and VIB sample values at the Cursor; the four status bits at the Cursor; `beaconOn` (torque-warning bit set); `lightsOn` (thermal-trip and E-stop bits clear); per witness, its name and whether it is silent at the Cursor; the selected witness; Reduced_Motion; and the phase.
3. `SceneProps` SHALL be `{ model: SceneViewModel; onSelectWitness(witness: Witness): void }`.
4. `deriveSceneViewModel` SHALL contain no evidence IDs, summaries or values other than those listed in criterion 2, and SHALL use no React, DOM or network API.
5. FOR ALL seeds drawn by fast-check and all Cursors c in [0, 900], `deriveSceneViewModel(ledger, c, flags)` SHALL deep-equal `deriveSceneViewModel(Truncated_Ledger(c), c, flags)` (scene no-future property, failing seed printed).
6. Example (default seed): `beaconOn` is false at 379 and true at 380; `lightsOn` is true at 604 and false at 605; the SPD value is < 1150 at 371; The Night Watch is silent at 339 and not at 340.
7. THE UI SHALL render no 3D scene in this spec, and the full case SHALL be solvable without one.
8. THE UI SHALL provide a top-region `SceneSlot` that discovers `src/scene/index.tsx` lazily (its named `Scene` export), renders nothing unless that module exists and a WebGL 2 context is available, and renders nothing if loading fails, so the `investigation-scene` spec can attach its scene without editing any `src/ui` file. On the Cold_Open it renders with phase `cold-open` only when the Ledger is already loaded (scene D12); the Cold_Open component itself reads no Ledger data.

### Requirement 17: Theme (Art direction, 2D layer)

**Priority: Must**

**User Story:** As a player, I want a dark CRT-terminal look that feels like the graveyard shift but stays easy to read, so that the atmosphere never gets in the way of the investigation.

#### Acceptance Criteria

1. THE UI SHALL style every 2D panel as a dark CRT terminal: near-black background, phosphor-toned text, monospace type for data, IDs and hex.
2. All text SHALL have a contrast ratio of at least 4.5:1 against its background (3:1 for text at least 24 px, or 18.66 px bold), and focus indicators, control boundaries, chart lines, band boundaries and markers SHALL have at least 3:1 against adjacent colours (WCAG 2.2 AA, 1.4.3 and 1.4.11).
3. THE theme SHALL define its colours as named tokens in one module, and a unit test SHALL compute the contrast ratio of every declared foreground/background token pair and fail below the thresholds of criterion 2.
4. Decorative effects (scanlines, glow, flicker) SHALL never reduce text contrast below criterion 2, SHALL not intercept pointer events, and SHALL never flash more than three times in any one-second period.
5. WHILE Reduced_Motion, THE UI SHALL disable every animation and transition, including flicker, moving scanlines, beacon motion and smooth scrolling.
6. Every themed label SHALL have a plain accessible name or description that states its function (for example the "Séance offline" switch, criterion 12.1).
7. THE layout SHALL show all Must panels without horizontal scrolling at 1280×720.

### Requirement 18: Accessibility

**Priority: Must**

**User Story:** As a keyboard or screen-reader user, I want to solve the whole case without a mouse and hear testimony and verdicts as they arrive, so that the game is fully playable for me.

#### Acceptance Criteria

1. Every function needed to solve Case 1 (dismiss the Cold_Open, scrub, select a witness, ask, open evidence, pin, unpin, choose a hypothesis, accuse, Reveal, toggle the séance) SHALL be operable by keyboard alone, in a logical tab order, with a visible focus indicator and no keyboard trap except inside an open dialog that Escape closes.
2. Single-key shortcuts (such as `[`) SHALL work only while the Scrubber has focus.
3. THE UI SHALL announce new testimony, silent replies and hidden-pin notices through a polite Live_Region, and verdicts through a Live_Region, without announcing the same text twice and without announcing every Cursor change.
4. WHEN the player accuses, focus SHALL move to the Verdict_Panel heading; WHEN Reveal is activated, focus SHALL move to the Coroner_View heading; WHEN a Question is sent, focus SHALL stay on the control used.
5. THE UI SHALL never convey alarm state, band status, verdict, pin state or the "UNSUPPORTED" stamp by colour alone.
6. Interactive targets SHALL be at least 24×24 CSS pixels (WCAG 2.2, 2.5.8).

### Requirement 19: Build, boundaries and tooling

**Priority: Must**

**User Story:** As the maintainer, I want the UI to respect the project's dependency rules and gates, so that the key never reaches the client and the other specs stay untouched.

#### Acceptance Criteria

1. `src/ui/**` and `src/main.tsx` SHALL import only from `react`, `react-dom`, `src/sim`, `src/engine`, `src/data/cases/case-1/` and their own files, through the barrels or the exports agreed in D2. They SHALL never import `api/`, `scripts/`, `planning/` or `@google/genai`, and SHALL import `src/scene` only through a dynamic `import()`.
2. THE ESLint config SHALL allow `react` and `react-dom` in `src/ui/**` and `src/main.tsx`, keep every other existing ban, and forbid static imports of `**/scene/**` there; it SHALL also allow `src/scene/**` to `import type` from `src/ui/scene-model.ts` and from no other file in `src/ui` (D3); `scripts/lint-rules.test.ts` SHALL cover the new blocks (D4).
3. Vitest SHALL run `src/ui/**/*.test.tsx` and `*.pbt.test.tsx` in jsdom, and all existing tests SHALL keep their current environment.
4. `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario` and `npm run build` (including `check-bundle`) SHALL pass.
5. THE UI SHALL add no runtime dependency. The only new dev dependencies SHALL be `@testing-library/user-event` and `@testing-library/jest-dom` (D5), each with a one-line reason in this spec's `design.md`. THE UI SHALL add no `axe-core` or other automated accessibility-checker dependency.
6. THE UI SHALL never pass wall-clock time or `Math.random` values into `src/sim` or `src/engine` calls.

### Requirement 20: No future knowledge anywhere in the 2D layer

**Priority: Must**

**User Story:** As a player, I want nothing on screen to hint at what happens after the cursor, so that the investigation is fair.

#### Acceptance Criteria

1. WHILE the Cursor is c, THE UI SHALL render nothing derived from an entry or wire-tap record with t > c: no text, attribute, accessible name or description, title, SVG coordinate, or `data-*` value.
2. Every panel SHALL derive its Ledger data from `ledger.visibleAt(c)` and `ledger.wireTapAt(c)` only; the only other inputs SHALL be Static_Text, player actions, and Narrations, verdicts and reports, each shown only while c ≥ its own cursor.
3. FOR ALL Cursors c (generated, plus the boundaries 339, 340, 369, 370, 371, 379, 380, 381, 402, 403, 604, 605, 659, 660, 900) and all UI states reachable at c by pins (including a Pin_Set that holds Hidden_Pins), witness selection and questions asked at c, the Investigation_Layer DOM rendered with the Ledger SHALL equal the DOM rendered with Truncated_Ledger(c) (truncation-equivalence property). Because each case renders the full DOM, the generated cursors SHALL run with `numRuns` of at most 15, and each listed boundary cursor SHALL run once as an explicit example in addition.
4. FOR ALL generated action sequences (scrub, pin, unpin, ask, accuse, Reveal) and every resulting Cursor c, the DOM SHALL contain no evidence ID of an entry with t > c, and no Future-only token, where a Future-only token is a `formatValue` string or Wall_Clock_Label of an entry with t > c that appears neither in any visible entry nor in Static_Text (DOM no-future property, failing seed printed). It SHALL run with `numRuns` of at most 15.
5. THE properties of criteria 3 and 4 SHALL live in their own `*.pbt.test.tsx` file that holds no other test. THE file SHALL build the Ledger once per file, not once per run, and `design.md` SHALL set a per-test timeout for them.
6. THE per-component no-future properties SHALL be the primary guard and SHALL run at the project's normal `numRuns`, not the reduced cap of criterion 3. They are 5.10 (Signal_Charts), 16.5 (scene view model) and one property each for the Wire_Tap_Panel, the Alarm_Log with the Status_Panel, the Notes_Panel, the Evidence_Board with its hidden-pin notice, the Verdict_Panel and the Coroner_View. Each renders that component alone at a generated Cursor c (and at the boundaries of criterion 3 as examples) and requires that its output equals the output built from Truncated_Ledger(c) and contains no evidence ID of an entry with t > c. For the Verdict_Panel and Coroner_View, a result made at an Accusation_Cursor later than c SHALL render only the hiding message (14.9, 15.5).

### Requirement 21: Scrubbing performance

**Priority: Must**

**User Story:** As a player on an ordinary laptop, I want scrubbing to feel instant, so that I can sweep the timeline and watch the signals move together.

#### Acceptance Criteria

1. THE UI SHALL precompute per-signal series and per-second lookups once after the Ledger loads, so that a Cursor change does not rescan all 5475 Ledger entries.
2. Each Signal_Chart SHALL render its visible samples as one SVG path per signal (at most 901 points), and panels whose content does not depend on the Cursor SHALL not re-render on a Cursor change.

### Requirement 22: Tests and the keyboard-only solve

**Priority: Must**

**User Story:** As the team, I want automated proof that Case 1 can be solved offline with the keyboard alone, so that the submission cannot regress silently.

#### Acceptance Criteria

1. THE UI SHALL include React Testing Library tests for: Cold_Open dismissal and focus; Scrubber keys and bounds; pin, unpin and the hidden-pin notice; hide-and-restore (pin `EV-STS-015620-B1` at 380, scrub to 370 and see "1 pin(s) hidden: later than 01:56:10" with no ID or summary of it, accuse and ask with no hidden pin attached, scrub back to 380 and see the pin again); intent and free-text questions, including the 200-character limit; a silent witness; the "UNSUPPORTED" stamp; the online path with a fake `fetch` returning a valid reply, an invalid reply, a network error and a timeout; the Séance offline preference with localStorage throwing; each verdict kind; hint "Show me"; the supported report; the Reveal path; and verdict, testimony and report hiding when scrubbing earlier.
2. Each property in Requirements 4, 5, 6, 11, 13, 14, 15, 16 and 20 SHALL be a fast-check test in a `*.pbt.test.ts(x)` file that prints the failing seed. The full-DOM properties of 20.3 and 20.4 follow 20.3–20.5 (reduced `numRuns`, own file); every other property runs at the normal `numRuns`, including the per-component properties of 20.6.
3. THE UI SHALL include an end-to-end test in jsdom, in a file named `*.scenario.test.tsx` so `npm run test:scenario` runs it, that uses only keyboard input (driven with `@testing-library/user-event`) from the Cold_Open onward, with Seance_Offline on and a `fetch` stub that fails the test if called, and that: dismisses the Cold_Open; accuses `H1-motor-thermal` at Cursor 660 and sees "CONTRADICTED"; scrubs to 370 and pins the SPD Readout (`EV-SPD-015610`); steps to 371 and pins `EV-SPD-015611`; steps to 380 and pins `EV-STS-015620-B1` from the Alarm_Log; questions at least one witness and reads its testimony; accuses `H3-jam` and sees "SUPPORTED"; and finds the coroner's report with its step labels.
4. THE end-to-end test SHALL use the real default-seed Ledger and the committed testimony cache through the injectable loader (2.7).

### Requirement 23: Should · Atmosphere extras

**Priority: Should**

**User Story:** As a player, I want a little more atmosphere, so that the graveyard shift feels eerie, as long as it never slows me down.

#### Acceptance Criteria

1. WHERE audio is enabled, THE UI SHALL play a klaxon in the Cold_Open and a short cue when stepping across an alarm, only after a user gesture, at a low default volume, with a mute control in the shell, and off by default.
2. WHERE the player activates "Replay cold open", THE UI SHALL show the Cold_Open again and then restore the previous Cursor. THE control SHALL be enabled only while the Cursor is ≥ 605, because the Cold_Open's Static_Text names the stop time (3.8).
3. THE shell SHALL offer a "Reduce effects" switch that applies the Reduced_Motion behaviour of 17.5 regardless of the OS setting, stored like the séance preference.

### Requirement 24: Should · Investigation conveniences

**Priority: Should**

**User Story:** As a player, I want small shortcuts that make the investigation quicker, so that I spend time thinking instead of hunting.

#### Acceptance Criteria

1. WHEN the pointer hovers a Signal_Chart at a time ≤ Cursor, THE UI SHALL show that sample's value and ID; WHEN the player clicks, THE UI SHALL open its Evidence_Detail. THE UI SHALL show nothing for pointer positions after the Cursor.
2. THE UI SHALL offer a "Return to <Wall_Clock_Label>" control that sets the Cursor to the furthest Cursor the player has visited.
3. THE Testimony_View SHALL keep the last three testimonies per witness, each labelled with its cursor and subject to 9.10.
4. WHEN the player activates Reveal, THE UI SHALL first ask for confirmation ("This shows the full causal chain.") with confirm and cancel buttons.
5. THE Evidence_Board SHALL offer "Clear all pins" with confirmation, which empties the whole Pin_Set, including Hidden_Pins.
6. THE Trend_Charts SHALL let the player pin any trend point from the keyboard.
7. WHEN the player steps the Cursor by one second across an alarm entry, THE UI SHALL announce that alarm's summary in the polite Live_Region.

### Requirement 25: Should · Modbus probe

**Priority: Should**

**User Story:** As a controls student, I want to send my own FC03 request to the simulated PLC, so that I can see normal and exception replies on the wire.

#### Acceptance Criteria

1. WHERE the PLC worker is running, THE Wire_Tap_Panel SHALL offer a form for starting offset (0–65535) and quantity (1–125) that encodes an FC03 request, sends `{ type: 'fc03', t: Cursor, frame }` to the worker, and shows the request and reply bytes decoded as in 6.1–6.2.
2. WHEN the requested range includes an offset outside 0–4, THE Wire_Tap_Panel SHALL show the exception reply (function code `0x83`, exception code `0x02`, "Illegal Data Address").
3. THE probe SHALL only ever send `t` equal to the Cursor.

### Requirement 26: Should · Quality budgets

**Priority: Should**

**User Story:** As the team, I want measurable budgets for load time, size and accessibility, so that the demo feels smooth on a judge's laptop.

#### Acceptance Criteria

1. THE Investigation_Layer SHALL be interactive within 3 s of first paint on the reference laptop (A1).
2. THE testimony cache SHALL load as a separate chunk in parallel with the Ledger, and the initial JavaScript for the 2D layer SHALL stay under 250 KB gzip.
3. An accessibility check SHALL be performed by hand on the Cold_Open, the Investigation_Layer at Cursor 660, and the Verdict_Panel with a contradicted verdict: a keyboard-only walk-through, a pass with at least one screen reader announcing the Live_Region text, and a check of focus indicators and non-colour cues. The result, with the browser and screen reader used, SHALL be recorded in `docs/kiro-log.md`.
4. THE layout SHALL reflow without loss of content at 1024 px width and at 200% browser zoom.
5. WHILE the player holds an arrow key on the Scrubber or drags it across [0, 900], THE Investigation_Layer SHALL keep at least 95% of frames at or under 16.7 ms (60 fps) on the reference laptop (A1), verified with a Chrome performance trace whose result is recorded in `docs/kiro-log.md`.

### Requirement 27: Should · About notice

**Priority: Should**

**User Story:** As a player or judge, I want a short notice about what Ghost Shift is and is not, so that nobody mistakes the game for plant software.

#### Acceptance Criteria

1. THE shell SHALL provide an "About" control that opens a short notice stating that Ghost Shift is a training and incident-review game using simulated data, and is not industrial control, safety, or diagnostic software.
2. WHEN the notice opens, focus SHALL move into it; WHEN it closes (Escape, a close button), focus SHALL return to the "About" control.
3. THE notice SHALL give no safety advice (A8) and SHALL not replace the "Simulated incident" label of 1.2.

## Priority summary

| Priority | Requirements |
|---|---|
| Must | 1 App shell · 2 Loading · 3 Cold open · 4 Scrubber · 5 Charts and trend · 6 Wire tap · 7 Alarm log and status · 8 Notes · 9 Witnesses and questioning · 10 Evidence detail · 11 Narration routing · 12 Séance offline · 13 Evidence board · 14 Accusation and verdict · 15 Coroner's report and Reveal · 16 Scene view model and scene slot · 17 Theme · 18 Accessibility · 19 Build and boundaries · 20 No future knowledge · 21 Scrubbing performance · 22 Tests and keyboard-only solve |
| Should | 23 Atmosphere extras (audio, replay cold open, reduce-effects switch) · 24 Investigation conveniences · 25 Modbus probe · 26 Quality budgets (load time, bundle size, manual accessibility check, reflow, manual 60 fps scrub trace) · 27 About notice |

Suggested cut order inside the Should group, first to go: 25 → 23 → 24 → 27 → 26. Inside 26, criterion 26.5 (the manual trace) goes before 26.1–26.4.
