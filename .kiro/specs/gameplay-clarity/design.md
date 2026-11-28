# Design Document: gameplay-clarity

## Overview

The Room_Screen keeps its grid (Top_Bar, Room_View, Foreman_Note row, Replay_Deck), its single `useReducer` and its two side panels. What changes is what sits on it and how it talks.

- **Top_Bar** drops the "Simulated incident" badge and the Narrator_Status text. It holds the Objective_Tracker and exactly two buttons, Notebook and Menu. The Séance switch and About stay in the Menu.
- **ColdOpen** gains one static hook line. `SimulatedLabel` and `.gs-simulated` are deleted.
- **Witness_Markers** are new. The scene's Witness_List buttons become 24×24 px badges placed over their 3D parts by a pure projection (`src/scene/projection.ts`). The Backdrop's Hotspots wear the same badge. A badge is an empty diamond until the player has a reply from that witness at or before the Cursor, and a check mark after.
- **Replay_Deck** gets Rewind, −1 s and +1 s back, as small secondary buttons. Play/Pause stays its only `.gs-primary`.
- **Proof_Board** is new. A pure function sorts the Visible_Pins into three slots and a supporting list. The Clues page shows it with Unpin buttons. The Accuse page shows it read-only under the cause list, in two acts.
- **Guide** becomes four live Leads. Each Lead is judged by a pure predicate on the state and the ledger index, latched in a new `leadsDone` list, and skipped when already true. The Objective_Tracker shows the open Lead. The seven-step table, the "Got it" button and the step 3 baseline go.
- **Witness_Sheet** keeps three quick questions and a one-row text field.
- **Tone.** The ColdOpen hook, the Lead notes and closing notes, the empty-slot prompts, the verdict feedback, `copy.panelError` and `copy.noAnswer` are rewritten in a dry graveyard-shift voice, each with a clear next tap.

`src/sim`, `src/engine`, `src/data`, `api`, `server`, `scripts` and `deploy` do not change. In `src/scene` only `WitnessList.tsx`, `projection.ts` (new), `scene.css`, `model.ts` and four tests change. `use-playback.ts`, `deck-keys.ts`, `room-ask.ts`, `use-room-ask.ts`, the checker call (`check()`) and every narrator path are reused as they are.

The work is ordered as a strangler: each group adds the new piece next to the old one and tests it alone, then one task switches the readers over and removes the old piece. After every task the app runs and `npm test` passes.

### Consumed code (read for this design)

| Module | What this design relies on |
|---|---|
| `room/TopBar.tsx`, `components/SimulatedLabel.tsx`, `screens/ColdOpen.tsx`, `screens/LoadingScreen.tsx`, `notebook/AccusePage.tsx` | `SimulatedLabel` renders `copy.simulated` in `.gs-simulated`. The Top_Bar also renders `narratorText(offline, endpoint)`. `AccusePage` puts it in the verdict and coroner panel headings |
| `scene-model.ts`, `scene/model.ts` | `SceneFlags { phase, reducedMotion, selectedWitness }`, `SceneViewModel.witnesses: { witness, name, silent }[]` built by `deriveSceneViewModel`. `scene/model.ts` re-exports the types only (a type gateway) |
| `scene/witness-parts.ts`, `scene/look.ts` | `WITNESS_PARTS[w].markerAt` (a `Vec3`), `PART_ORDER`, `CAMERA_PRESETS.investigation { position [7.9, 4.5, 4.3], target [1.5, 1.5, -2.3], fov 57 }`, `CAMERA_NEAR`, `CAMERA_FAR` |
| `scene/WitnessList.tsx`, `Scene.tsx`, `scene.css` | A toolbar with one roving tab stop, `data-gs-scene-witness`, `aria-pressed`, `data-hover`, `onFocusChange`, a `toolbarRef` that `Scene` uses to see if focus was inside when the scene fails. Today the list is collapsed and shows one chip at the bottom-left. `Scene.tsx` passes `model`, `hovered`, `onSelectWitness`, `onFocusChange`, `toolbarRef` and is not changed |
| `room/Backdrop.tsx`, `backdrop-layout.ts` | One roving group of Hotspot buttons with `data-gs-witness`, `aria-label` "<name>, <part>", `aria-pressed` and a `gs-hotspot-tag` name tag. Props `model: Pick<SceneViewModel, 'selectedWitness' | 'lightsOn' | 'beaconOn'>` |
| `room/RoomView.tsx` | Builds `model` with `deriveSceneViewModel` from `[ledger, cursor, selectedWitness, reducedMotion]` and a `backdropModel`. It is the one place that passes flags to the scene |
| `room/ReplayDeck.tsx`, `deck-keys.ts` | One row: Play (`.gs-primary`), Speed_Button, clock. `deckKeyAction` returns `{ type: 'cursorSet', t: 0 }` for Home and `{ type: 'cursorStepped', delta: ±1 }` for the arrows |
| `state/selectors.ts` | `effectiveResult(state)` (null while the verdict is later than the Cursor), `visiblePins(state, index)`, `shownConversation` |
| `state/state.ts` | `TestimonyRecord { seq, witness, cursor, question, body }` (newest first, at most 20 per witness), `GuideStep 1..7`, `GuideState` (running has `baselineT`), `maxVisited` (Known_End), `current` (one `CheckerResult`), `accusationCount` |
| `data/ledger-index.ts` | `samples[code][t]`, `trend[code].entries`, `events` (alarm, status-change and note entries with t ≥ 0), `alarmsUpTo(c)`, `tOf(id)`, `isVisible(id, c)`. No `byId`, so an ID is resolved through `tOf` and these arrays |
| `sim/historian/evidence.ts` | `SampleEntry { code, raw }`, `TrendEntry`, `StatusChangeEntry { bit, value }`, `AlarmEntry`, `NoteEntry` |
| `data/cases/case-1/scenario.ts` | `CASE_1_BANDS { CUR [100,140], TMP [630,670], SPD [1150,1250], VIB [180,240], STS 1 }`. `panels/verdict-copy.ts` already imports it, so the UI may read it |
| `a11y/RadioGroup.tsx` | `RadioOption { value, label, description, descriptionLabel }`. The accessible name is the label span only (`aria-labelledby`), the description is separate |
| `onboarding/guide.ts`, `ForemanNote.tsx`, `GuideTag.tsx`, `GuideContext.ts` | The seven-step table, `baselineT`, `highlightTargets(guide, { notebookOpen, sheetOpen })`, `progressFromStorage` (`/^step-([1-7])$/`), `TAG_INDEX` over `copy.foreman.tags`, "Got it" on step 1 |
| `room/objective.ts` | `ObjectiveInput { guide, visiblePinCount, accusationCount, solved, hintRecord }` and `objectiveText` |
| `room/witness/AskBox.tsx` | `BUTTON_INTENTS = QUESTION_INTENTS` minus `other`, a textarea `rows={2}`, Ask as `.gs-primary` |
| `copy.ts`, `copy-length.test.ts`, `removed-copy.test.ts` | `copy.simulated`, `copy.room.narrator`, `copy.foreman.steps`, `copy.panelError`, `copy.noAnswer`, `copy.verdictPlain`. The tests scan fixed lists of strings and fixed `REMOVED_KEYS` |
| `room/simplicity.test.tsx`, `theme/borders.test.ts`, `theme/type-scale.test.ts`, `room/primary-action.test.tsx` | The Tab_Stop list (seven), the border limit (30), the font-size rule and the one-primary rule |

## Assumptions

**A1 · Framing sizes carry over.** The Room_View sizes are those of `room-simplification` A2 (1280×552, 1024×600, 640×552, 640×480). The Top_Bar stays 48 px. This design adds no control to the Top_Bar and three small buttons to the deck, which task 3.5 measures against 120 px.

**A2 · The camera is a pure pose.** The scene sets position, target and field of view from `CAMERA_PRESETS.investigation` and lets react-three-fiber set the aspect. Task 3.2 confirms that `applyFrame` does not change the field of view or add a zoom before the projection is written. If it does, the task stops and reports, because `resources.ts` is not this spec's file.

**A3 · Hand estimate of marker spacing.** From the camera pose, The Stator (`markerAt` [2.0, 1.55, −1.4]) and The Bearing ([2.0, 1.4, −0.65]) are the closest pair. A hand calculation puts them about 47 px apart at 1280×552 and about 34 px apart at 640×480. This is an estimate, not a measurement. Task 3.2 computes it for every pair and size, and the test asserts 24 px.

**A4 · Not yet measured.** The deck height with five buttons, the Tab_Stop count and the border count with the new CSS. Task 1.3 records the border count and the test counts. Task 3.5 and task 6.2 measure heights.

## Decisions

| # | Decision | Reason / alternative rejected |
|---|---|---|
| D1 | **Strangler order.** New files and strings first, in isolation. Then one switch task per group. Then removal. | The app and `npm test` stay green after every task |
| D2 | **Markers reuse the Witness_List.** The seven toolbar buttons are drawn as badges, so there is still one Tab_Stop and every existing name, key and focus rule holds. | A second overlay of buttons would add Tab_Stops and break `onUnavailable` focus rescue. Removing the list would need `Scene.tsx` changes outside the exceptions |
| D3 | **Placement by projection, in percent.** `projection.ts` is pure and takes an aspect. `WitnessList` measures its own box and places each button with `left` and `top` in percent. | Percent needs no pixel size and no `Scene.tsx` change. Reading the live camera would need the r3f tree |
| D4 | **Markers sit on `markerAt`.** The selected pyramid in the canvas hides behind the badge. The badge shows the selection with `aria-pressed` styling. | `markerAt` already says where a part's marker belongs, and a hit test of the badge equals a click on the part |
| D5 | **`checked` is derived from `state.testimony` with `record.cursor <= state.cursor`.** A selector `checkedWitnesses(state)` feeds both the scene flag and the Backdrop. | Cursor-safe by construction. A scrub back unchecks a witness whose only reply is later. It needs no new state |
| D6 | **A badge is a diamond or a check mark, plus a description.** The shape differs and the button is described by "Asked" or "Not asked yet" through `aria-describedby`. The name stays "<name>, <part>". | Never colour alone. Existing tests find the controls by name |
| D7 | **`SceneFlags.checkedWitnesses` is optional.** `deriveSceneViewModel` treats a missing value as none. | `ColdOpenScene` and many tests call it without the flag |
| D8 | **The proof classifier takes IDs and the index only.** It resolves an ID with `index.tOf` and the index arrays. | The brief's signature is `buildProofBoard(visiblePinIds, index)`, and `LedgerIndex` already exposes every kind of entry |
| D9 | **Slot rules are on raw values and bands, not on hypotheses.** Slot 1 is the latest in-band sample (not after slot 2), slot 2 the earliest out-of-band sample, slot 3 the earliest strain. | Hypothesis-neutral: the board shows the shape of a story, the checker rules on the content |
| D10 | **A status-change with value 1 can fill slot 3 at any time.** An out-of-band sample on another signal needs `t` at or after slot 2. | A status bit that went on is a "strain" signal by itself. A sample needs an anchor |
| D11 | **Trend entries, status-word samples, alarms and notes fill no slot.** They go to the Supporting_List. | A flat 8-hour trend would fill slot 1 with the wrong story. Alarms are alerts, not readings, hence the Strain_Tip |
| D12 | **The Cover_Story_Tag is a `tag` option on `RadioOption`**, drawn after the label and outside the label span, and included in the description. | Keeps the radio's accessible name equal to its label, so `accuse(user, label)` still works |
| D13 | **Leads are latched in `UiState.leadsDone`, outside `GuideState`.** The guide only chooses what to show. | The objective follows the leads even when the guide is skipped. A latched Lead stays done after an unpin or a scrub |
| D14 | **The Lead 2 predicate uses Known_End.** The first alarm "seen" is the earliest alarm at or before `maxVisited`. Lead 2 holds when the Cursor is earlier than it. | It replaces the `baselineT` captured when a step began, which only worked in one fixed order. Known_End already exists for "Return to {known}" text, and the predicate reveals only a boolean |
| D15 | **No Lead is satisfied by Playback.** Playback only moves the Cursor forward, so Lead 2 cannot become true by it (see Leads). Lead 1, 3 and 4 need a pin or a verdict. | `investigation-room` 16.3 |
| D16 | **Lead 4 closes the guide** with the verdict word, even if Leads 2 or 3 are open. | Same as the old step 7: any accusation ends the coaching, and the closing note says what to do next |
| D17 | **`GUIDE_STEP_COUNT` is 4 and `step-5` to `step-7` read as `step-4`.** `GuideStep` is `1 | 2 | 3 | 4`. | Brief |
| D18 | **No "Got it" button.** The Case_Briefing is the cold open. The first Lead is shown at once. | The cold open already has an open button and a hook. An extra acknowledgement is a click with no action |
| D19 | **The Objective_Tracker has no counters.** | The counters named no action. The open Lead does |
| D20 | **Three deck buttons dispatch the same action objects as `deckKeyAction`.** | One definition of "step one second" and "rewind". The Deck_Shortcut tests keep covering the rules |
| D21 | **Three quick questions: timeline, peak, cause.** `observe` is sent only by the room ask. `baseline` and `accuse` stay classifiable from free text. | Brief. The engine, the cache and the eval fixture are untouched |
| D22 | **Verdict feedback is two strings per hypothesis-neutral verdict word**, `verdictPlain` and `verdictNext`. The fixed checker lines (`VERDICT_TEXT`) do not change. | They restate checker rules and are covered by `investigation-ui` 14.5 tests |
| D23 | **Steering updates are task group 1**, run first, as the brief asks. | `product.md` still has the badge rule and a seven-step guide. A spec must not leave steering contradicting it |

### Interpretations (decided here; open to change before tasks start)

1. **Case_Briefing = the cold open** (I1 of the requirements). The old step 1 text ("What happened") moves into the hook.
2. **Lead predicates** (Requirement 8.2) are the writer's reading of the four Lead titles: filing the night shift's cause, being before the first alarm, a full Proof_Board, filing any other cause.
3. **Lead 2 title says "warning"** to match the torque warning the player will find. The text says "alarm", and its no-alarm variant says "trouble", so no later alarm is named.
4. **`Disproved` tracks only the latest verdict** (I5): the state keeps one `current` result.
5. **Ten Tab_Stops** (I6).
6. **The marker is centred on `markerAt`.** An alternative was a badge below the part. Rejected: the part is the thing to click, and `markerAt` is already above it.

### Prerequisites (task group 1, before any code task)

1. **`product.md`** (task 1.1) changes these lines and no others:
   - Core loop 1: "Cold open: alarm sounds, the line has stopped, and the case file opens with a one-line hook. A first-time player is coached by the night foreman through four live leads."
   - Core loop 2: "**Watch the replay:** the replay deck plays the night forward and backward (rewind, −1 s, play/pause, +1 s, one speed button for 1x/4x/16x, a timeline you can drag). The machine readings, the Modbus wire tap and the alarm log follow the same cursor."
   - Core loop 3: "**Ask machines:** click a machine in the room. Each machine wears a marker that shows whether you have questioned it. Its panel opens with the reading, the conversation and an ask box. Testimony cites evidence IDs."
   - Core loop 4: "**Collect clues:** pin readings and answers from the panel. The notebook's Clues page sorts them into a three-slot proof chain: normal before, first change, resulting strain."
   - Core loop 5: "**Accuse:** in two acts, pick a cause (the night shift's claim is the first suspect), then show the proof. The checker rules on the pinned evidence."
   - Product rule "Simulated, and labeled as such" becomes "**Not a control system.** This is a training and incident-review tool, not industrial control, not a safety system, not a diagnostic product. The About dialog in the Menu says so. Never generate safety advice." The badge sentence goes.
   - Product rule "First-time players are coached" becomes "A guided first case, spoken by a night foreman in shift notes (never a visible person and never evidence), follows what the player actually does through four non-linear leads, skips the ones already done, and can be skipped or replayed. A plain-language glossary and a three-tier hint button are always available. Coaching never reveals evidence later than the cursor and never decides a verdict."
   - Art direction: Cold open gains "and a one-line hook"; Replay deck bullet reads "rewind, −1 s, play/pause, +1 s, one speed button (1x, 4x, 16x), the timeline with alarm ticks up to the cursor, and the clock. Start/end, previous event, jump to the furthest time and stop at alarms are keyboard shortcuts listed in the menu."; Notebook bullet reads "two pages, Clues (the three-slot proof chain, supporting notes and alarms, the alarm log, shift notes) and Accuse (two acts: the cause and the proof, then the verdict and the coroner's report)."; Witness panel bullet reads "three quick questions (timeline, peak, cause), a one-row text field, one Pin per reading, ..."; Top bar bullet reads "objective, a notebook button and a menu button. The séance switch and About live in the menu."; one new bullet "**Witness markers:** each of the seven machines wears a 24 px marker, in the 3D scene and on the 2D backdrop: an empty diamond until you have a reply from it at the cursor, a check mark after."; one new bullet "**Tone:** dry graveyard-shift mischief that always makes the next tap clear. Scare me, then make it easy."
2. **`structure.md`** (task 1.2): the specs line gains `gameplay-clarity`; the layout block gains `proof-slots` under `src/ui/notebook/` ("gameplay-clarity: proof board") and `projection.ts` under `src/scene/` ("gameplay-clarity: marker projection"); "Spec ownership" gains the row: "`gameplay-clarity` | `src/ui/**`, `src/main.tsx`, `index.html`. In `src/scene` only `WitnessList.tsx`, `projection.ts`, `scene.css`, `model.ts` and their tests (`WitnessList.test.ts`, `witness-row.test.ts`, `projection.test.ts`, `Scene.test.ts`). It never changes `src/sim`, `src/engine`, `src/data`, `api`, `server`, `scripts`, `deploy`, `tests` or `package.json`." The `scene-assets` row already forbids that spec from touching `WitnessList.tsx`, so no other row changes.

## Architecture

```mermaid
flowchart TB
  State[UiState: testimony, pinSet, current, maxVisited, leadsDone] --> Sel[selectors: checkedWitnesses, visiblePins, effectiveResult]
  Sel --> RV[RoomView] --> SM[deriveSceneViewModel] --> WL[scene/WitnessList: markers] 
  Sel --> BD[room/Backdrop: markers]
  PRJ[scene/projection.ts] --> WL
  Sel --> PB[notebook/proof-slots.ts] --> CP[Clues: EvidenceBoard] & AP[Accuse: AccusationPanel]
  State --> LD[onboarding/leads.ts] --> G[guide.ts advanceGuide] --> FN[ForemanNote]
  LD --> OBJ[room/objective.ts] --> TB[TopBar: ObjectiveTracker]
  RD[room/ReplayDeck] -->|cursorSet 0, cursorStepped ±1| State
```

### Component tree (after the last task of group D)

```
RoomScreen
├─ TopBar <header>               Objective_Tracker · Notebook button · Menu button (Séance, About in the menu)
├─ RoomView <main "Line 3">
│  └─ SceneSlot (WitnessList: 7 markers, 1 tab stop) or Backdrop (7 Hotspots with markers, 1 tab stop)
├─ ForemanNote                   Lead n of 4 · title · text · Skip guide (· Close guide on the closing note)
├─ WitnessSheet or Notebook      Sheet: readings · conversation · AskBox (3 quick, 1 row) · under the hood
│                                Notebook: Clues (Proof_Board + Unpin, alarm log, notes) · Accuse (Act 1 causes, Act 2 proof)
└─ ReplayDeck: [⏮] [−1 s] [▶ Play] [+1 s] [1x] ······ clock · Track + alarm ticks
```

DOM order is the tab order of Requirement 11.6: Top_Bar, Room_Witness_Control, Foreman_Note, the open Side_Panel, Replay_Deck.

## Reused components

| Component | Status | Change |
|---|---|---|
| `SimulatedLabel` | Deleted | Task 2.2, after its four readers are switched |
| `TopBar`, `ColdOpen`, `LoadingScreen`, `AccusePage` | Adapted | Remove the label and `narratorText`; ColdOpen adds `copy.coldOpen.hook` |
| `WitnessList` (scene) | Adapted | Markers, projection, label pill, hidden descriptions |
| `Backdrop` | Adapted | A marker span on each Hotspot, `checked` model field |
| `ReplayDeck` | Adapted | Three buttons; guide targets `rewind` and `track` |
| `EvidenceBoard` | Adapted | Renders `ProofBoard` (editable) |
| `AccusationPanel` | Adapted | Act 1, Act 2 (`ProofBoard` read-only), Cover_Story_Tag |
| `RadioGroup` | Adapted | Optional `tag` on an option |
| `ForemanNote`, `GuideTag`, `guide.ts`, `objective.ts` | Rewritten | Four Leads |
| `AskBox` | Adapted | Three intents, one row |
| `ProofBoard` (`notebook/ProofBoard.tsx`) | New | Presentational: slots, Supporting_List, Strain_Tip, optional Unpin |
| `proof-slots.ts`, `leads.ts`, `projection.ts` | New | Pure modules |
| `SignalChart`, `TrendChart`, `Scrubber`, `TickStrip`, `Menu`, `WitnessSheet`, `Notebook`, `NotebookTabs`, `CluesPage`, `VerdictPanel`, `CoronerView` | Kept | Strings only where listed in the Copy plan |
| `Scene.tsx`, `CanvasContent.tsx`, `look.ts`, `witness-parts.ts` | Kept, untouched | |

## State model

```ts
// state/state.ts
export type GuideStep = 1 | 2 | 3 | 4;
export type GuideState =
  | { status: 'off' }
  | { status: 'running'; step: GuideStep }          // baselineT is gone
  | { status: 'closing'; verdict: Verdict };
// UiState gains:
leadsDone: readonly GuideStep[];                      // sorted, unique; [] at start
```

`constants.ts`: `GUIDE_STEP_COUNT = 4`. `createInitialState` sets `leadsDone: []`. `leadsDone` is never stored (the stored guide key keeps `step-n`, `done`, `skipped`).

| Action | Rule after task 5.2 |
|---|---|
| any action | the post-step `advanceGuide` first latches newly satisfied Leads into `leadsDone` (when the case is loaded), whether or not the guide runs |
| `guideSkipped`, `guideReplayed` | skip as before. Replay sets `leadsDone` to `[]`, then latches what the state already satisfies, then begins at the open Lead |
| `loadSucceeded` | latches, and moves a running guide to the open Lead if it changed |
| `coldOpenDismissed` | `startFromProgress`: not started begins at the open Lead; `step-n` marks Leads below n done first; `done` and `skipped` stay off |

No other action, field or reducer rule changes. `checkedWitnesses` is a selector, not state.

## Witness_Markers

### Selector and model

```ts
// state/selectors.ts
export function checkedWitnesses(state: UiState): readonly Witness[]   // WITNESSES order; reply cursor <= state.cursor

// scene-model.ts
export interface SceneFlags { …; checkedWitnesses?: readonly Witness[] }
export interface SceneWitness { witness: Witness; name: string; silent: boolean; checked: boolean }
export interface SceneViewModel { …; witnesses: readonly SceneWitness[] }
```

`src/scene/model.ts` re-exports the new `SceneWitness` type. `RoomView` passes `checkedWitnesses(state)` in the flags, and adds `checked: readonly Witness[]` to `backdropModel`. The memo dependencies gain `state.testimony`. `ColdOpenScene` passes no flag.

### Projection (`src/scene/projection.ts`)

```ts
export interface Projected { x: number; y: number; ndcX: number; ndcY: number; depth: number }
export function projectPoint(point: Vec3, pose: CameraPose, aspect: number): Projected
export function markerPercent(witness: Witness, aspect: number): { left: number; top: number }
```

`projectPoint` builds the same view basis as `Matrix4.lookAt` with up (0, 1, 0): `z = normalize(eye − target)`, `x = normalize(up × z)`, `y = z × x`; the camera-space point is `(p − eye) · (x, y, z)`. With `t = tan(fov/2)` and `d = −z_cam`: `ndcX = x_cam / (d · t · aspect)`, `ndcY = y_cam / (d · t)`, `depth = d`. `markerPercent` applies `CAMERA_PRESETS.investigation` and `WITNESS_PARTS[w].markerAt`, then `left = (ndcX + 1) / 2 · 100` and `top = (1 − ndcY) / 2 · 100`, clamped to 2..98. It imports only types and constants from `look.ts` and `witness-parts.ts`, so it runs in Node.

`projection.test.ts` builds `new PerspectiveCamera(fov, aspect, CAMERA_NEAR, CAMERA_FAR)`, sets position, `lookAt(target)`, `updateMatrixWorld()`, and compares `new Vector3(...point).project(camera)` with `projectPoint` within 1e-9 for the seven `markerAt` points and for aspects 0.5 to 3.0 in steps of 0.05. It also asserts the 24 px spacing at the four Room_View sizes of A1 for every pair, and that every projected point is inside the view.

### `WitnessList.tsx`

Same props. It keeps the toolbar, the roving tab stop, `onKeyDown`, `data-gs-scene-witness`, `aria-pressed`, `data-hover`, the focus and click handlers and the name `"<name>, <part>"`. It adds:

- a local ref for the toolbar, merged with `toolbarRef`, and a `useLayoutEffect` with a `ResizeObserver` (skipped when the class is missing) that keeps `aspect = width / height`, default 16/9, ignoring a zero size;
- for each button: `style={{ left: `${left}%`, top: `${top}%` }}` from `markerPercent(w, aspect)`, `data-checked={checked ? 'true' : 'false'}`, `data-side="left"` when `left > 65`, `aria-describedby={`${id}-${w}`}`;
- inside the button: `<span aria-hidden="true" class="gs-marker-glyph">{checked ? '✓' : '◇'}</span>` and `<span aria-hidden="true" class="gs-marker-label">{name}</span>`;
- after the buttons, seven visually hidden spans (`gs-visually-hidden`) with ids, text "Asked" or "Not asked yet", from `copy`-free Static_Text constants in the file (the scene may not import `src/ui/copy.ts`).

The checked flag comes from `model.witnesses[i].checked`.

### `scene.css`

```css
.gs-scene-witnesses { position: absolute; inset: 0; z-index: 2; pointer-events: none; }
.gs-scene-witnesses button { position: absolute; width: 24px; height: 24px; min-width: 24px; min-height: 24px;
  transform: translate(-50%, -50%); padding: 0; pointer-events: auto; border: 0; border-radius: 50%;
  background: var(--gs-raised, #141c17); color: var(--gs-text, #e8f6ff); box-shadow: 0 0 0 1px currentColor; }
.gs-scene-witnesses button[data-checked='true'] { box-shadow: 0 0 0 2px currentColor; font-weight: 700; }
.gs-scene-witnesses button[aria-pressed='true'] { outline: 2px solid var(--gs-focus, #6ad8ff); outline-offset: 2px; }
.gs-scene-witnesses button:focus-visible { outline: 2px solid var(--gs-focus, #6ad8ff); outline-offset: 2px; }
.gs-marker-label { display: none; position: absolute; left: 100%; margin-left: 4px; top: 50%; transform: translateY(-50%);
  white-space: nowrap; padding: 0 8px; background: var(--gs-raised, #141c17); }
.gs-scene-witnesses button[data-side='left'] .gs-marker-label { left: auto; right: 100%; margin: 0 4px 0 0; }
.gs-scene-witnesses button:hover .gs-marker-label, button:focus-visible .gs-marker-label,
button[data-hover] .gs-marker-label, button[aria-pressed='true'] .gs-marker-label { display: block; }
```

The CSS has no animation or transition. It sets no `border` in `app.css` (this file is not counted by the border budget, and it uses `box-shadow` anyway). `witness-row.test.ts` is rewritten to assert: list fills the Room_View and takes no pointer; each button is absolutely positioned, 24 px, with pointer events on; the label opens on hover, focus, `data-hover` and selection; the focus outline; no transition or animation; the left-side label rule.

### Backdrop markers (`app.css`, `Backdrop.tsx`)

Each Hotspot button gains `data-checked`, a `<span aria-hidden class="gs-marker-glyph">` placed at the top-centre of the Hotspot, an `aria-describedby` to a visually hidden "Asked" or "Not asked yet" span, and keeps the `gs-hotspot-tag` name tag (shown on hover, focus and selection). The marker styles in `app.css` mirror the scene's (24 px, `box-shadow` ring, ✓ and ◇). They add no `border` line.

## Replay_Deck

```
row:  [⏮ Rewind] [−1 s] [▶ Play] [+1 s] [1x] ········ clock · window · "Stops at alarms"
      Track slider + alarm ticks
```

`ReplayDeck` adds three buttons before and after Play, in the order Rewind, −1 s, Play, +1 s, Speed. Rewind dispatches `{ type: 'cursorSet', t: 0 }`, −1 s `{ type: 'cursorStepped', delta: -1 }` and +1 s `{ type: 'cursorStepped', delta: 1 }`. They are disabled at 0 and at 900 (`WINDOW_END_T`) and change their accessible name to say so. `deckKeyTarget` already treats a button as `'button'`, so Deck_Shortcuts keep working from them. The guide target `rewind` marks Rewind. `GuideTag` for `rewind` renders as a sibling.

`copy.deck` regains `rewind: '⏮'`, `rewindName`, `back: '−1 s'`, `backName`, `forward: '+1 s'`, `forwardName`, as described in the Copy plan. The old removed-key entries for these keys leave `REMOVED_KEYS`.

CSS: the three buttons are secondary (no `.gs-primary`), at least 24×24, in the existing row. The row is allowed to shrink the window label first. Task 3.5 measures the deck height at both sizes and, if over 120 px, shortens the visible labels to "−1", "+1" before changing anything else.

## The Proof_Board

### `notebook/proof-slots.ts`

```ts
export interface ProofBoard {
  readonly slots: readonly [string | null, string | null, string | null];  // normal before, first change, resulting strain
  readonly supporting: readonly string[];
  readonly needsStrainSignalTip: boolean;
  readonly complete: boolean;
}
export function buildProofBoard(visiblePinIds: readonly string[], index: LedgerIndex): ProofBoard
```

Algorithm:

1. **Resolve** each ID: `t = index.tOf(id)`; if `t === undefined` skip it (it cannot be a pin). For `t >= 0`, look in `index.samples[code][t]` for each code and in `index.events` for the entry whose `id` equals it; for `t < 0` look in `index.trend.VIB.entries` and `index.trend.TMP.entries`. Unresolved IDs go to `supporting` so none is lost (P-G1 partition).
2. **Classify.** `band(code, raw)`: `in` when `lo ≤ raw ≤ hi` of `CASE_1_BANDS[code]`, else `out`, for `CUR`, `TMP`, `SPD`, `VIB`.
3. **Slot 2** = the earliest `out` sample by `(t, id)`.
4. **Slot 1** = among `in` samples (with `t ≤ slot2.t` when slot 2 exists) the latest by `t`; ties prefer `code === slot2.code`, then the lower ID.
5. **Slot 3** = the earliest by `(t, id)` of: an `out` sample with `code !== slot2.code` and `t ≥ slot2.t` (only when slot 2 exists), or a `status-change` with `value === 1`. A candidate already chosen for slot 1 or 2 is not eligible (it cannot be, by their definitions).
6. **Supporting** = every other input ID, sorted by `(t, id)`.
7. `needsStrainSignalTip = slots[2] === null && some alarm among the pins`. `complete = every slot filled`.

All comparisons use integer `t` and string IDs, so the result is a function of the set of IDs.

### Clues and Accuse

`EvidenceBoard` computes `buildProofBoard(pins, index)` and renders `<ProofBoard board={…} editable />`: for each slot an `<h4>` with `copy.proof.slot[i]`, then either the filled item (the existing item markup: witness, time, summary, evidence link, Unpin with `aria-label="Unpin <id>"`, the Delete key) or the prompt `copy.proof.empty[i]`; then the Strain_Tip when set; then `<h4>{copy.proof.supporting}</h4>` with the items or `copy.proof.supportingEmpty`. The hidden-pin notice, Clear all pins and its dialog, and the focus rules stay as they are. Slot items keep `tabIndex={0}` and the Delete and Backspace keys, so the keyboard route to unpin is unchanged. The first Pin_Control for the Guide still lives in the Witness_Sheet.

`AccusationPanel` shows `<h3>{copy.accuse.act1}</h3>`, the RadioGroup (the motor-heat option gets `tag`), `<h3>{copy.accuse.act2}</h3>`, `<ProofBoard board={…} />` (no Unpin), `copy.attached(pins.length)`, the Hint_Record line and the Accuse button. It passes the Visible_Pins to `dispatch({ type: 'accused' })` exactly as before: the reducer reads `visiblePins(state, index)`, which this design does not touch.

`tag` for the motor-heat option: `copy.accuse.coverStory` ("Night shift's claim") by default, and `copy.accuse.disproved` ("✕ Disproved") when `effectiveResult(state)` has `hypothesis === 'H1-motor-thermal'` and `verdict === 'contradicted'`. `AccusationPanel` gets `disproved: boolean` from `AccusePage`, which reads `effectiveResult(state)`. The `H1-motor-thermal` string is a typed `HypothesisId`, never a label shown to the player. `RadioGroup` renders `tag` as `<span class="gs-radio-tag">` after the label span, and the description reads "<tag>. <description>".

## The four Leads

### Predicates (`onboarding/leads.ts`)

| Lead | Title | Satisfied when (after any action) |
|---|---|---|
| 1 | Check the cover story | `effectiveResult(state)?.result.hypothesis === 'H1-motor-thermal'` |
| 2 | Rewind before the warning | `t* = index.alarmsUpTo(state.maxVisited)[0]?.t` exists and `state.cursor < t*` |
| 3 | Fill the three proof slots | `buildProofBoard(visiblePins(state, index), index).complete` |
| 4 | File the report | `effectiveResult(state)` exists and its `hypothesis !== 'H1-motor-thermal'` |

```ts
export const LEADS: readonly GuideStep[] = [1, 2, 3, 4];
export function leadSatisfied(lead: GuideStep, state: UiState, index: LedgerIndex): boolean;
export function openLead(done: readonly GuideStep[]): GuideStep | null;     // lowest not done
export function latchLeads(state: UiState, index: LedgerIndex): UiState;    // same object when nothing new
```

Why this is cursor-safe. Lead 1 and 4 read `effectiveResult`, which is null while the verdict is later than the Cursor. Lead 3 reads `visiblePins`. Lead 2 reads the Cursor and Known_End; its only output is a boolean that moves the guide's note, and the note text for Lead 2 reads only `alarmsUpTo(cursor)`. The Known_End value is something the player has already reached.

Why Playback cannot latch Lead 2. `playbackTick` only raises the Cursor. `maxVisited` rises with it. A forward tick from cursor c to c+1 makes `c + 1 < t*` true only if it was true at c, and then Lead 2 was already latched at c by the post-step. The initial state (cursor 660, `maxVisited` 660, `t*` 380) is false. The first post-step after `loadSucceeded` latches any Lead already true.

### Flow (`guide.ts`)

```ts
advanceGuide(prev, next, action, data):
  index = data?.index ?? null; if index === null return next
  latched = latchLeads(next, index)
  guide = latched.guide
  if guide.status !== 'running' || prev.guide !== guide → return latched      // a rule already changed the guide
  if lead 4 newly latched (and current exists) → closing note by verdict word  // progress 'done'
  open = openLead(latched.leadsDone)
  if open !== null && open !== guide.step → beginLead(latched, open, index)    // announces once
  return latched
```

`beginLead(state, lead, index)` sets `guide: { status: 'running', step: lead }`, `guideProgress: { kind: 'step', step: lead }`, and makes the one polite announcement `copy.foreman.announce(lead, title, text)`. `startFromProgress` and `guideReplayed` follow the table in State model. `stepCompleted`, `MANUAL_CURSOR_ACTIONS` and `baselineT` are deleted.

`progressFromStorage` reads `/^step-(\d+)$/` and returns `step: min(n, 4)` for n from 1 to 7, otherwise not started (so `step-0` and `step-8` read as nothing stored).

### Highlight

| Lead | Targets |
|---|---|
| 1 | `accuse-tab` when the Notebook is open, else `notebook-button` |
| 2 | `track`, `rewind` |
| 3 | `first-pin` when the sheet is open, else `room-witness` (the room redirects a missing Pin) |
| 4 | `accuse-tab` when the Notebook is open, else `notebook-button` |

`GuideTarget` loses `got-it`, `speed`, `play` and gains `rewind`. `GuideTag`'s `TAG_INDEX` maps `rewind 0, track 1, room-witness 2, first-pin 3, notebook-button 4, accuse-tab 5` over a six-item `copy.foreman.tags`.

### `ForemanNote.tsx` and `RoomScreen.tsx`

`ForemanNote` shows the label, the counter `copy.foreman.counter(step)` ("Lead 2 of 4"), the title, the text, "Skip guide", and "Close guide" (`.gs-primary`) only on the closing note. It no longer uses `useGuideTarget('got-it')`. `RoomScreen` focuses "Skip guide" when a Lead starts, drops the `gotIt` ref, and keeps the rule that closing or skipping focuses Play. `GuideState` no longer carries `baselineT`, so the `loadSucceeded` branch for step 3 goes.

### `objective.ts`

```ts
export interface ObjectiveInput { leadsDone: readonly GuideStep[]; solved: boolean; hintRecord: readonly HintTier[] }
objectiveText(input): solved → "Case solved · Hints used: …"
                      open lead n → copy.objective.lead(n, title)    // "Lead 2/4: Rewind before the warning"
                      none open  → copy.objective.filed
```

`objectiveInput(state)` no longer takes the index.

## Witness_Sheet

`AskBox.tsx`: `BUTTON_INTENTS = ['timeline', 'peak', 'cause'] as const`, typed `ButtonIntent[]`. The textarea gets `rows={1}`. The `group` name, the count and the Ask button stay. `app.css` loses nothing; the one-row field is a smaller default height only.

## Copy plan

All strings in `src/ui/copy.ts`. Every sentence is at most 20 words, with no ID, time, hypothesis label or safety word. The ColdOpen stop line keeps its time.

| Key | Text |
|---|---|
| `coldOpen.hook` | "The night shift says the motor cooked itself. The machines stayed up all night and saw everything. One of them is lying." |
| `panelError` | "This panel fainted. The other panels still work. Carry on without it." |
| `noAnswer` | "The witness stays silent. Try a different question." |
| `verdictPlain.contradicted` | "The evidence is not buying that story." |
| `verdictPlain.insufficient` | "Your file is too thin to rule on." |
| `verdictPlain.supported` | unchanged: "Your clues back this cause." |
| `verdictNext.contradicted` | "Read what contradicts you. Pin it, then file again or pick another cause." |
| `verdictNext.insufficient` | "Add the clue the verdict asks for, then file again." |
| `proof.slot` | "Normal before", "First change", "Resulting strain" |
| `proof.empty` | "Empty. Nobody has seen the line healthy yet. Pin a normal reading." / "Empty. Something moved first. Pin the earliest reading outside normal." / "Empty. Something groaned after. Pin the reading or status change that followed." |
| `proof.strainTip` | "That alarm only shouts. Pin the reading or status change behind it to fill slot 3." |
| `proof.supporting`, `proof.supportingEmpty` | "Supporting notes and alarms", "Nothing extra pinned." |
| `accuse.act1`, `accuse.act2` | "Act 1: Pick a suspect", "Act 2: Show your proof" |
| `accuse.coverStory`, `accuse.disproved` | "Night shift's claim", "✕ Disproved" |
| `marker.asked`, `marker.notAsked` | "Asked", "Not asked yet" (the scene keeps its own copies) |
| `deck.rewind`, `deck.rewindName` | "⏮", "Rewind to the start of the tape" ("…, at the start" when disabled) |
| `deck.back`, `deck.backName` | "−1 s", "Back one second" ("…, at the start" when disabled) |
| `deck.forward`, `deck.forwardName` | "+1 s", "Forward one second" ("…, at the end" when disabled) |
| `objective.lead(n, title)` | `` `Lead ${n}/4: ${title}` `` |
| `objective.filed` | "Report filed. Read the verdict, then try again." |
| `objective.solved` | unchanged |
| `foreman.counter(n)` | `` `Lead ${n} of 4` `` |
| `foreman.announce(n, title, text)` | `` `Night foreman, lead ${n} of 4: ${title}. ${text}` `` |
| `foreman.leads[0]` | "Check the cover story" / "The night shift blames the motor. Test their story first. Open Accuse, pick the one tagged Night shift's claim, and file it." |
| `foreman.leads[1]` | "Rewind before the warning" / "Alarms shout late. Rewind to before the first alarm and find the reading that left normal first." |
| `foreman.lead2NoAlarm` | "Trouble whispers before it shouts. Rewind and find the reading that left normal first." |
| `foreman.leads[2]` | "Fill the three proof slots" / "Click a machine, read it, and pin what matters. The notebook sorts pins into three slots: normal, first change, strain." |
| `foreman.leads[3]` | "File the report" / "Slots full? Open Accuse, name the cause your pins support, and file the report. Wrong is allowed." |
| `foreman.closing.supported` | "Case closed" / "Case closed. You followed the quiet signal, and the loud alarm got nothing." |
| `foreman.closing.contradicted` | "Wrong, and survivable" / "Read what contradicts you, pin what it points at, then file again." |
| `foreman.closing.insufficient` | "Close, but thin" / "The file needs more clues. The verdict says what kind." |
| `foreman.tags` | "Rewind", "the track", "a machine", "a Pin button", "Notebook", "Accuse" |
| `foreman.label`, `skip`, `close`, `region` | unchanged |

Removed keys (each removed by the task that deletes its last reader): `copy.simulated`, `copy.room.narrator`, `copy.foreman.steps`, `copy.foreman.step3NoAlarm`, `copy.foreman.gotIt`, `copy.objective.find`, `copy.objective.progress`, `copy.objective.guide`. They join `REMOVED_KEYS`. `copy.deck.rewind`, `rewindName`, `back`, `backName`, `forward` and `forwardName` leave `REMOVED_KEYS`. The removed-control-name list drops "Rewind" and "1 s".

Hint tier 2 texts in `copy.hints.tiers` are checked against the new controls. They name the room, The Belt, The Drive, The Logbook and Accuse, which all still exist, so no hint text changes in this spec. `chooseHint` and `hint-table.ts` do not change.

## Visual pass

No new colour token and no new font size. The markers and the board use `--gs-raised`, `--gs-text`, `--gs-focus` and the existing muted text. New pairs for `CONTRAST_PAIRS`: marker glyph on `raised` (3:1, non-text shape) and label text on `raised` (4.5:1), unless a pair already covers them. Every `font-size` in the new rules is a Type_Scale token. The new CSS in `app.css` uses `outline`, `box-shadow`, background and spacing, so the border line count stays at 30 or fewer. Task 5.4 checks this with `borders.test.ts`.

## Test migration

| Old test file | Becomes | Notes |
|---|---|---|
| `room/TopBar.test.tsx`, `App.test.tsx`, `App.shell.test.tsx`, `RoomScreen*.test.tsx` | Same files | No badge, no narrator text; banner is Objective, Notebook, Menu; Séance switch tested in the Menu |
| `screens/ColdOpen.test.tsx`, `LoadingScreen.test.tsx` | Same files | Hook shown; no label |
| `components/SimulatedLabel.test.tsx` (if present) | Deleted | The component is deleted; its one assertion is replaced by "no element contains Simulated" in `TopBar.test.tsx` and `ColdOpen.test.tsx` |
| `notebook/AccusePage.test.tsx`, `panels/VerdictPanel.test.tsx` | Same files | No label; Act headings; tag; new verdict strings |
| `panels/EvidenceBoard.test.tsx`, `notebook/CluesPage.test.tsx`, `notebook/pin-everywhere.test.tsx` | Same files | Slot items replace list items; Unpin, Delete key and hidden-pin notice kept |
| `panels/AccusationPanel.test.tsx` (if present), `a11y/RadioGroup.test.tsx` | Same files | `tag` and description |
| `scene-model.test.ts`, `panels/SceneSlot.test.tsx` | Same files | `witnesses[].checked`; the flag is optional |
| `scene/WitnessList.test.ts`, `witness-row.test.ts`, `Scene.test.ts` | Same files | Markers, projection placement, label, hidden descriptions, CSS rules |
| `room/Backdrop.test.tsx`, `Backdrop.pbt.test.tsx` | Same files | Marker on each Hotspot, checked and unchecked, roving focus kept |
| `room/ReplayDeck.test.tsx`, `room/simplicity.test.tsx`, `room/primary-action.test.tsx`, `room/deck-keys.pbt.test.tsx` | Same files | Five deck buttons; one `.gs-primary`; ten Tab_Stops; shortcut parity covers the new buttons |
| `onboarding/guide.test.tsx`, `guide.pbt.test.ts`, `ForemanNote` tests, `room/objective.test.ts`, `ObjectiveTracker.test.tsx` | Same files | Four Leads, latching, auto-skip, storage mapping, tracker text |
| `onboarding/hints*.test.*`, `HintPopover*.test.tsx` | Same files | Only where they read `foreman` copy |
| `room/witness/AskBox.test.tsx`, `WitnessSheet.test.tsx` | Same files | Three quick questions; one row |
| `state/reducer.test.ts`, `reducer.pbt.test.ts`, `side-panels.pbt.test.ts` | Same files | `leadsDone`, new guide rules |
| `room/RoomScreen.nofuture.pbt.test.tsx` | Same file | Side views gain the Proof_Board states; marker and Lead branches; floors kept |
| `room/privacy.pbt.test.tsx` | Same file | Guide key values `step-1..4`, `done`, `skipped` |
| `theme/borders.test.ts`, `type-scale.test.ts`, `contrast`/`tokens.test.ts` | Same files | Limit 30 kept; new pairs |
| `copy-length.test.ts`, `removed-copy.test.ts`, `copy-rules.test.ts` | Same files | New lists and removed keys |
| `case-1.solve.scenario.test.tsx`, `case-1.guide.scenario.test.tsx` | Same files | Requirement 13.5 |

### Properties

| # | Property | File | Runs |
|---|---|---|---|
| P-G1 | `buildProofBoard`: every input ID appears exactly once across the slots and the list; the result is the same for any order; each slot obeys its rule; the Tip flag matches its rule; no slot holds an alarm, note, trend or status-word entry | `notebook/proof-slots.pbt.test.ts` (new) | 200 |
| P-G2 | Leads: `leadsDone` only grows between replays; a Lead is in it only if its predicate held after some action; Playback ticks alone latch nothing; `openLead` is the lowest not done; Lead 4 closing carries the verdict word | `onboarding/guide.pbt.test.ts` (rewritten) | 200 |
| P-G3 | `checkedWitnesses(state)` equals the definition (a reply with cursor ≤ c); scrubbing back unchecks a witness whose only reply is later; the scene model's `checked` equals it | `state/checked.pbt.test.ts` (new) | 200 |
| P11, P12 | Room truncation and room no-future with markers, the Proof_Board, the Cover_Story_Tag and the Lead objective in the DOM | `RoomScreen.nofuture.pbt.test.tsx` | as today |
| P14 | Stores: guide key values only `step-1..4`, `done`, `skipped`; no new key | `privacy.pbt.test.tsx` | 25 |
| carried | `reducer.pbt`, `side-panels.pbt`, `playback.pbt`, `deck-keys.pbt`, `room-ask.pbt`, `Backdrop.pbt`, `ConversationLog.pbt`, `hints.pbt`, `WitnessSheet.pbt` | existing files | as today |

Each branch of each property is drawn from its own weighted arbitrary and counted. P-G1 branches: no pins, in-band only, out-of-band only, a full chain, alarms only, alarms plus a chain without slot 3, status-change only, trend and note pins, duplicates in different orders. P-G2 branches: each Lead satisfied first, in order and out of order, replay, resume from each stored step, Playback only.

## Error handling

- `buildProofBoard` receives only IDs that exist in the ledger. An ID the index cannot resolve goes to the Supporting_List, never throws.
- A zero or missing size from `ResizeObserver` keeps the last aspect (16:9 at first). A missing `ResizeObserver` (jsdom, old browser) keeps 16:9.
- A projected point behind the camera (`depth ≤ 0`) cannot happen with this pose; the clamp keeps the badge inside the view anyway.
- If WebGL is missing or the scene fails, the Backdrop and its Hotspots, with the same markers, serve the same controls (unchanged).
- `leadSatisfied` returns false when the case is not loaded, so the guide stays on its stored Lead until `loadSucceeded`.
- A stored `step-n` outside 1 to 7 reads as nothing stored.
- A throw while rendering the board shows the plain panel error in its page (`PanelBoundary`); the rest of the room keeps working.

## Risks

1. **Deck height.** Five buttons share the first deck row with the clock. Task 3.5 measures it. Fallback: shorter visible labels, then stacking the clock under the Track. The 120 px limit is a hard requirement.
2. **Marker overlap or crowding on small Room_Views.** A3 estimates the closest pair at about 34 px at 640×480. The test asserts 24 px for every pair and size. If it fails, the task stops (the part positions belong to another spec).
3. **A new scene file in a locked layout.** `source-rules.test.ts` (owned by `scene-assets`) may list scene files that must stay pure or must not import `three`. `projection.ts` imports neither React nor three. If that test still rejects the file, task 3.2 stops and reports.
4. **The `Disproved` tag follows only the latest verdict** (interpretation 4). A player who files the jam cause after the motor cause sees "Night shift's claim" again. The Lead 1 latch is not affected.
5. **Lead 4 on a wrong first guess** closes the coaching. This matches the old step 7. The closing note names the next step.
6. **Old stored guide step.** `step-n` resumes at the same number. Accepted: the game is not released.
7. **Tests that name removed strings and controls.** Many tests read the badge, the narrator text, "Got it", `copy.foreman.steps` or the seven-step order. Task 1.3 lists them. Each is rewritten in the task that changes it, with its intent kept.
8. **The 3D check cannot run in jsdom.** The scene is tested through its pure projection, its DOM (`WitnessList`) and its CSS. The real look is task 6.2.

## Verification plan (task 6.2)

A headless Chrome loop over `vite preview`, with throwaway scripts in the OS temp directory (as in `room-simplification` 12.3). For each of 1280×720 and 1024×768, with the scene and with `--disable-3d-apis` (Backdrop), evaluate in the page:

```js
({
  doc: document.scrollingElement.scrollHeight <= innerHeight && document.scrollingElement.scrollWidth <= innerWidth,
  room: (r => r.scrollHeight <= r.clientHeight && r.scrollWidth <= r.clientWidth)(document.querySelector('.gs-room')),
  top: document.querySelector('.gs-topbar').getBoundingClientRect().height,
  deck: document.querySelector('.gs-deck-slot').getBoundingClientRect().height,
  simulated: document.body.innerText.includes('Simulated'),
  markers: [...document.querySelectorAll('[data-gs-scene-witness], [data-gs-witness]')].map(b => {
    const r = b.getBoundingClientRect();
    return { w: b.dataset.gsSceneWitness ?? b.dataset.gsWitness, x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2),
             size: [Math.round(r.width), Math.round(r.height)], checked: b.dataset.checked };
  }),
})
```

Then: press Tab from the top and count stops (target at most ten); hover and focus each marker and read the label; ask one question per witness and read `checked` flip; press Rewind, −1 s and +1 s and read the clock; pin `EV-SPD-015610`, `EV-SPD-015611` and `EV-STS-015620-B1` and read the three slots; file the motor cause and read the tag and the verdict; read the objective after each step. Results go into `docs/kiro-log.md`. Anything not run stays unchecked in `tasks.md` with steps for the user.
