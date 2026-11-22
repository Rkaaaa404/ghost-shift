# Design Document: investigation-room

## Overview

The Room_Screen replaces the Investigation_Layer as the only investigation screen. It is a CSS grid with four rows: the Top_Bar, the Room_View (the 3D scene or the 2D Backdrop), an optional Foreman_Note row, and the Replay_Deck. The Notebook is a non-modal region. At 1280 px and wider it opens as a second grid column beside the Room_View, and the Room_View and the Scene shrink to the remaining width. Below 1280 px it covers the Room_View. Its four Pages hold the existing panel components, most of them unchanged and a few with a small `variant` prop.

All case state stays in the one `useReducer` of `investigation-ui` U1. This spec adds four slices to `UiState`: playback, notebook, guide and hints. It also adds the question label to each testimony record and raises the per-witness log to 20 exchanges. Playback is driven by a frame ticker hook that dispatches at most one `playbackTick` per animation frame. Each tick goes through the same `moveCursor` function as a manual one-second step, so every cursor rule applies at each second. Manual cursor actions pause playback inside the reducer. The Guide is a pure post-step of the reducer: `advanceGuide(prev, next, action)` completes a step only when its action happened. Hints come from a pure `chooseHint()` function over the Hint_State, using `check()` for the candidate evidence. Nothing in the Guide, the Hints or the Glossary calls the network or the narrator. A machine that already answered "What do you see now?" at the Cursor is not asked again from the room (D24).

`src/sim`, `src/engine`, `src/data`, `api` and `scripts` do not change. In `src/scene` this spec changes the investigation camera preset and two lights-out constants in `look.ts`, the full-bleed layout in `scene.css`, and adds the confirmed `onUnavailable` call to `Scene.tsx` (R11). The hit boxes in `witness-parts.ts` do not change.

Ground truth: `requirements.md` (approved, R9–R13 confirmed by the player, revised with the player's five fixes: side-by-side Notebook, guide order, cause lines, no repeated questions, longer log), `product.md`, `tech.md`, `structure.md`, `register-map.md`, `grounding.md`, `#case-1`, `investigation-ui` and `investigation-scene` `design.md`, and the code listed under Consumed code.

### Consumed code (read for this design)

| Module | What the room uses |
|---|---|
| `src/ui/App.tsx` | Boot phases, `ReduceEffectsContext`, `ShellContext`, `useQuestions`, `replaying` flow; renders `InvestigationLayer` today |
| `src/ui/screens/InvestigationLayer.tsx` | Scene model derivation, `onSelectWitness` (dispatch `witnessSelected`, then `ask({ intent: 'observe' }, witness)`), `PinStateContext` keyed by Visible_Pins content, alarm cue effect, panel wiring |
| `src/ui/state/state.ts`, `actions.ts`, `reducer.ts`, `selectors.ts`, `context.ts` | `UiState`, `moveCursor` (clamp, `maxVisited`, hidden-pin and alarm-crossing announcements, clearing announcements whose `cursor > t`), `addTestimony` (keeps `TESTIMONY_PER_WITNESS` per witness, 3 today), `effectiveResult`, `shownTestimony` |
| `src/ui/narration/use-questions.ts` | `Ask = (question, witness?) => void`, stable, reads state from a ref |
| `src/engine/checker/h1.ts`, `h2.ts`, `h3.ts`, `case-1-rules.ts` (read only) | What each hypothesis's rule looks for, used to word the Cause_Lines (D25) |
| `src/ui/panels/*` | Props of every panel (component table below); `Scrubber` key table and rAF-batched drag; `SceneSlot` glob loader, WebGL 2 check, `SceneBoundary` |
| `src/ui/a11y/Dialog.tsx`, `RadioGroup.tsx`, `LiveRegions.tsx`, `use-reduced-motion.ts` | Focus-trapped dialog whose Escape handler calls `stopPropagation`; roving radio group with `data-*` passthrough; live regions with one `playerTime` per announcement |
| `src/ui/copy.ts`, `storage.ts`, `constants.ts`, `theme/tokens.ts`, `theme/app.css` | Copy object, `createBooleanStore` pattern, `BOUNDARY_CURSORS`, token table and contrast test |
| `src/ui/test-support/render.tsx`, `layer.ts`, `arbitraries.ts`, `dom-tokens.ts` | `renderApp`, `renderPanel`, `renderWithReducer`, `openLayer`, `scrubTo`, `section`, step arbitrary, token scan (`NUMBER_PATTERN` does not group `1,197`) |
| `src/scene/look.ts`, `Scene.tsx`, `witness-parts.ts`, `scene.css`, `health/focus-fallback.ts`, `resources.ts` | `CAMERA_PRESETS`, `FOG`, `SELECTABLE_EMISSIVE_FLOOR` (a grey emissive added to every selectable group), `AMBIENT_BASE`, `COLORS`; `failOnce` order (disable, move focus to `[data-gs-witness]`, set failed); `canRender` renders an empty fragment without calling anything |
| Scene tests that read `CAMERA_PRESETS` | `animation.test.ts`, `animator.test.ts`, `mapping.test.ts`, `picking.test.ts` read the preset symbolically, so they follow the new values; `picking.test.ts` checks centre picks, corners, at least 60 clickable internal pixels per part, and, against the drawn scene, at least 40 pixels showing the part's own geometry and less than 50% of its clickable pixels hidden by other objects |
| `src/scene/CanvasContent.tsx`, `pipeline/internal-size.ts` | r3f measures the canvas container; on a size change `resizeResources` resizes the render target in place and invalidates one frame. The internal height stays 240 px and the width follows the aspect ratio (240 at 1:1, 320 at 4:3) |

## Assumptions (measured)

**A7 · Framing numbers, measured.** Throwaway `tsx` scripts under the OS temp directory (not in the repo) loaded the repo's `three` 0.187, `witness-parts.ts`, `picking.ts` and `resources.ts`. They projected the eight corners of each `WITNESS_PARTS` hit box with a `PerspectiveCamera` (near 0.1, far 40) at every aspect ratio from 1:1 to 21:9 in steps of 0.01, plus the exact sizes below, and reran both `picking.test.ts` suites at internal sizes 427×240 (16:9), 278×240 (the notebook-open view) and 240×240 (1:1). Room_View sizes: 1280×552 (1280×720 minus a 48 px Top_Bar and a 120 px deck), 1024×600, the same with a 72 px Foreman_Note row (1280×480, 1024×528), and with the Notebook open beside it at 1280×720 (a 640 px column, `min(50vw, 44rem)`): 640×552, 640×480, and 640×456 with the tallest 96 px Foreman_Note.

| Preset | Centre offset, 1:1 … 21:9 | All boxes inside, 1:1 … 21:9 | Smallest box side: 1280×552 / 1280×480 / 640×480 / 640×456 / 1024×600 | `picking.test.ts` at 427, 278 and 240 px wide |
|---|---|---|---|---|
| In the repo: (−1.2, 3.4, 6.2) → (1.2, 1.0, −1.8), fov 50 | −29.6% … −12.7% | No below about 2:1 | 32 / 28 / 28 / – / 35 px | Pass |
| First design draft: (2.0, 5.5, 6.5) → (0.25, 0.8, −1.8), fov 48 | −0.28% … −0.12% | No below 4:3 (28% outside at 1:1) | 38 / 33 / 33 / – / 41 px | **Fail**: the PLC cabinet is 80% hidden behind the booth (limit 50%), at every size |
| **New**: (7.9, 4.5, 4.3) → (1.5, 1.5, −2.3), fov 57 | **+0.11% … +0.05%** | **Yes**, with at least 3.2% of the half-view to spare (at 1:1) | **39.3 / 34.1 / 34.1 / 32.4 / 42.7 px** (Day Shift wall note height) | **Pass** at all three sizes |

The new preset looks across the line from the front right, so the open booth side faces the camera. Against the drawn scene, each part shows at least 120 of its own internal pixels at 427×240 (wall note 120, bearing 177, PLC cabinet 545), and the most hidden part is the PLC cabinet at 30% (the in-repo preset: 68 pixels and 9%). Every unoccluded part's projected centre picks its own proxy first, and both empty corners pick nothing. The union of hit boxes leaves at least 120 px empty at the bottom of the Room_View at 640×480 and 1280×480, so the Witness_List overlay at the bottom edge covers no part (it wraps to about three rows, about 90 px, at 640 px wide). The camera sits 0.1 m inside the right wall plane (x = 8); the wall is beside the camera, not in front, so the near plane never cuts it across the view. The cold-open preset keeps the beacon at NDC (0.01–0.02, 0.06) at every aspect from 1:1 to 21:9, so it does not change (3.6).

The first draft's failure was missed because the earlier measurement ran only the first `picking.test.ts` suite. This revision runs both.

**A8 · Lights-out contrast, computed.** three's Lambert ambient term is `ambientLightColor × diffuse / π` (checked in `node_modules/three/src/renderers/shaders/ShaderChunk`: `getAmbientLightIrradiance` returns the colour, `BRDF_Lambert` returns `RECIPROCAL_PI * diffuseColor`). Fog is applied in linear space, because a render target's output colour space is linear. With the lights out and only the 0.10 ambient (beacon and motor glow ignored, the worst case), the lowest part-to-background ratio is (fog distance from each camera to each hit-box centre):

| `SELECTABLE_EMISSIVE_FLOOR` | `FOG` near/far | Lowest ratio, first-draft camera | Lowest ratio, **new camera** |
|---|---|---|---|
| 0.04 (current) | 6 / 24 | 1.56–1.65 (PLC cabinet) | 1.63 (belt) |
| 0.12 | 6 / 24 | 2.58 | – |
| 0.12 | 9 / 30 | 3.11 | – |
| **0.13** | **9 / 30** | 3.26 (PLC cabinet) | **3.27** (belt; PLC cabinet 3.53, wall note 3.91, clipboard 3.80) |

## Decisions

| # | Decision | Reason / alternative rejected |
|---|---|---|
| D1 | `room/RoomScreen.tsx` replaces `screens/InvestigationLayer.tsx`, with the same props (`state`, `data`, `ask`, `sceneLoader?`, `initialFocus?`) plus `ticker`. `initialFocus` is `'play'` (default, Play/Pause) or `'menu'` (after a replay of the cold open), because the old `'scrubber'` and `'replay'` targets no longer exist. `InvestigationLayer.tsx` is deleted. | Requirement 1.2 forbids the old layout anywhere. Keeping the props lets `App.tsx` change one line and keeps the test harness shape. |
| D2 | The reducer gains four slices: `playback`, `notebook`, `guide` (with `guideProgress`) and `hints`. Popover, Menu, Glossary and disclosure-open flags (other than Under_The_Hood) stay in component state. | Everything that the Guide, the Hints or the no-future properties must see is in the reducer, so properties fold one pure function. Open/closed flags of popovers carry no case data. |
| D3 | Playback runs in `room/use-playback.ts` on an injected `Ticker` (`now()`, `request(cb)`, `cancel(id)`); production uses `performance.now` and `requestAnimationFrame`. Each frame computes the due cursor from elapsed time and dispatches one `playbackTick` if behind. | Elapsed-time catch-up meets 6.2; one dispatch per frame meets 25.2; never skipping a second meets R4. `setInterval` drifts under long frames and cannot catch up without skipping. An injected ticker makes fake-timer tests independent of whether Vitest fakes `requestAnimationFrame`. |
| D4 | Manual_Cursor_Actions pause playback inside the reducer (`pauseFirst`), before the cursor moves. | One place for 6.4, covered by P1. Components cannot forget it. |
| D5 | The "Paused at" announcement marks its time as Player_Time and reports cursor 0. `Announcement.playerTime` becomes `playerTimes: readonly string[]`, so one announcement can join a pause with a hidden-pin notice. | A pause followed by Home leaves a later time in the live region; it is the player's own time (`investigation-ui` interpretation of 20.4). Joining keeps "once" per event. |
| D6 | Known_End is the existing `maxVisited`. A new `knownEndJump` action moves to it. | `maxVisited` already has the R3 meaning and starts at 660. |
| D7 | At ≥ 1280 px the open Notebook is a second grid column, `min(50vw, 44rem)` wide, and the Room_View takes the rest (`minmax(0, 1fr)`). Below 1280 px the Notebook sits in the Room_View's grid area on a higher layer and covers it. The column appears and disappears at once, with no width transition, so the canvas resizes once per open or close. The Notebook's own entrance is an opacity and a small transform inside its column. | 2.5 and 24.2: nothing covers the room. r3f already measures the canvas container, and `CanvasContent` resizes the render target in place and draws one frame (`investigation-scene` 1.3), so the Scene needs no change. Animating the column width would resize the WebGL target every frame. The rejected alternative, an overlay with a third camera preset, needed a new `SceneProps` field (old Should 29.1). |
| D8 | The Foreman_Note gets its own grid row between the Room_View and the Replay_Deck, spanning both columns, sized by its text (about 57 to 105 px, no inner scroll). | It can never cover the deck, a Guide_Highlight target or Notebook content, at any width (16.9). Framing still passes with the row (A7: 34 px at 640×480, 32.4 px with the tallest note). |
| D9 | `SceneProps.onUnavailable?()` (R11). `SceneSlot` gains `onUnavailable` and `placeholder` props. The Room keeps `sceneStatus: 'trying' \| 'unavailable'` in component state and moves focus to the selected Hotspot itself after a fallback. | `Scene.tsx` moves focus to the first `[data-gs-witness]` before the Backdrop exists. The Room records, inside the synchronous callback, whether focus was in the slot, and fixes focus in a layout effect once the Hotspots render (4.8). |
| D10 | The Backdrop is an inline SVG in a 16:9 box (`aspect-ratio`, centred, letterboxed in `shedBg`). Hotspots are HTML buttons absolutely positioned by percentages over that box. | HTML buttons give native focus, names and target sizes. Percentages over a fixed-aspect box keep them on the drawn parts at any size. No asset file, no dependency. |
| D11 | Panels are reused with small `variant` props (component table). Only `TestimonyView` gains a distinct mode (`conversation`). | Requirement 8.8 and P1 of the player. Existing tests keep their default variant. |
| D12 | `TestimonyRecord` and `pending` gain `question: QuestionLabel`. Text questions stay in reducer memory only (R9). `TESTIMONY_PER_WITNESS` in `src/ui/constants.ts` goes from 3 to 20, so `addTestimony` keeps the newest 20 per witness (11.7). `TestimonyView`'s `latest` mode keeps showing three, through a new local `LATEST_SHOWN = 3`. | The log must show the question (11.2) and a real conversation (11.7). The reducer is never persisted; only `storage.ts` writes, and only the three known keys. Memory is trivial: at most 7 × 20 = 140 records, each a validated reply of a few short claims with IDs (well under 2 KB), so under 300 KB in the worst case and in page memory only. Only the selected witness's log is rendered, so at most 20 exchanges are in the DOM. |
| D13 | The Guide is a reducer post-step: after each action, `advanceGuide(prev, next, action, data)` checks the active step's completion predicate. `guideProgress` is persisted by an effect in `App` through `createOnboardingStore`. | Completion stays tied to real actions (16.3) and is testable with the reducer alone (P8). |
| D14 | Guide_Highlight: `GuideContext` gives the active target names; a control marks itself with `data-guide-active` and renders a `GuideTag` ("Next: Play"). CSS draws a static 3 px dashed `::after` frame in the `guide` token. | The focus ring keeps `outline`; the dashed frame and the text label mean the highlight is never colour alone and never moves (16.4, 16.11). |
| D15 | Hints: a pure `chooseHint(input)` picks a Hint_Situation from the Hint_State, then the tier text from a static table. Candidates come from `check(ledger, { hypothesis: CASE_1_ANSWER, pins: visiblePins, cursor })`. `CASE_1_ANSWER = 'H3-jam'` lives in `onboarding/hint-table.ts`. | The checker decides which evidence counts (21.1); the hint only arranges its results. The answer is already in the client bundle (the checker ships there), so the constant reveals nothing new. |
| D16 | `current` gains `hintRecord` (the Hint_Record when the player accused) and the state gains `accusationCount`. | The verdict and the Objective_Tracker must show the record of that accusation (18.8, 14.3, 14.4). |
| D17 | "Ask" on a Machine_Card switches the Notebook to the Witnesses page, so the Ask button unmounts. Focus moves to the Witnesses tab. This holds whether a new Question is sent or an existing exchange is shown (D24). | 2.2 keeps focus on the control used, but that control is gone. The active tab is the nearest stable control, and the reply is announced in the polite region. *Interpretation; see below.* |
| D18 | Framing: the investigation preset becomes (7.9, 4.5, 4.3) → (1.5, 1.5, −2.3), fov 57. Lights out: `SELECTABLE_EMISSIVE_FLOOR` 0.04 → 0.13 and `FOG` near/far 6/24 → 9/30. Hit boxes and the cold-open preset do not change. | A7 and A8. The preset is the only one tried that centres the line, keeps every box inside at 1:1, keeps 32 px at the notebook-open size, and passes both `picking.test.ts` suites. The emissive floor is the only lights-out knob in `look.ts` that `resources.ts` already reads; a paper glow would need a `resources.ts` change, which is outside R12. |
| D19 | `plainValue(code, raw)` = `formatValue` with a comma between thousands. `dom-tokens.ts` reads comma-grouped numbers as one token and normalises them (`1,197` → `1197`). | 9.3 and 20.4. Without the change the scan would split `1,197` into `1` and `197`. |
| D20 | Escape layering uses bubbling: each layer handles Escape on its own root and calls `stopPropagation`. `Dialog` already does. | Focus is always inside the innermost open layer, so the innermost handler runs first (22.4). No global listener. |
| D21 | Every new string lives in `copy.ts` under new sections. A Node test parses `room/`, `notebook/` and `onboarding/` with the TypeScript compiler API and fails on JSX text or string-literal text props. A second test counts words per sentence. | 19.1–19.3. `typescript` is already a dev dependency (used by `src/scene/imports.test.ts`). |
| D22 | `copy.source` (witness descriptions) becomes plain ("Belt speed sensor"). Register numbers appear only in Under_The_Hood, the Evidence_Detail and IDs. | 19.4 and 11.1. |
| D23 | Each Page sits in its own `PanelBoundary`; the deck and the Room_View have one each. Closed Notebook pages are unmounted. `Panel` gains `level?: 2 \| 3`. | 1.8, 8.6, 25.3. Page headings are h2, so panel headings inside a page are h3. |
| D24 | Room asks are decided by a pure `roomAskDecision(state, witness)` in `room/room-ask.ts`: `'reuse-exchange'` when the witness has an Observe_Exchange at `state.cursor` among its kept records, `'reuse-pending'` when `pending` is an `observe` Question for that witness at that cursor, else `'send'`. The Room_Witness_Control, Hotspot and Machine_Card "Ask" handlers dispatch `roomWitnessActivated { witness, reuse }` and call `ask` only for `'send'`. The Witnesses page's own intent buttons and free text always send. | 2.2. The decision reads only records whose cursor equals the current Cursor, so it can never depend on a later entry. It also avoids extra narration: a repeated click no longer reaches the Narration_Router, so it costs no cache lookup, no `/api/narrate` request and no live Gemini call. The Witnesses page buttons are an explicit "ask again". |
| D25 | Each hypothesis option in the Incident_Report shows its Cause_Line from `copy.causeLine[hypothesis]`, under the label "What you would expect to see", linked to the radio with `aria-describedby`. `RadioGroup` gains an optional per-option `description`, plus a `descriptionLabel` rendered before it inside the same described element, so the label "What you would expect to see" is read with the line (task 8.5; `description` already existed). The lines are fixed Static_Text and are worded from the checker rules (Copy plan). | 13.7–13.11. A static line per hypothesis cannot leak the Cursor. Linking it as a description lets a screen-reader user hear it with each option. |

### Interpretations (decided here, flagged for review)

1. **D17 focus after a Machine_Card Ask.** Focus moves to the Witnesses tab. The alternative is to keep the Machines page open and not switch pages, which breaks 9.7.
2. **Fog as a lights-out visibility constant (R12).** `FOG` near/far changes in `look.ts`. Fog carries no evidence, but it also changes the lit view slightly (less haze at the back). The alternative, an emissive floor alone, cannot reach 3:1 for the PLC cabinet (A8: 2.58 at 0.12).
3. **"Darkest adjacent background" (3.4).** The test checks each part against the brightest surface in its adjacency set. That is stricter: passing against the brightest neighbour implies passing against the darkest.
4. **Guide_Highlight on the scene's Witness_List.** The Witness_List is scene DOM. `app.css` styles `.gs-room-view[data-guide-target='room-witness'] .gs-scene-witnesses`, a class name owned by the scene spec. No scene code changes; the coupling is one CSS selector, covered by a Room test.
5. **Step 4 without a visible alarm completes on a Manual_Cursor_Action only.** "Any Cursor move" is read as any Manual_Cursor_Action that changes the Cursor. A `playbackTick` does not count, because step 4 often starts while the replay from step 2 is still playing, and a tick would skip the lesson before the player reads it. This also keeps P8 (no step completes by Playback).
6. **A pending `observe` Question counts as an existing exchange (D24).** A second click while the first answer is on its way shows "Waiting for <name>…" and sends nothing. Step 5 then completes when that reply arrives.
7. **Step 2 names no case time.** The player's note that 1x takes about six minutes to reach the first change is the reason to suggest 16x, but the note does not say it, because "six minutes" would tell a player at Cursor 0 when the first change happens (15.3, 15.4). It says the whole night plays in under a minute at 16x (900 s / 16 = 56 s), a fact about the tape, not the evidence.
8. **"Case solved" wins over a guide that runs again (P10, built in task 3.5).** The Objective_Tracker shows "Case solved" whenever the Effective_Verdict is supported, even while "Replay the guide" is running, so P10's "iff" holds. The guide's own note still shows the step. The text joins its parts with " · ".
9. **The closing note stores progress `done` when it appears (task 3.1).** A reload during the closing note would otherwise resume at step 7 with no verdict to wait for. `guideAcknowledged` in `closing` only turns the guide off. When the case finishes loading while step 4 is the active step (a resume before the load), the baseline is set then (`advanceGuide` on `loadSucceeded`).
10. **Step 5 by a shown-again exchange needs the reducer to agree.** The step completes on `roomWitnessActivated` with `reuse: 'reuse-exchange'` only when `revealSeq` was actually set, so a stale `reuse` value completes nothing.

### Prerequisites (before any task)

1. **`structure.md`**: done. The `investigation-room` scene exceptions now list `onUnavailable` in `Scene.tsx` (R11) and the `FOG` and `SELECTABLE_EMISSIVE_FLOOR` constants in `look.ts` (interpretation 2).


## Architecture

```mermaid
flowchart TB
  App --> Reducer[state/reducer.ts + advanceGuide]
  App --> Room[room/RoomScreen.tsx]
  Room --> TopBar & RoomView & Foreman[onboarding/ForemanNote] & Notebook[notebook/Notebook] & Deck[room/ReplayDeck]
  RoomView --> SceneSlot -.lazy glob.-> Scene[src/scene/index.tsx]
  SceneSlot -.onUnavailable.-> RoomView
  RoomView --> Backdrop[room/Backdrop]
  Deck --> Playback[room/use-playback.ts] -->|playbackTick| Reducer
  Notebook --> Pages[notebook/*Page] --> Panels[panels/* reused]
  TopBar --> Hints[onboarding/hints.ts] --> Check[engine check]
  Reducer --> Check
```

### Module layout (new and changed files)

| Path | Contents |
|---|---|
| `room/RoomScreen.tsx` | The screen: providers (`PinStateContext`, `GuideContext`), grid, focus on mount, alarm cue effect (moved from `InvestigationLayer`), `EvidenceDetail`, `LiveRegions`, `--gs-deck-height` from a `ResizeObserver` on the deck. It renders the Notebook only while it is open, so a Cursor change touches nothing of a closed one (25.3). A room ask that opens the Notebook keeps focus on its control (the Notebook gets `moveFocus={false}`); the Machine_Card "Ask" moves focus to the selected tab (D17). |
| `room/TopBar.tsx` | Banner: `ObjectiveTracker`, `SimulatedLabel`, séance-unreachable text, Notebook, Hint, Glossary and Menu buttons |
| `room/ObjectiveTracker.tsx`, `room/objective.ts` | Pure `objectiveText(input)` and its component |
| `room/Menu.tsx`, `room/KeysDialog.tsx` | Menu popover; Keys dialog |
| `room/RoomView.tsx` | Main landmark; `SceneSlot` or `Backdrop`; scene status; fallback focus |
| `room/room-ask.ts` | Pure `roomAskDecision(state, witness)` (D24) |
| `room/use-room-ask.ts` | `useRoomAsk(state, ask, onActivated?)`: the stable handler shared by the Room_Witness_Control, the Hotspots (through `RoomView`) and the Machine_Card "Ask" (through `RoomScreen`); it decides with `roomAskDecision`, dispatches `roomWitnessActivated` and asks only for `send` |
| `room/Backdrop.tsx`, `room/backdrop-layout.ts` | SVG drawing, Hotspot group, static hotspot table |
| `room/ReplayDeck.tsx`, `room/TickStrip.tsx`, `room/use-playback.ts`, `room/ticker.ts` | Deck, ticks, playback hook, `Ticker` type and `browserTicker()` |
| `notebook/Notebook.tsx`, `notebook/NotebookTabs.tsx` | Region, tab list, close button, Escape |
| `notebook/MachinesPage.tsx`, `notebook/MachineCard.tsx`, `notebook/LogbookCard.tsx`, `notebook/UnderTheHood.tsx` | Machines page |
| `notebook/WitnessesPage.tsx`, `notebook/CluesPage.tsx`, `notebook/AccusePage.tsx` | Other pages |
| `notebook/plain-format.ts` | `plainValue`, `plainRange`, `plainReading` |
| `onboarding/guide.ts` | Step table, `advanceGuide`, `foremanNoteFor`, `highlightTargets`, `progressToStorage` / `progressFromStorage` |
| `onboarding/ForemanNote.tsx`, `onboarding/GuideContext.ts`, `onboarding/GuideTag.tsx` | Foreman note and highlight plumbing |
| `onboarding/hints.ts`, `onboarding/hint-table.ts`, `onboarding/HintPopover.tsx` | Hint chooser, static tier table, popover with the tier 3 confirmation |
| `onboarding/glossary.ts`, `onboarding/GlossaryPanel.tsx`, `onboarding/TermButton.tsx` | Glossary data access (text in `copy.ts`), panel, term popover |
| `a11y/Popover.tsx` | Non-modal popover: `role="dialog"`, `aria-modal="false"`, focus in on open, back to opener on close, Escape with `stopPropagation`, no focus trap |
| `components/EvidenceChip.tsx` | Plain label (witness name and time) that opens the Evidence_Detail, then the ID, then a `PinControl` |
| `storage.ts` | Adds `createOnboardingStore`; Should 31.3 adds `createPageStore` (a string store over the four Page names, same try/catch and in-memory fallback as `createBooleanStore`) and `createUnderTheHoodStore` |
| `constants.ts` | Adds `ONBOARDING_STORAGE_KEY = 'ghost-shift.onboarding'`, `NOTEBOOK_PAGE_STORAGE_KEY = 'ghost-shift.notebook-page'` and `UNDER_THE_HOOD_STORAGE_KEY = 'ghost-shift.under-the-hood'` (Should 31.3), `PLAYBACK_SPEEDS = [1, 4, 16]`, `GUIDE_STEP_COUNT = 7`; `TESTIMONY_PER_WITNESS` 3 → 20 (D12) |
| `a11y/RadioGroup.tsx` | Optional per-option `description`, rendered under the label and linked by `aria-describedby` (D25) |
| `scene-model.ts` | `SceneProps.onUnavailable?` |
| `panels/SceneSlot.tsx` | `onUnavailable`, `placeholder` |
| `screens/InvestigationLayer.tsx` | Deleted (D1) |

### Component tree

```
App
├─ ColdOpen (unchanged; ColdOpenScene in a fixed 16:9 box, app.css)
├─ LoadingScreen (unchanged)
└─ RoomScreen                                  (phase investigation; .gs-room grid, data-notebook="open|closed")
   ├─ TopBar  <header>  banner, h1 visually hidden "Ghost Shift"
   │  ├─ ObjectiveTracker                      (memo; text only, not a live region)
   │  ├─ SimulatedLabel · séance unreachable text (12.5)
   │  ├─ Notebook button  aria-expanded        [guide target 'notebook-button']
   │  ├─ Hint button · Glossary button · Menu button
   │  └─ Menu (Popover): SeanceSwitch · SoundControl · ReduceEffectsSwitch ·
   │        ReplayColdOpenButton · Replay the guide · Keys → KeysDialog · AboutButton
   ├─ HintPopover (Popover, sibling of TopBar so TopBar never re-renders with the cursor)
   ├─ GlossaryPanel (Popover, memo, no cursor)
   ├─ RoomView  <main aria-labelledby="Line 3">  h2 visually hidden "Line 3"   (grid column 1)
   │  ├─ SceneSlot  model · onSelectWitness · onUnavailable · placeholder=<Backdrop showHotspots={false}/>
   │  │     (while sceneStatus === 'trying'; the scene's Witness_List is its control)
   │  └─ Backdrop  drawing + HotspotGroup     (while sceneStatus === 'unavailable')
   ├─ ForemanNote  <aside aria-label="Night foreman">  (guide running or closing)
   ├─ Notebook  <section aria-labelledby> "Notebook"   (open only; else nothing; grid column 2 at ≥ 1280 px)
   │  ├─ NotebookTabs: Machines · Witnesses: <name> · Clues (<n>) · Accuse · Close
   │  └─ tabpanel (PanelBoundary)
   │     ├─ MachinesPage: MachineCard ×4 (CUR, TMP, SPD, VIB) in WITNESSES order with
   │     │     LogbookCard between The Belt and The Bearing · UnderTheHood (WireTapPanel)
   │     ├─ WitnessesPage: WitnessPanel · TestimonyView mode="conversation" (up to 20, revealSeq)
   │     ├─ CluesPage: EvidenceBoard · AlarmLog variant="printout" · EventList · NotesPanel
   │     └─ AccusePage: AccusationPanel (Incident_Report, a Cause_Line per hypothesis) · VerdictPanel · CoronerView
   ├─ ReplayDeck  <section aria-labelledby> "Replay deck"  (PanelBoundary)
   │  ├─ row 1: Rewind · Step back · Play/Pause · Step forward · Jump to <Known_End> ·
   │  │         Speed (RadioGroup 1x 4x 16x) · Previous event · BigClock (+ window)
   │  ├─ row 2: Track (Scrubber chrome="track") over TickStrip
   │  └─ row 3: key list line
   ├─ EvidenceDetail (Dialog, when open)
   └─ LiveRegions (polite, verdict)
```

DOM order is the tab order of 22.2: Top_Bar, Room_Witness_Control, Foreman_Note, Notebook, Replay_Deck. The Hint and Glossary popovers render right after the Top_Bar, so when open they come next in tab order.

### Grid and layering

| Row | Track size | Column 1 | Column 2 (≥ 1280 px, Notebook open) |
|---|---|---|---|
| `top` | 48 px | Top_Bar (spans both) | |
| `room` | `minmax(0, 1fr)` | Room_View; below 1280 px also the open Notebook, on a higher layer | Notebook, `min(50vw, 44rem)` |
| `guide` | `auto` (0 when no note; sized by its text and buttons, no inner scroll) | Foreman_Note (spans both) | |
| `deck` | `auto` (sized by its content: controls, Track, alarm Tick_Strip, note tick row and key list; no inner scroll) | Replay_Deck (spans both) | |

Columns are `minmax(0, 1fr)` alone while the Notebook is closed or the viewport is narrower than 1280 px, and `minmax(0, 1fr) min(50vw, 44rem)` while it is open at 1280 px or wider. At 1280x720 the Room_View is 1280x487 closed and about 640x384 to 640x490 open, because the deck is about 183 px (226 px while a guide tag wraps its row) and the Foreman_Note 57 to 105 px (measured on the production build for task 14.2). `.gs-room { height: 100dvh; overflow: hidden }`. Only Notebook Pages scroll (24.5). Popovers (Menu, Hint, Glossary, term) are `position: absolute` under the Top_Bar and have `max-height: calc(100dvh - 48px - var(--gs-deck-height))`, so they never cover the deck (18.9). `--gs-deck-height` is set on the room root from a `ResizeObserver` on the deck, read once per resize. The deck slot and the guide row have no `max-height` and no `overflow`: a capped, scrolling slot clipped the deck, and the visually hidden text inside it (absolutely positioned against the room) still added scroll height to `.gs-room`, so `focus()` scrolled the room and pushed the Top_Bar off. The deck slot is `position: relative` so that hidden text stays inside it. Below 1280 px the words on Start, the step buttons and Previous event sit in `.gs-deck-label` spans that CSS clips (not `display: none`), and each of those buttons has an `aria-label`, so the controls stay on one row beside the Big_Clock and the names stay.


## Reusing the panels

| Component | Status | Used on | Prop changes |
|---|---|---|---|
| `Scrubber` | Adapted | Replay_Deck Track | `chrome?: 'full' \| 'track'` (default `'full'`). `'track'` renders only the slider; the deck renders clock, window, step buttons and key list. New `onTogglePlay?()`: Space and K on the slider call it (5.9). Keys and drag unchanged. |
| `EventList` | Kept as-is | Clues page, under the alarm Printouts | – |
| `SignalChart` | Adapted | Machine_Card Sparkline | `variant?: 'full' \| 'sparkline'`, `labelledBy?: string`. Sparkline hides the title, tick and alarm text labels and the readout row; it keeps the band with edge lines, out-of-band markers, alarm lines, the cursor line and hover. It uses `preserveAspectRatio="none"` (`ChartSvg` prop `stretch`) in a box 5rem high, so the plot fills the card width and keeps the same time mapping; strokes use `vector-effect: non-scaling-stroke`. `labelledBy` points at the card title and Plain_Reading. |
| `TrendChart` | Kept as-is | Stator and Bearing "Last 8 hours" disclosure | – |
| `WireTapPanel` | Adapted | Under_The_Hood (with the probe, 10.4) | `pins?: boolean` (default false). When set, each register row of the poll gets a `PinControl` for the sample the poll read (`sampleAt(code, record.t)`, so never later than the Cursor). Requirement 12.4 lists "Under_The_Hood readouts"; the panel had no Pin_Control until task 10.5 found it missing. |
| `StatusPanel` | Adapted | Logbook Machine_Card | `variant?: 'full' \| 'plain'`. Plain shows "Running / Torque warning / Thermal trip / E-stop: on\|off" with the ■/□ shapes, the latched tag plus "Nobody acknowledged this warning.", Term_Buttons, and the Pin_Control. No status-word ID text. |
| `AlarmLog` | Adapted | Clues page | `variant?: 'table' \| 'printout'`. Printout renders each row as a paper slip: time, ▲/◆, summary, latched tag, ID, Pin_Control. |
| `NotesPanel` | Kept as-is | Clues page | – (the page wraps it in `.gs-printouts` for the paper look) |
| `WitnessPanel` | Adapted | Witnesses page | `ask` takes the question label (D12). Descriptions use the plain `copy.source` (D22). Free text still lives in component state until sent. |
| `TestimonyView` | Adapted | Witnesses page Conversation_Log | `mode?: 'latest' \| 'conversation'`. Conversation: oldest first, up to `TESTIMONY_PER_WITNESS` (20); each exchange shows the question, "asked at <time>" and the reply; IDs as `EvidenceChip`; one "Later conversation is hidden." marker (11.6); "Waiting for <name>…" at the end while pending. New `revealSeq?: number`: the exchange with that seq is scrolled into view (`block: 'nearest'`) and marked "Shown again" in text, without moving focus (D24). It scrolls again on every room ask that shows it again, even when the player scrolled away in between: `revealSeq` stays the same, so the effect also depends on the `seq` of the polite announcement whose `kind` is `'shownAgain'` (`Announcement.kind` is `'alarm' | 'shownAgain'`). `latest` mode keeps three (`LATEST_SHOWN`). |
| `EvidenceBoard` | Adapted | Clues page | Item order becomes witness name, time, summary, then ID (12.2). Props unchanged. |
| `EvidenceDetail` | Kept as-is | Dialog | – |
| `AccusationPanel` | Adapted | Accuse page Incident_Report | `legend` becomes "What stopped Line 3?"; each hypothesis option gets its Cause_Line as a `RadioGroup` description (D25); attached clues list shows witness name and time with each ID; new prop `hintRecord`, shown as the Hint_Record line. |
| `VerdictPanel` | Adapted | Accuse page | After the verdict word, one plain sentence (13.3); "Hints used: …" from `current.hintRecord` (18.8). Everything else unchanged. |
| `CoronerView` | Kept as-is | Accuse page | – |
| `SeanceSwitch` | Kept as-is | Menu | – |
| `SceneSlot` | Adapted | Room_View | `onUnavailable?()`, `placeholder?: ReactNode` (Scene section) |
| `ShellControls` | Kept as-is | Menu | – |
| `Panel` | Adapted | Every page | `level?: 2 \| 3` (D23) |
| `PinControl`, `EvidenceLink`, `PanelBoundary`, `SimulatedLabel`, `PlayerTimeText` | Kept as-is | Everywhere | – |
| `LiveRegions` | Adapted | Room | Wraps each time in `playerTimes` in `<time data-player-time>` (D5) |

### Machines page

```
MachineCard(code: 'CUR' | 'TMP' | 'SPD' | 'VIB', cursor, index, ask)
  h3 "<plain name>" + TermButton(s)          e.g. "Belt speed" + [rpm]
  p  "<witness name>"                         "The Belt"
  p  Plain_Reading                            "Belt: 1,197 rpm, normal"  (band glyph ●/▲/▼ + text)
  p  "Normal: 1,150–1,250 rpm"                (plainRange from SIGNAL_AXES[code].band)
  SignalChart variant="sparkline"
  PinControl(sample.id) · button "Ask <witness name>"
  (TMP, VIB) <details>-style disclosure "Last 8 hours" → TrendChart
LogbookCard → StatusPanel variant="plain" + "Ask The Logbook"
UnderTheHood: button aria-expanded "Under the hood" → plain sentence + TermButtons → WireTapPanel
```

Card order follows `WITNESSES`: The Drive (CUR), The Stator (TMP), The Belt (SPD), The Logbook, The Bearing (VIB) (9.1). `plainReading(code, raw)` = `` `${short}: ${plainValue(code, raw)} ${unit}, ${band}` ``. The page renders nothing into a live region (9.9).

## Scene availability and the Backdrop

### `SceneProps` and `Scene.tsx` (R11)

```ts
export interface SceneProps {
  model: SceneViewModel;
  onSelectWitness(witness: Witness): void;
  /** Called at most once per mount when the scene cannot render or applies its Fallback. */
  onUnavailable?(): void;
}
```

`Scene.tsx` changes, nothing else:
1. Keep `onUnavailable` in a ref, and add `reported = useRef(false)` with `report = () => { if (!reported.current) { reported.current = true; onUnavailableRef.current?.(); } }`.
2. `useEffect(() => { if (!canRender) report(); }, [])`.
3. In `failOnce`, after the `unmounting` guard and before `moveFocusToWitnessPanel`: `report()`. A normal unmount never reports.

### `SceneSlot`

- `placeholder` is the `Suspense` fallback (4.2: the drawing without Hotspots, `aria-hidden`).
- `onUnavailable` is called once, from an effect, when no loader exists, WebGL 2 is missing or the model is undefined; from `SceneBoundary.componentDidCatch` (chunk load failure, missing `Scene` export, render error); and is passed to `Scene` for its own fallbacks.

### `RoomView`

```ts
const [sceneStatus, setSceneStatus] = useState<'trying' | 'unavailable'>(() => loader === undefined ? 'unavailable' : 'trying');
const restoreFocus = useRef(false);
const onUnavailable = useCallback(() => {
  restoreFocus.current = slotRef.current?.contains(document.activeElement) ?? false;  // synchronous, before the scene moves focus
  setSceneStatus('unavailable');
}, []);
useLayoutEffect(() => {
  if (sceneStatus !== 'unavailable' || !restoreFocus.current) return;
  restoreFocus.current = false;
  backdropRef.current?.querySelector<HTMLElement>(`[data-gs-witness="${selectedWitness}"]`)?.focus();   // 4.8
}, [sceneStatus]);
```

The scene model is derived on every cursor change, as in `InvestigationLayer` today. `onSelectWitness` runs the room ask of D24: `reuse = roomAskDecision(stateRef.current, witness)`, dispatch `roomWitnessActivated { witness, reuse }`, then `ask({ intent: 'observe' }, witness)` only when `reuse === 'send'`. During the cold open no Room exists, so 2.6 holds.

**Placeholder (task 9.3).** The `SceneSlot` placeholder is `<Backdrop showHotspots={false} />`, not the bare `<BackdropDrawing />`, because the drawing needs the centred 16:9 box and the `aria-hidden` wrapper to lay out the same as the final Backdrop. The Top_Bar takes `replayEnabled: boolean` from the room (it has no Cursor prop, 25.3), the Notebook section carries `id="gs-notebook"` (`NOTEBOOK_ID`) for the Notebook button's `aria-controls`, and the Objective_Tracker is a `role="group"` named by its full text (14.7).

**Resizing.** When the Notebook opens or closes at ≥ 1280 px, the Room_View's width changes once. r3f's canvas measures its container, `CanvasContent` resizes the render target in place (`internalSize` keeps 240 px high and follows the aspect ratio) and draws one frame. The Scene is unchanged code; framing holds at every aspect from 1:1 to 21:9 (A7).

### Backdrop drawing (`Backdrop.tsx`)

- One memoized `<BackdropDrawing />` with no props: an inline `<svg viewBox="0 0 640 360" aria-hidden="true" focusable="false">` with `rect`, `polygon`, `line` and `circle` only, classes `gs-shed-*` coloured by tokens. Parts: back wall and floor, the belt and its rollers (x 60–380, y 230–260), the motor (x 400–460), the bearing housing (x 380–410), the drive cabinet (x 470–510, tall), the control booth with a window (x 520–630), the PLC cabinet inside it, the wall note on the booth pillar and the clipboard on the desk. No text, no gradients that animate, no `<animate>`. It never re-renders (25.4).
- Hotspot layer: `div role="group" aria-label="Line 3 witnesses"` over the same 16:9 box. Seven `button`s in `PART_ORDER`-equivalent order (`WITNESSES`), from a static table in `backdrop-layout.ts`: `{ witness, label: 'conveyor belt', left: 10%, top: 62%, width: 50%, height: 10% }` and so on. Each has `data-gs-witness`, `aria-pressed` (selected only), the accessible name "<name>, <part>", a visible tag with the witness name, and `min-width/min-height: 24px`.
- Keyboard: roving `tabIndex` (one stop, selected or first), ArrowRight/Down and ArrowLeft/Up with wrap, Home, End; Enter and Space are the native button click (4.5).
- State shown: only `aria-pressed` from `model.selectedWitness` (4.7). Should 29.2 would add static lights-off and beacon classes from `model.lightsOn` and `model.beaconOn`.
- At ≥ 1280 px with the Notebook open, the Room_View itself is narrower, and the 16:9 box shrinks to fit it (640 × 360 at 1280×720, letterboxed above and below), so every Hotspot stays visible and at least 24 × 24 CSS px (2.5).

## Camera framing (`src/scene/look.ts`)

| Constant | Old | New |
|---|---|---|
| `CAMERA_PRESETS.investigation` | position (−1.2, 3.4, 6.2), target (1.2, 1.0, −1.8), fov 50 | position (7.9, 4.5, 4.3), target (1.5, 1.5, −2.3), fov 57 |
| `CAMERA_PRESETS['cold-open']` | unchanged | unchanged (A7) |
| `SELECTABLE_EMISSIVE_FLOOR` | 0.04 | 0.13 |
| `FOG` | `{ near: 6, far: 24 }` | `{ near: 9, far: 30 }` |

`scene.css` (revised after the 14.2 browser check, which found the wrapped Witness_List laid over the drive cabinet, stator and belt legs in a 640 px wide Room_View): `.gs-scene { position: relative; width: 100%; height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto }` (the `aspect-ratio` and `max-height` rules go); `.gs-scene-canvas { position: relative; min-height: 0 }` in the first row; `.gs-scene-witnesses` is the second row: not positioned, `flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden`, buttons `flex: none; white-space: nowrap`, focus outline drawn inside the button (`outline-offset: -2px`) because the row clips. The list therefore covers no part at any width: in a narrow Room_View it scrolls sideways, and keyboard focus scrolls the focused button into view. It is 34 px high in Chrome (24 px button plus the thin scrollbar), so the canvas is the Room_View minus 34 px. `app.css` draws the Guide_Highlight on it with `outline-offset: -3px`, inside the row, because the row sits on the Room_View edge. The Room_View is never covered at ≥ 1280 px, so the Witness_List needs no free-width variable. The cold open keeps its old size because `app.css` gives its scene container `aspect-ratio: 16 / 9; max-height: min(45vh, 480px)`.

### Measurable checks (Node, no WebGL, R13)

`src/scene/framing.pbt.test.ts` builds a `PerspectiveCamera` from `CAMERA_PRESETS.investigation` and projects the eight corners of every `WITNESS_PARTS` hit box.
- For all aspect ratios a in [1, 21/9] (fast-check `fc.double`, plus 1, 640/552, 640/480, 640/456, 4/3, 16/10, 16/9, 1024/600, 1280/552 and 21/9 as examples): `|(minX + maxX) / 2| / 2 ≤ 0.05` over the union (3.1), and every corner has |x|, |y| ≤ 1 (3.2).
- `src/scene/framing.test.ts`: the canvas is the Room_View minus the 34 px Witness_List row. Measured Room_View heights at 1280x720 are 552 (Notebook closed), 487 (Notebook open, guide skipped) and 406 (Notebook open, Foreman_Note showing); the earlier 480 and 456 figures were estimates, not measurements. At 1280x518, 640x518 and 640x453 every box spans at least 32 x 32 px; at 1024x566, 1024x494 and 640x372 at least 24 x 24 px (3.3). The last size, Notebook open with the Foreman_Note showing, cannot reach 32 px: the wall note is about 0.0711 times the canvas height tall, so 32 px needs 450 px, and the Room_View is 406 px before any list. The camera has no room to zoom (the union fills the view to within 3.2%), so that size holds the 24 px target size of 2.5.8 only. `src/scene/witness-row.test.ts` reads `scene.css` and fixes the row rules above; `Scene.test.ts` checks the list is the canvas's next sibling, not inside it. It also asserts that the camera position is at least 0.05 m inside the room bounds of `geometry/builders.ts` (x and z walls, ceiling beams), read as constants copied into the test with a comment naming their source.

`src/scene/lights-out.test.ts` (3.4): for each part,
`L_part = (1 − f)·(ρ_part·A/π + e) + f·L_fog` and `L_bg = (1 − f)·(ρ_bg·A/π) + f·L_fog`, where ρ is the WCAG relative luminance of the `COLORS` hex (belt: mean of the two stripe colours), `A = AMBIENT_BASE`, `e = SELECTABLE_EMISSIVE_FLOOR`, `L_fog` the luminance of `FOG.color`, and `f = clamp((d − FOG.near) / (FOG.far − FOG.near), 0, 1)` with d the distance from the camera to the hit-box centre. The ratio `(L_part + 0.05) / (L_bg + 0.05)` must be ≥ 3 against the brightest background in the part's adjacency set:

| Part | Adjacent backgrounds |
|---|---|
| drive | floor, walls, conveyor |
| stator, bearing, belt | floor, conveyor |
| logbook, day-shift | booth, walls |
| night-watch | desk, booth |

Updated scene tests under R13: none needs a value edit, because `animation.test.ts`, `animator.test.ts`, `mapping.test.ts` and `picking.test.ts` read the preset symbolically, and A7 shows both `picking.test.ts` suites pass with the new preset. `picking.test.ts` gains one case that repeats its checks at the notebook-open internal size (278 × 240), a new framing test under R13. `Scene.test.ts` gains the `onUnavailable` cases (Testing).


## State model changes

### New `UiState` fields

```ts
// state/state.ts (additions)
export type PlaybackSpeed = 1 | 4 | 16;
export interface PlaybackState { status: 'paused' | 'playing'; speed: PlaybackSpeed }

export type NotebookPage = 'machines' | 'witnesses' | 'clues' | 'accuse';
export interface NotebookState {
  open: boolean;
  page: NotebookPage;          // 'machines' at start; the last active page afterwards (8.5)
  underTheHood: boolean;       // kept for the session (10.1)
  /** Seq of an existing exchange shown again by a room ask (D24); null otherwise. */
  revealSeq: number | null;
}

export type GuideStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** Guide_Progress, as stored (16.8). */
export type GuideProgress =
  | { kind: 'not-started' } | { kind: 'step'; step: GuideStep } | { kind: 'done' } | { kind: 'skipped' };
export type GuideState =
  | { status: 'off' }
  | { status: 'running'; step: GuideStep;
      /** Step 4 only: t of the EARLIEST alarm entry visible when the step began, or null. Never rendered. */
      baselineT: number | null }
  | { status: 'closing'; verdict: Verdict };       // closing note (15.2)

export type HintTier = 1 | 2 | 3;
export type HintSituation =
  'solved' | 'not-visible' | 'find-change' | 'find-normal' | 'find-strain' | 'ready';
export interface HintsState {
  /** Highest tier opened per situation (18.1). */
  opened: Readonly<Partial<Record<HintSituation, HintTier>>>;
  /** Hint_Record: every opened tier, in order (18.8). */
  record: readonly HintTier[];
}

export type ButtonIntent = Exclude<QuestionIntent, 'other'>;
/** What the log shows as the question. Free text stays in memory only (R9). */
export type QuestionLabel = { kind: 'intent'; intent: ButtonIntent } | { kind: 'text'; text: string };

export interface UiState {
  // …all investigation-ui fields, unchanged, except:
  pending: { seq: number; witness: Witness; cursor: number; question: QuestionLabel } | null;
  testimony: readonly TestimonyRecord[];   // TestimonyRecord gains `question: QuestionLabel`; at most TESTIMONY_PER_WITNESS (20) per witness
  current: { seq: number; result: CheckerResult; hintRecord: readonly HintTier[] } | null;
  // new:
  playback: PlaybackState;                 // { status: 'paused', speed: 1 }
  notebook: NotebookState;                 // { open: false, page: 'machines', underTheHood: false, revealSeq: null }
  guide: GuideState;                       // { status: 'off' }
  guideProgress: GuideProgress;            // read from the onboarding store at start
  hints: HintsState;                       // { opened: {}, record: [] }
  accusationCount: number;                 // successful `accused` actions (14.3)
}

// Announcement (D5): `playerTime?: string` becomes
playerTimes?: readonly string[];
```

`createInitialState({ seanceOffline, guideProgress })` sets the defaults above. `maxVisited` is Known_End (D6).

### New and changed actions

| Action | Rule |
|---|---|
| `playToggled` | Playing → `paused` and announce `copy.deck.pausedAt(time)`. Paused and `cursor < 900` → `playing`. Paused at 900 → no change (Play is disabled, R5). |
| `playbackTick` | Ignored unless `playing`. `moveCursor(cursor + 1)`. If the new cursor is 900, set `paused` and announce "Paused at 02:05:00" (6.3, 6.6). |
| `speedSet { speed }` | Sets the speed; status unchanged (6.8). |
| `playbackPaused` | From the hook when the document becomes hidden (6.5). Same as pausing in `playToggled`. |
| `cursorSet`, `cursorStepped`, `previousEvent`, `eventJump`, `knownEndJump` (new) | Manual_Cursor_Actions: `pauseFirst(state)` then the existing rule. `knownEndJump` moves to `maxVisited`. Tick activation dispatches `eventJump { t }` (`t ≤ cursor` always, 7.4). Any Cursor change (manual or tick) also clears `revealSeq`, so a shown-again exchange never outlives the Cursor it was asked at (P15). |
| `notebookOpened { page? }` | `open = true`; `page` if given, else the last page. |
| `notebookClosed` | `open = false`. Page kept. |
| `pageSelected { page }` | Sets the page; clears `revealSeq`. |
| `underTheHoodToggled` | Flips the flag. |
| `roomWitnessActivated { witness, reuse }` | `reuse` is `roomAskDecision(state, witness)` (D24), computed by the caller from the same state. Always: `witnessSelected` plus `notebookOpened { page: 'witnesses' }`. `'send'`: `revealSeq = null`; the caller then calls `ask({ intent: 'observe' }, witness)` (2.2). `'reuse-exchange'`: `revealSeq` = seq of the newest Observe_Exchange of the witness with `cursor === state.cursor`, and one polite announcement `copy.conversation.shownAgain(name)` with that cursor. `'reuse-pending'`: `revealSeq = null`, no announcement (the "Waiting for" line is already shown). The reducer recomputes `roomAskDecision` on its own state. If the result differs from `reuse`, it sets no `revealSeq` and makes no announcement, so it never points at a record that is not there. |
| `questionSent { seq, witness, cursor, question }` | As before, with the question label; clears `revealSeq`. |
| `narrationReceived` | As before; the stored record copies `pending.question`. `addTestimony` keeps the newest `TESTIMONY_PER_WITNESS` (20) per witness. |
| `accused` | As before, plus `hintRecord: hints.record` on `current` and `accusationCount + 1` on success. |
| `guideAcknowledged` | Step 1 "Got it": completes step 1. In `closing`: guide off, progress `done`. |
| `guideSkipped` | Guide off, progress `skipped` (16.6). |
| `guideReplayed` | Guide running at step 1, progress `step 1`. Case state untouched (R7). |
| `hintTierOpened { tier: 1 \| 2 }` | `s = chooseHint(…).situation`. Applied only if `tier === (opened[s] ?? 0) + 1` and the tier exists for `s`. Sets `opened[s]`, appends to `record`. |
| `hintAnswerConfirmed` | As `hintTierOpened { tier: 3 }`, dispatched only from the confirmation dialog (R10). |

`coldOpenDismissed` also starts the Guide: if `guideProgress` is `not-started`, run step 1; if it holds a step, resume there; `done` or `skipped` leave it off (16.1). A second dismissal (after Replay cold open) is a no-op, as today.

**`pauseFirst(state)`**: if `playback.status === 'playing'`, return the state with `paused` and the pause announcement `{ text: copy.deck.pausedAt(wallClock(cursor)), cursor: 0, playerTimes: [wallClock(cursor)] }`; else return the state. If `moveCursor` then adds a hidden-pin notice, the two texts are joined into one announcement with both times in `playerTimes` (D5). The alarm-crossing announcement only fires on a +1 step, so it never follows a pause.

**Reducer post-step.** `reducer(state, action) = advanceGuide(state, base(state, action), action, data)`, where `base` is the current reducer with the rules above. `advanceGuide` returns its input unchanged unless the guide is running and the active step's predicate holds (Guide section). It also writes `guideProgress` whenever `guide` changes.

### Selectors (additions)

| Selector | Definition |
|---|---|
| `knownEnd(state)` | `state.maxVisited` |
| `canPlay(state)` | `state.cursor < 900` |
| `visibleAlarmTicks(index, c)` | `index.alarmsUpTo(c)` grouped by `t`, in order |
| `objectiveInput(state, index)` | `{ guide, visiblePinCount, accusationCount, solved: effectiveResult(state)?.result.verdict === 'supported', hintRecord }` |
| `shownConversation(state, witness)` | Records of the witness, oldest first; the first hidden record becomes one `{ hidden: true }` marker and later hidden ones are dropped (11.6) |
| `roomAskDecision(state, witness)` | In `room/room-ask.ts`. `'reuse-pending'` if `pending` is `{ witness, cursor: state.cursor, question: { kind: 'intent', intent: 'observe' } }`; else `'reuse-exchange'` if a kept record of the witness has `cursor === state.cursor` and that question; else `'send'` (D24) |

## Playback timer

`room/use-playback.ts`:

```ts
export interface Ticker { now(): number; request(cb: () => void): number; cancel(id: number): void }
export function browserTicker(): Ticker;   // performance.now + requestAnimationFrame
export function usePlayback(p: { playback: PlaybackState; cursor: number; dispatch: Dispatch<Action>; ticker: Ticker }): void;
/** Pure: the cursor playback should show now. */
export function dueCursor(origin: { ms: number; cursor: number }, nowMs: number, speed: PlaybackSpeed): number;
//   = min(900, origin.cursor + floor((nowMs − origin.ms) × speed / 1000))
```

- **Where it lives.** `ReplayDeck` calls the hook. `AppDeps` gains `ticker?: Ticker` (default `browserTicker()`), passed through `RoomScreen`.
- **Loop.** While `playing`, the hook keeps an origin `{ ms, cursor }` in a ref. It is set when play starts, when the speed changes (6.8), and whenever the cursor differs from what playback expects (a manual action already paused, so this happens only on resume). Each frame: `due = dueCursor(origin, now, speed)`; if `due > cursor`, dispatch one `playbackTick`; request the next frame. One dispatch per frame meets 25.2. When frames fall behind, later frames catch up one second each, so no second is skipped (R4).
- **Stop.** The loop cancels when `playback.status` becomes `paused`, on unmount, and at 900 (the reducer pauses itself).
- **Hidden document.** A `visibilitychange` listener dispatches `playbackPaused` when `document.visibilityState === 'hidden'`. Nothing resumes on return (6.5).
- **Clock boundary.** The ticker is used only in `src/ui/room`. No clock value enters an action (6.10).
- **Fake-timer tests.** `fakeTicker()` in `test-support/ticker.ts`: `now = () => Date.now()`, `request = (cb) => setTimeout(cb, 16)`. With `vi.useFakeTimers()`, `vi.advanceTimersByTime(10_000)` at 4x from 0 gives 40 (±1) (6.12).
- **Reduced motion.** No effect on playback (6.9).


## Replay deck

| Control | Element | Visible text / name | Action |
|---|---|---|---|
| Rewind | button | "⏮ Start" / "Rewind to start" | `cursorSet { t: 0 }` |
| Step back | button | "◀ 1 s" / "Back one second" | `cursorStepped { delta: −1 }` |
| Play/Pause | button | "▶ Play" / "❚❚ Pause" / "■ End of tape" (disabled at 900) | `playToggled` |
| Step forward | button | "1 s ▶" / "Forward one second" | `cursorStepped { delta: 1 }` |
| Jump | button, disabled while `cursor === maxVisited` | "Jump to <time>" with `<time data-player-time>` | `knownEndJump` |
| Speed | `RadioGroup` "Playback speed" | 1x · 4x · 16x | `speedSet` |
| Previous event | button, disabled when none | "[ Previous event" | `previousEvent` |
| Big_Clock | `p` (not live) | `wallClock(cursor)` at 28 px, "01:50:00–02:05:00" below at 12 px | – |
| Track | `Scrubber chrome="track"` | slider "Scrub time" | Scrubber keys and drag; Space and K → `playToggled` |
| Tick_Strip | `div role="toolbar" aria-label="Alarms so far"` | one button per alarm t: "ALM-1", "ALM-2, ALM-3" with ▲, positioned at `left: t / 900 × 100%` | `eventJump { t }` |
| Key list | `p` | `copy.deck.keys` | – |

Each transport icon is a glyph in an `aria-hidden` span next to its text, so the shape and the word both change between Play and Pause (5.5). Tick accessible names are "<time>: <summaries joined by ', '>" (7.3). The tick toolbar has one tab stop with arrow keys (7.5). The deck's root `onKeyDown` handles K for Play/Pause from any deck control; all other shortcuts are the Track's own (R6). The deck holds no text field.

Focus after the Cold_Open (5.12, 16.2): `RoomScreen` focuses the Foreman_Note's primary button when the Guide is running, otherwise the Play/Pause button. After a Replay of the cold open it focuses the Menu button (the Replay control now lives in the Menu).

## Notebook

- Toggle: the Top_Bar "Notebook" button (`aria-expanded`, `aria-controls`) dispatches `notebookOpened` or `notebookClosed`. On open from the button, an effect focuses the active tab; on close from the button or Escape, focus returns to the button (8.4). `roomWitnessActivated` opens it without moving focus.
- Layout: at ≥ 1280 px the open Notebook is grid column 2 and the Room_View keeps column 1 (D7, 2.5, 24.2). Below 1280 px it covers the Room_View (24.3). The root sets `data-notebook="open"` for the CSS.
- Tabs: `role="tablist"` with four `role="tab"` buttons (roving `tabIndex`, arrows, Home, End; selection follows focus) and one `role="tabpanel"`. Labels: "Machines", "Witnesses: <name>", "Clues (<Visible_Pins count>)", "Accuse" (8.9). The selected tab has `aria-selected` and a solid underline plus bold text (22.8). A "Close notebook" button follows the tabs.
- Escape on the Notebook root closes it when no dialog or popover inside handled it (D20).
- Only the active Page is rendered, and nothing while closed (8.6). Pages re-render with every cursor change while open (8.7).
- Clues page order: `Panel` "Pinned clues" (`EvidenceBoard`), `Panel` "Alarm log" with Term_Buttons for "PLC" and "latched and not acknowledged" (`AlarmLog variant="printout"` then `EventList`), `Panel` "Shift notes" (`NotesPanel`).
- Accuse page order: `Panel` "Incident report" (`AccusationPanel`, each hypothesis with its Cause_Line, D25), `Panel` "Verdict" with `SimulatedLabel` (`VerdictPanel`), `Panel` "Coroner's report" with `SimulatedLabel` (`CoronerView`). The only "Accuse" button in the room is here (13.6). The verdict-heading focus effect stays in `AccusationPanel` (13.4).
- Witnesses page: `WitnessPanel` then the Conversation_Log (`TestimonyView mode="conversation" revealSeq={notebook.revealSeq}`). A room ask that reuses an exchange (D24) scrolls it into view and labels it "Shown again". The intent buttons and free text on this page always send a Question.

## Guided first case

### Step table (`onboarding/guide.ts`)

| # | Title | Completes when (`advanceGuide` predicate on prev, next, action) | Highlight targets |
|---|---|---|---|
| 1 | What happened | `action.type === 'guideAcknowledged'` | `got-it` |
| 2 | Play the replay | `prev.playback.status === 'paused' && next.playback.status === 'playing'` | `rewind`, `speed-16`, `play` |
| 3 | Open the notebook | `!prev.notebook.open && next.notebook.open` | `notebook-button` |
| 4 | The loudest alarm is not always the cause | `action` is a Manual_Cursor_Action (`cursorSet`, `cursorStepped`, `previousEvent`, `eventJump`, `knownEndJump`), `next.cursor !== prev.cursor`, and `baselineT === null \|\| next.cursor < baselineT` | `step-back`, `track` |
| 5 | Ask a machine | `action.type === 'narrationReceived'` and a record was added; or `action.type === 'roomWitnessActivated' && action.reuse === 'reuse-exchange'` (an existing reply is shown, 15.1) | Notebook closed: `room-witness`; open: `witnesses-tab` |
| 6 | Pin a clue | `next.pinSet` contains an ID not in `prev.pinSet` | Notebook open: `first-pin`; closed: `notebook-button` |
| 7 | Accuse | `next.current?.seq !== prev.current?.seq` (a verdict) | Notebook open: `accuse-tab`; closed: `notebook-button` |

When step n completes, step n + 1 starts and is announced. Starting step 4 records `baselineT = index.alarmsUpTo(cursor)[0]?.t ?? null`, the **earliest** visible alarm entry, not the newest. Example (default seed): at Cursor 660 the visible alarms are `EV-ALM-1` (380), `EV-ALM-2` and `EV-ALM-3` (605), so `baselineT = 380` and the step completes at 379 or lower; moving to 500 or 604 does not complete it (15.5). At Cursor 300, no alarm is visible, `baselineT = null`, and any manual cursor change completes it. When step 7 completes, the guide moves to `closing` with the verdict word. `guideAcknowledged` in `closing` ends it with progress `done`. No predicate reads a clock, so no step completes by a timer (16.3). Step 4 never completes through Playback (interpretation 5).

`baselineT` is set once when step 4 starts (or resumes) and is never rendered. It is the t of an entry visible at that moment. If the player later moves the Cursor below it and back, the step has already completed.

Step order rationale: the lesson (step 4) comes right after the player has the replay and the readings in front of them, and before they ask or pin, so they question the earlier signal and not the loudest alarm.

Objective_Tracker texts while the Guide runs (`copy.objective.guide(n, title)`): "Guide 1/7: What happened", "Guide 2/7: Play the replay", "Guide 3/7: Open the notebook", "Guide 4/7: The loudest alarm is not always the cause", "Guide 5/7: Ask a machine", "Guide 6/7: Pin a clue", "Guide 7/7: Accuse". Step 4's text is the longest; at 1024 px it may shorten with an ellipsis and keep the full accessible name (14.7).

Focus: starting or resuming the Guide focuses "Got it" (step 1) or the note's "Skip guide" button (other steps) (16.2). Completing a step moves no focus (16.10). "Skip guide" and closing the closing note focus Play/Pause, because the note unmounts (16.6).

### Foreman_Note

`<aside aria-label="Night foreman">` with the label "Night foreman · guide, not evidence", "Step <n> of 7", the title as h2, the text, the primary button ("Got it" in step 1, "Close guide" in the closing note) and "Skip guide". Border: 2 px dashed `foremanEdge` with square corners, while Printouts have a solid `paperEdge` border with a dotted top edge, like a tear-off slip. It has no Pin_Control, and its text never enters an action other than its own buttons (R8, 16.12).

`foremanNoteFor(step, state, index)` returns `{ title, text, cursorRef }`. Step 4 returns the alarm variant only while `index.alarmsUpTo(cursor).length > 0`; `cursorRef` is then the t of the earliest visible alarm, used as the announcement cursor so `moveCursor` clears it when the player moves before it (15.3, 20.1). All other notes have `cursorRef = 0`.

### Highlight

`highlightTargets(guide, notebook)` → a set of target names. `GuideContext` provides the set. A target control spreads `useGuideTarget('play')`, which returns `{ 'data-guide-active': '' }` when active, and renders `<GuideTag target="play" />` ("Next: Play"). Step 2 marks three deck controls: Start, the 16x option of the Speed group and Play; one GuideTag sits on Play ("Next: Start, 16x, then Play"). For `first-pin`, the open Page runs an effect that marks its first `.gs-pin` with `data-guide-active` and renders a GuideTag at the top of the page body. For `room-witness`, the Backdrop marks its Hotspot group; with the Scene showing, `RoomView` sets `data-guide-target="room-witness"` on its root and app.css frames `.gs-scene-witnesses` (interpretation 4).

### Progress storage

```ts
export interface OnboardingStore { read(): GuideProgress; write(p: GuideProgress): void }
export function createOnboardingStore(getStorage?: () => Storage): OnboardingStore;
```

Stored strings: `step-1` … `step-7`, `done`, `skipped`. Anything else, a missing value or a throwing storage reads as `not-started` (or the in-memory value after a write), with no error (16.8). `App` reads it once into the initial state and writes it from an effect when `guideProgress` changes, like the séance preference. `AppDeps` gains `onboarding?: OnboardingStore` (default `createOnboardingStore()`).

## Hints

### Input and choice (`onboarding/hints.ts`)

```ts
export interface HintInput {
  ledger: EvidenceLedger; index: LedgerIndex; cursor: number;
  visiblePins: readonly EvidenceId[]; effective: CheckerResult | null; knownEnd: number;
}
export interface HintView {
  situation: HintSituation;
  tiers: readonly { tier: HintTier; text: string; chips: readonly { label: string; ids: readonly EvidenceId[] }[];
                    playerTime?: string }[];   // tier 1..max for this situation
}
export function chooseHint(input: HintInput): HintView;
```

1. `effective?.verdict === 'supported'` → `solved` (tier 1 only).
2. `r = check(ledger, { hypothesis: CASE_1_ANSWER, pins: visiblePins, cursor })`. If `r` is supported → `ready`.
3. Else take the missing conditions in story order a, c, b. The first one decides: no candidates in `r.missingEvidence` → `not-visible`; a → `find-change`; c → `find-normal`; b → `find-strain`.
4. Tier 3 lists, for each missing condition, its candidate IDs as chips. If any missing condition has no visible candidate, tier 3 is the not-visible text instead and names no cause (18.6, 18.11).

Everything comes from the cursor-bounded `check()` result and the visible pins, so the full and truncated ledgers give the same view (P6). The Hint popover renders `tiers` up to `hints.opened[situation]`, then "Another hint" for the next one. Tier 3 opens the existing `Dialog` with "This tells you the answer." and "Show the answer" / "Cancel"; only confirming dispatches `hintAnswerConfirmed` (R10). Tier 3 never dispatches `revealRequested`.

Example (default seed): at 660 with no pins, the situation is `find-change`, and tier 3 lists `EV-SPD-015611` (a), the first CUR sample above band or `EV-STS-015620-B1` as `check()` returns it (b), and `EV-SPD-015610` (c). At 300 with no pins, `check()` gives no candidate for a, so the situation is `not-visible` (18.11).


## Copy plan (`src/ui/copy.ts`)

New sections are added to the `copy` object. Existing keys stay, except `copy.source` (D22), `copy.h.board` ("Pinned clues") and `copy.accuse.legend` ("What stopped Line 3?"). `{time}` is a `wallClock` label; `{known}` is the Known_End label, always a Player_Time.

| Section | Keys and text |
|---|---|
| `room` | `title` "Line 3" · `witnessGroup` "Line 3 witnesses" · `notebook` "Notebook" · `hint` "Hint" · `glossary` "Glossary" · `menu` "Menu" |
| `menu` | `replayGuide` "Replay the guide" · `keys` "Keys" · `close` "Close menu" |
| `deck` | `heading` "Replay deck" · `rewind` "Start" / name "Rewind to start" · `back` "1 s" / "Back one second" · `play` "Play" · `pause` "Pause" · `endOfTape` "End of tape" · `forward` "1 s" / "Forward one second" · `jumpTo(time)` "Jump to {time}" · `speed` "Playback speed" · `speeds` "1x", "4x", "16x" · `previousEvent` "Previous event" · `window` "01:50:00–02:05:00" · `ticks` "Alarms so far" · `tickName(time, summaries)` "{time}: {summaries}" · `pausedAt(time)` "Paused at {time}" · `keys` "Space or K: play/pause · ←/→: 1 s · Shift+←/→: 10 s · Home/End: start/end · [: previous event" · `keysFull` (Keys dialog list: the Scrubber key table plus Space, K and Escape) |
| `notebook` | `tabs` "Machines", `witnessesTab(name)` "Witnesses: {name}", `cluesTab(n)` "Clues ({n})", "Accuse" · `close` "Close notebook" · `pageHeadings` "Machine readings", "Talk to the machines", "Clues", "Incident report" |
| `machines` | `name` CUR "Motor current", TMP "Winding temperature", SPD "Belt speed", VIB "Vibration" · `short` "Current", "Winding", "Belt", "Vibration" · `reading(short, value, unit, band)` "{short}: {value} {unit}, {band}" · `range(lo, hi, unit)` "Normal: {lo}–{hi} {unit}" · `ask(name)` "Ask {name}" · `last8h` "Last 8 hours" · `bits` "Running", "Torque warning", "Thermal trip", "E-stop" · `bitState(name, on)` "{name}: on" / "{name}: off" · `nobodyAck` "Nobody acknowledged this warning." · `underTheHood` "Under the hood" · `underTheHoodLine` "These are the raw bytes the historian read from the PLC at this second." |
| `source` | drive "Motor current sensor" · stator "Winding temperature sensor" · belt "Belt speed sensor" · logbook "PLC status and alarms" · bearing "Vibration sensor" · day-shift "Shift note" · night-watch "Shift notes" |
| `conversation` | `askedAt(time)` "asked at {time}" · `hidden` "Later conversation is hidden." · `empty` "Pick a machine and ask it something." · `chip(name, time)` "{name}, {time}" · `shownAgain(name)` "{name} already answered at this time. Its answer is shown." · `shownAgainTag` "Shown again" |
| `accuse` | `legend` "What stopped Line 3?" · `expectLabel` "What you would expect to see" |
| `causeLine` | One Cause_Line per hypothesis (wording below) |
| `verdictPlain` | supported "Your clues back this cause." · contradicted "Some evidence does not fit this cause." · insufficient "Your clues are not enough to decide yet." |
| `hintsUsed(tiers)` | "Hints used: none" or "Hints used: 1, 2, 3" |
| `objective` | `guide(n, title)` "Guide {n}/7: {title}" · `find` "Find what stopped Line 3" · `progress(clues, reports)` "Clues: {clues} · Reports filed: {reports}" · `solved` "Case solved" |
| `backdrop` | parts: "drive cabinet", "motor housing", "conveyor belt", "PLC cabinet", "bearing housing", "wall note", "clipboard" (the same words as the `WITNESS_PARTS` labels; duplicated because `src/ui` may not import `src/scene` and scene tests may not import `copy.ts`, see Risks) |
| `foreman`, `glossary`, `hints` | Below |

### Foreman notes (final wording)

Label: "Night foreman · guide, not evidence". Counter: "Step {n} of 7". Buttons: "Got it", "Skip guide", "Close guide". Tag: "Next: {target}" with targets, by step: "Got it", "Start, 16x, then Play", "Notebook", "1 s back or the track", "a machine", "a Pin button", "Accuse".

| # | Title | Text |
|---|---|---|
| 1 | What happened | Line 3 stopped in the night, and nobody saw it. Your job is to find out why. The machines remember what they measured. |
| 2 | Play the replay | This deck replays the night like a tape. Press Start, choose 16x, then press Play. At 16x the whole night plays in under a minute. |
| 3 | Open the notebook | Your notebook holds every machine's readings, your conversations and your clues. Open it. |
| 4 | The loudest alarm is not always the cause | *Alarm visible:* The last alarm is the loudest one. Trouble usually starts earlier and quieter. Go back before the first alarm and find the reading that left normal first. *No alarm visible:* Trouble usually starts quietly, before any alarm. Move through the night and find the reading that left normal first. |
| 5 | Ask a machine | Machines remember what they measured. Click one in the shed, or pick one in the notebook, and ask. |
| 6 | Pin a clue | When a reading or an answer matters, pin it. Pinned clues go into your report. |
| 7 | Accuse | When your clues tell a story, open Accuse. Choose a cause, check your clues and file the report. |
| Closing, SUPPORTED | Case closed | Case closed. You followed the quiet signal. |
| Closing, CONTRADICTED | Try again | Being wrong is part of the job. Read what contradicts you, then try again. |
| Closing, INSUFFICIENT | Almost | Close. Your report needs more clues. The verdict says what kind. |

No note names an evidence ID, a value, a time or a hypothesis (15.4). Step 2's "16x" and "under a minute" describe the tape (900 s at 16x is 56 s), not a case event (interpretation 7). The longest sentence has 17 words.

### Cause_Lines (final wording, 13.7–13.11)

Shown under each hypothesis, in the D8 order, after the label "What you would expect to see". Each line was checked against `#case-1` and the checker rules in `src/engine/checker` (read only):

| Hypothesis | Cause_Line | Words | What the checker looks for |
|---|---|---|---|
| Motor overheated (`H1-motor-thermal`) | The winding heats up first. Current, speed and alarms change only after the heat. | 14 | `ruleH1`: contradicted when a belt-speed drop, a current rise or the torque warning is visible before the first high winding temperature. So the hypothesis expects heat first and everything else after it. |
| Bearing seized (`H2-bearing`) | Vibration creeps up over the hours before. Friction then slows the line gradually, not all at once. | 17 | `ruleH2`: contradicted when the 8-hour vibration trend is flat (all in band), or when belt speed drops by more than 400 rpm within 10 s. So the hypothesis expects rising vibration beforehand and a gradual slowdown. |
| Conveyor jammed (`H3-jam`) | The belt slows first. The motor then strains and draws more current to push it. | 15 | `ruleH3`: supported by a normal belt speed, then a below-normal belt speed, plus a current rise or the torque warning. So the hypothesis expects the belt to slow first and the motor current to follow. |

Changes from the suggested wording: the motor line now says that speed and alarms follow the heat, because `ruleH1` checks speed, current and the torque warning. The bearing line drops "and heats the motor", because no bearing condition looks at temperature, and saying it would pull the player toward the overtemp red herring. It adds "over the hours before" and "gradually, not all at once", because those are exactly the two things `ruleH2` tests. The jam line is unchanged apart from "then".

The three lines have the same shape (first change, then what follows), 14 to 17 words, and no ranking words. None names a Case 1 time, value, evidence ID or witness reading, and none contains a digit. They are general cause-and-effect statements, true of any such fault, and give no safety or maintenance advice. They appear only on the Accuse page; the Glossary never links a term to a hypothesis (17.3).

### Glossary entries (final wording)

| Term | Explanation |
|---|---|
| rpm | Revolutions per minute. How many full turns a shaft makes in one minute. |
| motor current | The electric current the motor draws, in amperes (A). A motor that works harder draws more current. |
| torque warning | A PLC alarm that the motor is pulling unusually hard. Torque is the turning force on a shaft. |
| winding temperature | The temperature of the copper coils inside a motor. The coils warm up when they carry more current. |
| vibration | How much a machine shakes, given as a speed in millimetres per second (mm/s RMS). |
| PLC | Programmable logic controller. A small industrial computer that runs the line and raises alarms. |
| status bits | On or off flags that the PLC sets, such as Running or E-stop. Several flags share one number. |
| Modbus register | A numbered 16-bit slot in the PLC's memory. Other systems read machine values from these slots. |
| historian | A recorder that reads the PLC once a second and keeps every reading with its time. |
| e-stop | Emergency stop. A stop state of the line that stays on until it is reset. |
| thermal trip | A stop the PLC makes when its motor model says the motor ran too hot for too long. |
| normal band | The range a reading stays in while everything runs as usual. Outside it, something has changed. |
| latched and not acknowledged | Latched means an alarm stays on after its cause passes. Not acknowledged means nobody confirmed seeing it. |
| wire tap | A copy of the raw bytes passed between the historian and the PLC, shown in hexadecimal. |
| evidence ID | A label for one recorded fact, such as one reading at one second. Pins and answers use these labels. |

Each entry has at most 20 words per sentence and 40 in total, names nothing from Case 1, and gives no safety or maintenance instruction (17.2, 17.3, A6). Term_Button name: "What is {term}?"; visible text "?".

### Hint text (final wording)

| Situation | Tier 1 (nudge) | Tier 2 (direction) | Tier 3 (answer, after "This tells you the answer.") |
|---|---|---|---|
| `solved` | Case solved. You can still explore the night. | – | – |
| `not-visible` | Look for the reading that left normal first, not the loudest alarm. | Not visible at this time. Return to {known} and ask again. | Not visible at this time. Return to {known} and ask again. |
| `find-change` | Look for the reading that left normal first, not the loudest alarm. | Open Machines. Step back through the night and watch The Belt's card. | The cause is Conveyor jammed. Pin these, then accuse: + chip rows |
| `find-normal` | Look for the reading that left normal first, not the loudest alarm. | You found the change. Now pin The Belt's last normal reading from just before it. | as above |
| `find-strain` | Look for the reading that left normal first, not the loudest alarm. | After The Belt changed, check The Drive and The Logbook. Pin what strained. | as above |
| `ready` | Your clues may be enough. Open Accuse and file your report. | Open Accuse, choose a cause and attach your clues. | The cause is Conveyor jammed. Your clues already back it. File the report. |

Chip row labels: H3-a "Belt speed below normal:", H3-b "Drive current above normal, or the torque warning:", H3-c "Last normal belt speed:". A condition the pins already meet shows "Already pinned." Popover strings: "Hints" (heading), "Another hint", "Show the answer", "Cancel", "Close hints". The cause name in tier 3 is `copy.hyp[CASE_1_ANSWER]`.

### Copy tests

- `src/ui/copy-rules.test.ts` (Node): parses every `.tsx` under `room/`, `notebook/` and `onboarding/` with `ts.createSourceFile`. It fails on a `JsxText` node containing a letter or digit, and on a string literal given to `aria-label`, `title`, `alt`, `placeholder` or `label` (19.2).
- `src/ui/copy-length.test.ts` (Node): splits every foreman, glossary and hint string on `. `, `? ` and `! ` and fails on a sentence over 20 words; glossary entries over 40 words fail too (19.3, 17.2). It also fails on the words in the scene's safety regex (`safe|danger|hazard|lockout|caution`) in any of them (19.5).
- `src/ui/cause-lines.test.ts` (Node, 13.11): for each of the three `copy.causeLine` values, fails if it has more than 25 words, matches an evidence ID (`/EV-[A-Z]+-/`), matches a time pattern (`/\d{1,2}:\d{2}/`), or contains any digit (`/\d/`). It also checks that there is exactly one line per hypothesis in `copy.hyp`, that the longest line has at most 1.5 times the words of the shortest (13.8), that no line contains a hypothesis label or a ranking word (`likely|probably|most|best|real|true`), and the safety regex above.

## Theme and layout (CSS)

### New tokens (`theme/tokens.ts`)

| Token | Hex | Use |
|---|---|---|
| `paper` | `#1b1812` | Notebook page background (dark paper) |
| `paperInk` | `#ece3c4` | Page text |
| `paperMuted` | `#bfb491` | Secondary page text |
| `paperEdge` | `#a89a72` | Printout borders |
| `foremanBg` | `#0f1a20` | Foreman_Note background |
| `foremanInk` | `#d8eef7` | Foreman_Note text |
| `foremanEdge` | `#9fc3d1` | Foreman_Note dashed border, label text |
| `guide` | `#ffd86b` | Guide_Highlight frame and tag border |
| `shedBg` | `#15181a` | Backdrop floor and letterbox |
| `shedWall` | `#202427` | Backdrop walls (decorative) |
| `shedMachine` | `#7f97a6` | Backdrop machines |
| `shedPaper` | `#d8cfa4` | Backdrop wall note and clipboard |
| `shedPlc` | `#a3b8a0` | Backdrop PLC cabinet |
| `shedEdge` | `#9aa3a8` | Backdrop outlines |

New `CONTRAST_PAIRS` rows (WCAG formula, measured for this design):

| Foreground | Background | Ratio | Threshold |
|---|---|---|---|
| `paperInk` / `paperMuted` | `paper` | 13.79 / 8.56 | 4.5 |
| `link` / `alarm` / `amber` / `ok` / `stamp` / `disabled` | `paper` | 11.52 / 7.02 / 10.85 / 11.54 / 8.66 / 5.27 | 4.5 |
| `notesInk` | `paper` | 13.25 | 4.5 |
| `focus` / `border` / `paperEdge` | `paper` | 10.86 / 4.39 / 6.35 | 3 |
| `foremanInk` / `foremanEdge` / `text` | `foremanBg` | 14.71 / 9.42 / 13.87 | 4.5 |
| `focus` | `foremanBg` | 10.83 | 3 |
| `guide` | `bg` / `panel` / `raised` / `paper` / `foremanBg` / `shedBg` | 14.52 / 13.68 / 12.65 / 12.89 / 12.86 / 12.98 | 3 |
| `shedMachine` | `shedBg` / `shedWall` | 5.84 / 5.12 | 3 |
| `shedPaper` / `shedPlc` | `shedWall` | 9.96 / 7.39 | 3 |
| `shedEdge` / `focus` | `shedBg` | 6.95 / 10.94 | 3 |

Buttons inside Pages keep `raised` with `text` (existing pair 13.65), so paper pages need no new button pair.

### Layout rules (`theme/app.css`)

```css
.gs-room { display: grid; height: 100dvh; overflow: hidden;
  grid-template-rows: 48px minmax(0, 1fr) auto auto; grid-template-columns: minmax(0, 1fr);
  grid-template-areas: "top" "room" "guide" "deck"; }
.gs-topbar { grid-area: top; display: flex; align-items: center; gap: 8px; white-space: nowrap; }
.gs-objective { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }   /* 14.7 */
.gs-room-view { grid-area: room; position: relative; min-width: 0; background: var(--gs-shedBg); }
.gs-notebook { grid-area: room; z-index: 2; min-width: 0;                                    /* below 1280: covers (24.3) */
  display: flex; flex-direction: column; min-height: 0; background: var(--gs-paper); color: var(--gs-paperInk); }
.gs-notebook-page { overflow-y: auto; min-height: 0; }                                       /* 24.5 */
.gs-foreman { grid-area: guide; }                                                              /* sized by its text (16.9) */
.gs-deck-slot { grid-area: deck; position: relative; }                                       /* sized by its content (24.1) */
@media (min-width: 1280px) {                                                                  /* 2.5, 24.2 */
  .gs-room[data-notebook='open'] { grid-template-columns: minmax(0, 1fr) min(50vw, 44rem);
    grid-template-areas: "top top" "room notebook" "guide guide" "deck deck"; }
  .gs-room[data-notebook='open'] .gs-notebook { grid-area: notebook; z-index: auto; }
}
.gs-backdrop { position: absolute; inset: 0; display: grid; place-items: center; }
.gs-backdrop-box { position: relative; aspect-ratio: 16 / 9; inline-size: min(100%, calc((100dvh - 48px - var(--gs-deck-height, 120px)) * 16 / 9)); }
[data-guide-active] { position: relative; }
[data-guide-active]::after { content: ''; position: absolute; inset: -5px; border: 3px dashed var(--gs-guide); pointer-events: none; }
.gs-notebook { animation: gs-notebook-in 160ms ease-out; }                                   /* 23.3; opacity and translate only */
@keyframes gs-notebook-in { from { opacity: 0; transform: translateX(16px); } }
```

The grid columns change at once when the Notebook opens; only the Notebook's own opacity and offset animate, so the canvas resizes once, not per frame (D7). The Notebook is unmounted while closed, so the entrance animation runs on each open. Closing has no animation.

Below 1024 px the layout still works (one column, the deck wraps) but is not a target (A5). The 1024 px deck fits on one row: estimated 920 px for row 1 at 14 px system font. If a check finds it wider, the Big_Clock window line moves under the clock, already planned.

The existing reduced-motion block (`@media (prefers-reduced-motion: reduce)` and `[data-effects='reduced']`) already sets `transition: none` and `animation: none` on every element, so the Notebook, popovers and the Guide_Highlight stop moving with no new rule (23.2). Nothing in the room animates except the Notebook's entrance and the scene. The deck keeps the CRT look (scanline background, monospace clock); Under_The_Hood keeps `panel` background inside the paper page (8.10).

## Accessibility

### Landmarks and headings

| Part | Element | Name / heading |
|---|---|---|
| Top_Bar | `header` (banner) | h1 "Ghost Shift", visually hidden |
| Room_View | `main aria-labelledby` | h2 "Line 3", visually hidden |
| Foreman_Note | `aside aria-label` | "Night foreman"; h2 the step title |
| Notebook | `section aria-labelledby` (region) | h2 "Notebook", visually hidden; each Page an h2 page heading; panels inside are h3 |
| Replay_Deck | `section aria-labelledby` (region) | h2 "Replay deck", visually hidden |
| Popovers | `div role="dialog" aria-modal="false" aria-labelledby` | h2 "Hints", "Glossary", "Menu", or the term |

### Focus order and moves

Tab order: Top_Bar (Notebook, Hint, Glossary, Menu buttons), open popover, Room_Witness_Control (one stop), Foreman_Note buttons, Notebook (tabs, Close, page content), Replay_Deck (transport, speed, previous event, Track, Tick_Strip).

| Event | Focus |
|---|---|
| Cold_Open dismissed, Guide running | Foreman_Note primary button (16.2) |
| Cold_Open dismissed, no Guide | Play/Pause (5.12) |
| Back from Replay cold open | Menu button |
| Notebook opened by its button / closed by button or Escape | Active tab / Notebook button (8.4) |
| Room_Witness_Control or Hotspot activated | Stays (2.2) |
| Machine_Card "Ask" | Witnesses tab (D17) |
| Popover opened / closed | First control inside / its opener (17.4, 17.5, 18.9) |
| Accuse / Reveal | Verdict heading / Coroner heading (unchanged) |
| Guide skipped or closed | Play/Pause |
| Scene falls back with focus in its Witness_List | Selected Hotspot (4.8) |

### Live regions

Polite: replies (unchanged text), answers shown again instead of a repeated question (`copy.conversation.shownAgain`, D24), guide steps (`"Night foreman, step {n} of 7: {title}. {text}"`, once per step start, cursor = `cursorRef`), hidden-pin notices, pauses, alarm crossings. Verdict region: verdicts. No region gets the Objective_Tracker, the cursor or a playback second (6.6, 14.6, 22.6). Each event gets a new `seq`, so the existing one-frame clear keeps every text announced once.

### Keyboard map

| Where | Keys |
|---|---|
| Track | ←/↓ −1 s, →/↑ +1 s, Shift ±10 s, Page Down/Up ∓60 s, Home 0, End 900, `[` previous event, Space or K play/pause |
| Anywhere in the deck (not a text field; the deck has none) | K play/pause |
| Speed group, Tick_Strip, Notebook tabs, Hotspots, Witness_List, radio groups | Arrows move, Home/End ends, Enter/Space activate (tabs and radios select on focus) |
| Evidence board item | Delete or Backspace unpins (unchanged) |
| Any popover, the Notebook, a dialog | Escape closes the innermost (22.4) |

Targets are at least 24 × 24 CSS px (22.7). Alarm state, band status, verdict, pin state, Playback_State, selected Page and the Guide_Highlight each carry text or a shape (22.8). The canvas stays `aria-hidden`, and so does the Backdrop drawing (22.5).

## Correctness properties

fast-check, failing seed printed by fast-check's report; properties that draw a simulation seed put it in the assertion message. Default counts as in `investigation-ui`: 200 for pure functions, 100 for single-component renders.

| # | Property | Requirements | Test file | numRuns |
|---|---|---|---|---|
| P1 | **Playback.** For all sequences of deck actions, manual cursor actions, `notebook*` actions and fake-ticker advances (`dueCursor` driving `playbackTick` as the hook does): the cursor stays an integer in [0, 900]; during uninterrupted playback each cursor change is exactly +1; after any Manual_Cursor_Action `playback.status` is `paused`; playback never passes 900 and is `paused` at 900; after n ms of uninterrupted play from c0 at speed s the cursor is `min(900, c0 + floor(n·s/1000))` ± 1. | 6.1–6.4, 6.8, 6.11, 5.13 | `src/ui/room/playback.pbt.test.ts` | 200 |
| P2 | **Deck bounds and Known_End.** For all action sequences: `maxVisited ≥ 660` and never decreases; `knownEndJump` sets the cursor to `maxVisited`; `previousEvent`, `eventJump` (ticks) and `knownEndJump` never raise the cursor above `maxVisited`, and the first two never above the cursor before. | 5.6, 5.11, 5.13, R3 | `src/ui/state/reducer.pbt.test.ts` (new `describe`) | 200 |
| P3 | **Tick no-future.** For all c in [0, 900] plus the boundary cursors, the Tick_Strip rendered from the Ledger equals the render from `truncated(c)`, and contains no ID of an entry with t > c. | 7.1, 7.2, 7.6 | `src/ui/room/TickStrip.pbt.test.tsx` | 100 |
| P4 | **Machines no-future.** For all c and Under_The_Hood open or closed, the Machines page render equals the `truncated(c)` render and names no later entry. | 9.10, 10.2 | `src/ui/notebook/MachinesPage.pbt.test.tsx` | 100 |
| P5 | **Conversation log no-future.** For all action sequences with questions (intents, free text drawn from letters and spaces only, and repeated room asks of the same witness at the same Cursor) and every cursor, the Conversation_Log render equals the `truncated(c)` render, shows no exchange with cursor > c, shows the hidden marker at most once, holds at most 20 exchanges, marks at most one exchange "Shown again" and only one with cursor = c, and contains no later ID. | 11.6, 11.7, 11.9, 2.2, 20.6 | `src/ui/notebook/ConversationLog.pbt.test.tsx` | 100 |
| P6 | **Hint no-future.** For all c, Pin_Sets and Effective_Verdicts, `chooseHint` on the Ledger deep-equals `chooseHint` on `truncated(c)` (situation, every tier's text and chips), and no chip or text holds an ID of an entry with t > c. A rendered popover with every tier opened gives the same DOM from both ledgers. | 18.5, 18.6, 18.10 | `src/ui/onboarding/hints.pbt.test.ts`, `HintPopover.pbt.test.tsx` | 200 / 100 |
| P7 | **Guide no-future.** For all steps (1–7 and the three closing notes) and all c, `foremanNoteFor` on the Ledger equals the result on `truncated(c)`; its text has no evidence ID, no value token and no wall-clock time; the alarm variant of step 4 appears only when an alarm with t ≤ c exists. | 15.3, 15.4, 20.6 | `src/ui/onboarding/guide.pbt.test.ts` | 200 |
| P8 | **Guide completes only by its action.** For all action sequences: the step number changes only on an action whose predicate holds for the active step; `playbackTick`, `speedSet`, `hintTierOpened` and `detailOpened` never complete a step; step 4 completes only when the Cursor goes below the earliest alarm visible when it began, or on a manual cursor change when none was; skip and replay keep `pinSet`, `testimony`, `current` and `cursor`. | 15.1, 15.5, 16.3, 16.7, R7 | `src/ui/onboarding/guide.pbt.test.ts` | 200 |
| P9 | **Backdrop no-future.** For all c and selected witnesses, the Backdrop rendered from `deriveSceneViewModel(L, c)` equals the render from the truncated-ledger model, and contains no evidence ID, time or value token. | 4.7, 20.6 | `src/ui/room/Backdrop.pbt.test.tsx` | 100 |
| P10 | **Checker decides, onboarding narrates.** For all states: the Objective_Tracker shows "Case solved" iff the Effective_Verdict is supported; no tier 1 or 2 text and no foreman note contains a hypothesis label; tier 3 contains `copy.hyp[CASE_1_ANSWER]` only in the `find-*` and `ready` situations and only after `hintAnswerConfirmed`; no onboarding function changes `current`. | 14.5, 21.1, 21.6, R10 | `src/ui/onboarding/hints.pbt.test.ts` | 200 |
| P11 | **Room truncation equivalence** (replaces `investigation-ui` P18). For generated cursors and room states (Notebook open on each Page, Under_The_Hood open or closed, each Guide step, each Hint tier opened, playback paused, Scene stub or Backdrop, Hidden_Pins), the RoomScreen DOM from the Ledger equals the DOM from `truncated(c)`. | 20.1–20.3 | `src/ui/room/RoomScreen.nofuture.pbt.test.tsx` | **15**, plus the 15 boundary cursors as examples |
| P12 | **Room DOM no-future** (replaces `investigation-ui` P19). After generated action sequences (scrub, play, pause, ticker advances, Notebook open/close, Page switch, pin, unpin, ask, repeated room and Machine_Card asks at the same Cursor, Hint tier, Guide advance, accuse, Reveal), the DOM has no ID of an entry with t > c and no Future-only token. The token scan reads comma-grouped numbers (D19). | 20.1, 20.4, 20.5 | same file as P11 | **15** |
| P13 | **Framing over aspect ratios.** For all aspect ratios in [1, 21/9], the union of projected hit boxes is centred within 5% of the view width, and every box is inside the view. | 3.1, 3.2 | `src/scene/framing.pbt.test.ts` | 200 |
| P14 | **Free text stays in memory.** For all action sequences with free-text questions, no announcement text contains a question's text, and an App render with spy stores sees writes only of the known keys (`seance-offline`, `reduce-effects`, `view-3d`, `onboarding`, `notebook-page`, `under-the-hood`) with their known value sets. | 11.10, R9 | `src/ui/state/reducer.pbt.test.ts` (announcements), `src/ui/room/privacy.pbt.test.tsx` (stores) | 200 / 25 |
| P15 | **No repeated room question.** For all action sequences of room activations, Hotspot and Machine_Card asks, cursor moves and narrator replies (a synchronous fake narrator), driven through `roomAskDecision` as the handlers do: the number of `observe` Questions sent for a (witness, cursor) pair is at most one while an exchange or pending Question for that pair is kept; every reuse leaves `testimony` and `pending` unchanged; `revealSeq`, when set, names a kept record with cursor equal to the Cursor. | 2.2, R2, D24 | `src/ui/room/room-ask.pbt.test.ts` | 200 |

**Kept properties.** Every `investigation-ui` property P1–P17 and P20 stays, in its file, adapted only where props change (P9 gains the sparkline variant as a second render mode; P11 the printout variant; P13 the new item order). P18 and P19 move into P11 and P12 above. Every `investigation-scene` property P1–P14 stays unchanged. The property-test count goes from 12 UI files to 22 (one renamed, ten new) and from 5 scene files to 6 (27.2).

**Room arbitrary.** `test-support/arbitraries.ts` adds steps: `play`, `pause`, `speed`, `tick` (advance the fake ticker by 0–2000 ms), `knownEnd`, `notebook` (open, close, page), `underTheHood`, `roomWitness` and `machineAsk` (both through `roomAskDecision`, so a repeat at the same Cursor is a reuse), `askText` (letters and spaces), `hint` (tier 1, 2 or the confirmed 3), `guide` (acknowledge, skip, replay). `stepActions` maps them to the new actions. P5 and P12 draw `roomWitness` and `machineAsk` often enough that repeats at the same Cursor occur in most runs.

## Testing strategy

### Helpers

- `test-support/room.ts` replaces `layer.ts`: `openRoom({ guide?: 'skip' | 'run' })` (renders the App with an in-memory onboarding store, dismisses the Cold_Open and skips the Guide by default), `openPage(user, page)`, `scrubTo` (on the Track), `pin`, `accuse` (on the Accuse page), `section` (unchanged).
- `test-support/ticker.ts`: `fakeTicker()` for fake timers.
- `test-support/scene-stub.ts`: a scene loader whose `Scene` renders a toolbar of seven `data-gs-witness` buttons and can call `onUnavailable` on demand.
- `test-support/dom-tokens.ts`: comma-grouped numbers (D19); `dom-tokens.test.ts` gains a case for `1,197`.

### New example tests

| File | Covers |
|---|---|
| `room/ReplayDeck.test.tsx` | Every control, the order of 5.2, labels and names, Play shape and text, "End of tape" at 900, Jump label as Player_Time and disabled at Known_End, speed group, K and Space only inside the deck, key list (5.1–5.12) |
| `room/use-playback.test.tsx` | Fake timers: 4x from 0 for 10 s → 40 ± 1; 16x from 880 stops at 900 after about 1.25 s; speed change continues from the current second; each Manual_Cursor_Action pauses; hidden document pauses and stays paused; one "Paused at" announcement; reduced motion plays (6.1–6.12) |
| `room/TickStrip.test.tsx` | 7.7 examples (379, 380, 605), names, one tab stop, activation pauses and jumps |
| `room/Backdrop.test.tsx` | Seven Hotspots in order, names, `aria-pressed`, roving keys, activation does 2.2, a second activation of the same Hotspot at the same Cursor sends no Question, drawing hidden from AT, placeholder without Hotspots while loading, Hotspots after load failure, fallback focus to the selected Hotspot (4.1–4.9) |
| `room/RoomScreen.test.tsx` | Landmarks and headings (1.7), "Simulated incident" on every Page (1.5), one-line Top_Bar parts (1.3), Menu items and focus (1.4), séance text (1.6), panel errors per part (1.8), scene full-bleed container; at 1280 px with the Notebook open, `data-notebook="open"` puts the Notebook in its own grid column and the Room_View in the other (computed `grid-template-areas`), and below 1280 px the Notebook shares the room area; only one Accuse button (13.6) |
| `room/room-ask.test.tsx` | 2.2 repeat rule, with a counting `ask` spy and a counting `fetch` stub. Default seed, Cursor 660: activating The Belt in the room sends one Question; after the reply, activating it again from the room, from a Hotspot and from the Machine_Card "Ask" sends none, opens the Witnesses page, scrolls to and marks the existing exchange "Shown again", and announces `shownAgain` once each time. A second activation while the first is pending sends none. After one step to 661, activation sends a new Question. The Witnesses page "What do you see now?" button still sends. In live mode (`fetch` stub answering), the repeat makes no `/api/narrate` request. |
| `room/ObjectiveTracker.test.tsx` | The three texts, the seven guide texts in the new step order, ellipsis with full accessible name, not a live region (14.1–14.7) |
| `notebook/Notebook.test.tsx` | Button `aria-expanded`, non-modal (deck usable while open), tab keys, first open on Machines and last page after, focus rules, closed renders no page, tab labels (8.1–8.9) |
| `notebook/MachinesPage.test.tsx` | 9.11 examples (370, 371, 380), range text, comma grouping, Logbook plain bits and latched line, Last 8 hours, Ask, Term_Buttons, nothing announced (9.1–9.9) |
| `notebook/UnderTheHood.test.tsx` | Collapsed by default, `aria-expanded`, kept for the session, plain sentence with Term_Buttons, wire tap inside (10.1–10.4) |
| `notebook/WitnessesPage.test.tsx` | Plain sources, `data-gs-witness`, exchange order and labels, Evidence_Chip label and Pin, hidden marker once, pending text, plain-text rendering, 21 questions to one witness keep the newest 20 in order, `revealSeq` marks one exchange (11.1–11.9) |
| `notebook/pin-everywhere.test.tsx` | A Pin_Control on Machine_Cards, Under_The_Hood, Evidence_Chips, alarm and note Printouts and the Evidence_Detail (12.4) |
| `notebook/AccusePage.test.tsx` | Incident_Report parts, a Cause_Line under each hypothesis in D8 order with "What you would expect to see" and `aria-describedby`, plain verdict sentences, Hint_Record lines, focus to verdict heading, Simulated labels (13.1–13.7) |
| `onboarding/guide.test.tsx` | Each step's completion and highlight target in the new order (including the closed-Notebook redirect and the three step 2 targets), the 15.5 examples (at 660, 500 and 604 do not complete step 4 and 379 does; at 300 a manual step completes it and a `playbackTick` does not), step 5 completing on a reused exchange, closing notes, focus rules, Skip, Replay keeps case state, announcement once per step, label and border, no Pin_Control (15, 16) |
| `onboarding/onboarding-store.test.ts` | Valid values, invalid → not started, storage that throws on get, read and write (16.8) |
| `onboarding/GlossaryPanel.test.tsx` | All 15 entries, panel and Term_Button focus rules, names "What is {term}?", no hover-only path (17) |
| `onboarding/HintPopover.test.tsx` | Tier order, 18.11 examples, confirmation dialog and Cancel, Hint_Record on the verdict, not covering the deck (class), not-visible text with Player_Time (18) |
| `copy-rules.test.ts`, `copy-length.test.ts`, `cause-lines.test.ts` | 19.2, 19.3, 19.5, 13.8, 13.9, 13.11 |
| `room/RoomScreen.render-count.test.tsx` | 10 cursor steps re-render neither the Top_Bar shell, the Glossary_Panel, the Menu, nor a closed Notebook; the Objective_Tracker only when its text changes (25.3) |
| `src/scene/framing.test.ts`, `src/scene/lights-out.test.ts` | 3.3 at the seven sizes of Camera framing, 3.4 (P13 covers 3.1 and 3.2) |
| `src/scene/picking.test.ts` (one added case) | The existing picking checks repeated at the notebook-open internal size, 278 × 240 (3.3) |
| `src/scene/Scene.test.ts` (added cases) | `onUnavailable` called once without WebGL 2, once on failure (before focus moves), never on a normal unmount or a healthy render |

### Scenario tests

- **`case-1.solve.scenario.test.tsx` (rewritten, 27.3).** Séance offline stored `on`, `fetch` stub that throws. Keyboard only (`userEvent.keyboard`, `tabTo`): Enter on the Cold_Open; "Skip guide"; open the Notebook, Accuse tab, choose "Motor overheated", Accuse, see "CONTRADICTED" at 660; Track: Page Down ×5 and Right ×10 to 370; Machines tab, "Pin EV-SPD-015610"; Track Right to 371, pin `EV-SPD-015611`; Right ×9 to 380, Clues tab, pin `EV-STS-015620-B1` inside the alarm-log Printouts; Tab to the Room_Witness_Control (Backdrop Hotspots in jsdom), arrow to The Belt, Enter, read "The Belt" reply in the Conversation_Log; Accuse tab, "Conveyor jammed", Accuse, "SUPPORTED"; the three coroner step labels. 120 s timeout.
- **`case-1.guide.scenario.test.tsx` (new, 27.4).** Same setup with a fresh onboarding store and no WebGL, so the Backdrop shows. Keyboard only, in the new step order: (1) Got it; (2) Start, 16x, Play (fake ticker advanced a few seconds), then Pause; (3) open the Notebook; (4) the Cursor is now below 380 and no alarm was visible when step 4 began, so one Step back completes it (the 660 case is in `guide.test.tsx`); (5) Hotspot The Belt → reply in the Conversation_Log; (6) pin a Machines reading; (7) gather the three pins as in the solve test and accuse "Conveyor jammed"; read the SUPPORTED closing note; Close guide; progress stored as `done`.


## Test migration

Every existing `src/ui` test file is listed. "Rewrite" means the file is replaced by the file named, and the old file is deleted only in the same task that adds the replacement. "Adapt" means the same file, with selectors or props updated.

| Existing file | What it asserts about the old layout | Becomes |
|---|---|---|
| `App.test.tsx` | Focus on the Scrubber after the cold open; every panel region with a heading; Simulated label in Verdict and Coroner regions | **Adapt**: focus on the Foreman_Note primary button, or Play/Pause with progress `skipped`; room landmarks (1.7); Simulated label checks open the Accuse page. Loading, Retry and token tests unchanged. Done in task 10.9 with 12 cases before and after. The old "every region" case named 14 panel regions. Now the banner, the main landmark, the deck and the Notebook are checked, and each Page's panels as regions with a heading. The Timeline panel is the deck. "Events so far", "Signals", "Trend", "Wire tap" and "Status" are no longer regions: they are the event list under the alarm Printouts, the four Machine_Cards, "Last 8 hours", Under_The_Hood and the Logbook card (Requirement 1.2). |
| `App.shell.test.tsx` | Sound, Reduce effects and Replay cold open buttons in the header; focus back on the Replay button | **Adapt**: open the Menu first; after a replay focus returns to the Menu button. Audio and storage assertions unchanged. Done in task 10.9, 19 cases before and after. |
| `case-1.solve.scenario.test.tsx` | Keyboard solve over the panel layout | **Rewrite** in place for the room (Scenario tests) Done in task 10.8, 1 case before and after, every old check kept: the contradicted first guess, the three pins, The Belt's reply, the supported verdict and the three coroner steps, with no mouse, no scene and no network. Focus after the cold open is checked on Play/Pause. |
| `InvestigationLayer.nofuture.pbt.test.tsx` | P18, P19 on `InvestigationLayer` | **Rewrite** as `room/RoomScreen.nofuture.pbt.test.tsx` (P11, P12) Done in task 10.6, 2 tests before and after. The 15 boundary-cursor examples with Hidden_Pins and the three pinned P19 sequences are kept, and each runs on a rotation or the full set of Notebook states and room views. A pinned sequence of repeated room and Machine_Card asks was added. `numRuns` went from 15 to 250 for each property, so each of the six Notebook states (closed, Machines, Machines with Under_The_Hood, Witnesses, Clues, Accuse) averages 41.7 cases and each room view (scene stub, Backdrop) 125. The count of each branch is asserted after the run, with a floor of 20 for the spread of random draws. |
| `InvestigationLayer.online.test.tsx` | Fake `fetch` flows through the Witness_Panel; unreachable text in the header | **Rewrite** as `room/RoomScreen.online.test.tsx`: same cases, asked from the Witnesses page; unreachable text in the Top_Bar Done in task 10.7, 6 cases before and after. The old check "the newest answer is the first list item" became "the newest exchange is the last list item, and the log holds the expected number of exchanges" (oldest first, 11.7). |
| `InvestigationLayer.render-count.test.tsx` | TrendChart, witness list and SeanceSwitch do not re-render on cursor steps | **Rewrite** as `room/RoomScreen.render-count.test.tsx`: same three components (Machines page open with "Last 8 hours" expanded, Witnesses page, Menu open) plus 25.3 Done in task 10.7: the 2 old cases are kept and 3 new ones cover 25.3 (Top_Bar shell, Menu and closed Notebook; an open Notebook does re-render, as the control for the counter; the Objective_Tracker only when its text changes). The Glossary_Panel case is added with the panel in task 11.5. |
| `InvestigationLayer.should.test.tsx` | Return to; testimony history; Reveal confirmation; Clear all pins | **Rewrite** as `room/RoomScreen.should.test.tsx`: Return to → Jump to Known_End cases; history → Conversation_Log cases; Reveal and Clear cases on the Accuse and Clues pages Done in task 10.7, 18 cases before and after. "Return to" is hidden at the furthest second becomes "Jump to" is disabled there (5.6). "Focus does not fall to the page when the button leaves" becomes "focus moves to the Track", because the button now stays in the deck, disabled; the test found that focus fell to the page there and `ReplayDeck` now moves it to the Track. "Last three answers newest first" becomes "every answer, oldest first", because the log keeps up to 20 (11.7); the cap of three lives on in the `latest` unit cases of `WitnessPanel.test.tsx`. "Each answer is hidden on its own" becomes "later answers sit behind one marker" (11.6). The Reveal, Clear all pins, trend pinning and alarm announcement cases keep every check, with pins taken from the Machines page and read on the Clues page. |
| `panels/Scrubber.test.tsx` | Keys; "−1 s", "+1 s", Previous event buttons; help text; event list | **Adapt**: keys stay on `chrome="full"` and are repeated for `chrome="track"` with Space and K; button and help cases move to `room/ReplayDeck.test.tsx` |
| `panels/SeanceSwitch.test.tsx` | Switch in the header through `renderApp` | **Adapt**: open the Menu first Done in task 10.9, 6 cases before and after. The "unreachable" case now also checks that the Top_Bar and the open Menu both show the text. |
| `panels/WitnessPanel.test.tsx` | Register-number descriptions; latest-testimony view through `renderApp` | **Adapt**: plain sources; `renderApp` cases open the Witnesses page; `TestimonyView` `latest` mode kept for its unit cases Done in task 10.9: the 10 old cases are kept, and 2 `latest` mode unit cases were added (last three newest first, later answers hidden one by one), which keep the checks that the old layer cases made on that mode. One assertion no longer applies: "the question text appears nowhere in the body". The Conversation_Log shows the question (11.2), so the new case checks that it appears only in the log as plain text, not in the live region, and not in storage (D12, R9). |
| `panels/SceneSlot.test.tsx` | Slot renders nothing without WebGL 2 or on load failure, inside the layer | **Adapt**: same cases plus `onUnavailable` once and `placeholder` shown while loading; the layer cases use `openRoom` Done in task 10.9, 18 cases before and after. The two "layer still works" cases also check that the Backdrop group shows. |
| `panels/VerdictPanel.test.tsx`, `panels/CoronerView.test.tsx` | `openLayer` and `section(copy.h.verdict)` | **Adapt**: `openRoom` and `openPage('accuse')`; plain sentence and Hint_Record added in `VerdictPanel.test.tsx` Done in task 10.9, 16 and 5 cases before and after. In the report, the panel heading is an h3 now (D23) like the step headings, so the step checks filter the headings that start with "Step". |
| `panels/EvidenceBoard.test.tsx` | Pin from a Readout and the Alarm_Log in the layer; item text order | **Adapt**: pin from a Machine_Card and an alarm Printout; new item order Done in task 10.9, 7 cases before and after. |
| `panels/charts/SignalChart.hover.test.tsx` | Hover in the layer | **Adapt**: hover on a Machine_Card Sparkline Done in task 10.9, 6 cases before and after. |
| `panels/charts/SignalChart.test.tsx`, `.pbt.test.tsx` | Full chart | **Keep**, plus sparkline cases |
| `panels/AlarmLog.test.tsx`, `.pbt.test.tsx` | Table | **Keep**, plus printout cases |
| `panels/EvidenceBoard.pbt.test.tsx` | P13 | **Keep** (heading constant follows `copy.h.board`) |
| `a11y/LiveRegions.test.tsx` | One `playerTime` | **Adapt** to `playerTimes` |
| `test-support/dom-tokens.test.ts` | Token scan | **Adapt**: grouped-number case |
| `theme/tokens.test.ts` | Contrast table | **Adapt**: new tokens and pairs. Two cases changed in task 10.1. "Declares every `--gs-*` variable it uses" now reads whole names (`--gs-deck-height` was cut to `--gs-deck`) and lets a listed layout length, `--gs-deck-height`, stand beside the colour tokens when app.css declares a default for it. "No animation shorter than one second" now exempts one named one-shot, the Notebook entrance `gs-notebook-in`, which must not loop and last at most 200 ms (D7, 23.1). Every other animation still lasts at least one second, and the case fails if there is not exactly one entrance. |
| `state/reducer.test.ts`, `state/reducer.pbt.test.ts`, `state/selectors.test.ts` | Reducer rules; `reducer.test.ts` "keeps the newest three records per witness" | **Keep**, plus the new actions, P2 and P14. **Adapt** the per-witness case to 21 records keeping the newest 20 (D12) |
| `panels/TestimonyView` cases inside `WitnessPanel.test.tsx` | Up to three shown | **Keep**: `latest` mode still shows three (`LATEST_SHOWN`) |
| `a11y/RadioGroup.test.tsx` | Roving group | **Keep**, plus a `description` case (D25) |
| `screens/ColdOpen.test.tsx` | Cold open alone | **Keep** |
| `a11y/Dialog.test.tsx`, `components/PanelBoundary.test.tsx`, `components/PinControl.test.tsx`, `audio/audio-engine.test.ts`, `barrels.test.ts`, `no-html.test.ts`, `source-rules.test.ts`, `storage.test.ts`, `scene-model.test.ts`, `scene-model.pbt.test.ts`, `data/*`, `narration/*`, `panels/CoronerView.pbt.test.tsx`, `panels/NotesPanel*.test.tsx`, `panels/VerdictPanel.pbt.test.tsx`, `panels/WireTapPanel*.test.tsx`, `panels/EvidenceDetail.test.tsx`, `panels/SceneSlot.loader.test.ts`, `panels/charts/TrendChart.test.tsx`, `panels/verdict-copy.test.ts`, `test-support/setup.test.tsx` | Units with no layout | **Keep** |
| `test-support/layer.ts` (helper) | `openLayer` waits for the Scrubber | **Rewrite** as `test-support/room.ts` Done in task 10.3. `layer.ts` and `screens/InvestigationLayer.tsx` were deleted in task 10.9, after no file imported either. |

No scene test needs a value edit (Camera framing). `tests/contract/narrate-body.pbt.test.ts` keeps passing because the request body does not change.

## Error handling

| Failure | Behaviour |
|---|---|
| A Page, the deck or the Room_View throws | Its `PanelBoundary` shows `copy.panelError` with the part's heading; every other part works (1.8) |
| Scene missing, no WebGL 2, chunk failure, render error, context loss, low frame rate | `onUnavailable` → Backdrop with Hotspots; focus restored if it was in the scene (4.1, 4.8) |
| Storage throws or holds an invalid onboarding value | Guide_Progress in memory, treated as not started; no message (16.8) |
| A Guide_Highlight target is not in the DOM (for example no Pin_Control on the page) | The tag goes on the Notebook button; the step still waits; nothing blocks (16.9) |
| `check()` returns an error inside `chooseHint` | Only tier 1 is offered; no error shown |
| A tick arrives while paused, or after unmount | The reducer ignores it; the hook cancels its frame on unmount |
| The narrator fails | Unchanged `investigation-ui` router fallback; the Conversation_Log shows the Local_Narrate reply |

## Performance

- Cursor-dependent work per second of playback: the reducer's `moveCursor` (as today), `deriveSceneViewModel` (as today when the scene exists), and the open Page only. At 16x that is 16 updates per second; the old layout already rendered every panel per scrub step.
- `TopBar`, `GlossaryPanel`, `Menu` and the Notebook button are `memo` components with no cursor prop. `ObjectiveTracker` takes its text string, so it re-renders only when the text changes (25.3). The Hint popover is a sibling and reads the state only while open.
- Closed Notebook: no Page is mounted (8.6, 25.3).
- `BackdropDrawing` has no props and renders once; Hotspots re-render on selection changes only (25.4).
- One `playbackTick` per frame, and the Scrubber's drag already batches to one `cursorSet` per frame; drag pauses playback first, so the two never add up (25.2).
- Opening or closing the Notebook at ≥ 1280 px resizes the canvas once: one render-target resize and one demand frame. Nothing resizes per animation frame (D7).
- No new dependency and no new chunk. The room code is in the entry chunk; Should 33.1 measures it against 250 KB gzip (the entry chunk was 105.5 kB gzip at the last build before this spec).

## Should items (29–33), as they would be built

| Item | Design |
|---|---|
| 29.1 Third camera preset | Removed: covered by side-by-side layout (D7). |
| 29.2 Backdrop lights and beacon | Static classes from `model.lightsOn` and `model.beaconOn` (dark overlay rect, lit beacon shape), no transition |
| 29.3 "3D view" switch | Menu switch stored like Reduce effects; when off, `RoomView` renders the Backdrop and no `SceneSlot` |
| 29.4 Show labels | Not built (first in the cut order): placing DOM text from hit boxes needs scene code outside 26.2 |
| 30.1 Stop at alarms | `playbackTick` pauses when `alarmsUpTo(t)` has an entry at exactly t |
| 30.2 Tape sound | One synthesized loop in `audio-engine.ts` while playing and sound is on |
| 30.3 Note ticks | Tick_Strip adds note entries with t ≥ 0 and t ≤ c, with a ◆ shape and "NOTE-2" labels |
| 31.1 Longer log | Moved to 11.7 (D12). |
| 31.2 Paper look | Ruled-line background gradient on `.gs-notebook-page` behind text, binding edge border |
| 31.3 Stored Page | A string store for the Page and Under_The_Hood, same pattern as `createBooleanStore` |
| 32.1, 32.2, 33 | Manual checks recorded in `docs/kiro-log.md`; the dim layer is a `::before` on the room at 40% `bg` with `pointer-events: none` |

## Manual check (Requirement 28)

On the A1 laptop, Chrome, `npm run build && npx vite preview`: (1) line centred at 1280×720 and 1024×768, and at 1280×720 with the Notebook open beside it; opening and closing the Notebook resizes the scene with no visible stall and the Witness_List covers no part; (2) at 02:01:00 every part, including the wall note and the clipboard, can be picked out with the lights out; (3) WebGL disabled: Backdrop with Hotspots, case solved; (4) playback at 1x, 4x and 16x on the Machines page looks smooth; (5) Reduce effects stops every animation; (6) scrubbing fast across 605 and 16x playback through 605 show at most three flashes in any second. Results with browser and GPU go to `docs/kiro-log.md`.

## Requirement traceability

| Req | Design section | Verified by |
|---|---|---|
| 1 Room screen and top bar | D1, Component tree, Grid, Accessibility (landmarks), Error handling | `RoomScreen.test.tsx`, `App.test.tsx` |
| 2 The shed | D7, D24, Scene availability (`RoomView`, Resizing), Grid, Layout rules | `RoomScreen.test.tsx`, `Backdrop.test.tsx`, `room-ask.test.tsx`, P9, P11, P15 |
| 3 Camera framing and lights out | D18, A7, A8, Camera framing | P13, `framing.test.ts`, `lights-out.test.ts`, `picking.test.ts` (with the 278 × 240 case), manual 1–2 |
| 4 2D backdrop | D9, D10, Scene availability | `Backdrop.test.tsx`, `SceneSlot.test.tsx`, `Scene.test.ts`, P9, guide scenario |
| 5 Replay deck | Replay deck, D6 | `ReplayDeck.test.tsx`, P1, P2 |
| 6 Real-time playback | D3, D4, D5, Playback timer | P1, `use-playback.test.tsx` |
| 7 Event tick strip | Replay deck (Tick_Strip), selectors | P3, `TickStrip.test.tsx` |
| 8 Notebook | D7, D23, Grid, Notebook, panel table | `Notebook.test.tsx`, `RoomScreen.test.tsx` (columns), render-count test |
| 9 Machines page | Machines page, D19, D22 | P4, `MachinesPage.test.tsx` |
| 10 Under the hood | Machines page, panel table (`WireTapPanel`) | P4, `UnderTheHood.test.tsx`, kept P10 of `investigation-ui` |
| 11 Witnesses page | D12, D24, panel table (`TestimonyView`, `WitnessPanel`), `EvidenceChip` | P5, P14, P15, `WitnessesPage.test.tsx`, `room-ask.test.tsx` |
| 12 Clues page | Notebook (Clues order), panel table | `pin-everywhere.test.tsx`, `EvidenceBoard.test.tsx`, kept P11–P13 |
| 13 Accuse page | Notebook (Accuse order), D16, D25, copy `verdictPlain`, Cause_Lines | `AccusePage.test.tsx`, `cause-lines.test.ts`, kept P6–P8 |
| 14 Objective tracker | `objective.ts`, selectors, copy `objective`, Guided first case (tracker texts) | `ObjectiveTracker.test.tsx`, P10 |
| 15 Guide steps | Step table, Foreman notes wording, interpretations 5 and 7 | P7, P8, `guide.test.tsx`, guide scenario |
| 16 Guide behaviour and progress | D8, D13, D14, Guided first case, Progress storage | `guide.test.tsx`, `onboarding-store.test.ts`, P8 |
| 17 Glossary | Glossary entries, `Popover`, `TermButton` | `GlossaryPanel.test.tsx`, `copy-length.test.ts` |
| 18 Hints | D15, Hints, Hint text | P6, P10, `HintPopover.test.tsx` |
| 19 Plain-language copy | D21, D22, Copy plan, Copy tests | `copy-rules.test.ts`, `copy-length.test.ts` |
| 20 No future knowledge | D5, D19, Correctness properties | P3–P7, P9, P11, P12, kept P7–P13, P17, P20 |
| 21 Grounding, checker, offline | D15, Hints, P10 | P10, kept P6 and P14–P16, solve and guide scenarios with a throwing `fetch` |
| 22 Keyboard and screen reader | D20, Accessibility | Scenario tests, `Notebook.test.tsx`, `Backdrop.test.tsx`, `ReplayDeck.test.tsx` |
| 23 Motion and flash safety | Layout rules (reduced-motion block), D14, Backdrop (no animation) | `RoomScreen.test.tsx` (computed style under `data-effects`), kept scene P6 and P9, manual 5–6 |
| 24 Layout and viewport | D7, Grid, Layout rules | `RoomScreen.test.tsx` (classes, grid areas and columns), manual 1 |
| 25 Performance | Performance, D3 | `RoomScreen.render-count.test.tsx`, `use-playback.test.tsx`, manual 4 |
| 26 Scope and boundaries | Overview, Prerequisites, Camera framing, R11 changes | `npm run lint` (existing UI and scene import rules), scene `imports.test.ts` (P11), full gate |
| 27 Test migration and new tests | Test migration, Testing strategy | The listed files |
| 28 Manual check | Manual check | `docs/kiro-log.md` entry |
| 29 Room extras (Should) | Should items | – |
| 30 Deck extras (Should) | Should items | – |
| 31 Notebook extras (Should) | Should items | – |
| 32 Onboarding extras (Should) | Should items | `docs/kiro-log.md` |
| 33 Quality budgets (Should) | Performance, Should items | Build output, Chrome trace |

## Risks

| Risk | Mitigation |
|---|---|
| The emissive floor of 0.13 also brightens selectable parts with the lights on, so they may look slightly self-lit. | It is a grey floor of about sRGB 100/255 under full lighting; the manual check judges it. A per-state emissive needs a `resources.ts` change, which is outside R12. |
| The fog change (interpretation 2) also makes the back of the bay a little clearer with the lights on. | No evidence depends on fog; the manual check covers the look. |
| The lights-out test is a model: it ignores 8-bit storage, 5-bit quantisation, dither and the beacon spot. | The margin (3.26 against 3.0) covers the quantisation step; Requirement 28 checks by eye. |
| Backdrop part words duplicate `WITNESS_PARTS` labels, and no test can compare them (neither side may import the other). | A comment in both files names the twin. A drift changes only an accessible name, never evidence. |
| `app.css` styles the scene class `.gs-scene-witnesses` for the step 5 highlight (interpretation 4). | One selector, covered by a Room test with the scene stub using the same class. |
| The deck may not fit one row at 1024 px with every label. | Row-1 width estimated at 920 px; the Big_Clock window line already stacks under the clock. Checked in the manual check at 1024×768. |
| Rewriting the keyboard solve and the full-DOM properties is the largest test change. | The old files stay until their replacements pass in the same task (27.1). |
| `structure.md` lacked `onUnavailable` and `FOG` in the room's scene exceptions. | Done: both are now listed, with `SELECTABLE_EMISSIVE_FLOOR` (Prerequisites). |
| The new camera looks from the front right, so the shed reads differently from the earlier screenshots (booth on the right, belt running away to the left). | Every witness part stays visible and pickable (A7); the manual check judges the look. Reverting is one constant. |
| The camera sits 0.1 m inside the right wall plane. A later change that moves the wall inward, or a wide near plane, would put the wall in front of the camera. | The wall is part of `investigation-scene`; a framing test asserts the camera position is inside the room bounds by at least 0.05 m. |
| At 1280×720 with the Notebook open and the tallest Foreman_Note, the wall note's hit box is 32.4 px, just above the 32 px floor of 3.3. | `framing.test.ts` checks that exact size (640×456). If the deck grows or the note wraps taller than the measured sizes in the Grid section, the Room_View shrinks below 640x456; rerun the framing measurement (A7) at the measured Room_View sizes in manual check 1. |
| At 640 px wide the Witness_List wraps to about three rows, about 90 px, inside a 120 px free band at the bottom. Long witness names or a larger system font could reach the lowest part. | Manual check 1 looks for it. The list could drop the part words at narrow widths, a scene CSS change inside 26.2. |
| The Witnesses page intent buttons still send a repeat "What do you see now?" at the same Cursor, so a determined player can still spend live calls. | Deliberate (D24); the existing cache, per-client limit and daily cap still apply. |
| A Cause_Line could be read as a hint. The bearing line says the line slows "gradually, not all at once", which the drop at 01:56:10 contradicts on sight. | Each line states only what its own checker rule tests, the three are equal in form and length, and none points to Case 1 data (13.8, 13.9). The checker, not the line, still decides. |
