# Requirements Document: night-atmosphere

## Introduction

The room is quiet. A player can see the evidence, but nothing in the shed feels like 2 AM yet. This spec adds four moods on top of the working game, each one opt-in or harmless, each one off under reduced effects where it moves or flashes.

- **Walk.** An optional first-person mode lets the player stroll Line 3 and question a machine by standing next to it and pressing E. The fixed investigation camera stays the default and the accessible path.
- **Spoken witnesses.** When sound is on, a witness's answer is read aloud with a per-witness pitch.
- **VHS tape.** Scanlines, a vignette, a blinking REC dot and the tape timestamp sit over the room, plus a one-pixel colour fringe in the upscale pass.
- **Ghost alarm.** Each wrong accusation makes the klaxon louder and the shed's lights flicker deeper, up to level 3. A supported verdict clears it. Nothing is blocked.

No capability is removed. The checker still decides every verdict, the narrator and the reducer do not change, and the 2D Backdrop is unchanged. "Scare me, then make it easy": every effect is decoration that never hides a control, never covers a hit area and never costs a step.

`src/sim/**`, `src/engine/**`, `src/data/**`, `api/**`, `server/**` and `scripts/**` stay 100% untouched. Another spec (`case-modules`) changes `src/sim`, `src/engine`, `api`, `scripts` and most of `src/ui` on another branch, so every edit outside `src/scene/**` and `src/ui/audio/**` is small, additive and listed in Requirement 8.

Every requirement is **Must**. Ground truth: `product.md`, `tech.md`, `structure.md`, `grounding.md`, and the specs `investigation-scene`, `scene-assets`, `room-simplification` and `gameplay-clarity`.

### Decisions already made by the player (not reopened)

- **N1 · Walk is opt-in.** The fixed investigation camera is the default. The Backdrop does not change.
- **N2 · Walk questions through the existing path.** E (or Enter) calls the same `onSelectWitness` that a click calls.
- **N3 · The kinematics are ported** from the `dead-hour` branch (`src/scene/playerMotion.ts` and its tests), kept pure, with no React and no `three`.
- **N4 · Collision is circle against AABB**, against the room bounds and the `WITNESS_PARTS` hit boxes, as a pure tested function.
- **N5 · Speech is ported** from `dead-hour` (`speakWitnessNarration`, `stopWitnessSpeech`, the per-witness pitch table) into `src/ui/audio/` with an injected `speechSynthesis`.
- **N6 · VHS overlay** is adapted from `dead-hour` `.vhs-scanlines`, `.vhs-vignette` and `.rec-dot`, with token colours only.
- **N7 · The ghost alarm level is 0 to 3**, raised by wrong accusations read from existing state. The reducer does not change.
- **N8 · Scope.** `src/scene/**`, `src/ui/audio/**`, the VHS rules of `src/ui/theme/app.css`, `src/ui/room/RoomView.tsx`, the `SceneSlot` wiring and the copy keys in `src/ui/copy.ts`. The listed exceptions are in Requirement 8.
- **N9 · Gate.** Typecheck, lint, the affected tests and `npm run test:scenario` pass after every group. The last group runs the full gate.

### Interpretations (decided by the spec writer; open to change before tasks start)

- **I1 · The Walk toggle lives in the Room_View**, as a button over its bottom-left corner, shown only while the 3D scene shows. The brief says "next to the 3D view switch", but that switch is in the Menu (`ShellControls.tsx`), which is outside the scope. A toggle one click away suits a mode the player enters and leaves often. The cost is one more Tab_Stop while the scene shows (Requirement 1.7). Moving it into the Menu is a three-file change (`ShellControls.tsx`, `App.tsx`, the Menu) and is not done here.
- **I2 · Arrow keys.** W and the up arrow move forward, S and the down arrow move back, A and D strafe, and the left and right arrows turn. A keyboard-only player can therefore both move and look.
- **I3 · Collision covers the room bounds and the seven hit boxes only.** Other props in the shed are walk-through. Adding colliders for them is a `scene-assets` job.
- **I4 · The ghost alarm is not tied to the Cursor.** It follows the player's own accusations, which are not evidence, so it leaks nothing. It never reads a verdict's text.
- **I5 · The level is counted by a small hook in `RoomView`** from `state.current` (a new `seq` with a verdict word). The state keeps only the latest result, so a count of past wrong accusations cannot be read back. On a fresh mount the level starts from `accusationCount` (capped at 3, 0 after a supported verdict). This can over-count only when a player has a supported verdict, then a wrong one, then remounts the room.
- **I6 · Speech reads claims only.** It reads the `text` of a testimony reply and never an evidence ID. Silent and no-answer replies are not read.

### Relation to earlier specs

| Earlier criterion | What happens to it here |
|---|---|
| `gameplay-clarity` 11.5 (at most ten Tab_Stops) | Eleven while the 3D scene shows, because of the Walk toggle (Requirement 1.7). Ten otherwise |
| `investigation-scene` 7 (picking and hover) | Unchanged while Walk is off. While Walk is on, pointer picking is off and E replaces it (Requirement 4) |
| `investigation-scene` 10 (frame budget, frame loop, fps fallback) | Hold. Walk adds frames only while the player moves or looks (Requirement 2.5) |
| `investigation-scene` 15 (selected marker), `gameplay-clarity` 3, 4 (Witness_Markers) | Unchanged while Walk is off. While Walk is on the markers become a compact row, not projected (Requirement 4.6) |
| All checker, narrator, no-future, privacy, offline and keyboard rules | Hold (Requirement 8) |

## Assumptions

1. **A1 · Reference laptop, browsers and room sizes** are those of `room-simplification` A1 and A2: 1280×720 and 1024×768.
2. **A2 · English only**, system fonts only, no new runtime or dev dependency.
3. **A3 · `dead-hour` was not read when this spec was written.** Its file names, function names and the count of 15 kinematics tests come from the brief. Task 1.2 reads the branch first and records the real exports and test count. If they differ, the port adapts and says so.
4. **A4 · Not yet measured.** The room bounds (the shed floor extent), the border count in `app.css`, the Tab_Stop test list, and the fps cost of chroma and walking on an integrated GPU. Tasks 1.1, 1.3, 3.2 and 7.1 measure or list them.
5. **A5 · No safety content** in any new string. Speech reads only text the player can already read.

## Glossary

Terms of the earlier specs keep their meaning: Ledger, Cursor, Room_View, Backdrop, Witness_List, Witness_Marker, Witness_Sheet, Menu, Replay_Deck, Tab_Stop, Surface, Static_Text, Séance, Reduced_Motion.

- **Walk_Mode**: The first-person mode of the scene. On or off, session only.
- **Walk_Toggle**: The "Walk" button in the Room_View.
- **Player_Pose**: Position (x, z), yaw and pitch of the first-person camera, with a fixed eye height.
- **Reach**: The largest distance, in the floor plane, from the player's centre to a witness's hit box at which E questions that witness.
- **Walk_Prompt**: The text "[E] Question <name>" shown while a witness is within Reach.
- **VHS_Overlay**: The decorative layer of scanlines, vignette, REC dot and timestamp over the Room_View.
- **Chroma_Offset**: The one-pixel red and blue shift in the upscale pass.
- **Ghost_Level**: An integer 0 to 3 that rises with each wrong accusation and resets on a supported verdict.
- **Wrong_Accusation**: An accusation whose verdict word is `contradicted` or `insufficient`.
- **Spoken_Reply**: A witness answer read aloud through `speechSynthesis`.
- **Sound_On**: The shell's sound setting (`ShellContext.soundOn`), off by default.

## Requirements

### Requirement 1: Walk mode is opt-in

**User Story:** As a player who wants to feel the shed, I want to step into it and walk, and as a player who does not, I want the game to stay exactly as it is.

#### Acceptance Criteria

1. WHILE the 3D scene is showing (the 3D view switch is on and the scene has not reported itself unavailable), THE Room_View SHALL show one Walk_Toggle: a button with the text `copy.walk.toggle` ("Walk"), `aria-pressed`, and a description `copy.walk.hint`. It SHALL not show on the Backdrop, on the cold open, or with the 3D view switch off.
2. Walk_Mode SHALL be off at every load. WHILE it is off, the scene SHALL behave exactly as before: the fixed investigation camera, the projected Witness_Markers, pointer picking and the hit boxes. The existing scene and room tests SHALL pass unchanged, except the Tab_Stop list of 1.7.
3. WHEN Walk_Mode turns on, THE camera SHALL cut to the Player_Pose at the spawn point, the Witness_List SHALL remain one toolbar, and pointer picking SHALL be off (Requirement 4.6).
4. WHEN Walk_Mode is on, IT SHALL turn off on: the Walk_Toggle, Escape (Requirement 2.3), the scene becoming unavailable, the 3D view switch going off, and the cold open replaying. WHEN it turns off, THE camera SHALL cut back to the fixed investigation camera at once, and the selected witness and the Witness_Sheet SHALL be unchanged.
5. Walk_Mode SHALL be session state only. IT SHALL not be stored and SHALL not be read from storage.
6. THE 3D scene and Walk_Mode are never required. THE whole case SHALL stay solvable from the Backdrop, the Notebook and the Replay_Deck alone. Walk_Mode SHALL show no evidence that the notebook cannot show: it reads the same `SceneViewModel` and nothing else.
7. THE Walk_Toggle SHALL add exactly one Tab_Stop to the Room while the scene shows (eleven in all) and none otherwise. THE tests that list the Room's Tab_Stops SHALL list it.
8. THE Walk_Toggle's accessible name SHALL be "Walk". THE Walk_Toggle SHALL be at least 24×24 CSS px and SHALL not overlap the Replay_Deck, a Witness_Marker at the Room_View sizes of A1, or the VHS_Overlay's timestamp.

### Requirement 2: Controls and the frame loop

**User Story:** As a player, I want to move and look with the keys and the mouse I know, and I want my laptop to stay cool when I stand still.

#### Acceptance Criteria

1. THE keys SHALL be: W and ↑ move forward, S and ↓ move back, A strafes left, D strafes right, ← and → turn. Diagonal movement SHALL be no faster than straight movement.
2. THE mouse SHALL look: a click on the scene asks for pointer lock and, while locked, mouse movement turns and tilts the view; the pitch SHALL be clamped. IF pointer lock is missing or refused (`pointerlockerror`), dragging the scene SHALL look instead.
3. Escape SHALL leave Walk_Mode (Requirement 1.4) and, if the pointer is locked, release it. WHEN a held pointer lock ends for any reason (a browser Escape sends no key event), Walk_Mode SHALL leave too.
4. THE keys SHALL act only when the key event's target is `document.body` or inside the scene's root. They SHALL not act when the target is an input, textarea, select, a content-editable element or inside a dialog, and SHALL not act with Ctrl, Alt or Meta held. A consumed key SHALL call `preventDefault`; any other key SHALL be left alone.
5. THE scene SHALL request frames only while a movement key is held, the velocity is not settled, or the view is turning. WHEN idle, THE frame loop SHALL return to `demand` and Walk_Mode SHALL add no frame. The fps monitor and the fallback to the Backdrop SHALL stay in force while frames run.
6. EVERY held key SHALL be released on `blur`, on the tab becoming hidden, and on leaving Walk_Mode.
7. THE kinematics (speed, acceleration or damping, turning, pitch clamp, step size) SHALL be a pure module with no React, no `three`, no clock and no `Math.random`, ported from `dead-hour` with its tests (N3, A3). A step's time delta SHALL be clamped, so a long pause never moves the player far.
8. WALK SHALL add no head bob, sway, field-of-view kick or automatic rotation. Walk_Mode behaves the same under Reduced_Motion, because every movement is the player's own.

### Requirement 3: Collision

**User Story:** As a player, I want to walk around the machines, not through them or out of the shed.

#### Acceptance Criteria

1. THE module `src/scene/walk/collision.ts` SHALL export a pure `resolveMove(from, to, radius, obstacles, bounds)` that returns a position, and SHALL import no React, no `three` and no DOM. It SHALL work in the floor plane (x, z).
2. THE obstacles SHALL be the seven hit boxes of `WITNESS_PARTS`, as axis-aligned boxes. THE bounds SHALL be `ROOM_BOUNDS`, the shed floor extent read from `art/blender/line3.manifest.json` (task 1.3), as a constant in the scene.
3. FOR any valid `from` (inside the bounds shrunk by the radius, and at least the radius from every obstacle) and any step of at most `MAX_STEP`, THE result SHALL be valid and SHALL be a pure function of its inputs. A move into a face SHALL stop at the face, and a move along a face SHALL slide with the parallel part kept.
4. Example: with radius 0.3 and the belt's hit box (x from −4.1 to 2.1, z from −0.4 to 0.6), a move from (0, 1.5) to (0, 0.5) ends at (0, 0.9).
5. THE spawn point SHALL be valid. FOR each of the seven witnesses there SHALL be at least one valid position, on a 0.1 m grid, within Reach of its hit box (a test asserts it).

### Requirement 4: Proximity and questioning

**User Story:** As a player, I want to stand next to a machine and ask it a question with one key, so that the walk is a way to investigate and not just a stroll.

#### Acceptance Criteria

1. THE module `src/scene/walk/proximity.ts` SHALL export a pure `nearestWitness(position, reach)` returning the witness whose hit box is nearest in the floor plane, if that distance is at most Reach, and `null` otherwise. A tie SHALL go to the earlier witness in `PART_ORDER`.
2. WHILE a witness is within Reach, THE Walk_Prompt SHALL read "[E] Question <name>", with the name from the Model's `witnesses` (for example "[E] Question The Belt"). IT SHALL show nothing otherwise. IT SHALL not be a live region.
3. WHEN E is pressed (any case), or Enter is pressed while the key target is not a button, link or other control, and a witness is within Reach, THE scene SHALL call `onSelectWitness` for that witness through the same gate a click uses (`selectTarget`), once per key press (`event.repeat` is ignored). WHEN none is within Reach, the key SHALL do nothing.
4. THE room's existing ask SHALL then run exactly as for a click (`useRoomAsk`: the Witness_Sheet opens, the `observe` question is asked or the exchange is shown again, no focus move). WALK_MODE SHALL stay on.
5. THE Walk_Prompt SHALL show a name only. IT SHALL show no evidence, ID, time or value, and the Model SHALL be the one it is today (no future knowledge).
6. WHILE Walk_Mode is on, pointer picking and hover outlines SHALL be off, and the Witness_List SHALL be drawn as a compact row of the same seven buttons (same names, roving Tab_Stop and keys, `aria-pressed` for the selected witness, same activation) without projection. It SHALL stay the keyboard route to every witness.

### Requirement 5: Spoken witnesses

**User Story:** As a player who turned the sound on, I want to hear a machine answer in its own voice, and I want it to stop the moment I move on.

#### Acceptance Criteria

1. THE module `src/ui/audio/witness-speech.ts` SHALL export a small API over an injected `speechSynthesis` and an utterance factory, with a per-witness pitch table typed `Record<Witness, number>` (all seven witnesses, every pitch within 0 to 2, at least two different values). `Narration` SHALL come from `src/engine` and `Witness` from `src/sim`.
2. IT SHALL read only a `testimony` body: the claims' `text`, in order, joined by a space. IT SHALL never read an evidence ID, and SHALL read nothing for a `silent` or `no-answer` body.
3. IT SHALL speak only while Sound_On is true (off by default). WHEN a new reply is spoken, THE earlier speech SHALL be cancelled first.
4. THE speech SHALL stop: when Sound_On turns off, when the Witness_Sheet closes (or the hook unmounts), when a new question is sent, and when the Cursor moves before the cursor the reply was asked at (no future knowledge).
5. WITHOUT a `speechSynthesis` (jsdom, an old browser, an error), the module SHALL be a silent no-op and SHALL never throw. IT SHALL use no network and no new dependency, and SHALL not depend on Séance.
6. THE hook `useWitnessSpeech({ cursor, pending })` SHALL expose `speak(witness, body, askedAt)` and `stop()`, reading Sound_On from `ShellContext`, and SHALL call `stop` when `pending` becomes non-null (a new question). THE Witness_Sheet SHALL call it at the one place a new reply is shown (task 6.2), and that call SHALL be the only change to the sheet.

### Requirement 6: VHS treatment

**User Story:** As a player, I want the room to look like a worn security tape, as long as I can still read and click everything.

#### Acceptance Criteria

1. THE VHS_Overlay SHALL cover the Room_View (over the scene and over the Backdrop alike) and SHALL hold: scanlines, a vignette, a blinking REC dot with the text `copy.vhs.rec` ("REC"), and a timestamp. IT SHALL be `aria-hidden="true"` and SHALL have `pointer-events: none` on every part.
2. THE timestamp SHALL be the Model's `clock` (`wallClock(cursor)`). IT SHALL change only with the Cursor and SHALL never show a time later than the Cursor.
3. THE CSS SHALL use only `--gs-*` tokens and the `--gs-fs-*` type scale. IT SHALL contain no literal colour, no new font size and no `border` line, so the border count of `src/ui/theme/app.css` is unchanged.
4. UNDER `prefers-reduced-motion: reduce` and under `:root[data-effects='reduced']`, THE VHS_Overlay SHALL not be drawn (`display: none`). THE blink animation SHALL exist only inside a `prefers-reduced-motion: no-preference` block.
5. THE VHS_Overlay SHALL sit below every control of the Room_View (Witness_Markers, Hotspots, the Walk_Toggle, the Walk_Prompt) in the stacking order, and its scanline and vignette strength SHALL be capped (design § VHS). The existing contrast tests SHALL pass unchanged, and no new token or contrast pair SHALL be added.
6. THE upscale pass SHALL add a Chroma_Offset: the red and blue channels sampled `CHROMA_PX` (1) internal pixel apart. IT SHALL be 0 when the Model's `reducedMotion` is true. THE nearest-neighbour fetch and the 5-bit Bayer dither SHALL be unchanged.
7. THE VHS_Overlay SHALL not cover the Replay_Deck, the Top_Bar or either side panel.

### Requirement 7: Escalating ghost alarm

**User Story:** As a player who keeps accusing the wrong cause, I want the night to get louder and darker, and I never want it to stop me.

#### Acceptance Criteria

1. THE module `src/ui/audio/ghost-alarm.ts` SHALL export a pure `nextAlarmLevel(level, verdict)` and a pure `initialAlarmLevel(accusationCount, verdict)`, both over `AlarmLevel` (0 to 3, a type of `src/ui/scene-model.ts`). A `contradicted` or `insufficient` verdict SHALL add 1 to the level, capped at 3. A `supported` verdict SHALL set it to 0. THE state, the reducer and the checker SHALL not change.
2. `RoomView` SHALL hold the level (I5) and SHALL change it only when `state.current` gets a new `seq`.
3. THE scene SHALL receive the level as an optional prop. WITH level 0, `toVisualParams` SHALL return exactly what it returns today. FOR level 1 to 3, the `flickerDepth` SHALL follow a fixed table (design) that rises with the level and is capped at 0.5. THE flicker SHALL still be 0 under Reduced_Motion and with the lights out, as today.
4. THE klaxon SHALL take an optional level. Its volume SHALL follow a fixed table that rises with the level, starts at `AUDIO_VOLUME` at level 0 and is capped at twice `AUDIO_VOLUME`. WITH no argument it SHALL sound exactly as today. WHEN sound is off, it SHALL stay silent.
5. WHEN a Wrong_Accusation raises the level, THE klaxon SHALL play once at the new level. A supported verdict SHALL play nothing.
6. NOTHING SHALL block progress: no dialog, no timer, no lock of any control, no extra click, no live-region message, and no change to the verdict, the pins or any text.
7. THE level SHALL not depend on the Cursor (I4) and SHALL read no verdict text.
8. PROPERTY: FOR every sequence of verdict words, the level is always in 0 to 3, never falls while only Wrong_Accusations come, equals `min(3, n)` after `n` of them from 0, and returns to 0 on a supported verdict.

### Requirement 8: Boundaries and gate

**User Story:** As the owner of a parallel branch, I want this spec to touch a short, known list of files, so that the merge is boring.

#### Acceptance Criteria

1. THIS spec SHALL change only: `src/scene/**`; `src/ui/audio/**`; the VHS rules of `src/ui/theme/app.css`; `src/ui/room/RoomView.tsx`; the `SceneSlot` wiring in `src/ui/panels/SceneSlot.tsx`; the new keys `walk` and `vhs` in `src/ui/copy.ts`; the tests of those files; and `docs/kiro-log.md` (one row per group).
2. THE only other edits SHALL be these four, each small, additive and in its own task: **E1** `src/ui/scene-model.ts`, type-only (`AlarmLevel` and three optional `SceneProps` fields); **E2** `src/ui/components/ShellControls.tsx` and `src/ui/App.tsx`, one optional entry each (`klaxonAt`); **E3** `src/ui/room/witness/WitnessSheet.tsx`, one call site; **E4** the Tab_Stop list in the room tests (1.7). IF the owner rejects one, its task SHALL be dropped and the rest SHALL still pass.
3. THIS spec SHALL never change `src/sim/**`, `src/engine/**`, `src/data/**`, `api/**`, `server/**`, `scripts/**`, `deploy/**`, `tests/**`, the reducer or the state files, the checker, the narrator, the notebook, `package.json`, `package-lock.json`, `.env*`, `.kiro/steering/**` or `.kiro/hooks`.
4. NO new dependency. ALL new three.js and pointer-lock code SHALL live in the lazy scene chunk: after `npm run build`, `requestPointerLock` SHALL appear only in the scene chunk, never in the entry chunk.
5. EVERY new string SHALL obey `copy-length.test.ts`: at most 20 words per sentence, no `EV-` ID, no `HH:MM`, no hypothesis label, no safety word. Scene strings are Static_Text kept in `src/scene/walk/walk-copy.ts` (the scene never imports the copy module) and a scene test applies the same rules to them.
6. THE steering table (`structure.md`) SHALL not be edited by this spec. The proposed ownership row is in the design.
7. THE gate SHALL be `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, `npm run build` (with `check-bundle`) and `npm run eval:grounding -- --provider=fake`, all passing. THE manual browser checks are listed in task 7.2 and are never invented.
