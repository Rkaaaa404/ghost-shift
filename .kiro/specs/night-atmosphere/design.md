# Design Document: night-atmosphere

## Overview

The Room_View keeps its grid, its single reducer and its two side panels. This spec adds four layers on top and changes none of the game's rules.

- **Walk.** `src/scene/walk/` holds three pure modules (motion, collision, proximity), one key-mapping module and one DOM input hook. The existing frame callback in `CanvasContent.tsx` applies the player pose to the camera after `applyFrame`, so only one place writes the camera. `Scene.tsx` shows a prompt and hands E to `onSelectWitness`. `RoomView` owns the Walk_Toggle and the on/off state.
- **Speech.** `src/ui/audio/witness-speech.ts` (pure, injected `speechSynthesis`) and `use-witness-speech.ts` (a hook that reads `ShellContext.soundOn`).
- **VHS.** One decorative `div` in `RoomView`, styled by a short block in `app.css`. A uniform `uChroma` in the upscale shader.
- **Ghost alarm.** `src/ui/audio/ghost-alarm.ts` (pure level functions), a small hook that counts wrong accusations from `state.current`, a level prop into the scene, and a volume argument on `klaxon`.

`src/sim`, `src/engine`, `src/data`, `api`, `server` and `scripts` do not change. Neither do the reducer, the state files, the notebook and the checker. Four small exceptions outside the scope list exist (Requirement 8.2) and each has its own task.

The work is ordered as a strangler: pure modules first, each tested alone, then one task that wires it. After every task the app runs and the group's tests pass.

### Consumed code (read for this design)

| Module | What this design relies on |
|---|---|
| `scene/Scene.tsx` | Props `model`, `onSelectWitness`, `onUnavailable`. A `latest` ref holds `makeLatest(model, seq)`. `invalidateRef` wakes one demand frame. `.gs-scene-canvas` has `onMouseDown` that prevents default. `proxiesActive` mounts the hit proxies |
| `scene/CanvasContent.tsx` | One `useFrame(..., 1)` callback: steps the animator, calls `applyFrame(res, frame, camera, outline)`, renders the target and the upscale pass, runs the fps check only while `frameloop === 'always'`, and picks the next frame loop with `frameloopFor({ visible, animating, busy })` |
| `scene/health/frameloop.ts` | `visible` false gives `never`. `animating` or `busy` gives `always`. Otherwise `demand` |
| `scene/mapping.ts`, `latest.ts` | `toVisualParams(model)` is pure. `flickerDepth` is `FLICKER_DEPTH` (0.18) when `lightsOn && !reducedMotion && FEATURES.flicker`, else 0. `animating` includes `flickerDepth > 0` |
| `scene/constants.ts`, `look.ts` | `FLICKER_DEPTH`, `CAMERA_PRESETS.investigation { fov 57 }`, `CAMERA_NEAR`, `CAMERA_FAR` |
| `scene/witness-parts.ts`, `picking.ts` | `WITNESS_PARTS[w].hitBox { center, size }`, `PART_ORDER`, `selectTarget(params, w)` |
| `scene/WitnessList.tsx`, `projection.ts`, `scene.css` | One toolbar of seven buttons placed by `markerPercent(w, aspect)`. Roving Tab_Stop, arrow keys, `data-gs-scene-witness` |
| `scene/materials/upscale.ts` | `UPSCALE_FRAGMENT`: `texelFetch` per pixel, 4×4 Bayer, 5 bits per channel. Uniforms `tScene`, `uRes` |
| `scene/source-rules.test.ts` | Bans `fetch`, storage, the word `location` and URLs in shipped scene files. `PURE_MODULES` may not use clocks, `window`, `document`, React or r3f |
| `ui/scene-model.ts`, `scene/model.ts` | `SceneProps { model, onSelectWitness, onUnavailable? }` lives in the UI file. `scene/model.ts` re-exports types only |
| `ui/panels/SceneSlot.tsx` | Lazy-loads the scene, passes `model`, `onSelectWitness`, `onUnavailable` |
| `ui/room/RoomView.tsx` | Builds `model` (with `clock`), owns `showScene`, `sceneStatus` and `useRoomAsk` |
| `ui/components/ShellControls.tsx`, `App.tsx` | `ShellSettings` (`soundOn`, `view3d`, `cue`, `tape`). `App` builds it from `createAudioEngine` |
| `ui/audio/audio-engine.ts` | `AUDIO_VOLUME` 0.05. `play(tones)` ramps each tone to `AUDIO_VOLUME`. `klaxon()` plays four tones |
| `ui/state/state.ts`, `reducer.ts` | `current { seq, result { verdict, hypothesis, cursor } } | null`, `accusationCount`. The `accused` case sets both. Nothing else changes `current.seq` |
| `ui/theme/app.css` | Colour only through `--gs-*`, sizes only `--gs-fs-*`, at most 30 border lines (`borders.test.ts`). `:root[data-effects='reduced']` mirrors `prefers-reduced-motion` |

## Assumptions

**A1 · The camera has one writer.** `applyFrame` sets the camera pose and field of view each frame from the animator. Walk writes the pose after `applyFrame` in the same callback and so wins. Task 1.3 confirms that the animator holds no glide that shows after Walk ends. If it does, the task stops and reports.

**A2 · The shed floor extent** comes from `art/blender/line3.manifest.json` (task 1.3). `ROOM_BOUNDS` copies it as a constant, because the scene never imports the manifest.

**A3 · `dead-hour` is unread** (requirements A3). Task 1.2 reads it. The sizes below (radius, speed, reach) are starting values. A value in the port wins when it is stricter.

**A4 · The accessible path is unchanged.** Every effect has a no-JS-motion twin: the Backdrop, the Witness_List and the Notebook already carry the whole case.

## Decisions

| # | Decision | Reason / alternative rejected |
|---|---|---|
| D1 | **Walk writes the camera inside the existing frame callback** (a `walkRef` read in `CanvasContent`). | A second `useFrame` at the same priority has no defined order against `applyFrame`. One writer cannot fight itself |
| D2 | **Input lives in a DOM hook** (`use-walk-input.ts`) that writes a `walkRef` and wakes one frame. The frame callback reads it. | The loop is demand-driven. A key event wakes it, and `frameloopFor` keeps it `always` while the velocity or the turn is non-zero |
| D3 | **`frameloopFor` gains one input, `walking`**, equal to "moving or turning". | Keeps the rule "frames only while something moves" in the one function that tests it |
| D4 | **Pointer picking and hover are off in Walk_Mode.** `proxiesActive` is `investigation && !walk`. | A locked pointer cannot aim. A drag-to-look needs the pointer. E and the Witness_List are the routes |
| D5 | **The Witness_List stays visible as a compact row in Walk_Mode** (`walking` prop, no `left`/`top`). | `markerPercent` projects through the fixed camera and would be wrong. Keyboard reach of all seven stays |
| D6 | **Collision is in the floor plane, full height.** | The belt hit box is waist high, but a player who can step over it would reach the machines from the wrong side. The hit boxes are the obstacles, no more (I3) |
| D7 | **`resolveMove` slides along faces** by resolving x then z against the boxes expanded by the radius. | Simple, pure and good enough for seven axis-aligned boxes. A swept test would add code for a case MAX_STEP already rules out |
| D8 | **The Walk_Toggle is in `RoomView`** (I1). Its state is local. | Session-only, no storage, no reducer, no `ShellContext` edit |
| D9 | **E1 puts the three new optional props and `AlarmLevel` in `scene-model.ts`.** | The scene may import types only from that file, and `SceneSlot` types the scene through it. Type-only and additive, so a merge with `case-modules` is a one-hunk conflict at worst |
| D10 | **The ghost level is counted in a hook from `state.current.seq`** (I5). | The state keeps only the latest result. The reducer must not change |
| D11 | **`ShellSettings.klaxonAt` is optional.** | A test or a build without E2 compiles and stays silent. The ghost alarm still deepens the flicker |
| D12 | **Speech stops on `ShellContext.soundOn` false, unmount, a pending question and a Cursor before the reply.** | The four cancel rules of Requirement 5.4. The hook owns them, so the sheet adds one call |
| D13 | **The VHS overlay is one `div` with three children, hidden by CSS under reduced effects.** | Nothing animates, so there is nothing to pause. The blink exists only in a `no-preference` block |
| D14 | **Chroma is a shader uniform set from `params.reducedMotion`.** | Same pass, one `if`-free expression, `uChroma = 0` gives today's output exactly |
| D15 | **The scene's strings are Static_Text in `walk/walk-copy.ts`.** | The scene never imports `copy.ts`. A scene test applies the copy rules to them |

## Walk

### Files

| File | Kind | Content |
|---|---|---|
| `scene/walk/walk-constants.ts` | pure | `PLAYER_RADIUS` 0.3, `EYE_HEIGHT` 1.6, `MAX_SPEED` 2.2 m/s, `TURN_RATE` 1.8 rad/s, `PITCH_LIMIT` 1.2 rad, `MAX_DT` 0.05 s, `MAX_STEP` 0.25 m, `REACH` 1.5 m, `WALK_FOV` 70, `ROOM_BOUNDS`, `SPAWN` |
| `scene/walk/player-motion.ts` | pure | The `dead-hour` kinematics: `PlayerPose`, a held-keys intent, a step function with a clamped `dt`, a pitch clamp, a velocity damping |
| `scene/walk/collision.ts` | pure | `resolveMove(from, to, radius, obstacles, bounds)`. `WALK_OBSTACLES` from `WITNESS_PARTS` |
| `scene/walk/proximity.ts` | pure | `nearestWitness(position, reach)` |
| `scene/walk/keys.ts` | pure | `intentFromKeys(held)`, `keyAction(event descriptor)` returning `move`, `interact`, `exit` or `ignore`, and the target filter of Requirement 2.4 over a plain descriptor |
| `scene/walk/walk-copy.ts` | pure | The prompt text: `promptFor(name)` returns `[E] Question <name>` |
| `scene/walk/use-walk-input.ts` | DOM hook | `keydown`/`keyup`/`blur`/`visibilitychange`, pointer lock, drag-to-look, writes `walkRef`, calls `invalidate` |
| `scene/walk/WalkPrompt.tsx` | component | A `div` with the prompt text, not a live region |

The pure files are added to `PURE_MODULES` in `source-rules.test.ts`. No walk file uses the word `location`.

### Data flow

```
key / pointer ──► use-walk-input ──► walkRef { held, lookDelta, active } ──► invalidate()
                                                    │
 CanvasContent.useFrame (priority 1)                ▼
   applyFrame(...)                       stepPose(pose, held, lookDelta, dt)
   if walkRef.active:                    resolveMove(old, new, radius, obstacles, bounds)
     camera ← pose  (position, yaw, pitch, WALK_FOV)
     nearest ← nearestWitness(pose, REACH)  ──► onNearest(w | null) on change only
     walking ← moving || turning           ──► frameloopFor({ ..., walking })
   render target, render upscale pass

 E / Enter ──► use-walk-input ──► selectTarget(params, nearest) ──► onSelectWitness(w)
 Escape / pointer lock lost ──► onWalkExit()
```

`Scene.tsx` keeps `nearest` in React state (set from `onNearest`, which runs on change only), renders `WalkPrompt`, and passes `walking` to `WitnessList`. The `walkRef` is created in `Scene.tsx` and passed to both the hook and `CanvasContent`. The prompt name comes from `model.witnesses`.

### Controls

- **Held keys.** A `Set` of codes. `intentFromKeys` returns `{ forward, strafe, turn }` each in −1, 0 or 1. The step normalises a diagonal.
- **Pointer lock.** A click on `.gs-scene-canvas` calls `requestPointerLock()` when the API exists. `pointerlockerror` sets a drag fallback for the rest of the session. While locked, `mousemove.movementX/Y` turns the view. When the lock ends while it was held, the hook calls `onWalkExit` (a browser Escape ends the lock and sends no `keydown`).
- **Drag fallback.** `pointerdown`, `pointermove` and `pointerup` on the same element, using `movementX/Y`.
- **Filter.** Keys act when the event target is `document.body` or inside `rootRef`, and not when the target is a form control, a content-editable element or inside `[role='dialog']`, and not with Ctrl, Alt or Meta. Held keys are cleared on `blur`, a hidden tab and `active` false.

### Collision

`resolveMove` expands each obstacle by `radius` and the bounds shrinks by `radius`. It tries the x move, resolves it, then the z move from there. A move that ends inside an expanded box is pushed back to its nearest face along that axis. The result is a pure function of its arguments.

`WALK_OBSTACLES` is `PART_ORDER.map(w => aabbFromHitBox(WITNESS_PARTS[w].hitBox))` in (x, z). A test fails if a `hitBox` changes and the bounds or `SPAWN` become invalid (Requirement 3.5).

### Frame loop

`frameloopFor` becomes `{ visible, animating, busy, walking? }` with `walking` defaulting to false. A walking player in view gets `always`. When the keys are up and the damped velocity reaches zero, `walking` is false and the loop drops to `demand` on the next frame. The fps monitor, `failOnce('too-slow')` and the Backdrop fallback run as today.

### `WitnessList` and `scene.css` in Walk_Mode

`WitnessList` gains `walking?: boolean`. When true, buttons get no `left`/`top` style and the toolbar gets the class `gs-scene-witnesses--walk`: a flex row at the top of the Room_View. Names, roving Tab_Stop, keys, `aria-pressed`, glyph and description stay. The Walk_Toggle sits at the bottom-left and the Walk_Prompt at the bottom-centre, above the Replay_Deck's edge and clear of the Walk_Toggle at 640 px wide.

## Spoken witnesses

```ts
interface SpeechLike { speak(u: UtteranceLike): void; cancel(): void }
interface UtteranceLike { text: string; pitch: number; rate: number; volume: number; lang: string }
interface SpeechDeps { synth: SpeechLike | null; makeUtterance(text: string): UtteranceLike }

speakWitnessNarration(deps, witness: Witness, body: TestimonyBodyLike): void
stopWitnessSpeech(deps): void
WITNESS_PITCH: Record<Witness, number>
browserSpeechDeps(): SpeechDeps          // synth null where speechSynthesis is missing
```

`TestimonyBodyLike` is `Narration | { kind: 'no-answer' }`, the type `state.ts` already names (`TestimonyBody`), imported from `src/engine` where it lives. `speakWitnessNarration` cancels first, then speaks the claim texts joined by a space, and does nothing for any other body kind. `rate` and `volume` come from the port. Every call is wrapped so a throw becomes a silent no-op.

`useWitnessSpeech({ cursor, pending, deps? })` returns `{ speak(witness, body, askedAt), stop }`. It reads `soundOn` from `ShellContext`. `speak` does nothing when `soundOn` is false or `askedAt > cursor`. Effects: `soundOn` false, a non-null `pending` or `cursor < askedAt` call `stop`. The cleanup of the hook calls `stop`.

## VHS

`RoomView` renders, last inside `<main>` and only in the investigation phase:

```tsx
<div className="gs-vhs" aria-hidden="true">
  <div className="gs-vhs-scan" />
  <div className="gs-vhs-vignette" />
  <div className="gs-vhs-rec"><span className="gs-vhs-dot" />{copy.vhs.rec}<span>{model.clock}</span></div>
</div>
```

| Rule | Value |
|---|---|
| Container | `position: absolute; inset: 0; pointer-events: none; z-index` below the markers (task 1.3 reads the scene's z-index and picks the number) |
| Scanlines | `repeating-linear-gradient` of `color-mix(in srgb, var(--gs-bg) 22%, transparent)`, a 2 px period. Cap 22% |
| Vignette | `radial-gradient` from `transparent` to `color-mix(in srgb, var(--gs-bg) 55%, transparent)`. Cap 55% |
| REC | Top-left of the Room_View. Text in `--gs-text`, dot in an existing alert token that the task picks from `theme/tokens.ts`. The word "REC" is the cue, so the dot's colour is never alone |
| Blink | `@media (prefers-reduced-motion: no-preference)` only. `steps(1)` over 2 s |
| Reduced | `@media (prefers-reduced-motion: reduce)` and `:root[data-effects='reduced'] .gs-vhs { display: none; }` |
| Borders | none added |

### Chroma

`UPSCALE_FRAGMENT` gains `uniform float uChroma;` and samples red and blue from `px - ivec2(c, 0)` and `px + ivec2(c, 0)` (`c = int(uChroma)`), clamped to the target, and green from `px`. The Bayer dither and the 5-bit quantisation stay. `CHROMA_PX` is 1. `CanvasContent` sets `uChroma` to 0 when `params.reducedMotion` and to `CHROMA_PX` otherwise, before the post render. A test asserts the shader text keeps `texelFetch` and `BAYER`, and that `uChroma = 0` gives the same sample as today.

## Ghost alarm

```ts
type AlarmLevel = 0 | 1 | 2 | 3                         // in scene-model.ts (E1)
nextAlarmLevel(level: AlarmLevel, verdict: Verdict): AlarmLevel
initialAlarmLevel(accusationCount: number, verdict: Verdict | null): AlarmLevel
```

`nextAlarmLevel`: `supported` returns 0. Any other verdict returns `min(3, level + 1)`. `initialAlarmLevel`: `null` or `supported` returns 0, otherwise `min(3, count)`.

`useAlarmLevel(state)` keeps the level in `useState`, remembers the last seen `current.seq` in a ref, and on a new seq computes the next level, sets it and calls `klaxonAt?.(next)` when it rose.

| Level | `flickerDepth` | Klaxon volume (× `AUDIO_VOLUME`) |
|---|---|---|
| 0 | 0.18 (`FLICKER_DEPTH`) | 1 |
| 1 | 0.26 | 1.25 |
| 2 | 0.36 | 1.6 |
| 3 | 0.50 | 2 |

`toVisualParams(model, alarmLevel = 0)` picks the depth from `GHOST_FLICKER_DEPTH[level]` in place of `FLICKER_DEPTH`, under the same condition (`lightsOn && !reducedMotion && FEATURES.flicker`). `makeLatest(model, seq, alarmLevel = 0)` passes it on. `audio-engine.ts` keeps `KLAXON_GAIN` and `play(tones, volume)`; `klaxon(level = 0)`.

The flicker's dip times and the animator do not change, only the depth, so no new transition exists.

## Correctness properties

| # | Property | File | Requirements |
|---|---|---|---|
| P-N1 | For every list of verdict words from any start level, the level stays in 0 to 3, never falls on a wrong accusation, is `min(3, n)` after `n` wrong ones from 0, and is 0 after a supported one. `initialAlarmLevel(n, v)` is in range and 0 for `supported` | `audio/ghost-alarm.pbt.test.ts` | 7.1, 7.8 |
| P-N2 | For every valid `from` and every step of at most `MAX_STEP`, the result is inside the bounds, at least the radius from every obstacle, within the step length of `from`, and a zero step returns `from` | `scene/walk/collision.pbt.test.ts` | 3.3 |
| P-N3 | `nearestWitness` returns a witness only when its box distance is at most `REACH`, and no other witness is nearer | `scene/walk/proximity.pbt.test.ts` | 4.1 |
| P-N4 | At every cursor, the VHS timestamp text equals the Model's `clock`, and a model built from a truncated ledger shows no later time | `room/RoomView.vhs.test.tsx` | 6.2 |

Each `*.pbt.test.ts` file runs three times in a row before its task is done, prints the failing seed, and counts each branch from its own weighted arbitrary (collision: inside, on a face, at a corner, against the bounds).

Example tests cover: the 15 ported kinematics tests; the Requirement 3.4 example; reach for all seven witnesses (3.5); the key filter (2.4); E and Enter call `onSelectWitness` once per press (4.3); the prompt names a witness (4.2); the Walk_Toggle and its state (1.1, 1.4); the speech rules (5.1 to 5.5); the CSS source rules (6.3, 6.4, 6.5); the Chroma shader text and uniform (6.6); the level table and the klaxon gain (7.3, 7.4); copy rules for every new string (8.5).

## Merge and risk notes

1. **`case-modules` runs in parallel.** The shared files are `RoomView.tsx`, `scene-model.ts`, `SceneSlot.tsx`, `copy.ts`, `App.tsx`, `ShellControls.tsx` and `app.css`. Every edit there is additive and short, and no task moves, renames or reorders existing lines. The `copy.ts` keys go in one block (`walk`, `vhs`) at the end of the object.
2. **The Tab_Stop test (E4).** `simplicity.test.tsx` lists the Room's stops. Task 3.4 adds the Walk_Toggle to it. If `case-modules` rewrites that file, the resolution is a one-line list change.
3. **The fps cost of walking** on an integrated GPU is unmeasured. `always` frames already run for the belt and the beacon, and the monitor falls back to the Backdrop below 24 fps. Task 7.2 asks the advisor to check it.
4. **`dead-hour` code is vanilla three.** The task reads it as a reference. No file is copied across; the pure parts are re-typed and re-tested.
5. **jsdom has no pointer lock and no `speechSynthesis`.** Tests inject fakes (`requestPointerLock` on the element, a fake `SpeechLike`). No test needs a browser.

## Proposed steering row (not applied by this spec)

Add to the Spec ownership table of `structure.md` once the owner agrees, and `src/scene/walk/` and `src/ui/audio/ghost-alarm.ts`, `witness-speech.ts` to the layout block.

| `night-atmosphere` | `src/scene/**` (new `src/scene/walk/`), `src/ui/audio/**`, the VHS rules of `src/ui/theme/app.css`, `src/ui/room/RoomView.tsx`, the `SceneSlot` wiring, the `walk` and `vhs` keys of `src/ui/copy.ts`. Four small additive exceptions: the type-only `SceneProps` additions in `src/ui/scene-model.ts`; one optional `klaxonAt` entry in `ShellControls.tsx` and `App.tsx`; one call site in `WitnessSheet.tsx`; the Tab_Stop list in the room tests. It never changes `src/sim`, `src/engine`, `src/data`, `api`, `server`, `scripts`, `deploy`, `tests`, the reducer, the checker, the narrator, the notebook or `package.json`. |
