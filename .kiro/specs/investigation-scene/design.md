# Design Document: investigation-scene

## Overview

The scene is a lazily loaded React Three Fiber canvas that renders Line 3 at 2 AM into a 240-pixel-high render target, upscales it with nearest-neighbour sampling, and applies a fixed 4×4 Bayer dither with 5-bit quantisation in the same pass. Every evidence-bearing visual comes from one pure function, `toVisualParams(model)`. A pure animator turns those parameters plus the frame clock into per-frame values (belt scroll, beacon angle, shake offset, flicker), and a pure transition governor rate-limits light changes so player scrubbing cannot produce flashes. The canvas runs `frameloop="demand"` unless something animates, and stops entirely when hidden or off-screen. Any failure (no WebGL 2, context loss, render error, sustained low frame rate) unmounts the scene for the rest of the page session.

Ground truth: `requirements.md` (approved), `product.md`, `tech.md`, `structure.md`, `register-map.md`, `#case-1`, and `investigation-ui` `design.md` (section "Scene model and SceneSlot", decision U6) plus that spec's Requirement 16.

### Consumed interface (from `investigation-ui` design, copied verbatim)

`src/ui/scene-model.ts` does not exist yet. This design is written against this text and imports it with `import type` only.

```ts
export interface SceneFlags { phase: 'cold-open' | 'investigation'; reducedMotion: boolean; selectedWitness: Witness | null }
export interface SceneViewModel {
  phase: SceneFlags['phase'];
  cursor: number;
  clock: string;                                         // wallClock(cursor)
  raw: { CUR: number | null; TMP: number | null; SPD: number | null; VIB: number | null };
  status: { run: boolean; torqueWarning: boolean; thermalTrip: boolean; eStop: boolean };
  beaconOn: boolean;                                     // status.torqueWarning
  lightsOn: boolean;                                     // !thermalTrip && !eStop
  witnesses: readonly { witness: Witness; name: string; silent: boolean }[];   // WITNESSES order
  selectedWitness: Witness | null;
  reducedMotion: boolean;
}
export interface SceneProps { model: SceneViewModel; onSelectWitness(witness: Witness): void }
```

`Witness` comes from the `src/sim` barrel: `'drive' | 'stator' | 'belt' | 'logbook' | 'bearing' | 'day-shift' | 'night-watch'`.

`SceneSlot` behaviour this design relies on (U6, 16.8): it discovers `../scene/index.tsx` with `import.meta.glob`, wraps the named `Scene` export in `React.lazy` inside `Suspense` (fallback `null`) and an error boundary that renders `null`, and renders nothing unless `canvas.getContext('webgl2')` succeeds. The handler behind `onSelectWitness` dispatches `witnessSelected`, asks the observe intent at the current cursor, and calls no focus API. On the Cold_Open screen it does nothing.

## External research (verified 2026-11-22)

| Topic | Finding used by this design | Source |
|---|---|---|
| Taking over rendering | A `useFrame` callback with a positive priority disables r3f's automatic render; the callback must call `gl.render` itself. Callbacks run in ascending priority order. Callbacks must not call `setState`. | https://raw.githubusercontent.com/pmndrs/react-three-fiber/master/docs/API/hooks.mdx ("Taking over the render-loop") |
| Root state | `invalidate`, `setFrameloop('always' \| 'demand' \| 'never')`, `setDpr`, `size`, `events` are on the store. | same file, `state` properties table |
| On-demand rendering | `frameloop="demand"` renders when props change in the tree; mutations outside React need `invalidate()`. Several `invalidate()` calls in one frame render once. | https://r3f.docs.pmnd.rs/advanced/scaling-performance |
| Canvas props | `frameloop`, `dpr` (default `[1, 2]`), `flat` (no tone mapping), `linear`, `gl` (props, instance or factory), `events`, `fallback`. | https://r3f.docs.pmnd.rs/api/canvas |
| Picking | The default `events.compute` sets `state.pointer` from `offsetX / size.width` and `offsetY / size.height`, then calls `raycaster.setFromCamera(pointer, camera)`. `compute` can be replaced through the `events` prop. | https://raw.githubusercontent.com/pmndrs/react-three-fiber/master/docs/API/events.mdx ("Customizing the event settings") |
| Render target | `WebGLRenderTarget(width, height, options)`; options include `minFilter`, `magFilter` (default `LinearFilter`), `generateMipmaps` (default `false`), `colorSpace` (default `NoColorSpace`), `depthBuffer` (default `true`), `samples` (default `0`); `setSize(w, h)` resizes in place; `dispose()` frees its textures. | https://threejs.org/docs/pages/WebGLRenderTarget.html, https://threejs.org/docs/pages/RenderTarget.html |
| Renderer | `setPixelRatio`, `setRenderTarget(null)` targets the canvas, `forceContextLoss()` / `forceContextRestore()` need `WEBGL_lose_context`. WebGL 1 is not supported. | https://threejs.org/docs/pages/WebGLRenderer.html |
| Material hooks | `onBeforeCompile(shader, renderer)` edits built-in shader source; `customProgramCacheKey()` identifies the patch so programs are cached and shared. `Material.visible = false` skips rendering. | https://threejs.org/docs/pages/Material.html |
| `project_vertex` chunk | Ends with `gl_Position = projectionMatrix * mvPosition;`, so code appended after `#include <project_vertex>` sees the clip-space position. | https://raw.githubusercontent.com/mrdoob/three.js/dev/src/renderers/shaders/ShaderChunk/project_vertex.glsl.js |
| PSX reference (MIT) | Vertex snap after projection: `ndc.xy = floor(ndc.xy * grid + 0.5) / grid` with `grid = res * 0.5`, injected after `#include <project_vertex>` on Basic/Lambert/Phong/Standard; dither and colour reduction happen after conversion to display values; scene rendered to a ~320×240 target and upscaled nearest. | https://raw.githubusercontent.com/lferreira457/threejs-psx-shader/main/src/PSXMaterial.js, https://github.com/lferreira457/threejs-psx-shader |
| Context loss in r3f | No built-in recovery. The community pattern is a `webglcontextlost` listener on `gl.domElement`. r3f's own unmount releases the renderer after the React tree is removed. | https://github.com/pmndrs/react-three-fiber/discussions/723, https://raw.githubusercontent.com/pmndrs/react-three-fiber/v9.8.2/packages/fiber/src/core/root.tsx (`unmountComponentAtNode`, `releaseRenderer`) |
| Versions | three r187 is Latest (Oct 30); `@types/three` r187 is Latest (Oct 30); `@react-three/fiber` v9.8.2 tag peers: `react` and `react-dom` `>=19 <19.4`, `three >=0.156`. The `package.json` at that tag still reads `"version": "9.8.1"`, and `npm view` at install (2026-11-22) confirmed `three` 0.187.0, `@types/three` 0.187.0 and `@react-three/fiber` 9.8.2 (peers `react` and `react-dom` `>=19 <19.4`, `three >=0.156`). | https://github.com/mrdoob/three.js/releases, https://github.com/three-types/three-ts-types/releases, https://raw.githubusercontent.com/pmndrs/react-three-fiber/v9.8.2/packages/fiber/package.json |
| Lint | ESLint core `no-restricted-imports` supports `regex` patterns and `allowTypeImports` on paths and patterns (TypeScript only) since v9.37, so the typescript-eslint extension rule is not needed. | https://eslint.org/docs/latest/rules/no-restricted-imports, https://typescript-eslint.io/rules/no-restricted-imports/ |
| Flashes | WCAG 2.3.1: nothing flashes more than three times in any one-second period. | https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold |

## Decisions

| # | Decision | Reason / alternative rejected |
|---|---|---|
| S1 | Low resolution through a `WebGLRenderTarget` plus a full-canvas upscale quad (ShaderMaterial) that also dithers and quantises. One extra draw call. | CSS `image-rendering` upscaling is cheaper but `pixelated` may smooth the non-integer remainder (requirements constraint 7) and dithering would need patching every material's fragment shader. |
| S2 | Internal height 240 (or the container height if smaller); width follows the container aspect ratio. The scene camera's aspect is the canvas aspect, so the image fills the canvas with no letterbox. | Integer-only scaling would vary the internal height (270 at 1080 px) and contradict the 240-high Internal_Resolution. Blocks may differ by one device pixel at non-integer scales; accepted. |
| S3 | Keep r3f's default `events.compute`. Because the low-resolution image covers the whole canvas with the camera's own aspect, NDC from `offsetX / size.width` hits what is displayed. Shake is applied with `camera.setViewOffset` in whole internal pixels, so `setFromCamera` follows it. | A custom `compute` is only needed for letterboxing; the replacement (map `offsetX/offsetY` into the letterboxed rectangle, then `setFromCamera`) is noted in Risks in case S2 changes. |
| S4 | Render target `colorSpace: SRGBColorSpace` (8-bit sRGB storage, hardware linear↔sRGB on write and read), `NearestFilter` both ways, no mipmaps, depth buffer on, no MSAA. The quad fetches with `texelFetch`, encodes to sRGB with its own function, then dithers and quantises in display values. | A linear 8-bit target bands badly in a dark scene; a half-float target needs a colour-buffer-float extension. Relying on three's `linearToOutputTexel` in a ShaderMaterial couples us to internals. |
| S5 | `<Canvas flat dpr={[1, 2]} gl={{ antialias: false, alpha: false, stencil: false, powerPreference: 'default', failIfMajorPerformanceCaveat: true }}>` | `flat` gives `NoToneMapping` so quantisation sees the material colours; antialiasing would blur the hard pixels; `failIfMajorPerformanceCaveat` keeps software GL out (it would fail D7 anyway). |
| S6 | Every material is a `MeshLambertMaterial` patched once by `onBeforeCompile` for vertex snapping, with one shared `customProgramCacheKey`, plus `LineBasicMaterial` for the focus outline. | Lambert supports fog, emissive and the four light types used; one patched program keeps compile time low. A full `ShaderMaterial` per object would re-implement lighting and fog. |
| S7 | No textures except one 1×8 stripe `DataTexture` generated in code for the belt. No asset files, so no `CREDITS.md` and no loader. Requirement 4 (Should) is not built. | Removes asset load failures, licence bookkeeping and texture budget risk; first in the requirements' cut order. |
| S8 | The scene module keeps a module-level `sessionDisabled` flag. Once set, every later mount renders an empty fragment. Requirement 15.5 (remount after restore) is not built. | D4 says the scene stays off for the session; the module is loaded once per page, so module state is page-session state. |
| S9 | Light changes pass through a pure per-channel transition governor (ramps, a 1000 ms reversal gate, and immediate cuts when the cursor moves backward). See Transition governor. | Without it, alternating Home/End across t=605 would toggle the bay lights at key-repeat rate. |
| S10 | No drei (D1). The only candidates were `useFBO` and `Bvh`; the first is plain three, the second is pointless for 7 hit boxes. | `tech.md`: drei only for helpers actually used. |
| S11 | Model updates never re-render the r3f tree. `Scene` writes the latest `VisualParams` into a ref and calls `invalidate()`; the priority-1 frame callback reads the ref. Only hover/focus/selection overlay state uses React state inside the canvas. | Keeps 10.5 (≤ 4 ms per update) and 8.6 (no recompiles) independent of React reconciliation cost. |

### Interpretations (confirmed 2026-11-22)

All five are accepted as written. For item 4, the `investigation-ui` spec adds a `data-gs-witness="<witness>"` attribute to each 2D witness radio (its task 11.3), and the fallback focus query uses `[data-gs-witness="<witness>"]` instead of matching label text.

1. **Lights latency under rapid toggling (5.5 vs 9.1).** When the lights have changed less than 1000 ms ago and the player moves forward across t=605 again, the lights wait for the gate (up to 1000 ms) before going out, then ramp for 300 ms. After a stable period the lights go out within 300 ms, which meets 5.5. Safety (9.1) wins only when the player reverses across the boundary faster than once per second. Backward moves are never delayed (no-future, see S9).
2. **Reduced motion and the deferred frame (9.4).** Under Reduced_Motion a gated transition needs one more frame when its gate opens. That frame is scheduled by a single `setTimeout(invalidate)` set by the Model change that was gated. This design treats it as part of that Model change.
3. **Container size.** The UI design does not give `SceneSlot` a size. The scene root therefore sets its own height from the slot's width: `width: 100%`, canvas area `aspect-ratio: 16 / 9; max-height: min(45vh, 480px)`, with the Witness_List below it. The box is reserved on first render, so the layout shifts once when the scene mounts and once if it falls back. If the UI later gives the slot a fixed height, the canvas area's CSS changes to `height: 100%` in `scene.css` only.
4. **Fallback focus target (11.5).** The scene cannot import UI code. It finds the 2D witness control by DOM query: the `[role="radio"][aria-checked="true"]` element whose `aria-labelledby` target text equals the selected witness's Model name. If none matches, focus goes nowhere (browser default). A `data-gs-witness` attribute on the UI's witness radios would make this exact; that is a UI change and is not required.
5. **Cold-open to investigation move (6.3).** The UI renders one `SceneSlot` in `ColdOpen` and another in `InvestigationLayer`, so the phase change remounts the scene and the investigation preset appears as a cut. The ≤ 800 ms move is implemented for an in-place phase change and is covered by unit tests, but with the current UI tree players will not see it.

## Module layout (`src/scene`)

| Path | Contents | Pure (Node-testable) |
|---|---|---|
| `index.tsx` | `export { Scene } from './Scene'` (named, no default export) | – |
| `Scene.tsx` | Outer DOM component: session check, WebGL 2 probe, root `div`, `SceneBoundary`, `<Canvas>`, `WitnessList`, fallback handling | – |
| `SceneBoundary.tsx` | Class error boundary; `componentDidCatch` calls `onFail('render-error')`, renders an empty fragment | – |
| `CanvasContent.tsx` | Inside `<Canvas>`: builds resources once, frame callback (priority 1), resize, frameloop control, context-loss listener, hit proxies and overlays | – |
| `WitnessList.tsx` | DOM toolbar of seven toggle buttons (Requirement 7.3–7.5) | – |
| `scene.css` | Root layout, Witness_List, focus ring using `var(--gs-focus, #6ad8ff)` | – |
| `constants.ts` | Every evidence-mapping, timing, safety and budget constant below | yes |
| `look.ts` | Non-evidence tuning: colours, light intensities, layout coordinates, fog | yes |
| `mapping.ts` | `toVisualParams(model)`, `VisualParams`, `EVIDENCE_KEYS` | yes |
| `animation.ts` | `sampleFrame`, `advanceBelt`, `beaconAngle`, `beaconLampLevel`, `flickerFactor`, `shakeOffset`, `cameraPose` | yes |
| `transitions.ts` | Per-channel governor: `initChannel`, `stepChannel`, `displayLevel` | yes |
| `witness-parts.ts` | `WITNESS_PARTS: Record<Witness, PartSpec>`, `PART_ORDER` | yes |
| `geometry/builders.ts` | `buildGeometries()`: merged `BufferGeometry` per draw group, hit-proxy boxes | yes (three core only) |
| `materials/psx-material.ts` | `psxUniforms`, `makePsxMaterial(params)` (snap patch), `SNAP_CHUNK` | yes (no renderer) |
| `materials/upscale.ts` | Quad vertex/fragment GLSL strings, `makeUpscaleMaterial(rtTexture)` | yes (no renderer) |
| `resources.ts` | `buildSceneResources()`: geometries, materials, lights, belt texture, outline, marker, post quad, render target factory; `applyFrame(res, frame)`; `disposeAll(res)` | yes except the render target, which is created by a passed-in factory |
| `pipeline/internal-size.ts` | `internalSize(cssW, cssH)` | yes |
| `health/webgl2.ts` | `probeWebGL2()` (cached per session) | – (DOM) |
| `health/fps-monitor.ts` | `initFps()`, `stepFps(state, nowMs)`, `pauseFps(state)` → `'ok' \| 'measuring' \| 'too-slow'` | yes |
| `health/frameloop.ts` | `frameloopFor({ visible, animating, busy })` | yes |
| `health/session.ts` | `isSessionDisabled()`, `disableForSession()` | yes |
| `health/focus-fallback.ts` | `moveFocusToWitnessPanel(root, name)` | – (DOM) |
| Test files | see Testing strategy; all `*.test.ts` / `*.pbt.test.ts` so the existing Vitest `node` project picks them up | – |
| `test-support/arbitraries.ts`, `test-support/flash-count.ts` | Scene-local Model arbitrary; WCAG-style flash counter | yes |

No scene file is named `data`, `engine`, `sim` or `ui`, because the lint regexes below match those path segments.

## Mapping: Model → Visual_Params (`mapping.ts`)

### Constants (`constants.ts`)

| Constant | Value | Meaning / source |
|---|---|---|
| `SPD_MAX_RAW` | 1500 | Register range (register-map.md) |
| `BELT_RAW_PER_TILE_S` | 500 | Belt stripe tiles per second = SPD / 500. Stripe pitch 0.5 m, so 1200 rpm shows as 1.2 m/s |
| `TMP_IN_BAND_MAX` | 670 | `CASE_1_BANDS.TMP` upper bound (D5; checked by a test, 17.1) |
| `TMP_FULL_SCALE` | 1180 | 118.0 °C, the trip temperature in `#case-1`; default-seed maximum is 1181 |
| `VIB_IN_BAND_MAX` | 240 | `CASE_1_BANDS.VIB` upper bound (D5) |
| `VIB_FULL_SCALE` | 1000 | 10.00 mm/s RMS; default-seed maximum is 1419, so the impact spike saturates |
| `SHAKE_MAX_PX` | 2 | Internal pixels (5.3) |
| `BEACON_PERIOD_MS` | 2000 | One turn per 2 s (≥ 1 s, 9.2); spin = π rad/s |
| `BEACON_SWEEP_DEPTH` | 0.15 | Lit lamp level varies in [0.85, 1.0] |
| `FLICKER_LOOP_MS` | 7000 | Flicker schedule period |
| `FLICKER_DIPS` | `[[2000, 120], [5500, 120]]` | Dip start and length (ms) inside the loop |
| `FLICKER_DEPTH` | 0.18 | Overhead level during a dip: 0.82 |
| `DRIFT_M` | 0.25 | Cold-open camera drift amplitude, period 20 s (≤ 0.5 m per 10 s, 15.3) |
| `GATE_MS` | 1000 | Minimum time between opposing transitions of one channel |
| `LIGHTS_RAMP_MS` / `BEACON_RAMP_MS` / `GLOW_RAMP_MS` | 300 / 150 / 500 | Ramp for a full-scale change; 0 under Reduced_Motion |
| `CAMERA_MOVE_MS` | 800 | In-place phase change (≤ 1 s, 6.3); cut under Reduced_Motion |
| `INTERNAL_HEIGHT` / `MAX_INTERNAL_WIDTH` | 240 / 640 | Internal_Resolution |
| `FPS_WARMUP_MS` / `FPS_WINDOW_MS` / `FPS_MIN` / `FPS_GAP_RESET_MS` | 2000 / 5000 / 24 / 250 | D7 |
| `BUDGET_DRAW_CALLS` / `BUDGET_TRIANGLES` / `BUDGET_LIGHTS` | 60 / 10 000 / 4 | 10.2 caps (design target: ≤ 30 and ≤ 3000) |

Feature switches (`FEATURES`): `snap: true`, `flicker: true`, `coldOpenPreset: true`, `drift: true`. Turning one off is a one-line cut that keeps every Must.

### Type and formulas

```ts
export interface VisualParams {
  // evidence-bearing (EVIDENCE_KEYS)
  beltUvRate: number;            // tiles/s, [0, 3]
  glow: number;                  // [0, 1]
  shakePx: number;               // [0, 2] internal px
  beaconLit: boolean;
  lightsOn: boolean;
  notes: { dayShift: 'written' | 'blank'; nightWatch: 'written' | 'blank' };
  selectedPart: Witness | null;
  // presentation
  selectable: boolean;
  camera: 'investigation' | 'cold-open';
  // motion fields (all zero ⇔ !animating)
  beaconSpin: number;            // rad/s, 0 or π
  flickerDepth: number;          // 0 or FLICKER_DEPTH
  driftM: number;                // 0 or DRIFT_M
  reducedMotion: boolean;
  animating: boolean;
}
```

With `num(x) = (x === null || Number.isNaN(x)) ? 0 : x` (±Infinity pass through and are clamped), `clamp(x, lo, hi)`, and `ramp(x, lo, hi) = clamp((num(x) − lo) / (hi − lo), 0, 1)`, `rm = model.reducedMotion === true`, `inv = model.phase === 'investigation'`:

| Field | Formula |
|---|---|
| `beltUvRate` | `rm ? 0 : clamp(num(raw.SPD), 0, 1500) / 500` |
| `glow` | `ramp(raw.TMP, 670, 1180)` (not motion; shown under Reduced_Motion) |
| `shakePx` | `rm ? 0 : 2 × ramp(raw.VIB, 240, 1000)` |
| `beaconLit` | `model.beaconOn === true` |
| `beaconSpin` | `beaconLit && !rm ? π : 0` |
| `lightsOn` | `model.lightsOn === true` |
| `flickerDepth` | `lightsOn && !rm && FEATURES.flicker ? 0.18 : 0` |
| `notes.dayShift` / `notes.nightWatch` | `'written'` iff the `witnesses` entry for `day-shift` / `night-watch` exists with `silent === false`, else `'blank'` |
| `selectedPart` | `inv && isWitness(model.selectedWitness) ? model.selectedWitness : null` |
| `selectable` | `inv` |
| `camera` | `!inv && FEATURES.coldOpenPreset ? 'cold-open' : 'investigation'` (5.11) |
| `driftM` | `camera === 'cold-open' && !rm && FEATURES.drift ? 0.25 : 0` |
| `animating` | `beltUvRate > 0 \|\| shakePx > 0 \|\| beaconSpin > 0 \|\| flickerDepth > 0 \|\| driftM > 0` |

`toVisualParams` reads only the Model argument, allocates a fresh object, and imports only `constants.ts` and types. It uses no `three`, React, DOM or clock. Unused Model fields: `clock` (no text in 3D, 2.3), `cursor` (used only by the governor), and `status.*` (the scene uses `beaconOn` and `lightsOn`, which the UI derives from them).

Examples (5.10) as hand-built Models: `beaconOn` false → `beaconLit` false (cursor 379), true → true (380); `lightsOn` true at 604, false at 605; SPD 1200 at 370 gives 2.4 and SPD 1100 at 371 gives 2.2; Night Watch `silent: true` at 339 → blank, `false` at 340 → written.

### Correspondence with the 2D panels (2.7)

| Visual | Model field | 2D panel that shows the same fact |
|---|---|---|
| Belt scroll rate | `raw.SPD` | SPD chart, wire tap register 40003 |
| Motor glow | `raw.TMP` | TMP chart, wire tap 40002 |
| Frame shake | `raw.VIB` | VIB chart, wire tap 40005 |
| Beacon lit and turning | `beaconOn` | Status_Panel torque-warning bit, Alarm_Log `TORQUE WARNING` |
| Overhead lights off | `lightsOn` | Status_Panel thermal-trip and E-stop bits, Alarm_Log |
| Note / clipboard written | `witnesses[].silent` | Notes_Panel, Witness_Panel silent state |
| Selected marker | `selectedWitness` | Witness_Panel selection |

`raw.CUR` has no 3D visual (The Drive's cabinet only acts as a selectable part), so nothing about current is shown that the panels do not show.

## Animation (`animation.ts`)

All functions are pure. `a` is Animation_Time in milliseconds from `performance.now()` (A6).

| Function | Definition |
|---|---|
| `advanceBelt(phase, rate, dtS)` | `(phase + rate × min(dtS, 0.1)) mod 1`; the 0.1 s cap stops a jump after a paused tab |
| `beaconAngle(a)` | `2π × ((a mod 2000) / 2000)` |
| `beaconLampLevel(a, level)` | `level × (1 − 0.15 × (0.5 − 0.5 cos(beaconAngle(a))))` → lit lamp in [0.85, 1.0]; facing the camera at angle 0 |
| `flickerFactor(a, depth)` | `1 − depth` while `a mod 7000` is in [2000, 2120) or [5500, 5620), else 1 |
| `shakeOffset(a, px)` | per axis `round(px × (0.6 sin(2π·5.3·s) + 0.4 sin(2π·8.9·s + φ)))` with `s = a / 1000`, φ = 1.7 for x and 0.4 for y; each component is an integer in [−⌊px+0.5⌋, ⌊px+0.5⌋] ⊆ [−2, 2] |
| `cameraPose(preset, a, driftM, move)` | Preset position and target; drift adds `driftM × sin(2π a / 20000)` to x; `move` blends from the previous pose with `0.5 − 0.5 cos(π u)`, `u = clamp((a − start) / 800, 0, 1)` |
| `sampleFrame(params, a, beltPhase)` | Returns `{ evidence: pick(params, EVIDENCE_KEYS), beltPhase, beaconAngle, lampSweep, flicker, shake: {x, y} }`; the `evidence` part copies params and never reads `a` |

### Flicker and flash safety (9.1, 9.6)

The counter in `test-support/flash-count.ts` follows the requirements' Flash definition: it splits a luminance series into maximal monotone runs (ignoring wiggles under 0.10), keeps runs with amplitude ≥ 0.10 whose lower end is below 0.80, and reports `⌊kept runs / 2⌋` flashes per one-second window. Luminance is normalised per channel (1 = that light's maximum).

| Source | Behaviour | Flashes per 1 s window |
|---|---|---|
| Beacon sweep | Lit lamp stays in [0.85, 1.0]; one dip per 2 s | 0 (darker state ≥ 0.80) |
| Overhead flicker | Level 1.0 → 0.82 for 120 ms; dips start ≥ 1380 ms apart; only while lights are fully on and not ramping | 0 (darker state ≥ 0.80; and at most one dip per window) |
| Lights out at 605 | One monotone 300 ms ramp 1 → 0 | ≤ 1 transition = 0 flashes |
| Lights or beacon toggled by scrubbing | Governor: opposing transitions of a channel ≥ 1000 ms apart, except backward cuts, which for these latched channels can only go toward the pre-boundary state | ≤ 2 transitions per channel = ≤ 1 flash per channel; ≤ 2 summed |
| Cold open | No source of its own beyond the above | 0 |

Worst case summed over the beacon and the overhead lights is 2, below the limit of 3. Motor glow is not a light under 9.1's list, but it uses the same governor, its colour is amber (`#ff7a26`, red share 0.66 < 0.8, so not "saturated red") and it covers a small area.

## Transition governor (`transitions.ts`)

Three channels: `lights` (target 1 or 0), `beacon` (1 or 0), `glow` (`params.glow`). Each holds `{ value, from, to, rampStart, rampMs, lastChangeAt, lastDir, srcMax, pendingWakeAt }`. `srcMax` is the largest Model cursor that contributed to `value` (its ramp origin or target).

On each Model update at time `now` with target `v`, cursor `c`, previous cursor `p`:

1. If `v` equals the channel's current target: if not ramping, set `srcMax = c`. Done.
2. If `c < p` and `srcMax > c` (backward move while showing a later cursor's state): cut to `v` now, `lastChangeAt = now`, `lastDir = sign(v − value)`, `srcMax = c`. This keeps the no-future rule and is never gated.
3. Else, if `sign(v − value)` opposes `lastDir` and `now − lastChangeAt < GATE_MS`: hold the current value (it belongs to a cursor ≤ `c`), set `pendingWakeAt = lastChangeAt + GATE_MS`.
4. Else: start a ramp from `value` to `v` over `rampMs × |v − value|` (0 under Reduced_Motion), `lastChangeAt = now`, `lastDir = sign(v − value)`, `srcMax = max(srcMax, c)`.

`stepChannel(state, now)` advances ramps and resolves a pending hold when `now ≥ pendingWakeAt` by re-running rule 4 with the current target. `busy` is true while any ramp runs (frames needed). A pending hold schedules one `setTimeout(invalidate, pendingWakeAt − now)`.

Why rule 2 cannot cause rapid flashes for `lights` and `beacon`: both bits are latched for the whole incident window (register-map.md: torque warning cleared only by acknowledgement or reset, Case 1 never acknowledges; thermal trip and E-stop cleared only by reset). So each is a step function of the cursor with one boundary, and any backward cut moves toward the pre-boundary state. After one backward cut, further backward moves cannot change the value, and the next forward change is an opposing transition that waits for the gate.

## Scene graph

Units are metres, y up; the investigation camera looks toward −z. Positions are starting values in `look.ts` and are tuned in the manual check; they carry no evidence. Every mesh uses `makePsxMaterial` unless noted. Static parts that share a colour are merged with `mergeGeometries` (`three/addons/utils/BufferGeometryUtils.js`) into one draw call.

| # | Object | Primitives | Triangles | Draws | Driven by |
|---|---|---|---|---|---|
| 1 | Floor 16 × 12 | Plane | 2 | 1 | – |
| 2 | Back and side walls | 3 planes merged | 6 | 1 | – |
| 3 | Ceiling beams and 2 fixture housings | 6 boxes | 72 | 1 | – |
| 4 | Fluorescent tubes (y 4.2, over x −2 and 1.5) | 2 boxes | 24 | 1 | emissive = lights level × flicker |
| 5 | Conveyor structure: side rails, 6 legs, guide rail and 4 brackets along z = 0.45, head and tail rollers, drive shaft | 13 boxes, 2 cylinders (8 seg), 1 cylinder (6 seg) | 244 | 1 | – |
| 6 | Belt surface, x −4…2, top y 0.9, width 0.8 | Box with stripe `DataTexture` | 12 | 1 | `map.offset.x = beltPhase` |
| 7 | Encoder wheel and arm at the tail (Belt part) | Cylinder (12 seg), box | 60 | 1 | rotation = beltPhase × 2π |
| 8 | Motor housing at (2.0, 0.9, −1.35), axis z (Stator part) | 2 cylinders (12 seg), 2 boxes | 120 | 1 | emissive amber × glow |
| 9 | Bearing housing (pillow block) at (2.0, 0.9, −0.65) | Cylinder (10 seg), box | 52 | 1 | – |
| 10 | Drive cabinet at (3.1, 0.7, −1.4), 0.6 × 1.4 × 0.4 | 4 boxes | 48 | 1 | – |
| 11 | Control booth x 3.5…7, z −6…−3, open front window | 9 boxes | 108 | 1 | – |
| 12 | PLC cabinet in the booth | 5 boxes | 60 | 1 | – |
| 13 | Desk | 5 boxes | 60 | 1 | – |
| 14 | Clipboard on the desk | 2 boxes | 24 | 1 | – |
| 15 | Clipboard ink lines | 3 thin boxes | 36 | 1 | `visible = notes.nightWatch === 'written'` |
| 16 | Wall note on the booth's front-left pillar, facing the camera | Box | 12 | 1 | – |
| 17 | Note ink lines | 3 thin boxes | 36 | 1 | `visible = notes.dayShift === 'written'` |
| 18 | Beacon base and lamp on the booth roof (5.2, 2.75, −4.5) | 2 cylinders (8 seg) | 64 | 1 | lamp emissive = beacon level × sweep |
| 19 | Beacon light cones (two opposed, open) | 2 cones (12 seg), additive, `depthWrite: false` | 24 | 1 | rotation y = beaconAngle; opacity 0.35 × beacon level; `visible` when level > 0 |
| 20 | Focus outline | `LineSegments(EdgesGeometry(Box))`, `LineBasicMaterial` `#e8f6ff` | 12 lines | 1 | placed on the focused or hovered part's hit box |
| 21 | Selected marker: downward pyramid above the part | Cone (4 seg) | 8 | 1 | placed above `selectedPart`; hidden when null |
| 22 | Hit proxies, one per witness | 7 boxes, `material.visible = false` | 0 drawn | 0 | raycast only |
| 23 | Upscale quad (post scene) | Plane 2 × 2, `ShaderMaterial` | 2 | 1 | – |
| | **Total** | | **≈ 1 074** | **22** | |

No human figure, no foreign object, no jam point and no text or signage (3.3, 3.4, 3.6).

### Lights (4, no shadows)

| Light | Settings | Driven by |
|---|---|---|
| `AmbientLight` | intensity `0.10 + 0.30 × lightsLevel` | lights channel |
| Overhead `PointLight` at (−0.2, 4.0, 0), decay 1 | `1.6 × lightsLevel × flicker` | lights channel, flicker |
| Beacon `SpotLight`, angle 0.35, penumbra 0.4, rotating target | `2.5 × beaconLevel` | beacon channel, beaconAngle |
| Motor `PointLight` at the housing, amber, distance 2.5 | `1.2 × glowLevel` | glow channel |

Lights are never added, removed or hidden; only `intensity` changes, so three never recompiles programs for a light-count change (8.6). With the lights out, the bay is lit only by the 0.10 ambient and the beacon (5.5). Selectable parts keep albedo ≥ 0.35 against walls and floor ≤ 0.08 and an emissive floor of 0.04, so they stay distinguishable in the dark (checked in Requirement 14).

Fog: `new Fog(0x050607, 6, 24)`, constant for the scene's lifetime. Clear colour `0x050607`.

## Cameras

One `PerspectiveCamera` (r3f default camera, `fov` set per preset, near 0.1, far 40). Fixed viewpoints only (D2).

| Preset | Position | Target | fov |
|---|---|---|---|
| `investigation` | (−1.2, 3.4, 6.2) | (1.2, 1.0, −1.8) | 50 |
| `cold-open` | (−6.5, 2.2, 7.5) | (4.5, 2.2, −4.0) | 58 |

Each frame: `cameraPose` → position, `lookAt`, `fov`; then `camera.setViewOffset(w, h, shake.x, shake.y, w, h)` when shake is non-zero, else `clearViewOffset()`; then `updateProjectionMatrix()`.

## PSX pipeline

### Internal resolution (`internal-size.ts`)

```ts
export function internalSize(cssW: number, cssH: number): { w: number; h: number } {
  if (!(cssW >= 1 && cssH >= 1)) return { w: 1, h: 1 };
  const h = Math.min(INTERNAL_HEIGHT, Math.floor(cssH));
  const w = Math.max(1, Math.min(MAX_INTERNAL_WIDTH, Math.floor(cssW), Math.round((h * cssW) / cssH)));
  return { w, h };
}
```

320 × 240 at 4:3 and 427 × 240 at 16:9. A container under 240 CSS px high renders at its own height, so the upscale is ≥ ×1 (8.5). On resize (r3f `size` change) the render target is resized with `setSize`, `psxUniforms.uSnapRes` and the quad's `uRes` are updated, and one frame is invalidated. No target, geometry or material is created (8.6).

### Frame callback (`CanvasContent.tsx`, priority 1)

```ts
useFrame((state) => {
  try {
    const now = performance.now();
    const frame = animator.step(paramsRef.current, now);        // governor + animation, pure
    applyFrame(res, frame);                                     // uniforms, intensities, transforms, visibility
    state.gl.setRenderTarget(res.target);
    state.gl.render(state.scene, state.camera);
    state.gl.setRenderTarget(null);
    state.gl.render(res.post.scene, res.post.camera);
    health.onFrame(now);                                        // fps monitor while frameloop is 'always'
  } catch { failOnce('frame-error'); }                          // queued with queueMicrotask, never setState in the loop
}, 1);
```

### Vertex snapping (`psx-material.ts`)

```ts
export const psxUniforms = { uSnapRes: { value: new Vector2(427, 240) } };
export const SNAP_CHUNK = /* glsl */ `#include <project_vertex>
#ifdef GS_SNAP
  if (gl_Position.w > 0.0) {
    vec2 grid = uSnapRes * 0.5;
    vec2 ndc = gl_Position.xy / gl_Position.w;
    gl_Position.xy = (floor(ndc * grid + 0.5) / grid) * gl_Position.w;
  }
#endif`;
export function makePsxMaterial(p: MeshLambertMaterialParameters): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ ...p, fog: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSnapRes = psxUniforms.uSnapRes;           // shared object: updates need no recompile
    shader.defines = { ...shader.defines, ...(FEATURES.snap ? { GS_SNAP: '' } : {}) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uSnapRes;')
      .replace('#include <project_vertex>', SNAP_CHUNK);
  };
  m.customProgramCacheKey = () => (FEATURES.snap ? 'gs-psx-snap-1' : 'gs-psx-0');
  return m;
}
```

Snapping is in clip space after projection, on the internal pixel grid, and stays on under Reduced_Motion (15.1). Fog and lighting use `mvPosition`, which the patch does not touch. Shake offsets are whole internal pixels applied through the projection matrix, so snapped vertices stay on the grid.

### Upscale, dither and quantise (`upscale.ts`)

Render target: `new WebGLRenderTarget(w, h, { minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, colorSpace: SRGBColorSpace, depthBuffer: true, samples: 0 })`.

Post scene: `OrthographicCamera(-1, 1, 1, -1, 0, 1)` and a `PlaneGeometry(2, 2)` mesh with `frustumCulled = false` and `ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false })`:

```glsl
// vertex
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }

// fragment
uniform sampler2D tScene;
uniform vec2 uRes;                       // internal w, h
varying vec2 vUv;
const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  ivec2 px = clamp(ivec2(floor(vUv * uRes)), ivec2(0), ivec2(uRes) - 1);
  vec3 lin = texelFetch(tScene, px, 0).rgb;            // sRGB target, decoded to linear by the GPU
  float t = (BAYER[(px.x & 3) + ((px.y & 3) << 2)] + 0.5) / 16.0;
  vec3 q = floor(clamp(toSrgb(lin), 0.0, 1.0) * 31.0 + t) / 31.0;   // 32 levels = 5 bits per channel
  gl_FragColor = vec4(q, 1.0);
}
```

`texelFetch` makes the upscale nearest-neighbour by construction (each canvas pixel reads exactly one internal pixel). The Bayer index comes from the internal pixel coordinate, so the pattern is fixed to the screen, aligned with the hard pixels, and never animates (8.2). The shader writes display-encoded values and omits `colorspace_fragment`, so there is no double encoding. The canvas uses `dpr` [1, 2] so the hard edges survive on high-density screens.

## Witness parts and selection

### Mapping (`witness-parts.ts`)

```ts
export interface PartSpec { label: string; hitBox: { center: Vec3; size: Vec3 }; markerAt: Vec3 }
export const WITNESS_PARTS: Record<Witness, PartSpec>;    // compiler rejects a missing witness (7.1)
export const PART_ORDER: readonly Witness[] = ['drive', 'stator', 'belt', 'logbook', 'bearing', 'day-shift', 'night-watch'];
```

| Witness | Part | `label` (Static_Text) | Hit box (centre; size, m) |
|---|---|---|---|
| `drive` | Drive cabinet | "drive cabinet" | (3.1, 0.7, −1.4); 0.8 × 1.5 × 0.6 |
| `stator` | Motor housing | "motor housing" | (2.0, 0.9, −1.4); 0.8 × 0.8 × 1.0 |
| `belt` | Belt and encoder wheel | "conveyor belt" | (−1.0, 0.9, 0.1); 6.2 × 0.3 × 1.0 (depth reduced from 1.2 so it clears the bearing box) |
| `logbook` | PLC cabinet | "PLC cabinet" | (4.2, 1.0, −5.6); 0.8 × 1.7 × 0.6 |
| `bearing` | Bearing housing | "bearing housing" | (2.0, 0.9, −0.65); 0.5 × 0.6 × 0.4 |
| `day-shift` | Wall note | "wall note" | (3.8, 1.6, −2.95); 0.6 × 0.5 × 0.2 (enlarged) |
| `night-watch` | Clipboard | "clipboard" | (5.4, 0.85, −3.95); 0.6 × 0.4 × 0.5 (enlarged; height raised from 0.3 to reach 10 internal pixels) |

Hit boxes do not overlap. Small parts get enlarged proxies so they are at least about 12 × 10 internal pixels from the investigation camera.

### Pointer (7.2, 7.4, 15.4)

- Handlers sit only on the seven hit proxies, so r3f raycasts seven boxes.
- `onClick(e)`: `e.stopPropagation()`; if `params.selectable`, call `onSelectWitness(witness)` once. Missed clicks do nothing (no `onPointerMissed`).
- `onPointerOver` / `onPointerOut` set `hovered` (React state inside the canvas; r3f's prop change invalidates a demand frame), set `gl.domElement.style.cursor` to `pointer` or `''`, and report the hovered witness to `Scene` so the matching Witness_List button gets `data-hover` (underline plus a 1 px border, not colour alone).
- The root's `onMouseDown` calls `preventDefault()` so clicking the canvas does not blur the focused element (7.2). Pointer events, which r3f uses, are unaffected.
- In the cold-open phase no proxies are mounted and the Witness_List is not rendered (7.8).

### Witness_List (7.3, 7.5, 7.6)

```html
<div role="toolbar" aria-label="Scene witnesses" aria-orientation="horizontal" class="gs-scene-witnesses">
  <button type="button" aria-pressed="true|false" tabindex="0|-1" data-hover?>The Belt, conveyor belt</button> × 7
</div>
```

- Order is `PART_ORDER`; the name is the Model's `witnesses[].name`, the part is `PartSpec.label`.
- One tab stop (roving `tabindex`, initially the selected witness, else the first). ArrowRight/ArrowDown and ArrowLeft/ArrowUp move focus with wrap-around; Home and End go to the ends; Enter and Space activate through the native button `click`. Keys are handled only in the toolbar's `onKeyDown`; no global listeners (1.4).
- Activation calls `onSelectWitness(witness)` once and does not move focus.
- Focus and blur set `focused`, which places the 3D focus outline (focus wins over hover). The selected marker is a separate shape (pyramid above the part, amber) versus the outline (box edges, near-white), so they differ by shape and brightness (7.4).
- Buttons are at least 24 × 24 CSS px, with `:focus-visible { outline: 2px solid var(--gs-focus, #6ad8ff); outline-offset: 2px }` to match `investigation-ui` 17.2.
- The canvas wrapper has `aria-hidden="true"` (7.6). The 2D Witness_Panel stays complete (7.7).

## Frame loop

`frameloopFor({ visible, animating, busy }) = !visible ? 'never' : (animating || busy) ? 'always' : 'demand'`, applied with the store's `setFrameloop` from an effect in `CanvasContent`.

| Input | Source |
|---|---|
| `visible` | `document.visibilityState === 'visible'` (`visibilitychange`) and an `IntersectionObserver` on the root with threshold 0 |
| `animating` | `VisualParams.animating` (10.3, 10.6) |
| `busy` | A governor ramp or a camera move is running |

What invalidates a demand frame: a new Model (`Scene` stores params in the ref, then `invalidate()`), a resize, hover/focus/selection overlay changes (r3f props), a governor wake timer, and becoming visible again. Under Reduced_Motion `animating` is false and ramps are 0 ms, so frames come only from these events (9.4, with interpretation 2). With `'never'`, `invalidate` does nothing; the switch back to `'demand'` or `'always'` invalidates once.

## Robustness and fallback

| Failure | Detection | Action |
|---|---|---|
| Scene already disabled this session | `isSessionDisabled()` at render | Render an empty fragment; no canvas |
| No WebGL 2 (11.1) | `probeWebGL2()` before rendering `<Canvas>`: `getContext('webgl2', { failIfMajorPerformanceCaveat: true })` on a detached canvas, then `WEBGL_lose_context.loseContext()` to free it; result cached for the session | Fallback without a canvas |
| Renderer creation or render error (11.3) | `SceneBoundary` around `<Canvas>` (r3f rethrows reconciler errors into the parent tree); `try/catch` in the frame callback | Fallback |
| Context lost (11.2) | `webglcontextlost` listener on `gl.domElement`, added in an effect and removed in its cleanup; an `unmounting` ref set first in `Scene`'s cleanup so r3f's own release on unmount is ignored | Fallback |
| Low frame rate (11.4, D7) | `fps-monitor.ts` while the loop is `'always'` and visible: ignore the first 2000 ms, then count frames for 5000 ms; any gap > 250 ms or a switch away from `'always'` resets to warm-up; average < 24 fps → `'too-slow'`. One verdict per mount; after `'ok'` it stops measuring. | Fallback |
| Asset failure (4.3) | Not applicable: no assets (S7) | – |

`failOnce(reason)`: set `sessionDisabled`; if `document.activeElement` is inside the Witness_List, call `moveFocusToWitnessPanel` (interpretation 4); set React state `failed`, which renders an empty fragment and unmounts the canvas. No message, dialog or console output in production (11.5, 11.7). In development builds (`import.meta.env.DEV`) it logs the reason code only, never Model contents.

Disposal (1.5): `buildSceneResources` registers every geometry, material, texture, the render target and the post quad in one list; the `CanvasContent` effect cleanup calls `disposeAll(res)`. r3f then disposes the renderer.

While the chunk loads, `SceneSlot`'s `Suspense` shows nothing; once mounted, the root reserves its box with the fog colour as background and blocks no input (11.6).

## No future knowledge: composition argument (2.6)

Let `M_c = deriveSceneViewModel(L, c, f)`. What the scene shows at cursor c is `R(toVisualParams(M_c), G, a)`, where G is the governor state and a the Animation_Time.

1. `M_c` equals the Model built from the Ledger truncated at c. Carried by `investigation-ui` P17 (`src/ui/scene-model.pbt.test.ts`, 16.5) and, end to end through the mapping, by scene P13.
2. The scene has no other data source: it imports no Ledger, engine, data, storage or network code and reads no URL or storage. Carried by the lint block and the import-boundary test (P11, 12.3, 13.4).
3. `toVisualParams` is a pure function of the Model. Carried by P2 (purity) and P3 (totality).
4. Animation_Time changes only animation phase, never an evidence-bearing field. Carried by P1.
5. The governor only shows values from Models with cursor ≤ the current cursor (`srcMax ≤ c` after every update). Carried by P8.

Therefore nothing on screen at cursor c derives from evidence with t > c.

## Dependencies and tooling

### `package.json` (scene-owned lines, D9)

| Package | Range | Reason |
|---|---|---|
| `three` | `~0.187.0` (dependency; confirmed 0.187.0) | WebGL 2 renderer, primitives and render targets for the PSX scene; `~` because each three minor is a breaking release |
| `@react-three/fiber` | `~9.8.2` (dependency; confirmed 9.8.2) | Declarative scene graph, frame loop control (`demand`, priorities) and pointer events in React 19; v10 is alpha and WebGPU-first |
| `@types/three` | `~0.187.0` (devDependency; confirmed 0.187.0) | Types matching three r187 for `strict` TypeScript |
| `react`, `react-dom` | `~19.3.1` (change from `^19.3.1`) | Fiber 9.8.x peers require `react` and `react-dom` `>=19 <19.4` |

No `@react-three/drei` (S10). The published patches were confirmed with `npm view` on 2026-11-22.

### `tsconfig.app.json`

`"include": ["src/ui", "src/main.tsx", "src/scene", "vite.config.ts", "tests"]`. No other option changes; the `react-jsx` setting, `DOM` lib and `vite/client` types already cover the scene.

### ESLint scene block (`eslint.config.js`, D8)

Appended after the existing blocks so it overrides `no-restricted-imports` for `src/scene/**` (the base `src/**` block bans `react` and `**/scene/**`):

```js
// investigation-scene (D8): react, three and @react-three/fiber; import type only from the sim barrel and ui/scene-model.
const scenePaths = ['@google/genai', 'react-dom'];
const scenePatterns = [
  { group: ['**/api/**', '**/scripts/**', '**/planning/**', '**/tests/**', '@google/genai/*', 'react-dom/*', 'react/*'] },
  { regex: '(^|/)engine(/|$)', message: 'src/scene may not import src/engine.' },
  { regex: '(^|/)ui/(?!scene-model$).+', message: 'src/scene may only import type from src/ui/scene-model.' },
  { regex: '(^|/)sim/(?!index$).+', message: 'Use the src/sim barrel.' },
  { regex: '^@react-three/(?!fiber$)', message: 'Only @react-three/fiber (scene D1).' },
];
// Shipped files only; test files may import these as values (D16).
const sceneShippedOnly = [
  { regex: '(^|/)ui/scene-model$', allowTypeImports: true, message: 'Use import type for src/ui/scene-model.' },
  { regex: '(^|/)sim(/index)?$', allowTypeImports: true, message: 'Use import type for the src/sim barrel.' },
  { regex: '(^|/)data(/|$)', message: 'src/scene may not import src/data.' },
  { regex: '^node:', message: 'No Node APIs in shipped scene code.' },
];

{ files: ['src/scene/**/*.ts', 'src/scene/**/*.tsx'],
  rules: { 'no-restricted-imports': ['error', {
    paths: [...scenePaths, ...nodeBuiltinNames],
    patterns: [...scenePatterns, ...sceneShippedOnly] }] } },
// Scene tests (D16): may also import values from the sim barrel, ui/scene-model and src/data, and Node APIs.
{ files: ['src/scene/**/*.test.ts', 'src/scene/**/*.test.tsx'],
  rules: { 'no-restricted-imports': ['error', { paths: scenePaths, patterns: scenePatterns }] } },
```

Dynamic `import()` is outside this rule; the import-boundary test (P11) bans it in `src/scene`.

### `scripts/lint-rules.test.ts` cases (new `describe('investigation-scene lint rules')`)

| Code | File | Expect |
|---|---|---|
| `import { useRef } from 'react'` | `src/scene/x.tsx` | 0 |
| `import { Mesh } from 'three'` | `src/scene/x.ts` | 0 |
| `import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'` | `src/scene/x.ts` | 0 |
| `import { Canvas } from '@react-three/fiber'` | `src/scene/x.tsx` | 0 |
| `import type { SceneProps } from '../ui/scene-model'` | `src/scene/x.tsx` | 0 |
| `import type { Witness } from '../sim'` and `'../../sim/index'` | `src/scene/x.ts`, `src/scene/a/x.ts` | 0 |
| `import { deriveSceneViewModel } from '../ui/scene-model'` | `src/scene/x.tsx` | error |
| `import type { X } from '../ui/copy'` | `src/scene/x.ts` | error |
| `import { runCase } from '../sim'` | `src/scene/x.ts` | error |
| `import type { L } from '../sim/historian/ledger'` | `src/scene/x.ts` | error |
| `import '../engine'` | `src/scene/x.ts` | error |
| `import { CASE_1_BANDS } from '../data/cases/case-1/scenario'` | `src/scene/x.ts` | error |
| `import '../../api/_lib/request'`, `'../../scripts/x'`, `'../../planning/x'` | `src/scene/x.ts` | error |
| `import '@google/genai'`, `import '@react-three/drei'`, `import 'react-dom'`, `import 'node:fs'` | `src/scene/x.ts` | error |
| `import { deriveSceneViewModel } from '../ui/scene-model'`, `import { runCase } from '../sim'`, `import { CASE_1_BANDS } from '../data/cases/case-1/scenario'`, `import { readFileSync } from 'node:fs'` | `src/scene/x.test.ts` | 0 |
| `import '../engine'`, `import type { X } from '../ui/copy'` | `src/scene/x.test.ts` | error |

`vite.config.ts` and `scripts/check-bundle.ts` are not changed (D15). Scene tests are all `.ts`, so the existing `node` project (`src/**/*.test.ts`) runs them; the one DOM test sets `// @vitest-environment jsdom` and builds elements with `createElement` (a `.ts` file cannot contain JSX).

## Testing strategy

- Pure modules (`mapping`, `animation`, `transitions`, `internal-size`, `fps-monitor`, `frameloop`, `witness-parts`, `geometry/builders`, `resources` with a fake render-target factory, `materials/*`) run in Vitest's `node` environment with no WebGL. `three` core classes (geometries, materials, lights, `ShaderLib`) load in Node; nothing calls a renderer.
- Property tests use fast-check with `numRuns: 200` (300 for P9), print the failing seed through fast-check's report, and include the generated sequence in assertion messages.
- `test-support/arbitraries.ts`: `arbModel()` builds a `SceneViewModel` with raw values from `fc.oneof(fc.integer({ min: -100_000, max: 100_000 }), fc.constant(null), fc.constant(NaN), fc.constant(Infinity), fc.constant(-Infinity), fc.double())`, booleans for every flag, both phases, `witnesses` as a shuffled subset of the seven with arbitrary names and `silent`, `selectedWitness` from the seven, `null` or an arbitrary string, and boundary cursors 339, 340, 370, 371, 379, 380, 604, 605, 660 mixed with integers in [0, 900]. `arbModelSequence()` draws a light boundary and a beacon boundary in [0, 900], then 1–60 steps of `(dtMs ∈ [0, 400], cursor ∈ [0, 900], reducedMotion)` with `lightsOn = cursor < bLights` and `beaconOn = cursor ≥ bBeacon` (latched, as in register-map.md).

### Correctness properties

| # | Property | Requirements | Test file |
|---|---|---|---|
| P1 | Time independence: for all m, a1, a2 and belt phases, `sampleFrame(toVisualParams(m), a1, φ).evidence` deep-equals the same at a2. | 2.4, 13.3 | `src/scene/mapping.pbt.test.ts` |
| P2 | Purity: `toVisualParams(m)` deep-equals `toVisualParams(structuredClone(m))`, and `m` deep-equals its pre-call clone. | 2.5, 13.3 | `src/scene/mapping.pbt.test.ts` |
| P3 | Totality: never throws; every number is finite and inside its range (`beltUvRate` [0, 3], `glow` [0, 1], `shakePx` [0, 2], `beaconSpin` {0, π}, `flickerDepth` {0, 0.18}, `driftM` {0, 0.25}); `selectedPart` is a Witness or null. | 5.1–5.3, 5.8, 13.3 | `src/scene/mapping.pbt.test.ts` |
| P4 | Monotonicity: for Models differing only in one raw value x ≤ y (any non-NaN number), belt rate in SPD, glow in TMP and shake in VIB are non-decreasing. | 5.9, 13.3 | `src/scene/mapping.pbt.test.ts` |
| P5 | Reduced motion: with `reducedMotion` true, `animating` is false and `beltUvRate`, `shakePx`, `beaconSpin`, `flickerDepth`, `driftM` are 0; `shakeOffset` is (0, 0); the governor's ramp length is 0. | 9.3, 9.5, 13.3 | `src/scene/mapping.pbt.test.ts` |
| P6 | Flash safety, fixed Model: for all m and start times, the beacon lamp and overhead luminance from `animation.ts` sampled at 60 Hz for 10 s have at most 3 flashes in every one-second window (in fact 0); the beacon period is ≥ 1000 ms. | 9.1, 9.2, 9.6, 13.3, 15.2 | `src/scene/animation.pbt.test.ts` |
| P7 | Frame-loop flag: `animating` is false exactly when every motion field is 0; `frameloopFor` returns `'never'` when not visible, else `'always'` iff `animating \|\| busy`. | 10.3, 10.4, 10.6, 13.3 | `src/scene/mapping.pbt.test.ts` |
| P8 | Governor no-future: for all Model sequences, after every update and every 16.7 ms sample, each channel's `srcMax` ≤ the current cursor, and its value lies between values the channel had for Models with cursor ≤ the current one. | 2.6 | `src/scene/transitions.pbt.test.ts` |
| P9 | Governor flash safety: for all latched sequences, sampling lights and beacon levels (times sweep and flicker) at 60 Hz gives ≤ 1 flash per channel and ≤ 3 summed in every one-second window. | 9.1, 9.6 | `src/scene/transitions.pbt.test.ts` |
| P10 | Governor latency: after the Model stops changing, every channel equals its target within `GATE_MS` + its ramp (≤ 1300 ms); if the previous change was ≥ `GATE_MS` earlier, lights reach 0 within 300 ms of `lightsOn` becoming false. | 5.5 | `src/scene/transitions.pbt.test.ts` |
| P11 | Import boundary: every non-test `.ts`/`.tsx` file under `src/scene`, parsed with the TypeScript compiler API, has only allowed imports, re-exports and no dynamic `import()` or `import.meta.glob` (allow-list of 12.3, type-only checked through `importClause.isTypeOnly` or every named specifier being `isTypeOnly`; `.css` files in `src/scene` allowed). `src/ui`, `src/main.tsx`, `src/sim`, `src/engine`, `api`, `scripts` and `tests` never import `three` or `@react-three/*`, and reach `src/scene` only through `import()` or `import.meta.glob` in `src/ui`. | 1.2, 12.2 (static part), 12.3, 13.4, 13.5 | `src/scene/imports.test.ts` |
| P12 | Witness parts: `PART_ORDER` has the seven witnesses once each, every `WITNESS_PARTS` key is in it, labels are unique, and hit boxes do not overlap. | 7.1, 13.6 | `src/scene/witness-parts.test.ts` |
| P13 (Should) | Truncation through the mapping: for c in [0, 900] (fast-check, 50 runs), `toVisualParams(deriveSceneViewModel(L, c, f))` deep-equals the same on `ledgerFromEntries(L.visibleAt(c), L.wireTapAt(c))`, with L built once per file by `runCase('case-1', CASE_1_DEFAULT_SEED)`. | 17.2, 2.6 | `src/scene/truncation.pbt.test.ts` |
| P14 (Should) | Internal size: for all positive sizes, `h ≤ 240`, `h ≤ cssH`, `w ≤ cssW`, `w ≤ 640`, `|w/h − cssW/cssH| ≤ 1/h` unless capped, and `cssH / h ≥ 1`. | 8.1, 8.5 | `src/scene/internal-size.pbt.test.ts` |

### Example and unit tests

| File | Covers |
|---|---|
| `src/scene/mapping.test.ts` | TMP 670 → 0 and 671 → > 0; TMP 1180 → 1; VIB 240 → 0, 241 → > 0, 1000 → 2; SPD 0 → 0, 1500 → 3; null and NaN → 0; the 5.10 examples as hand-built Models; cold-open phase → `selectable` false and `selectedPart` null (7.8); preset switch rule (5.11) |
| `src/scene/animation.test.ts` | Flicker dips at 2000 and 5500 ms only; lamp level range; shake offsets are integers within ±2 |
| `src/scene/transitions.test.ts` | Scrub 604 → 605: lights ramp to 0 in 300 ms; 605 → 604: immediate cut; alternating 604/605 every 100 ms for 3 s; Reduced_Motion cut plus one wake time |
| `src/scene/health/fps-monitor.test.ts` | 30 fps → ok; 20 fps → too-slow; a 300 ms gap resets; first 2000 ms ignored (11.4) |
| `src/scene/materials/psx-material.test.ts` | `ShaderLib.lambert.vertexShader` contains `#include <common>` and `#include <project_vertex>` (guards the string patch against three changes); the patched source contains `uSnapRes` and `GS_SNAP`; `customProgramCacheKey` is the same for every scene material |
| `src/scene/resources.test.ts` | Budget (17.4, 10.2): mesh count with visible materials ≤ 30, triangle sum ≤ 3000, lights ≤ 4, no texture > 256 × 256, every texture `NearestFilter` with `generateMipmaps` false (8.4); `applyFrame` over 500 random frames changes no `material.version`, creates no geometry and never changes a light's `visible` (8.6); `disposeAll` calls `dispose` on every registered resource (1.5) |
| `src/scene/thresholds.test.ts` (Should) | `TMP_IN_BAND_MAX === CASE_1_BANDS.TMP[1]` and `VIB_IN_BAND_MAX === CASE_1_BANDS.VIB[1]` (17.1) |
| `src/scene/WitnessList.test.ts` (Should, `// @vitest-environment jsdom`) | Seven buttons in order with "name, part" labels; one tab stop; arrows, Home, End; Enter and Space each call `onSelectWitness` once; `aria-pressed` only on the selected one; focus stays on the button; no list in cold-open phase. Calls RTL `cleanup()` in `afterEach` because Vitest globals are off (17.3, 7.3, 7.5, 7.8) |

Requirements 1.1 and 1.3–1.5, 3, 7.2, 7.4, 8, 10.1, 10.2, 10.5, 11 and 16 that need a GPU are covered by the manual check.

## Manual visual check (Requirement 14)

On the A1 reference laptop in current Chrome, with `npm run build && npx vite preview`:

1. Scrub to 0, 370, 380, 605 and 660 and confirm: belt moving at 0 and 370, slower right after 370; no glow at 0, glow rising after about 400 and strong near 605; shake visible after 371; beacon dark at 379, lit and turning at 380; lights on at 604 and out within half a second at 605; clipboard blank at 339 and written at 340; wall note written throughout.
2. Cold open (when the ledger is already loaded): wide view, dark bay, beacon turning, no list; dismissing it is not delayed.
3. Click every part and use the Witness_List with Tab, arrows, Home, End, Enter and Space: one testimony per activation, focus stays put, outline on focus or hover, separate marker on the selection.
4. At 660 with the lights out, confirm each of the seven parts is distinguishable.
5. Turn on "Emulate CSS prefers-reduced-motion" (DevTools Rendering): the scene is still; the Performance panel shows no frames while idle.
6. Watch 10 s around 380 and 605 and scrub back and forth across 605 rapidly: no more than three flashes in any second.
7. In the console, read `renderer.info.render.calls` and `.triangles` through a temporary dev hook (development build only): ≤ 60 and ≤ 10 000.
8. Force context loss: `gl.getExtension('WEBGL_lose_context').loseContext()` on the scene canvas (or `renderer.forceContextLoss()`); the scene disappears silently, the 2D layer works, and it does not return after moving to and from the cold open.
9. Disable WebGL (`chrome://settings` → "Use graphics acceleration" off, or `--disable-webgl`): no scene appears and the case is solvable.
10. Should 16: record the gzip sizes of the scene chunks and the entry chunk from the build output, and a Chrome performance trace of holding an arrow key on the Scrubber (≥ 95% of frames ≤ 16.7 ms).

Whoever holds `docs/kiro-log.md` records the results with date, browser and GPU (14.3, 16.4). This design does not edit that file.

## Requirement traceability

| Requirement | Design section | Verified by |
|---|---|---|
| 1 Lazy entry | Module layout, Robustness (disposal) | P11, manual 1–3 |
| 2 No future | Mapping, Governor, Composition argument | P1, P2, P3, P8, P11, P13 |
| 3 Content | Scene graph | Manual 1, 4 |
| 4 CC0 assets (Should) | Not built (S7) | – |
| 5 Mapping | Mapping, Animation, Governor | P3, P4, P10, `mapping.test.ts` |
| 6 Cold open (Should) | Cameras, interpretation 5 | `mapping.test.ts`, manual 2 |
| 7 Parts as witnesses | Witness parts and selection | P12, `WitnessList.test.ts`, manual 3 |
| 8 PSX look | PSX pipeline | `resources.test.ts`, `psx-material.test.ts`, P14, manual 1 |
| 9 Motion safety | Flicker and flash safety, Governor, Frame loop | P5, P6, P9, manual 5, 6 |
| 10 Performance | Scene graph budget, Frame loop, S11 | P7, `resources.test.ts`, manual 5, 7, 10 |
| 11 Fallback | Robustness and fallback | `fps-monitor.test.ts`, manual 8, 9 |
| 12 Bundle and dependencies | Dependencies and tooling | P11, lint cases, manual 10 |
| 13 Automated tests | Testing strategy | all of the above |
| 14 Manual check | Manual visual check | – |
| 15 PSX extras (Should) | Vertex snapping, flicker, drift, hover; 15.5 not built (S8) | `psx-material.test.ts`, P6 |
| 16 Budgets (Should) | Dependencies | Manual 10 |
| 17 Extra tests (Should) | Testing strategy | P13, `thresholds.test.ts`, `WitnessList.test.ts`, `resources.test.ts` |

## Risks

| Risk | Mitigation |
|---|---|
| `scripts/check-bundle.ts` flags `/AQ\.[0-9A-Za-z_-]{20,}/`. A minifier can name a variable `AQ` in the three chunk and follow it with a long property such as `projectionMatrixInverse`, which would fail `npm run build`. | Run the build early in implementation. If it trips, the `investigation-engine` owner adjusts the pattern (this spec may not edit the script, D15). |
| r3f v9 registers the whole THREE namespace, so tree-shaking saves little; three plus fiber is likely about 200–250 KB gzip. | Inside the 300 KB Should budget (16.1); measured in manual step 10. |
| `onBeforeCompile` string replacement breaks if three renames a chunk. | `psx-material.test.ts` checks the include strings in `ShaderLib`; `~0.187.0` blocks unreviewed three minors. |
| A future letterbox or integer-scale change would break picking (S3). | Replace `events.compute` with one that maps `offsetX/offsetY` into the image rectangle before `setFromCamera`. |
| Two WebGL contexts briefly coexist when the cold-open scene unmounts and the investigation scene mounts (r3f releases the old renderer after teardown). | Two contexts are well under browser limits; the `unmounting` guard stops the old context's loss from disabling the new scene. |
