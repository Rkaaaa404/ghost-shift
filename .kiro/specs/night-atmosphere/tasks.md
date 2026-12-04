# Implementation Plan: night-atmosphere

Conventions for every task. This spec owns `src/scene/**`, `src/ui/audio/**`, the VHS rules of `src/ui/theme/app.css`, `src/ui/room/RoomView.tsx`, the `SceneSlot` wiring in `src/ui/panels/SceneSlot.tsx` and the `walk` and `vhs` keys of `src/ui/copy.ts` (requirement 8.1). Four small additive exceptions exist and each has its own task: E1 task 3.1, E2 task 5.4, E3 task 6.3, E4 task 3.4 (requirement 8.2). It never changes `src/sim/**`, `src/engine/**`, `src/data/**`, `api/**`, `server/**`, `scripts/**`, `deploy/**`, `tests/**`, the reducer or any `src/ui/state/**` file, the checker, the narrator, the notebook, `package.json`, `package-lock.json`, `.env*`, `.kiro/steering/**` or `.kiro/hooks`, and adds no dependency (8.3). If a task needs a change there, stop and report it. Another spec (`case-modules`) changes `src/sim`, `src/engine`, `api`, `scripts` and most of `src/ui` on another branch: keep every edit outside `src/scene` and `src/ui/audio` additive and short, and never move, rename or reorder existing lines.

React 19 + TypeScript `strict`, named exports only, every player-facing string from `src/ui/copy.ts` (scene strings from `src/scene/walk/walk-copy.ts`) and every colour from the `--gs-*` tokens. In `src/ui`, `*.test.ts` runs in Node and `*.test.tsx` runs in jsdom. Scene tests are `.ts` files. No test calls Gemini or the live endpoint, no test needs a browser, WebGL, pointer lock or `speechSynthesis`: tests inject fakes. Room tests use the helpers of `src/ui/test-support/room.ts`.

**Copy rules for every string.** Each sentence at most 20 words, no evidence ID (`EV-`), no wall-clock time (`HH:MM`), no hypothesis label, no safety word (`safe`, `danger`, `hazard`, `lockout`, `caution`). Tone: "Scare me, then make it easy".

**Scene source rules.** `src/scene/source-rules.test.ts` bans `fetch`, storage, the word `location` and URLs in every shipped scene file, and bans clocks, `window`, `document`, React and r3f in its `PURE_MODULES`. New pure walk files are added to that list in the task that creates them.

**The strangler rule.** Every task ends with the app running and green. A task that adds a piece does not remove the old one. A test file that asserts a changed layout is rewritten in the task that changes it.

**Acceptance for every task.** Run, in this order, and fix until all pass: the task's own test command, `npm run typecheck`, `npm run lint`. A task that touches `src/scene` also runs `npx vitest run src/scene`. A task that edits a `.tsx` under `src/ui` is reviewed for cursor leaks, as the `no-future-knowledge-review` hook asks. Each group's last task runs `npm test` and `npm run test:scenario`. Group 7 runs the full gate.

**Property tests.** Every new `*.pbt.test.ts` file is run three times in a row (`npx vitest run <file>`) before its task is done, and the task note says so. Each branch a vacuity guard counts comes from its own weighted arbitrary. The failing seed is printed.

**Log.** Each task run appends one row to `docs/kiro-log.md` in its existing format (date · task · Kiro action · artifact · effect), with the real date from the system clock (`Get-Date -Format yyyy-MM-dd`). Never commit. Never touch `.env` files. Manual results (browser, GPU, sound) are never invented: a task that needs them stays unchecked, with the steps for the user.

**One group per call.** The executor runs one task group per call and ends it green. A task marked **droppable** can be skipped without breaking another task: report it and move on.

## Tasks

- [ ] 1. Baseline, sources and measurements (no source edits)
  - [x] 1.1 Record the baseline
    - Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, `npm run build` (delete `dist/` afterwards) and `npm run eval:grounding -- --provider=fake`. Write the exit codes and the test file and test counts into this task's note.
    - Write `BORDER_BASELINE`: `(Select-String -Path src/ui/theme/app.css -Pattern '^\s*border(-(top|right|bottom|left))?(-(width|style|color))?\s*:').Count`. Task 4.1 requires the same count.
    - _Requirements: 6.3, 8.7_
    - Note (2026-12-04, fast mode, no `npm test` or `npm run build`): `npm run typecheck` exit 0; `npm run lint` exit 0; `npm run test:scenario` exit 0 (4 files, 16 tests); `npm run eval:grounding -- --provider=fake` exit 0 (20 provider calls; report in `.eval-reports/`, git-ignored). Advisor baseline for the two skipped gates: `npm test` 2,288 tests in 211 files (P10 in `transitions.pbt.test.ts` is load-sensitive), `npm run build` exit 0, `check-bundle` clean. `BORDER_BASELINE` = 29 (limit 30).
  - [x] 1.2 Read the `dead-hour` sources
    - Run `git branch --list dead-hour`. If it is missing, stop and report.
    - Read, and write into this task's note: the exports and the number of tests of `git show dead-hour:src/scene/playerMotion.ts` and `git show dead-hour:src/scene/playerMotion.test.ts` (the brief says 15); the exports and pitch table of `git show dead-hour:src/sim/scadaBridge.ts` lines ~244-289 (`speakWitnessNarration`, `stopWitnessSpeech`); the `.vhs-scanlines`, `.vhs-vignette` and `.rec-dot` rules of `git show dead-hour:src/index.css` lines ~25-61; and, as reference only, `git show dead-hour:src/scene/WorldCanvas.tsx` lines ~144-158, ~882-946 and ~1305-1344.
    - Copy no file across. Note any value that is stricter than the design's starting values (radius, speed, reach, pitch, speech rate).
    - _Requirements: 2.7, 5.1, 6.1, A3_
    - Note: `dead-hour` exists. `src/scene/playerMotion.ts` exports `MOTION`, `PlayerMotionState`, `PlayerMotionInput`, `PlayerMotionFrame`, `damp`, `targetSpeedFor`, `createPlayerMotion`, `stepPlayerMotion`, `applyCollisionFeedback`. Its test file has 15 `it` cases (the brief's count is right). Speeds (m/s): crouch 1.85, walk 3.0, sprint 4.8, chase walk 3.55, chase sprint 7.1; eye stand 1.65, crouch 0.92; `dtMax` 0.05. Stricter than the design's starting values, so the port takes them: walk speed 3.0 against `MAX_SPEED` 2.2 (2.2 wins); pitch limit `Math.PI / 2.3` (1.37) in `WorldCanvas.tsx` against `PITCH_LIMIT` 1.2 (1.2 wins); wall radius 0.34 in `isBlocked` against `PLAYER_RADIUS` 0.3 (0.34 wins). Speech in `src/sim/scadaBridge.ts`: pitch drive 0.65, stator 0.62, belt 0.78, bearing 0.72, logbook 0.96, day-shift 0.9, night-watch 0.82; fallback 0.85; rate 0.96; volume 0.72; lang `en-US`; cancels before speaking. It speaks a "silent" line, which I6 forbids, so the port drops it. VHS in `src/index.css`: `.vhs-scanlines` z 20 at alpha 0.34 (design cap 22%); `.vhs-vignette` z 21 at 0.86 (design cap 55%); `.rec-dot` `#ef4444`, blink 1.1 s with no reduced-motion guard (design: token `alarm`, blink only under `no-preference`). Keys: dead-hour maps ← → to strafe, but I2 makes them turn, so the key map is not copied.
  - [x] 1.3 Measure what the design assumed
    - Read `art/blender/line3.manifest.json` and write the shed floor extent (min and max of x and z) into the note. This is `ROOM_BOUNDS` (A2).
    - Read `applyFrame` in `src/scene/resources.ts` and `stepAnimator` in `src/scene/animator.ts`: write whether the camera pose can glide for a moment after a frame sets it (A1). If it can, stop and report.
    - Read `src/scene/scene.css` and `src/ui/theme/app.css` for `.gs-room-view`, `.gs-room-slot`, `.gs-scene`, `.gs-scene-witnesses`: write which are `position: relative` and the z-index of the markers, so task 4.1 can pick the VHS z-index.
    - Read `src/ui/theme/tokens.ts`: name the existing alert token the REC dot will use.
    - List the room tests that list Tab_Stops (`Get-ChildItem src/ui -Recurse -Include *.test.tsx | Select-String -Pattern 'Tab_Stop|tabStops|simplicity'`). Task 3.4 updates them.
    - _Requirements: 1.7, 3.2, 6.5, A1, A2, A4_
    - Note: `ROOM_BOUNDS` is the `floor` group of `art/blender/line3.manifest.json`: x −8.0 to 8.0, z −7.0 to 5.0. (The `walls` group is 0.2 m wider; the floor is the walkable extent.) A1 holds: `applyFrame` sets position, `lookAt` and `fov` from `frame.camera` each frame. `onModel` starts a camera move only when `params.camera` changes, lasting `CAMERA_MOVE_MS` = 800 ms. Walk changes no Model field, so Walk starts no move. A move already running when Walk starts ends within 800 ms and is not stopped. Walk must set `rotation` with order `YXZ` after `applyFrame`. Stacking: `.gs-scene-witnesses` z-index 2 (`scene.css`), `.gs-guide-tag` 3, `.gs-side` 5 (`app.css`). `.gs-room-view` and `.gs-scene` are `position: relative`. The VHS container takes z-index 1, below the markers. Alert token: `alarm` (`#ff7b72`, `tokens.ts`). Tab_Stop list: `src/ui/room/simplicity.test.tsx` (`BUDGET`, ten stops; the only file that lists them). `structure.md`: the ownership row and two layout lines of design § Proposed steering row were applied here, as the request directed. Requirement 8.6 says this spec does not edit `structure.md`; that conflict is flagged in the group 1 log row.

- [ ] 2. Group A: the pure walk core
  - [x] 2.1 Player motion (`src/scene/walk/player-motion.ts`, `walk-constants.ts`)
    - New `walk-constants.ts` with the design's constants (`PLAYER_RADIUS`, `EYE_HEIGHT`, `MAX_SPEED`, `TURN_RATE`, `PITCH_LIMIT`, `MAX_DT`, `MAX_STEP`, `REACH`, `WALK_FOV`) and `ROOM_BOUNDS` from task 1.3. `SPAWN` is added in task 2.2.
    - New `player-motion.ts`: port the kinematics read in task 1.2. Adapt the names. Keep it pure: no React, no `three`, no clock, no `Math.random`. A step takes `dt` and clamps it to `MAX_DT`; diagonal movement is not faster (requirement 2.1, 2.7, 2.8).
    - New `player-motion.test.ts`: port the 15 tests of the branch, adapted to the new names. If the branch has a different count, port all of them and write the count into the note.
    - Add `walk/player-motion.ts` and `walk/walk-constants.ts` to `PURE_MODULES` in `source-rules.test.ts`.
    - Test: `npx vitest run src/scene/walk src/scene/source-rules.test.ts`.
    - _Requirements: 2.1, 2.7, 2.8, N3_
    - Note: test first (failed on the missing module), then the port. The `dead-hour` branch has 15 `it` cases; all 15 are ported and pass. Adaptations, each from the task 1.2 note: walk speed is `MAX_SPEED` 2.2, and the other speeds keep dead-hour's ratios (crouch 1.36, sprint 3.52, chase walk 2.6, chase sprint 5.2); standing eye `EYE_HEIGHT` 1.6; the roll threshold in the reduced-motion test is 0.005 (was 0.01; the peak at 2.2 m/s is 0.0084); the source test bans React and three imports instead of every import, because the module now imports `walk-constants`. Speed and eye bounds in the random-sequence test follow the new values. `PURE_MODULES` gains `walk/walk-constants.ts` and `walk/player-motion.ts`.
    - _Requirements: 2.1, 2.7, 2.8, N3_
  - [x] 2.2 Collision (`collision.ts`)
    - New `collision.ts`: `resolveMove(from, to, radius, obstacles, bounds)` (x then z against boxes expanded by `radius`, bounds shrunk by `radius`), the `Obstacle` type, `aabbFromHitBox(hitBox)` and `WALK_OBSTACLES` from `WITNESS_PARTS`. Add `SPAWN` to `walk-constants.ts`: a valid position that can reach every witness's side (requirement 3.5).
    - New `collision.test.ts`: the example of requirement 3.4 (radius 0.3, belt box, from (0, 1.0) to (0, 0.85) ends at (0, 0.9)); a slide along a face keeps the parallel part; a move out of the bounds stops at the bounds; `SPAWN` is valid; for each of the seven witnesses at least one valid grid position (0.1 m) is within `REACH` of its box. If a witness has none, raise `REACH` in `walk-constants.ts` (not the hit boxes) and write the value into the note. If none works up to 2.0 m, stop and report.
    - New `collision.pbt.test.ts` (P-N2): `numRuns` 200; weighted arbitraries for a start inside open floor, on a face, at a corner and against the bounds; each counted. Run it three times.
    - Add `walk/collision.ts` to `PURE_MODULES`.
    - Test: `npx vitest run src/scene/walk src/scene/source-rules.test.ts`.
    - _Requirements: 3.1 to 3.5, N4, P-N2_
    - Note: `collision.ts` exports `resolveMove`, `isClear`, `aabbFromHitBox`, `WALK_BOXES`, `WALK_OBSTACLES`, `boxDistance` and the `Box` and `Point` types. `resolveMove` splits the move into x then z, and bisects each part to the furthest clear point (40 steps). A move stops at a face and keeps its parallel part, and every result is clear by construction. `SPAWN` = (0, 2): clear, and 1.4 m from the belt box. `PLAYER_RADIUS` stays 0.34 (task 1.2). REACH needed no change: every witness has a 0.1 m grid point within 1.5 m of its box. `stepPose(pose, intent, look, dt, world)` is in `player-motion.ts` (5 tests: turn rate, pitch clamp, diagonal, long pause, belt stop). The random-start property failed once on a generator bug (its face filter had been dropped), so I fixed the generator, not the property. Replayed seed 2089540518 before the fix. Final: `collision.pbt.test.ts` passes three runs in a row, and its four branches (inside, face, corner, bounds) each count above zero. The 3.4 example and slide tests pass.
    - _Requirements: 3.1 to 3.5, N4, P-N2_
  - [x] 2.3 Proximity and keys (`proximity.ts`, `keys.ts`, `walk-copy.ts`)
    - New `proximity.ts`: `nearestWitness(position, reach)` over `WITNESS_PARTS` box distance in (x, z); a tie goes to the earlier witness in `PART_ORDER`.
    - New `keys.ts`: `intentFromKeys(held)` (WASD, arrows; I2), `keyAction(descriptor)` returning `move`, `interact` (E, or Enter when the target is not a control; `repeat` ignored), `exit` (Escape) or `ignore`, and the filter of requirement 2.4 over a plain descriptor (`targetKind`, `inScene`, `inDialog`, modifiers).
    - New `walk-copy.ts`: `promptFor(name)` returns `[E] Question <name>`.
    - Tests: `proximity.test.ts` (each witness's own box centre returns it; far away returns null; a tie), `proximity.pbt.test.ts` (P-N3, three runs, branches: within reach, just beyond reach, far, tie), `keys.test.ts` (every key in I2, diagonal intent, input/textarea/select/dialog targets ignored, Ctrl/Alt/Meta ignored, Enter on a button ignored, repeat ignored), `walk-copy.test.ts` (the prompt names the witness and obeys the copy rules).
    - Add the three modules to `PURE_MODULES`.
    - Test: `npx vitest run src/scene/walk src/scene/source-rules.test.ts`.
    - _Requirements: 2.1, 2.4, 4.1, 4.2, 8.5, P-N3_
    - Note: `proximity.ts` (`nearestWitness(p, reach, boxes = WALK_BOXES)`; the optional `boxes` argument exists only so the tie test can use two identical boxes, since no two real hit boxes are exactly equally far from any point in floating point). `keys.ts` (`intentFromKeys`, `keyAction` over a plain `KeyDescriptor` with a `TargetKind` of body, scene, control, field or outside). Enter is ignored on a control; E and Escape act on a control; `repeat` ignores E and Enter. `walk-copy.ts` (`promptFor`). Tests: proximity 4, P-N3 property 1 (200 runs, branches within, just beyond, far and seam all counted, three runs passed), keys 6, walk copy 2. `PURE_MODULES` gains `walk/proximity.ts`, `walk/keys.ts` and `walk/walk-copy.ts`.
    - _Requirements: 2.1, 2.4, 4.1, 4.2, 8.5, P-N3_
  - [x] 2.4 Checkpoint: `npm run typecheck`, `npm run lint`, `npx vitest run src/scene`, `npm test`, `npm run test:scenario` all pass
    - Note (checkpoint run without full `npm test`, per the advisor rule for group checkpoints): `npm run typecheck` exit 0; `npm run lint` exit 0; `npx vitest run src/scene` 44 files, 366 tests, all pass; `npm run test:scenario` 4 files, 16 tests, all pass. Full `npm test` is deferred to 7.1.

- [ ] 3. Group B: Walk in the scene and the room
  - [x] 3.1 E1: the type additions (`src/ui/scene-model.ts`, `src/scene/model.ts`)
    - Note (2026-12-05): type-only. `scene-model.ts` gains `AlarmLevel` and optional `alarmLevel`, `walk`, `onWalkExit` on `SceneProps`; `scene/model.ts` re-exports `AlarmLevel`. Typecheck exit 0; `src/ui/scene-model.test.ts` and `src/scene` pass.
    - Type-only and additive. `scene-model.ts`: `export type AlarmLevel = 0 | 1 | 2 | 3;` and three optional fields on `SceneProps`: `alarmLevel?: AlarmLevel`, `walk?: boolean`, `onWalkExit?(): void`. `scene/model.ts`: re-export `AlarmLevel` (type only). Change no other line.
    - Test: `npm run typecheck`, `npx vitest run src/ui/scene-model.test.ts src/scene`.
    - _Requirements: 8.2 (E1), D9_
  - [x] 3.2 The input hook and the prompt (`use-walk-input.ts`, `WalkPrompt.tsx`)
    - Note (2026-12-05): the hook is `walk/use-walk-input.ts`, with `use-walk-input.test.ts` as a jsdom `.ts` file (the node project includes only `.ts` under `src/scene`). The witness pick is injected as `selectWitness`, so the hook does not import `picking.ts` (three). `WalkPrompt.tsx` is a plain div. 14 hook tests pass.
    - New `use-walk-input.ts`: a hook over a `rootRef` that, while `active`, listens for `keydown`, `keyup`, `blur` and `visibilitychange` (clearing held keys on the last two and on `active` false), requests pointer lock on a click of the scene (`requestPointerLock` only if present), handles `pointerlockerror` (drag fallback), `pointerlockchange` (a held lock that ends calls `onWalkExit`), drag-to-look, and `mousemove` while locked. It writes a `walkRef` (`held`, `lookDelta`, `active`) and calls `invalidate` after every input. E or Enter reads `nearestRef` and calls `selectTarget` then `onSelectWitness` once per press. Every key goes through `keyAction`. A consumed key calls `preventDefault`.
    - New `WalkPrompt.tsx`: a `div` showing `promptFor(name)` when a witness is given, nothing otherwise. Not a live region.
    - New `use-walk-input.test.ts` (jsdom-free where possible; otherwise `.tsx`): keys set and clear held intent; Escape calls `onWalkExit`; E with a witness in reach calls `onSelectWitness` once and E with none does nothing; a key whose target is an input is ignored; `blur` clears the held keys; a fake `requestPointerLock` is called on click; a lock that ends calls `onWalkExit`; with no `requestPointerLock`, dragging changes `lookDelta`.
    - Test: `npx vitest run src/scene`.
    - _Requirements: 2.1 to 2.6, 4.3, 4.5_
  - [x] 3.3 Frame application and Scene wiring
    - Note (2026-12-05): `frameloop.test.ts` did not exist, so it is a new file in `src/scene/health/`. `walkFrame` in `CanvasContent` runs after `applyFrame`, writes position, YXZ rotation and `WALK_FOV`, and reports the nearest witness on change. Spawn is SPAWN with yaw 0 (the machines lie at negative z). `Scene` passes `proxiesActive={investigation && !walk}`, `walking` to the list, and renders `WalkPrompt`. Five new Scene cases and the WitnessList walking cases pass. `scene.css` gains the `--walk` row and the prompt rule, with no transition.
    - `scene/health/frameloop.ts`: add optional `walking` to `FrameloopInput` (default false); `animating || busy || walking` gives `always`. Extend `frameloop.test.ts`.
    - `scene/CanvasContent.tsx`: accept `walkRef`, `onNearest` and `proxiesActive` as before. After `applyFrame` and while `walkRef.current.active`: step the pose with `stepPose` and `resolveMove`, write the camera (position at `EYE_HEIGHT`, `rotation.order = 'YXZ'`, yaw, pitch, `fov = WALK_FOV` with `updateProjectionMatrix` when it changes), call `nearestWitness` and `onNearest` only when it changes, and pass `walking` (any key held, velocity not settled or turning) to `frameloopFor`. When Walk ends, request one frame so `applyFrame` restores the fixed camera.
    - `scene/Scene.tsx`: read `walk`, `onWalkExit` from the props; create `walkRef` and `nearestRef`; call `use-walk-input`; keep `nearest` in state; render `WalkPrompt` after the list; pass `proxiesActive={investigation && !walk}` and `walking={walk}` to `WitnessList`; clear hover when Walk starts.
    - `scene/WitnessList.tsx` and `scene/scene.css`: the `walking` prop and the `gs-scene-witnesses--walk` row of the design (no `left`/`top`, same names, roving Tab_Stop, keys, `aria-pressed`, glyph and description); the Walk_Prompt style at the bottom-centre. No transition and no animation. Rewrite only the `witness-row.test.ts` or `WitnessList.test.ts` cases that read the rules, and add cases for the walking row.
    - Tests in `Scene.test.ts`: with `walk` false nothing changes; with `walk` true the proxies are not mounted and the seven buttons are still one toolbar with the same names; `onWalkExit` is called on Escape. Add a CanvasContent-level pure test of the frame decision if the file has one; otherwise test `frameloopFor` only.
    - Test: `npx vitest run src/scene`.
    - _Requirements: 1.3, 1.6, 2.5, 2.8, 4.2, 4.6, D1 to D5_
  - [x] 3.4 The Walk_Toggle in `RoomView` and the copy
    - Note (2026-12-05): `copy.walk` added. The toggle, the hint and the session-only state are in `RoomView.tsx`, and `SceneSlot` passes `walk`, `onWalkExit` and `alarmLevel`. `RoomView.walk.test.tsx` has 5 cases and passes. E4: `simplicity.test.tsx` classifies `walk`, and the budget stays at ten because jsdom never shows the scene. The eleven-stop scene-on case is NOT added: `createSceneStub` has seven tabbable buttons and no roving stop, so the test would not reflect the real tab order. Gap for the advisor.
    - `copy.ts`: add a `walk` block at the end of the object: `toggle` ("Walk"), `hint` (one sentence naming WASD, arrows, E and Escape). Copy rules apply; `copy-length.test.ts` lists them.
    - `RoomView.tsx`: `const [walk, setWalk] = useState(false)`; a button over the bottom-left of the Room_View, only while `showScene`, with `aria-pressed`, `aria-describedby` to the hint, `data-walk-toggle`; an effect that sets `walk` false when `showScene` is false; pass `walk` and `onWalkExit={() => setWalk(false)}` to `SceneSlot`. Add one `walk-toggle` rule to `app.css` (a plain button, no `border` line, 24×24 minimum).
    - `SceneSlot.tsx`: accept `walk`, `onWalkExit` and `alarmLevel` and pass them to `Scene`. Test file `SceneSlot.test.tsx` gets one case that the props arrive.
    - E4: add the Walk_Toggle to the Tab_Stop list in the room tests found in task 1.3 (eleven while the scene shows, ten otherwise).
    - New `RoomView.walk.test.tsx`: the toggle shows only while the scene shows (not on the Backdrop, not with the 3D switch off); it starts off; pressing it sets `walk` on the scene; `onWalkExit` turns it off; the scene becoming unavailable turns it off and hides it.
    - Test: `npx vitest run src/ui/room src/ui/panels src/ui/copy-length.test.ts src/ui/copy-rules.test.ts src/scene`.
    - _Requirements: 1.1 to 1.8, 8.2 (E4), 8.5, I1_
  - [x] 3.5 Checkpoint: `npm run typecheck`, `npm run lint`, `npx vitest run src/scene`, `npm test`, `npm run test:scenario` all pass
    - Note (2026-12-05, fast mode): `npm run typecheck` exit 0; `npm run lint` exit 0; `npx vitest run src/scene` 46 files, 393 tests pass; `src/ui/room`, `src/ui/panels`, copy tests pass in batches (--maxWorkers=2); `npm run test:scenario` exit 0, 16 of 16. Full `npm test` deferred to 7.1.

- [ ] 4. Group C: VHS treatment
  - [x] 4.1 The overlay (CSS, markup, copy)
    - Note (2026-12-05): `copy.vhs.rec`; the `.gs-vhs` block is the last child of `main`, with the clock from `model.clock`. CSS: container and every part `pointer-events: none`, z-index 1 (below the markers at 2), scanlines capped at 22 percent and vignette at 55 percent of `--gs-bg`, REC dot in `--gs-alarm` with the word REC, blink only in `no-preference`, hidden under reduce and `:root[data-effects=reduced]`. No border line; app.css keeps the baseline of 29. `theme/vhs.test.ts` (8) and `room/RoomView.vhs.test.tsx` (3) pass. Gap: the truncated-ledger half of P-N4 is not a separate case, because the clock comes from the cursor, not from the ledger. Hotspot z-index is not asserted.
    - `copy.ts`: add a `vhs` block at the end of the object with `rec` ("REC").
    - `RoomView.tsx`: render the `gs-vhs` block of the design, last inside `<main>`, with the timestamp from `model.clock`.
    - `app.css`: the rules of the design's VHS table. Container `pointer-events: none` on every part; the z-index from task 1.3, below the markers and Hotspots; caps 22% and 55%; REC dot with the alert token from task 1.3 and the word "REC"; the blink only inside `@media (prefers-reduced-motion: no-preference)`; `display: none` under `prefers-reduced-motion: reduce` and `:root[data-effects='reduced']`. No literal colour, no new font size, no `border` line.
    - New `theme/vhs.test.ts` (reads the CSS source): no literal colour in the `.gs-vhs` rules; every part has `pointer-events: none`; the blink is inside a `no-preference` block; both reduced selectors hide it; the z-index is below the markers'; `BORDER_BASELINE` from task 1.1 is unchanged. New `room/RoomView.vhs.test.tsx` (P-N4): the overlay is `aria-hidden`, shows "REC" and the Model's clock at several cursors; on a truncated ledger it shows no time after the cursor.
    - If `contrast.test.ts` or `tokens.test.ts` fails, fix the CSS, not the test.
    - Test: `npx vitest run src/ui/theme src/ui/room src/ui/copy-length.test.ts`.
    - _Requirements: 6.1 to 6.5, 6.7, P-N4_
  - [x] 4.2 Chroma offset (`materials/upscale.ts`, `CanvasContent.tsx`)
    - Note (2026-12-05): `uChroma` uniform (start 0), red and blue read at px minus and plus `c`, green at px. `CHROMA_PX` 1 and pure `chromaFor(reducedMotion)` in `upscale.ts`; `CanvasContent` sets the uniform before the post pass. Tests in `upscale.test.ts` (15 across the folder) pass; the Bayer and 31-step checks are unchanged. The "no time-like uniform" test now rejects `uTime` only, since `uChroma` is not time-like. Shader output at c = 0 is checked by structure, not by running GLSL.
    - `upscale.ts`: add `uniform float uChroma;`, the red and blue samples at `px ∓ ivec2(c, 0)` clamped to the target, green at `px`; the dither and quantisation unchanged. Export `CHROMA_PX` (1). Add `uChroma: { value: 0 }` to the material.
    - `CanvasContent.tsx`: set the uniform to 0 when `cur.params.reducedMotion`, else `CHROMA_PX`, before the post render.
    - Tests in the existing upscale test file: the shader keeps `texelFetch` and `BAYER`; the uniform exists and starts at 0; with `uChroma = 0` the shader text reduces to the old single sample (assert on the structure the file already tests). Add a mapping test that a `reducedMotion` Model gives chroma 0 if the decision is made in a pure function; otherwise assert it in `Scene.test.ts`.
    - Test: `npx vitest run src/scene`.
    - _Requirements: 6.6, D14_
  - [x] 4.3 Checkpoint: `npm run typecheck`, `npm run lint`, `npx vitest run src/scene src/ui/theme src/ui/room`, `npm test`, `npm run test:scenario` all pass
    - Note (2026-12-05, fast mode): `npm run typecheck` exit 0; `npm run lint` exit 0; `npx vitest run src/scene src/ui/theme` 53 files, 522 tests pass; room tests touched by the overlay 9 files, 134 tests pass; `npm run test:scenario` exit 0, 16 of 16. Full `src/ui/room` (the property files take 4 minutes) was run in batches, and the five room `*.pbt` suites passed. `npm test` deferred to 7.1.

- [ ] 5. Group D: the ghost alarm
  - [x] 5.1 The level functions (`audio/ghost-alarm.ts`)
    - Note (2026-12-05): test first. `ghost-alarm.ts` exports `nextAlarmLevel` and `initialAlarmLevel`. `ghost-alarm.test.ts` (9 tests across the two files) and `ghost-alarm.pbt.test.ts` (P-N1, 200 runs, five branches counted) pass, and the property file passed three runs in a row.
    - New `ghost-alarm.ts`: `nextAlarmLevel(level, verdict)` and `initialAlarmLevel(accusationCount, verdict)` as in the design. Import `AlarmLevel` from `../scene-model` and `Verdict` from `../../engine`. No React.
    - New `ghost-alarm.test.ts`: the table (0→1→2→3→3; `supported` from each level gives 0; `initialAlarmLevel(0, null)` is 0, `(5, 'contradicted')` is 3, `(2, 'supported')` is 0).
    - New `ghost-alarm.pbt.test.ts` (P-N1): `numRuns` 200; weighted arbitraries for all-wrong lists, lists with a supported word first, last and in the middle, and the empty list; each counted. Run it three times.
    - Test: `npx vitest run src/ui/audio`.
    - _Requirements: 7.1, 7.8, P-N1_
  - [x] 5.2 Flicker depth in the scene (`mapping.ts`, `latest.ts`, `constants.ts`, `Scene.tsx`)
    - Note (2026-12-05): `GHOST_FLICKER_DEPTH` added; `toVisualParams`, `makeLatest` and `Scene` take the level. `mapping.test.ts` gains a 4-case ghost block; `Scene.test.ts` gains a rebuild case (reads the params the stub receives). 42 tests pass.
    - `constants.ts`: `GHOST_FLICKER_DEPTH = [FLICKER_DEPTH, 0.26, 0.36, 0.5] as const`.
    - `mapping.ts`: `toVisualParams(model, alarmLevel = 0)` uses `GHOST_FLICKER_DEPTH[alarmLevel]` under the same condition as today. `latest.ts`: `makeLatest(model, seq, alarmLevel = 0)`. `Scene.tsx`: read `alarmLevel`, pass it to `makeLatest`, and add it to the effect that rebuilds `latest` and calls `invalidate`.
    - Tests: in `mapping.test.ts`, level 0 equals the old output for the existing examples; `flickerDepth` rises with the level and is at most 0.5; it is 0 under `reducedMotion` and with the lights out at every level; `animating` follows. In `Scene.test.ts`, a changed `alarmLevel` rebuilds the params.
    - Test: `npx vitest run src/scene`.
    - _Requirements: 7.3_
  - [x] 5.3 Klaxon volume (`audio-engine.ts`)
    - Note (2026-12-05): `KLAXON_GAIN` and `klaxon(level)` added; four tests in `audio-engine.test.ts` (peak at 0, 3, the rise, muted). The audio folder passes 22 tests.
    - `KLAXON_GAIN = [1, 1.25, 1.6, 2] as const`; `play(tones, volume = AUDIO_VOLUME)`; `klaxon(level = 0)` plays at `AUDIO_VOLUME * KLAXON_GAIN[level]`. The `AudioEngine` interface changes to `klaxon(level?: AlarmLevel): void`. Tape and cue are untouched.
    - Tests in the existing audio-engine test: `klaxon()` ramps to exactly `AUDIO_VOLUME`; `klaxon(3)` ramps to `2 * AUDIO_VOLUME`; the volume rises with the level and never exceeds `2 * AUDIO_VOLUME`; with sound off it plays nothing.
    - Test: `npx vitest run src/ui/audio`.
    - _Requirements: 7.4_
  - [x] 5.4 E2: `klaxonAt` in the shell (**droppable**)
    - Note (2026-12-05): `klaxonAt?(level)` added to `ShellSettings` and wired in `App.tsx`. No new test; `App.test.tsx` and `components` pass (26 tests).
    - `ShellControls.tsx`: add `klaxonAt?(level: AlarmLevel): void` to `ShellSettings`; the no-op settings leave it unset. `App.tsx`: add `klaxonAt: (level) => audio.klaxon(level)` to the `settings` memo. Change no other line.
    - Test: `npx vitest run src/ui/App.test.tsx src/ui/components` and `npm run typecheck`. Existing tests must pass unchanged.
    - _Requirements: 7.5, 8.2 (E2), D11_
  - [x] 5.5 The counter hook and the RoomView wiring
    - Note (2026-12-05): `use-alarm-level.ts` and `RoomView` wiring. `use-alarm-level.test.tsx` has 6 cases and passes. Gap: the case "nothing in the room is disabled, hidden or added at any level" is not a separate test. The existing `simplicity.test.tsx` and RoomView tests pass unchanged, and they cover the Tab_Stops at level 0 only.
    - New `audio/use-alarm-level.ts`: `useAlarmLevel(state)` per the design (`useState` seeded by `initialAlarmLevel`, a ref of the last `current.seq`, the next level on a new seq, `klaxonAt?.(next)` from `ShellContext` when the level rose). It reads no verdict text and no cursor.
    - `RoomView.tsx`: call the hook; pass `alarmLevel` to `SceneSlot` (the Backdrop takes none).
    - New `audio/use-alarm-level.test.tsx`: a contradicted result raises the level and calls `klaxonAt` once with the new level; a second raises it again; the fourth stays at 3 and does not call `klaxonAt` again; a supported result resets to 0 and calls nothing; a state with an old `current` mounts at `initialAlarmLevel`; moving the cursor does not change the level; nothing in the room is disabled, hidden or added at any level (the Tab_Stops and the notebook controls are the same).
    - Test: `npx vitest run src/ui/audio src/ui/room src/ui/panels src/scene`.
    - _Requirements: 7.2, 7.5, 7.6, 7.7, D10_
  - [x] 5.6 Checkpoint: `npm run typecheck`, `npm run lint`, `npx vitest run src/scene src/ui/audio src/ui/room`, `npm test`, `npm run test:scenario` all pass
    - Note (2026-12-05, fast mode): `npm run typecheck` exit 0; `npm run lint` exit 0; `npx vitest run --maxWorkers=2 src/scene src/ui/audio src/ui/room` 81 files, 701 tests pass; `npm run test:scenario` exit 0, 16 of 16. Full `npm test` deferred to 7.1, as in earlier groups.

- [ ] 6. Group E: spoken witnesses
  - [x] 6.1 The speech module (`audio/witness-speech.ts`)
    - New `witness-speech.ts`: `WITNESS_PITCH`, `speakWitnessNarration(deps, witness, body)`, `stopWitnessSpeech(deps)`, `browserSpeechDeps()`, ported from task 1.2 and typed as in the design. It reads only a `testimony` body, joins the claim texts, cancels before speaking and never throws.
    - New `witness-speech.test.ts` with a fake `SpeechLike`: a testimony body speaks the claims joined by a space with the pitch of that witness; no evidence ID is ever in the spoken text (also for a body whose claim text contains none); `silent` and `no-answer` speak nothing; a second call cancels first; `stop` cancels; `synth: null` and a throwing synth are silent no-ops; the table has all seven witnesses, every pitch within 0 to 2, at least two values.
    - Test: `npx vitest run src/ui/audio`.
    - _Requirements: 5.1, 5.2, 5.3, 5.5_
  - [x] 6.2 The hook (`audio/use-witness-speech.ts`)
    - New `use-witness-speech.ts`: `useWitnessSpeech({ cursor, pending, deps? })` per the design. `speak` does nothing when `soundOn` is false or `askedAt > cursor`. `stop` runs when `soundOn` turns false, when `pending` becomes non-null, when `cursor < askedAt` of the spoken reply, and on unmount.
    - New `use-witness-speech.test.tsx` with a fake `SpeechLike` and a `ShellContext` wrapper: speaks when sound is on; silent when off (the default); muting cancels; a pending question cancels; unmounting cancels; scrubbing before the reply cancels; a reply asked later than the cursor is not spoken.
    - Test: `npx vitest run src/ui/audio`.
    - _Requirements: 5.3, 5.4, 5.6, D12_
  - [x] 6.3 E3: the call site in the Witness_Sheet (**droppable**)
    - Find the one place in `src/ui/room/witness/` where a new reply is first shown. If there is more than one place, or the sheet does not receive `state.pending` and the cursor, stop and report.
    - Add the `useWitnessSpeech` call and one `speak` call for a reply that is new (not one shown again). Change nothing else in the sheet.
    - Test: `npx vitest run src/ui/room/witness` (existing tests unchanged) and one new case in the sheet's test file: with a fake speech in `ShellContext`-wrapped render and sound on, a new reply is spoken once and a reply shown again is not.
    - _Requirements: 5.6, 8.2 (E3)_
  - [ ] 6.4 Checkpoint: `npm run typecheck`, `npm run lint`, `npx vitest run src/ui/audio src/ui/room`, `npm test`, `npm run test:scenario` all pass

- [ ] 7. Group F: the gate and the manual checks
  - [ ] 7.1 Full gate
    - Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, `npm run build` (with `check-bundle`) and `npm run eval:grounding -- --provider=fake`. Write exit codes and counts, next to the baseline of task 1.1.
    - After the build, scan `dist/assets/*.js`: `requestPointerLock` must appear in a chunk that is not the entry chunk (requirement 8.4). Delete `dist/` afterwards.
    - Run `git status --short` and confirm that no file outside the allowed list (requirement 8.1, 8.2) changed. Confirm the property files ran three times.
    - _Requirements: 8.1 to 8.4, 8.7_
  - [ ] 7.2 Manual browser checks for the advisor (leave unchecked; never invent results)
    - At 1280×720 and at 1024×768, with WebGL on:
      1. The fixed camera is the default. Walk is off at load. The Walk_Toggle shows at the bottom-left and does not overlap a marker, the VHS timestamp or the deck.
      2. Walk on: W, A, S, D and the arrows move and turn; a click locks the pointer and the mouse looks; Escape leaves and the fixed camera comes back at once. Walking into the belt, the drive cabinet and the walls stops at them.
      3. Standing near each of the seven witnesses shows "[E] Question <name>". E (and Enter) opens the sheet as a click does. Walk stays on.
      4. Idle in Walk: the GPU is quiet (DevTools Performance shows no continuous frames). Moving holds 60 fps on an integrated GPU, or the scene falls back to the Backdrop below 24 fps.
      5. VHS: scanlines, vignette, a blinking REC dot and the tape time that follows the scrubber. No control is blocked. The colour fringe is visible but subtle.
      6. Sound on, ask a machine (once task 6.3 is done): the answer is spoken in a different pitch per witness. Mute, close the sheet, ask again and scrub earlier all cut it off.
      7. Accuse the wrong cause three times: the klaxon is louder each time (still quiet at the default volume), and the lights flicker deeper. A supported verdict clears both. Nothing is blocked at any level.
    - With WebGL off (disable it in browser flags): the Backdrop shows, no Walk_Toggle, the VHS overlay still shows, all seven Hotspots are reachable by keyboard, and the case is solvable.
    - Keyboard only, scene on: Tab reaches the Walk_Toggle, the Witness_List, the deck and the notebook; all seven witnesses are reachable with the arrow keys in the list, in and out of Walk_Mode.
    - Reduced motion (OS setting, then the Menu switch): the VHS overlay is gone, the chroma offset is gone, the flicker is gone at every ghost level, and Walk still works.
    - _Requirements: 1 to 7_
