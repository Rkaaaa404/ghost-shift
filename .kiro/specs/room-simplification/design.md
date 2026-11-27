# Design Document: room-simplification

## Overview

The Room_Screen keeps its grid (Top_Bar, Room_View, Foreman_Note row, Replay_Deck) and its single `useReducer`. What changes is how many things sit on it and where each lives.

- **Top_Bar** shrinks to five items: the Objective_Tracker, the "Simulated incident" badge, a Narrator_Status text, the Notebook_Button and the Menu button. The banner holds exactly those two buttons. Hint, Glossary, Keys, Replay the guide and the settings (including a new Stop at alarms switch) are Menu items.
- **Witness_Sheet** is new. It is one `WitnessSheet` component that opens in the same side column as the Notebook when any Room_Witness_Control is activated. It composes pieces that already exist: `MachineCard` and `LogbookCard` content (moved to `room/witness/`), `NotesPanel` filtered to one witness, `TestimonyView` in `conversation` mode, the ask form extracted from `WitnessPanel` as `AskBox`, and `UnderTheHood`. The Notebook loses its Machines and Witnesses tabs and keeps Clues and Accuse.
- **Replay_Deck** loses Rewind, both step buttons, Jump, Previous event, the Speed radio group, the Stop at alarms switch, the note tick row and the key line. It gains one Speed_Button. Every removed control stays as a Deck_Shortcut, handled by one pure function.
- **Witness_List** (scene) stays in the DOM and keeps its keyboard behaviour. `scene.css` collapses it visually until a button has focus or a part is hovered, and then shows one label chip. The Backdrop's Hotspot tags follow the same rule.
- **Guide** keeps seven steps and the same completion machinery. The table changes (new order, new targets, new copy), and the step-4 baseline logic moves to step 3.
- **Visual pass** adds a six-step Type_Scale, a border budget, and one `.gs-primary` button per Surface. No colour token changes.

`src/sim`, `src/engine`, `src/data`, `api` and `scripts` do not change. In `src/scene` only `scene.css` and the tests that read it change, plus one new Node test. `use-playback.ts`, `room-ask.ts`, `objective.ts`, `use-room-ask.ts` and `src/ui/panels/charts` are reused as they are.

The work is ordered as a strangler: every step adds the new piece next to the old one, tested alone, and one task switches the room over. After every task the app runs and `npm test` passes.

### Consumed code (read for this design)

| Module | What this design relies on |
|---|---|
| `room/TopBar.tsx`, `Menu.tsx`, `KeysDialog.tsx` | Today the bar holds Notebook, Hint, Glossary and Menu buttons. `Menu` already holds Séance, sound, Reduce effects, 3D view, Replay cold open, Replay the guide, Keys and About. `KeysDialog` lists `copy.deck.keysFull` |
| `room/RoomScreen.tsx`, `RoomView.tsx` | Providers, grid, focus rules, guide targets, `useRoomAsk`, `onAskMachine` and the tab-focus effect of D17 (goes away), `SceneSlot` with `Backdrop` placeholder |
| `room/ReplayDeck.tsx`, `TickStrip.tsx`, `use-playback.ts` | Ten controls, a K handler at the deck, `usePlayback`, alarm and note `MarkerRow`s |
| `panels/Scrubber.tsx` | Key table on the slider, `chrome="track"`, `onTogglePlay`, `aria-describedby='gs-deck-keys'` |
| `room/room-ask.ts`, `use-room-ask.ts` | `roomAskDecision`, `observeExchangeSeq`, the stable handler. Unchanged |
| `room/Backdrop.tsx`, `backdrop-layout.ts` | Hotspot group, roving tab stop, `gs-hotspot-tag` always visible today |
| `notebook/*` | `Notebook`, `NotebookTabs` (four pages), `MachinesPage`, `MachineCard`, `LogbookCard`, `UnderTheHood`, `WitnessesPage`, `CluesPage` (includes `EventList`), `AccusePage`, `plain-format` |
| `panels/WitnessPanel.tsx`, `TestimonyView.tsx`, `NotesPanel.tsx`, `StatusPanel.tsx` | Radio group plus intents plus text field; `conversation` mode with `revealSeq`; all notes; `plain` variant |
| `onboarding/guide.ts`, `GuideContext.ts`, `ForemanNote.tsx`, `hint-table.ts`, `copy.foreman` | Step table keyed by number, `GuideTarget` names, baseline at step 4, tag text |
| `state/state.ts`, `reducer.ts`, `actions.ts` | `NotebookState { open, page, underTheHood, revealSeq }`, `roomWitnessActivated` opens Notebook on Witnesses, `playback.stopAtAlarms`, `stopAtAlarmsToggled`, `knownEndJump` |
| `src/scene/Scene.tsx`, `WitnessList.tsx`, `scene.css`, `witness-row.test.ts` | The list is a grid row under the canvas, `onFocusChange` and `hovered` already drive the outline, `data-hover` is already set on the hovered part's button |
| `theme/app.css`, `theme/tokens.ts`, `copy.ts` | Many ad hoc `font-size` values, many `border` declarations, the `gs-simulated` badge, the copy sections `room`, `menu`, `deck`, `notebook`, `machines`, `foreman`, `hints` |
| `test-support/room.ts`, `arbitraries.ts`, `render.tsx` | `openRoom`, `openPage`, `pin`, `openHintPopover`, the `notebook` and `underTheHood` steps, the `TAB_NAMES` map |

## Assumptions

**A1 · Framing sizes.** `investigation-room` design A7 measured the camera preset at 1280×552, 1280×480, 640×552, 640×480, 640×456 and 1024×600, with a 48 px Top_Bar and a 120 px deck. This design keeps both heights at or under those numbers, so those measurements carry over. This design measures nothing new about the camera.

**A2 · Not yet measured.** The deck height, the Tab_Stop count and the border count of today's build. Task 1.1 records the border count and the test counts. Task 12.3 measures heights and Tab_Stops in the browser. Neither number is assumed here.

**A3 · Tab_Stop count by construction.** With the guide skipped and both panels closed, the new DOM has these focusable elements: Notebook_Button, Menu button, one Room_Witness_Control, Play, Speed_Button, Track, and the alarm toolbar (one roving stop, present once an alarm is visible, which it is at Cursor 660). That is seven. The Foreman_Note is absent, the Menu popover is closed, and the Witness_List or the Hotspot group is one roving stop.

## Decisions

| # | Decision | Reason / alternative rejected |
|---|---|---|
| D1 | **Strangler order.** New components first, in isolation; one switch task; then removal of the old ones. | The app and `npm test` stay green after every task. A rewrite in place would leave the room unusable between commits. |
| D2 | **New `witnessPanel` slice** `{ open, underTheHood, revealSeq }` beside `notebook { open, page }`. `underTheHood` and `revealSeq` leave `notebook` at task 9.3. | The sheet is not a Notebook page, so it needs its own open flag. Reusing `notebook` with a `page: 'witness'` would put a witness in the Notebook's tab model and break the two-tab rule. |
| D3 | **Mutual exclusion in the reducer.** `notebookOpened` closes the sheet and `roomWitnessActivated` closes the Notebook. | One side column, so at most one panel (R1 of `investigation-room`, D7). Property P-S1 checks it. The alternative, three columns at 1280 px, would shrink the Room_View below the framing sizes of A1. |
| D4 | **Notebook_Button stays in the Top_Bar**, just before the Menu button: exactly two buttons in the banner, Notebook then Menu. | Advisor decision. It keeps the opener where the Notebook button already is, adds no overlay and no scene test, and leaves the Room_View free of controls. |
| D5 | **Witness_List stays in the DOM**, collapsed by CSS: visually hidden buttons, one label chip on `:focus-visible` or `[data-hover]`. No change to `Scene.tsx` or `WitnessList.tsx`. | `investigation-scene` 7.3 to 7.5 and the `onUnavailable` focus rescue need the list. `scene.css` already owns its position (a `structure.md` exception), and `data-hover` and `onFocusChange` already exist. Removing the component would need scene code changes outside the exceptions. |
| D6 | **Backdrop tags show on hover, focus and selection.** The dashed outline at rest stays. | A pointer user needs something to find. The outline is the affordance; the label is the detail. |
| D7 | **Deck shortcuts are one pure function** `deckKeyAction(event)` in `room/deck-keys.ts`, called from the deck's `onKeyDown` when `!event.defaultPrevented`. The Scrubber keeps its own key table. | The slider already prevents default for its keys, so the deck handler only sees keys the slider ignored plus keys pressed on Play or the Speed_Button. No Scrubber refactor. |
| D8 | **Speed_Button** cycles with `speedSet`. No new action. | `speedSet` is idempotent and already pauses nothing. |
| D9 | **`J` and `A` are new keys.** | The brief keeps Known_End jump (an earlier player decision, R3) and Stop at alarms alive without buttons. They need a key to stay reachable. |
| D10 | **Guide order changes**: replay, go back, ask a machine, pin, open the notebook, accuse. Step 4's baseline logic moves to step 3. | The Notebook no longer holds readings or conversations, so "open the notebook" before the first pin teaches nothing. Pinning now happens in the sheet. Flagged for review. |
| D11 | **Hint and Glossary open from Menu items.** The popovers are unchanged. The Menu closes first so the popover's recorded opener is the Menu button. | In one commit React runs the Menu popover's focus-restore cleanup before the new popover's layout effect records `document.activeElement`. Task 6.1 tests it. |
| D12 | **Under the hood keeps its store key** (`ghost-shift.under-the-hood`) and moves to `witnessPanel.underTheHood`. | Same flag, new owner. No privacy test changes except the page values. |
| D13 | **Stored page values narrow to `clues` and `accuse`.** An old `machines` or `witnesses` reads as `null`. | `createPageStore` reads only values in its `PAGES` list (`storage.ts`, today all four names), so narrowing that list is enough. The first open is then on Clues. |
| D14 | **The wire tap loses its Pin_Controls** (`pins` prop off). | One Pin per reading. The same sample can be pinned from its card. |
| D15 | **Note ticks and the Clues events list go.** | Neither is in the brief. The notes stay on the Clues page and in the two human sheets. `EventList` stays as a component (`Scrubber.test.tsx` uses it); only `CluesPage` stops rendering it. |
| D16 | **New files live in `src/ui/room/witness/`.** | `copy-rules.test.ts` already scans `room/` recursively (task 3.1 verifies it), so no new folder needs adding to the scan or to `structure.md`'s layout. |
| D17 | **Type scale of six custom properties; a Node test reads `app.css`.** | Objective, cheap to enforce, and a visible result of the visual pass. |
| D18 | **Border budget is a ratio of a recorded baseline** (≤ two thirds). | The brief says "fewer borders" without a number. Task 1.1 records the count and 11.3 enforces the ratio with a test. |
| D19 | **`.gs-primary` per Surface**, counted by a component test. | "One clear primary action per screen" needs a rule that can fail. Per Surface because the room always shows Play while the sheet shows Ask. |
| D20 | **Steering updates are task 1.2**, approved by the user and run as a normal task. | `product.md` describes four Notebook pages and a deck with step buttons. `structure.md` lists the specs. A spec must not leave steering contradicting it. |

### Interpretations (decided here; approved by the advisor, with the change noted in item 1)

1. **Where the Notebook opens from (D4).** The brief's Top_Bar list named no Notebook opener. The advisor put the Notebook_Button in the Top_Bar, next to the Menu button, so the banner holds exactly two buttons. The Tab_Stop count stays seven.
2. **Guide order (D10).** Reordered rather than only reworded.
3. **"One primary action per screen" (D19)** is read as one per Surface (deck, sheet, page, foreman note).
4. **Narrator status** is read as a one-phrase text of the three states of `investigation-ui` 12, not a control.
5. **Stop at alarms feedback.** The brief says it becomes a Menu setting and stays a shortcut. A shortcut that changes a hidden state needs feedback, so there is a polite announcement and the visible text "Stops at alarms" beside the clock while it is on.
6. **Below 1280 px the panels still cover the room** (`investigation-room` D7). At 1024 px a beside-column would give the Room_View a 512 px width, outside the framing range of A1. Recorded as a known limit.
7. **The Witness_Sheet is not a Notebook page.** The Notebook keeps its "Clues (n)" count, the sheet shows none.

### Prerequisites (before any code task)

1. **`product.md`**: the Core loop, Art direction ("Notebook" and "Replay deck" bullets) and "Machines are the witnesses" text name four Notebook pages, a tape-deck with rewind and step buttons, and a clickable room that opens the notebook. Task 1.2 rewrites those lines.
2. **`structure.md`**: the spec list gains `room-simplification`; the ownership table gains a row that mirrors `investigation-room` for `src/ui/**` and lists the same two `src/scene` exceptions it uses (`scene.css` Witness_List position and the scene tests that read it). Task 1.2 does this.

## Architecture

```mermaid
flowchart TB
  App --> Reducer[state/reducer.ts]
  App --> Room[room/RoomScreen.tsx]
  Room --> TopBar[TopBar: objective, badge, narrator, Notebook, Menu]
  Room --> RoomView[RoomView: Scene or Backdrop]
  Room --> Foreman[onboarding/ForemanNote]
  Room --> Side{data-side}
  Side -->|witness| Sheet[room/witness/WitnessSheet]
  Side -->|notebook| Notebook[notebook/Notebook: Clues, Accuse]
  Room --> Deck[room/ReplayDeck: Play, Speed, Track, ticks, clock]
  Deck --> Keys[room/deck-keys.ts]
  Deck --> Playback[room/use-playback.ts]
  Sheet --> Readings[WitnessReadings] & Conv[TestimonyView conversation] & Ask[AskBox] & Hood[UnderTheHood]
  RoomView -->|roomWitnessActivated| Reducer
```

### Component tree (after task 9.3)

```
RoomScreen                                  (.gs-room, data-side="none|witness|notebook")
├─ TopBar <header>                          banner, hidden h1
│  ├─ ObjectiveTracker · SimulatedLabel · NarratorStatus
│  ├─ Notebook_Button                       (aria-expanded, aria-controls, guide target)
│  └─ Menu button → Menu popover
│        Help:     Hint · Glossary · Keys · Replay the guide
│        Settings: Séance offline · Sound · Reduce effects · 3D view · Stop at alarms · Replay cold open · About
│        Close menu
├─ HintPopover · GlossaryPanel              (siblings of TopBar, opened from the Menu)
├─ RoomView <main "Line 3">
│  └─ SceneSlot (Witness_List collapsed) or Backdrop (tags on focus/hover)
├─ ForemanNote                              (guide running or closing)
├─ WitnessSheet  or  Notebook               (side column; never both)
│  Sheet:    header · WitnessReadings · Conversation_Log · AskBox · UnderTheHood
│  Notebook: tabs [Clues (n) · Accuse] · page
├─ ReplayDeck: [Play] [Speed 1x] ………… [clock + window] / Track + alarm ticks
└─ EvidenceDetail · LiveRegions
```

DOM order is the tab order of Requirement 11.5: Top_Bar (Notebook_Button, then Menu button), Room_Witness_Control, Foreman_Note, Side_Panel, Replay_Deck. The Hint and Glossary popovers render right after the Top_Bar.

### Layout

`data-side` replaces `data-notebook` on `.gs-room`. Rows are unchanged: `top` 48 px, `room` `minmax(0, 1fr)`, `guide` auto, `deck` auto, with the deck at most 120 px. At 1280 px and wider, when `data-side` is `witness` or `notebook`, columns are `minmax(0, 1fr) min(50vw, 44rem)` and the side panel takes the second column of the `room` row. Below 1280 px the panel takes the `room` area on a higher layer. Both panels share the class `gs-side` for the shared rules (background, entrance, inner scroll). The column appears at once, with no width transition, so the canvas resizes once (`investigation-room` D7). `.gs-room` keeps `height: 100dvh; overflow: hidden`. Only `.gs-side-body` scrolls.

## Reused components

| Component | Status | Change |
|---|---|---|
| `Scrubber` | Kept | Only `aria-describedby` target stays `gs-deck-keys`, now a visually hidden paragraph |
| `TickStrip` | Adapted | Drop the note `MarkerRow` and the note tick code. Alarm row unchanged |
| `ReplayDeck` | Adapted | Remove 7 controls, add `SpeedButton`, call `deckKeyAction`, show the "Stops at alarms" text |
| `SignalChart`, `TrendChart` | Kept | Reused in the sheet |
| `MachineCard`, `LogbookCard`, `UnderTheHood`, `plain-format.ts` | Moved to `room/witness/` | `onAsk` becomes optional and the Ask button renders only when given. Task 9.3 removes the prop |
| `StatusPanel` | Kept | `plain` variant reused |
| `NotesPanel` | Adapted | New optional `witness?: Witness` filter |
| `WitnessPanel` | Adapted, then deleted | Task 3.3 extracts `AskBox`. `WitnessPanel` renders the radio list plus `AskBox`. Task 9.3 deletes it with its test, once nothing imports it |
| `TestimonyView` | Kept | `conversation` mode as is. `revealSeq` now comes from `witnessPanel` |
| `WireTapPanel` | Kept | Rendered with `pins` off |
| `Notebook`, `NotebookTabs`, `CluesPage`, `AccusePage` | Adapted | Two tabs; no `onAskMachine`; no `moveFocus` hack; Clues drops `EventList` |
| `MachinesPage`, `WitnessesPage` | Deleted | Task 9.3, after the sheet's tests exist |
| `Menu`, `KeysDialog` | Adapted | New items; keys list extended |
| `TopBar` | Adapted | Five items: objective, badge, narrator status, Notebook button, Menu button |
| `RoomView` | Adapted | Backdrop model only (no Notebook button) |
| `Backdrop` | Adapted | Tag visibility rule (CSS) |
| `SeanceSwitch`, `HintPopover`, `GlossaryPanel`, `Popover`, `Dialog`, `PinControl`, `EvidenceChip` | Kept | – |
| `ForemanNote`, `GuideTag`, `useGuideTarget` | Kept | Tag copy changes |
| `Scene.tsx`, `WitnessList.tsx` | Kept, untouched | `scene.css` changes |

## State model

### Types (`state/state.ts`)

```ts
// Step A (task 4.1): additive
export interface WitnessPanelState {
  open: boolean;
  /** Under_The_Hood disclosure, kept for the session (3.7). */
  underTheHood: boolean;
  /** Seq of an exchange shown again by a room ask (D24 of investigation-room); null otherwise. */
  revealSeq: number | null;
}
// UiState gains: witnessPanel: WitnessPanelState   // { open: false, underTheHood: <stored>, revealSeq: null }

// Step B (task 9.3): narrowing
export type NotebookPage = 'clues' | 'accuse';
export interface NotebookState { open: boolean; page: NotebookPage }   // default page 'clues'
```

`createInitialState({ seanceOffline, guideProgress, notebookPage, underTheHood })` sets the defaults. `PlaybackState` keeps `stopAtAlarms`.

### Actions and rules

| Action | Rule after task 8.4 |
|---|---|
| `roomWitnessActivated { witness, reuse }` | `selectedWitness = witness`; `witnessPanel.open = true`; `notebook.open = false`; `witnessPanel.revealSeq` as before (set only when the recomputed decision agrees and is `reuse-exchange`); the "shown again" announcement as before |
| `notebookOpened { page? }` | `notebook.open = true`; page as before; `witnessPanel.open = false` and `revealSeq = null` |
| `notebookClosed` | as before |
| `witnessPanelClosed` (new) | `witnessPanel.open = false`, `revealSeq = null` |
| `witnessHoodToggled` (new, task 4.1) | flips `witnessPanel.underTheHood`. `underTheHoodToggled` is removed in 9.3 |
| `pageSelected { page }` | sets the page only |
| `cursorSet`, `cursorStepped`, `previousEvent`, `eventJump`, `knownEndJump`, `questionSent` | clear `witnessPanel.revealSeq` (they clear `notebook.revealSeq` until 9.3) |
| `stopAtAlarmsToggled` | as before, plus one polite announcement `copy.deck.stopAtAlarmsAnnounce(on)` with cursor 0 |
| `witnessSelected` | unchanged: selects, opens nothing |

**Invariant I1:** never `notebook.open && witnessPanel.open`. **I2:** `witnessPanel.revealSeq` names a kept record whose cursor equals the Cursor, or is `null` (P15 of `investigation-room` carries over to the new field).

`highlightTargets(guide, { notebookOpen, sheetOpen })` replaces the old `{ open }` argument.

### Persistence

`createPageStore` accepts `clues` and `accuse` only (D13): its `PAGES` list in `storage.ts` narrows in task 9.1. `PageStore`, `UnderTheHoodStore` and the `ghost-shift.*` keys are unchanged. `App.tsx` reads the page default `clues` and writes `witnessPanel.underTheHood` for the Under the hood flag. `privacy.pbt.test.tsx`'s `KNOWN_VALUES` for the page key becomes `/^(clues|accuse)$/`.

## The Witness_Sheet

### Props and structure

```ts
interface WitnessSheetProps {
  state: UiState;          // selectedWitness, cursor, pending, testimony, witnessPanel
  data: CaseData;          // ledger, index, worker
  ask: Ask;
  onClose(): void;
}
```

```
<section id="gs-witness-sheet" aria-label="Witness: The Belt" className="gs-side gs-sheet" onKeyDown=Escape>
  <header>  <h2>The Belt</h2> <p muted>Belt speed sensor</p> <button>Close panel</button> </header>
  <div className="gs-side-body">
    <WitnessReadings witness cursor index />                    // by kind, below
    <h3>Conversation</h3> <TestimonyView state mode="conversation" revealSeq />
    <AskBox ask />                                              // quick questions, text, [Ask] primary
    <UnderTheHood expanded cursor index worker />               // collapsed; no pins
  </div>
</section>
```

Headings: the sheet title is h2; section headings are h3 (`Panel level={3}`).

### `WitnessReadings` by witness

| Witness | Content | Pin_Controls |
|---|---|---|
| `drive` (CUR), `stator` (TMP), `belt` (SPD), `bearing` (VIB) | The `MachineCard` body without its title and Ask: Plain_Reading with glyph, normal range, `SignalChart variant="sparkline"`, TMP and VIB "Last 8 hours" disclosure | 1: `index.sampleAt(code, cursor).id` |
| `logbook` | `StatusPanel variant="plain"` | 1: status sample (already inside `StatusPanel`) |
| `day-shift`, `night-watch` | `NotesPanel witness={w}`, or `copy.witness.noNote` when empty | 1 per visible note |

The machine-card code is moved, not rewritten. Its card chrome (`article`, title) is replaced by the sheet header. The glossary Term_Buttons stay beside the plain name.

### Opening, closing, focus

- Open: `useRoomAsk` is unchanged. The Room_Witness_Control handler dispatches `roomWitnessActivated`. Focus is not moved (`investigation-scene` D13).
- Close: the Close button and Escape (while focus is inside) dispatch `witnessPanelClosed`, then focus `[data-gs-witness="<witness>"]` inside `main`; if none is present, the Notebook_Button.
- Switching: another control while open only changes `selectedWitness`; the sheet re-renders in place.
- When the Notebook opens with focus inside the sheet, the sheet unmounts and the Notebook's own focus rule moves focus to its active tab. When the sheet opens with focus in the Notebook (a click on a part cannot put focus there), nothing moves.
- A `PanelBoundary` wraps the sheet, so one error shows the plain panel message and nothing else fails.

## Top_Bar, Menu

`TopBar` props: `objective`, `seanceOffline`, `endpoint`, `notebookOpen`, `replayEnabled`, `onHint`, `onGlossary`, `menuRef`. It takes no Cursor, so a cursor step cannot re-render it (`notebookOpen` changes only when the panel opens or closes). `NarratorStatus` is a `span` with `copy.room.narrator.*`.

The Notebook_Button is the one button before the Menu button, and it is the existing one: `aria-expanded={notebookOpen}`, `aria-controls={NOTEBOOK_ID}`, `useGuideTarget('notebook-button')`, the `GuideTag` after it, dispatching `notebookOpened` or `notebookClosed`. It stays in `TopBar.tsx`; no code moves to `RoomView`.

`Menu` gains `onHint` and `onGlossary`. Each item calls `onClose()` first and then the handler. It also gains `StopAtAlarmsSwitch`, a `role="switch"` button bound to `playback.stopAtAlarms`. Items are two lists under `h3` labels "Help" and "Settings". The popover has `overflow-y: auto` and the existing `max-height`.

## Replay_Deck

```
<section "Replay deck">
  row 1:  [▶ Play]  [Speed 1x]  ·  "Stops at alarms" (only when on)  ··············  12:34:56  window
  row 2:  Track slider
          alarm ticks (one roving toolbar)
  hidden: <p id="gs-deck-keys"> shortcuts for the Track </p>
```

`SpeedButton`: text `copy.deck.speeds[i]`, `aria-label={copy.deck.speedName(current, next)}`, `onClick` dispatches `speedSet` with the next speed of `PLAYBACK_SPEEDS`. A Guide_Highlight spreads `data-guide-active` (target `speed`).

### Deck shortcuts (`room/deck-keys.ts`)

```ts
export function deckKeyAction(e: Pick<KeyboardEvent,
  'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target'>): Action | null
```

Returns `null` for modified keys, for a text field target, and for Space or Enter on a button. Table:

| Key | Action |
|---|---|
| `ArrowLeft`, `ArrowRight` | `cursorStepped` −1, +1; with Shift −10, +10 |
| `PageDown`, `PageUp` | `cursorStepped` −60, +60 |
| `Home`, `End` | `cursorSet` 0 and 900 |
| `[` | `previousEvent` |
| `j`, `J` | `knownEndJump` |
| `a`, `A` | `stopAtAlarmsToggled` |
| `k`, `K` | `playToggled` |

`ArrowUp` and `ArrowDown` are not mapped (the slider keeps them). `ReplayDeck.onKeyDown` calls `deckKeyAction` only when `!e.defaultPrevented`, then `preventDefault()` and `dispatch`. The slider prevents default for its own keys, so there is no double dispatch. A parity test (task 7.1) feeds each key to the slider and to Play and expects the same cursor result.

## The room's witness controls

### Scene Witness_List (`scene.css` only)

```css
.gs-scene { position: relative; width: 100%; height: 100%; }          /* single area */
.gs-scene-canvas { position: absolute; inset: 0; }                    /* fills the Room_View */
.gs-scene-witnesses { position: absolute; left: .5rem; bottom: .5rem; z-index: 2;
                      display: flex; gap: 4px; pointer-events: none; }
.gs-scene-witnesses button { /* visually hidden: 1px, clip-path, white-space: nowrap */ }
.gs-scene-witnesses button:focus-visible,
.gs-scene-witnesses button[data-hover] { /* the chip: auto size, min 24px, raised bg, text, border, nowrap */ }
.gs-scene-witnesses button:focus-visible { outline: 2px solid var(--gs-focus); }
```

The toolbar keeps `role="toolbar"`, its roving tabindex, `aria-pressed` and names. The chip uses existing tokens only (`raised` on `text`, already a contrast pair). `witness-row.test.ts` is rewritten to assert these rules (list absolutely positioned, no grid row, buttons collapsed, chip on focus and hover, focus outline inside the chip). `Scene.test.ts` already checks the list is the canvas's next sibling; it keeps passing because the DOM is unchanged. Guide highlight CSS `.gs-room-view[data-guide-target='room-witness'] .gs-scene-witnesses` changes to `.gs-room-view[data-guide-target='room-witness']` with `outline: 3px dashed var(--gs-guide); outline-offset: -3px`.

### Backdrop

`.gs-hotspot-tag` becomes hidden (visually hidden clip) by default and visible on `.gs-hotspot:hover`, `:focus-visible` and `[aria-pressed='true']`. The accessible name stays on the button's `aria-label`. The dashed outline at rest stays. No TSX change.

## Guide

### Step table

| # | Title | Completes when | Targets | Closed-panel redirect |
|---|---|---|---|---|
| 1 | What happened | `guideAcknowledged` | `got-it` | – |
| 2 | Play the replay | paused → playing | `track`, `speed`, `play` | – |
| 3 | The loudest alarm is not always the cause | Manual_Cursor_Action; below `baselineT`, or any change when `baselineT` is null | `track` | – |
| 4 | Ask a machine | a reply is added, or a `reuse-exchange` shown again | `room-witness` | – |
| 5 | Pin a clue | a new ID in `pinSet` | `first-pin` | `room-witness` when the sheet is closed or has no Pin |
| 6 | Open the notebook | `!prev.notebook.open && next.notebook.open` | `notebook-button` | – |
| 7 | Accuse | a new `current.seq` | `accuse-tab` | `notebook-button` when the Notebook is closed |

`GuideTarget` loses `rewind`, `speed-16`, `step-back`, `witnesses-tab` and gains `speed`. In `guide.ts` the baseline code (`beginStep`, `advanceGuide`'s `loadSucceeded` branch, `foremanNoteFor`) keys on step 3 instead of 4. `copy.foreman.step4NoAlarm` is renamed `step3NoAlarm`. `stepCompleted` gets the new case order. `progressToStorage` and `progressFromStorage` do not change.

The Notebook marks its first `.gs-pin` for step 5 today (`first-pin`). That responsibility moves to `WitnessSheet`, which reports "no Pin here" to the room the same way (`onFirstPinMissing`).

### Hint copy

Only the tier 2 strings in `copy.hints.tiers` change (they name controls). `chooseHint`, `hint-table.ts` logic, situations and the tier-3 confirmation do not.

## Copy plan

All strings in `src/ui/copy.ts`, wording within the sentence and no-ID rules of `copy-length.test.ts`.

| Key | Text |
|---|---|
| `room.narrator.offline` / `.live` / `.unreachable` | "Séance offline" / "Séance live" / "Séance unreachable: offline testimony" (the existing `seance.unreachable`) |
| `menu.help`, `menu.settings` | "Help", "Settings" |
| `menu.hint`, `menu.glossary` | "Hint", "Glossary" |
| `menu.stopAtAlarms`, `menu.stopAtAlarmsDescription` | "Stop at alarms", "Pause the replay when an alarm sounds" |
| `deck.speedName(current, next)` | `Playback speed ${current}. Press to change to ${next}` |
| `deck.stopAtAlarmsFlag` | "Stops at alarms" |
| `deck.stopAtAlarmsAnnounce(on)` | "Stop at alarms on" / "Stop at alarms off" |
| `deck.keys` (hidden description) | "Space or K: play/pause · ←/→: 1 s · Shift+←/→: 10 s · Home/End: start/end · [: previous event · J: furthest time · A: stop at alarms" |
| `deck.keysFull` | existing lines, plus "J: jump to the furthest time you reached", "A: stop at alarms on or off" |
| `witness.region(name)` | `Witness: ${name}` |
| `witness.close` | "Close panel" |
| `witness.conversation` | "Conversation" |
| `witness.noNote` | "No note from this witness yet." |
| `witness.quick` | "Quick questions" |
| `notebook.pageHeadings` | `clues: 'Clues'`, `accuse: 'Incident report'` |
| `foreman.steps[1].text` (step 2) | "This deck replays the night like a tape. Click the left end of the track to rewind. Press the speed button until it shows 16x, then press Play. At 16x the whole night plays in under a minute." |
| step 3 text | "The last alarm is the loudest one. Trouble usually starts earlier and quieter. Click the track or press the left arrow to go back before the first alarm. Find the reading that left normal first." |
| `foreman.step3NoAlarm` | "Trouble usually starts quietly, before any alarm. Click the track or press the left arrow, and find the reading that left normal first." |
| step 4 (Ask a machine) | "Machines remember what they measured. Click one in the shed and read its panel. Then ask it a question." |
| step 5 (Pin a clue) | "When a reading or an answer matters, press its Pin button. Pinned clues go into your report." |
| step 6 (Open the notebook) | "Your notebook keeps your pinned clues, the alarm log and the shift notes. Open it." |
| step 7 (Accuse) | "When your clues tell a story, open Accuse in the notebook. Choose a cause, check your clues and file the report." |
| `foreman.tags` | "Got it", "Track, speed, then Play", "the track", "a machine", "a Pin button", "Notebook", "Accuse" |
| `hints.tiers['find-change'][2]` | "Click The Belt in the shed. Step back through the night and watch its reading." |
| `hints.tiers['find-strain'][2]` | "After The Belt changed, click The Drive and The Logbook. Pin what strained." |
| `hints.tiers.ready[2]` | "Open the notebook, then Accuse. Choose a cause and attach your clues." |
| `hints.tiers['find-normal'][2]`, `.ready[1]` | reworded only where they name a removed control ("Open Accuse" stays) |

Removed keys (each removed by the task that deletes its last reader): `copy.deck.rewind`, `rewindName`, `back`, `backName`, `forward`, `forwardName`, `jumpTo`, `speed`, `stopAtAlarms` (moved to `menu`), `previousEvent`, `noteTicks`; `copy.notebook.machines`, `witnessesTab`, `pageHeadings.machines`, `pageHeadings.witnesses`; `copy.machines.ask`; `copy.room.hint`, `copy.room.glossary`; `copy.foreman.step4NoAlarm` (renamed). A source test (task 11.4) fails when one of them comes back.

## Visual pass

### Type scale (`theme/app.css`, `:root` block)

| Token | Value | Used by |
|---|---|---|
| `--gs-fs-xs` | 0.75rem | tags, muted labels, hotspot tags, deck window |
| `--gs-fs-sm` | 0.875rem | secondary text, buttons in dense rows, foreman text |
| `--gs-fs-md` | 1rem | body, buttons, `h2`, `h3` |
| `--gs-fs-lg` | 1.25rem | sheet and page titles |
| `--gs-fs-xl` | 1.75rem | `h1`, the Big_Clock (28 px, as today) |
| `--gs-fs-display` | 2.25rem | cold open only |

Body moves from 0.95 rem to 1 rem. The browser task checks the deck and Top_Bar heights again after this. Every other `font-size` in the file is replaced by the nearest token.

### Borders

Rules: panel edges become a background step (`--gs-panel` against `--gs-raised`), not a line; list items are separated by spacing; the sheet sections have no box; the Machine card box goes with the card chrome; printouts keep their paper edge (it is the paper); focus outlines, the dashed Guide_Highlight and the dashed Foreman_Note stay. The `[aria-pressed='true']` double 4 px border becomes `border-bottom: 3px solid` plus bold text (shape and text, not colour). The test counts every line that sets a border property (same pattern as task 1.1) and compares it with the baseline recorded there. A source test (task 11.4) fails when one of the removed keys comes back.

### Primary action

`.gs-primary`: background `--gs-text`, text `--gs-bg`, no border. It sits on Play/Pause (`gs-deck-play`), the Ask button, the Accuse button, and the "Got it" or "Close guide" button. The pair (`bg` on `text`) is added to `CONTRAST_PAIRS`. Other buttons keep the current `raised` look, with the border removed except on focus.

## Test migration

| Old test file | Becomes | Notes |
|---|---|---|
| `room/TopBar.test.tsx` | Same file | The banner holds exactly two buttons, Notebook then Menu; Notebook button has `aria-expanded` and `aria-controls`; Narrator_Status texts; no Hint or Glossary button |
| `room/Menu.test.tsx` | Same file | Groups; Hint and Glossary open and return focus to the Menu button; Stop at alarms switch |
| `room/ReplayDeck.test.tsx` | Same file | Deck items; Speed cycle; shortcut parity; "Stops at alarms" text |
| `room/TickStrip.test.tsx`, `TickStrip.pbt.test.tsx` | Same files | Note row cases removed; alarm cases and the tick no-future property kept |
| `room/Backdrop.test.tsx`, `Backdrop.pbt.test.tsx` | Same files | Tag visibility by CSS rule; roving and fallback focus kept |
| `room/RoomScreen.test.tsx`, `.online`, `.render-count`, `.should` | Same files | `data-side`; Notebook_Button; click a part opens the sheet; `render-count`: sheet and Top_Bar do not re-render needlessly |
| `room/RoomScreen.nofuture.pbt.test.tsx` | Same file | `NOTEBOOK_VIEWS` becomes seven side views: closed, sheet of a sensor, of The Logbook, of a human witness, sheet with Under the hood open, Clues, Accuse. Branch averages stay ≥ 35, floor 12 |
| `room/privacy.pbt.test.tsx` | Same file | Page values `clues`/`accuse`; Op `hood` through the sheet |
| `room/room-ask.test.tsx`, `room-ask.pbt.test.ts` | Same files | Assert the sheet and `witnessPanel.revealSeq`, not the Witnesses tab |
| `notebook/Notebook.test.tsx` | Same file | Two tabs, no Machines or Witnesses |
| `notebook/MachinesPage.test.tsx`, `MachinesPage.pbt.test.tsx` | `room/witness/WitnessReadings.test.tsx`, `WitnessSheet.pbt.test.tsx` | The Machines examples (370, 371, 380) and the no-future property move to the sheet |
| `notebook/WitnessesPage.test.tsx` | `room/witness/WitnessSheet.test.tsx`, `AskBox.test.tsx` | Conversation, hiding, 20-exchange limit, pending |
| `notebook/ConversationLog.pbt.test.tsx` | Same name, moved to `room/witness/` | Rendered inside the sheet |
| `notebook/UnderTheHood.test.tsx`, `plain-format.test.ts` | Moved to `room/witness/` | Imports only |
| `notebook/pin-everywhere.test.tsx` | Same file | Places: sheet reading, status sample, shift note, chip, alarm printout, detail. Not the wire tap |
| `notebook/CluesPage.test.tsx`, `AccusePage.test.tsx` | Same files | Clues drops the events list |
| `panels/WitnessPanel.test.tsx` | `room/witness/AskBox.test.tsx` | The radio list tests are dropped with `WitnessPanel` |
| `onboarding/guide.test.tsx`, `guide.pbt.test.ts` | Same files | New table; baseline at step 3; targets |
| `onboarding/hints.*.test.*`, `HintPopover*.test.tsx` | Same files | Opened from the Menu; tier 2 text |
| `state/reducer.test.ts`, `reducer.pbt.test.ts` | Same files | `witnessPanel`, exclusion, new announcement |
| `case-1.solve.scenario.test.tsx`, `case-1.guide.scenario.test.tsx` | Same files | Requirement 13.3 |
| `App.shell.test.tsx`, `App.test.tsx` | Same files | Menu route for Hint and Glossary; sheet after a part click |
| `src/scene/witness-row.test.ts` | Same file | The collapsed list rules |

### Properties

| # | Property | File | Runs |
|---|---|---|---|
| P-S1 | For all action sequences, `!(notebook.open && witnessPanel.open)`; `revealSeq` stays valid (I1, I2) | `state/side-panels.pbt.test.ts` (new) | 200; dedicated arbitraries for open-sheet-then-notebook, notebook-then-room-click, repeated room ask |
| P-S2 | Witness_Sheet truncation-equivalence and no future tokens for each of the 7 witnesses | `room/witness/WitnessSheet.pbt.test.tsx` (replaces Machines P4) | 100 |
| P-S3 | One Pin per reading: for all witnesses and cursors, the Reading_Section has exactly one Pin per visible reading (sensors and Logbook 1, humans one per visible note), the wire tap none | same file | 100 |
| P-S4 | Deck shortcut parity: for all key sequences, the state after keys sent to the slider equals the state after the same keys sent to Play | `room/deck-keys.pbt.test.tsx` (new) | 100 |
| P11, P12 | Room truncation and room no-future with the new views | `RoomScreen.nofuture.pbt.test.tsx` | 15 per case (as today) |
| P14 | Stores: known keys and values only | `privacy.pbt.test.tsx` | 25 |
| carried | `reducer.pbt`, `playback.pbt`, `guide.pbt`, `hints.pbt`, `room-ask.pbt`, `TickStrip.pbt`, `Backdrop.pbt`, `ConversationLog.pbt` | existing files | as today |

Each branch of each property is drawn from its own weighted arbitrary and counted, as in `investigation-room`.

## Error handling

- A throw while rendering the sheet shows the plain panel error in the side column; the room, deck and Top_Bar keep working (`PanelBoundary`).
- `witnessPanelClosed` with no panel open is a no-op. `roomWitnessActivated` with a stale `reuse` sets no `revealSeq` (as today).
- A stored Page that is not `clues` or `accuse` reads as nothing stored; storage that throws keeps the value in memory (as today).
- `deckKeyAction` returns `null` for anything it does not own, so unknown keys behave as before.
- If WebGL is missing or the scene fails, the Backdrop and its Hotspots serve the same controls (unchanged).

## Risks

1. **Tests that name removed controls.** Many tests click "Hint", "Notebook" or a page tab. Tasks 6.1, 8.4 and 9.1 move those clicks into helpers first, so later tasks change the helpers, not the tests.
2. **The 1 rem body size** may push the deck past 120 px. Task 12.3 measures it. If the deck is over 120 px, reopen task 11.1 and use `--gs-fs-sm` in the deck rows.
3. **Collapsed Witness_List and pointer users.** A pointer user hovers a part and sees the chip. A pointer user with no hover (touch) sees no label until selection. Touch is not a target (A5 of `investigation-room`).
4. **Old stored guide step.** Resumes at the same number in a new order (Requirement 8.6). Accepted.

## Verification plan (task 12.3)

A headless Chrome loop over `vite preview`, with throwaway scripts in the OS temp directory (as in the `investigation-room` 14.2 check). For each of 1280×720 and 1024×768 and each state of Requirement 10.1, evaluate in the page:

```js
({
  doc: document.scrollingElement.scrollHeight <= innerHeight && document.scrollingElement.scrollWidth <= innerWidth,
  room: (r => r.scrollHeight <= r.clientHeight && r.scrollWidth <= r.clientWidth)(document.querySelector('.gs-room')),
  top: document.querySelector('.gs-topbar').getBoundingClientRect().height,
  deck: document.querySelector('.gs-deck-slot').getBoundingClientRect().height,
})
```

Then press Tab from the top of the page and count distinct focus stops until it wraps (target 7), once with the scene and once with `--disable-3d-apis` (Backdrop). Then for each of the seven witnesses: pointer click and keyboard activation; read `[aria-label^="Witness:"]`; check by eye in a screenshot that the chip covers no witness part; check that `.gs-scene-witnesses` has no box taller than 1 px while nothing has focus. Then Play at 1x, 4x and 16x with the sheet open, reading the clock over 5 s. Results go into `docs/kiro-log.md`. Anything not run stays unchecked in `tasks.md` with steps for the user.
