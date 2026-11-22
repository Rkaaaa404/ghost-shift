# Implementation Plan: investigation-scene

Conventions for every task: this spec owns `src/scene/**`, any files under `public/assets/scene/` (none are planned, design S7), the `src/scene` block of `eslint.config.js` and its cases in `scripts/lint-rules.test.ts`, the scene dependency lines in `package.json` (plus the `react` and `react-dom` pin of D9), and the `src/scene` include in `tsconfig.app.json`. It never modifies `src/ui/**`, `src/main.tsx`, `src/sim/**`, `src/engine/**`, `src/data/**`, `api/**`, `scripts/check-bundle.ts`, `scripts/lib/**`, `vite.config.ts` or `docs/kiro-log.md`. If a task needs a change there, stop and report it to the user; the owning spec makes it. `investigation-ui` is implemented in parallel and also edits `package.json`, `package-lock.json`, `eslint.config.js` and `scripts/lint-rules.test.ts`: change only the scene lines, and re-run `npm install` after pulling its changes. Manual results (chunk list, sizes, visual check) are handed to the user, who records them in `docs/kiro-log.md` (12.2, 14.3, 16.4, D15).

React 19 + TypeScript `strict`, named exports only (`Scene` included, no default export). Every scene test is a `.ts` file: the Vitest `node` project includes `src/**/*.test.ts`, and the `ui` (jsdom) project only includes `src/ui/**/*.test.tsx`. A DOM test starts with `// @vitest-environment jsdom`, builds elements with `React.createElement`, and calls RTL `cleanup()` in `afterEach` (Vitest globals are off). Property tests use fast-check with `numRuns: 200` unless stated (P9 300, P13 50), a 60 s timeout, and print the failing seed through fast-check's report. `src/scene/test-support/**` is test code: P11 treats it like test files and fails if a shipped scene file imports it. Values, formulas, tables and GLSL come from `design.md`; `requirements.md`, `product.md`, `register-map.md` and `#case-1` win on any disagreement.

The Should behaviours that the design places inside Must modules (vertex snapping, flicker, the cold-open preset and drift, the hover cursor) are written in groups 2–7 behind the `FEATURES` switches, because the Must properties already cover their pure functions. Group 10 holds their Should-only checks and tuning; cutting one is a one-line `FEATURES` change. Not built by design: Requirement 4 (CC0 assets, S7) and 15.5 (remount after context restore, S8).

A task is done when its own tests pass and `npm run typecheck` and `npm run lint` stay green.

## Tasks

- [x] 1. Dependencies and tooling
  - [x] 1.1 Confirm the published versions with `npm view`
    - Run `npm view three@0.187 version`, `npm view @types/three@0.187 version`, `npm view @react-three/fiber@9.8 version`, and `npm view @react-three/fiber@<latest 9.8.x> peerDependencies`.
    - Expected: a `0.187.x` release of `three` and `@types/three`, a `9.8.x` release of `@react-three/fiber` (at least 9.8.2; the tag's `package.json` read 9.8.1), and fiber peers `react` and `react-dom` `>=19 <19.4`, `three >=0.156`.
    - If `three` 0.187 or fiber 9.8.x is missing, or fiber's peer range excludes `react` 19.3.x, stop and report to the user instead of picking other versions.
    - Write the confirmed patch numbers into this spec's `design.md` Versions row and the `package.json` table (scene-owned), replacing "confirm the published patch with `npm view`".
    - _Requirements: 12.1, 12.5_
  - [x] 1.2 Add the scene dependencies and pin React in `package.json`
    - `dependencies`: `three` `~0.187.N` and `@react-three/fiber` `~9.8.N`, with N the patches confirmed in 1.1. `devDependencies`: `@types/three` `~0.187.N`. Change `react` and `react-dom` from `^19.3.1` to `~19.3.1`. No `@react-three/drei` (D1, S10) and no other package.
    - Run `npm install` and commit the lockfile. `npm ls react react-dom three @react-three/fiber` shows one copy of each, and the install prints no peer-dependency warning for fiber.
    - The one-line reasons are already in `design.md` (Dependencies and tooling); update them only if 1.1 changed a version.
    - _Requirements: 12.1, 12.5_
  - [x] 1.3 Add `src/scene` to `tsconfig.app.json`
    - `"include": ["src/ui", "src/main.tsx", "src/scene", "vite.config.ts", "tests"]`. No other option changes. `tsconfig.sim.json` and `tsconfig.server.json` stay unchanged.
    - _Requirements: 12.5_
  - [x] 1.4 Append the scene block to `eslint.config.js`
    - Exactly the design's block: `scenePaths`, `scenePatterns` and `sceneShippedOnly` (with `allowTypeImports` for `ui/scene-model` and the `sim` barrel), applied to `src/scene/**/*.ts` and `src/scene/**/*.tsx` with `nodeBuiltinNames`; then the test-file override for `src/scene/**/*.test.ts` and `src/scene/**/*.test.tsx` with `scenePaths` and `scenePatterns` only (D16). Appended after every existing block so it overrides the base `src/**` bans on `react` and `**/scene/**` for scene files only.
    - Confirm the existing TypeScript parser configuration applies to `src/scene/**/*.tsx`. Every existing block and ban stays unchanged.
    - _Requirements: 12.3, 12.6_
  - [x] 1.5 Add the scene cases to `scripts/lint-rules.test.ts`
    - New `describe('investigation-scene lint rules')` with every row of the design's lint-case table, plus the four `src/scene/x.tsx` rows from `investigation-ui` design (`import type { SceneProps } from '../ui/scene-model'` clean; value `deriveSceneViewModel` import an error; `import type { X } from '../ui/App'` an error; `import '../engine'` an error). Existing cases keep passing.
    - _Requirements: 12.3, 12.6_
  - [x] 1.6 Import-boundary test P11 in `src/scene/imports.test.ts`
    - Parses every non-test `.ts` and `.tsx` file under `src/scene` with the TypeScript compiler API (`ts.createSourceFile`) and fails on any import, `export … from`, dynamic `import()` or `import.meta.glob` outside the 12.3 allow-list: `react`; `three` and `three/addons/*`; `@react-three/fiber`; relative files inside `src/scene` (including `.css`); `import type` only from the `src/sim` barrel and `src/ui/scene-model.ts` (type-only means `importClause.isTypeOnly`, or every named specifier `isTypeOnly`). Files matching `*.test.ts`, `*.test.tsx` or `src/scene/test-support/**` are test code; the test fails if a shipped file imports `test-support`.
    - Also scans `src/ui`, `src/main.tsx`, `src/sim`, `src/engine`, `api`, `scripts` and `tests`: none imports `three` or `@react-three/*`, and `src/scene` is reached only through `import()` or `import.meta.glob` in `src/ui`.
    - Passes now with an empty `src/scene` and keeps guarding every later task. Include one self-check per rule: an in-memory source string with a banned import is reported.
    - Property P11. _Requirements: 1.2, 2.2, 12.2, 12.3, 13.4, 13.5_
  - [x] 1.7 Early build and three-bundle probe for the `AQ.` key pattern
    - Run `npm run build`; it passes with the new dependencies, include and lint block. Nothing imports `three` yet, so this build does not contain it.
    - Probe: in `node_modules/.cache/scene-probe/` (git-ignored, inside the repo so `three` resolves), create an entry that imports `* as THREE from 'three'` and `{ Canvas, useFrame }` from `@react-three/fiber` and uses them so nothing is tree-shaken, and a probe Vite config with that entry as `build.rollupOptions.input` and its own `outDir`. Build it with the repo's Vite and the default minifier (`npx vite build --config node_modules/.cache/scene-probe/vite.probe.config.ts`), then run `npx tsx scripts/check-bundle.ts node_modules/.cache/scene-probe/dist`.
    - If check-bundle reports `AQ. key pattern` (or any label) on the probe output: **stop and report** to the user with the file name and label. The fix belongs to `investigation-engine`; do not edit `scripts/` or `vite.config.ts` (D15, 12.7), and do not start group 2 until the user decides.
    - Delete the probe folder and `dist/` afterwards. Give the user the result (clean or flagged) for `docs/kiro-log.md`.
    - _Requirements: 12.4, 12.7_
  - [x] 1.8 Checkpoint: run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`; all pass
    - `build` is included because `package.json` and `tsconfig.app.json` changed.
    - _Requirements: 12.4_

- [x] 2. Constants, mapping, animation, flicker schedule and transition governor
  - [x] 2.1 Create the type gateway `src/scene/model.ts`
    - Until `src/ui/scene-model.ts` exists, a local type-only test double: `SceneFlags`, `SceneViewModel` and `SceneProps` copied verbatim from the design's "Consumed interface", with `import type { Witness } from '../sim'`. No runtime export. Every scene file and test takes these types from `./model` (or `../model`), so task 9.1 swaps the source in one place.
    - This file is a small addition to the design's module layout. `src/ui/scene-model.ts` already exists, so `model.ts` re-exports its types (`export type { ... } from '../ui/scene-model'`) instead of holding a copy.
    - _Requirements: 1.1, 2.1_
  - [x] 2.2 Create `src/scene/constants.ts`
    - Every constant of the design's constants table with its value and a one-line comment, and `FEATURES = { snap: true, flicker: true, coldOpenPreset: true, drift: true }`. `TMP_IN_BAND_MAX = 670` and `VIB_IN_BAND_MAX = 240` are copied (D5); `src/scene` may not import `src/data`.
    - _Requirements: 5.1, 5.2, 5.3, 9.2, 10.2_
  - [x] 2.3 Implement `src/scene/mapping.ts`
    - `VisualParams`, `EVIDENCE_KEYS` (`beltUvRate`, `glow`, `shakePx`, `beaconLit`, `lightsOn`, `notes`, `selectedPart`), `isWitness`, and `toVisualParams(model)` with exactly the design's `num`, `clamp`, `ramp` and field formulas. Reads only its argument, allocates a fresh object, imports only `constants.ts` and types. Unused Model fields: `clock`, `cursor`, `status.*`.
    - _Requirements: 2.1, 2.3, 2.7, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.11, 7.8, 9.3, 10.3_
  - [x] 2.4 Example tests in `src/scene/mapping.test.ts`
    - Edges: TMP 670 → glow 0, 671 → > 0, 1180 → 1; VIB 240 → 0, 241 → > 0, 1000 → 2; SPD 0 → 0, 1500 → 3; `null` and `NaN` → 0; ±Infinity clamped.
    - The 5.10 examples as hand-built Models (no Ledger): `beaconOn` false/true (379/380) → `beaconLit` false/true; `lightsOn` true/false (604/605); SPD 1200 (370) → 2.4 and SPD 1100 (371) → 2.2; Night Watch `silent: true` (339) → `nightWatch: 'blank'`, `false` (340) → `'written'`; a missing `witnesses` entry → `'blank'`.
    - Phase `cold-open` → `selectable` false and `selectedPart` null (7.8); camera preset rule (5.11) with `FEATURES.coldOpenPreset` true, and `'investigation'` in both phases when it is false; Reduced_Motion keeps `glow` but zeroes every motion field.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.10, 5.11, 7.8, 13.2_
  - [x] 2.5 Create the camera presets in `src/scene/look.ts` and implement `src/scene/animation.ts`
    - `look.ts` starts with the design's camera preset table (`investigation`, `cold-open`: position, target, fov); task 5.1 adds the rest.
    - `animation.ts`: `advanceBelt`, `beaconAngle`, `beaconLampLevel`, `flickerFactor` (the 7000 ms schedule with dips at 2000 and 5500 ms, 120 ms each), `shakeOffset`, `cameraPose` and `sampleFrame` exactly as in the design's Animation table. Pure: Animation_Time is a parameter; no clock, React, DOM or renderer.
    - _Requirements: 5.3, 9.2, 9.3, 15.2, 15.3_
  - [x] 2.6 Example tests in `src/scene/animation.test.ts`
    - Flicker dips only in [2000, 2120) and [5500, 5620) of each loop, level 0.82 inside; `flickerFactor(a, 0)` is 1; lit lamp level in [0.85, 1.0]; beacon period 2000 ms; `shakeOffset` components are integers within ±2 and (0, 0) for `px` 0; `advanceBelt` caps `dtS` at 0.1 and stays in [0, 1); `cameraPose` returns the preset at u = 0 and u = 1 and adds at most `DRIFT_M` of drift.
    - _Requirements: 5.3, 9.2, 9.3, 15.2_
  - [x] 2.7 Implement the transition governor `src/scene/transitions.ts`
    - `initChannel`, `updateChannel` (rules 1–4 on a Model update: same target, backward cut when `c < p` and `srcMax > c`, the `GATE_MS` reversal hold with `pendingWakeAt`, ramp over `rampMs × |v − value|`), `stepChannel(state, now)` (advance ramps, resolve a due hold), `displayLevel`, and `busy`. Channels `lights` (300 ms), `beacon` (150 ms) and `glow` (500 ms); ramps are 0 ms under Reduced_Motion.
    - _Requirements: 2.6, 5.5, 9.1, 9.3_
  - [x] 2.8 Example tests in `src/scene/transitions.test.ts`
    - Scrub 604 → 605: lights reach 0 within 300 ms; 605 → 604: immediate cut to on; alternating 604/605 every 100 ms for 3 s gives at most two transitions per rolling second; Reduced_Motion gives a cut plus one `pendingWakeAt` when gated; a stable target never changes `value`.
    - _Requirements: 5.5, 9.1, 9.3_
  - [x] 2.9 Implement the animator `src/scene/animator.ts` with example tests `src/scene/animator.test.ts`
    - Pure state plus functions used by the frame callback: `createAnimator()`, `onModel(state, params, cursor, now)` (feeds the three governor channels and starts an `CAMERA_MOVE_MS` move on an in-place preset change, a cut under Reduced_Motion), and `stepAnimator(state, params, now)` returning the frame (`sampleFrame` output, channel levels, camera pose), plus `busy` and the next `wakeAt`. A small addition to the design's module layout; the design's `animator.step` call maps to it.
    - Tests: belt phase advances by `rate × min(dt, 0.1)`; the frame's `evidence` equals `pick(params, EVIDENCE_KEYS)`; `busy` is true only while a ramp or move runs; a preset change moves over 800 ms, or cuts under Reduced_Motion.
    - _Requirements: 2.4, 6.3, 9.3, 10.3_
  - [x] 2.10 Create `src/scene/test-support/arbitraries.ts` and `src/scene/test-support/flash-count.ts`, with `src/scene/test-support/flash-count.test.ts`
    - `arbModel()` and `arbModelSequence()` exactly as in the design's Testing strategy (raw values including null, NaN, ±Infinity and doubles; both phases; shuffled `witnesses` subsets; `selectedWitness` from the seven, null or any string; boundary cursors 339, 340, 370, 371, 379, 380, 604, 605, 660; latched light and beacon boundaries).
    - `countFlashes(series, sampleHz)`: maximal monotone runs ignoring wiggles under 0.10, runs with amplitude ≥ 0.10 whose lower end is below 0.80, `⌊runs / 2⌋` per one-second window; returns the worst window.
    - Tests: a 0.85–1.0 sweep gives 0; one 1 → 0 ramp gives 0; a 0/1 square wave at 4 Hz gives at least 3; a 1.0 → 0.82 dip gives 0.
    - _Requirements: 9.6, 13.3_
  - [x] 2.11 Property tests P1 and P2 in `src/scene/mapping.pbt.test.ts`
    - P1 time independence: for all Models, Animation_Times a1, a2 and belt phases, `sampleFrame(toVisualParams(m), a1, φ).evidence` deep-equals the same at a2.
    - P2 purity: `toVisualParams(m)` deep-equals `toVisualParams(structuredClone(m))`, and `m` deep-equals its pre-call clone.
    - _Requirements: 2.4, 2.5, 13.3_
  - [x] 2.12 Property tests P3 and P4 in `src/scene/mapping.pbt.test.ts`
    - P3 totality: never throws; `beltUvRate` in [0, 3], `glow` in [0, 1], `shakePx` in [0, 2], `beaconSpin` in {0, π}, `flickerDepth` in {0, 0.18}, `driftM` in {0, 0.25}, all finite; `selectedPart` is a Witness or null.
    - P4 monotonicity: for Models differing only in one raw value x ≤ y (any non-NaN number), belt rate in SPD, glow in TMP and shake in VIB are non-decreasing.
    - _Requirements: 5.1, 5.2, 5.3, 5.8, 5.9, 13.3_
  - [x] 2.13 Property tests P5 and P7 (animating flag) in `src/scene/mapping.pbt.test.ts`
    - P5 reduced motion: with `reducedMotion` true, `animating` is false; `beltUvRate`, `shakePx`, `beaconSpin`, `flickerDepth`, `driftM` are 0; `shakeOffset(a, shakePx)` is (0, 0) for every a; every governor ramp length is 0.
    - P7, first part: `animating` is false exactly when every motion field is 0. Task 6.2 adds the `frameloopFor` part.
    - _Requirements: 9.3, 9.4, 9.5, 10.3, 10.6, 13.3_
  - [x] 2.14 Property test P6 in `src/scene/animation.pbt.test.ts`
    - Flash safety for a fixed Model: for all Models and start times, the beacon lamp level and the overhead level (lights fully on, times `flickerFactor`) from `animation.ts`, sampled at 60 Hz for 10 s, have at most 3 flashes in every one-second window by `countFlashes` (expected 0); `BEACON_PERIOD_MS ≥ 1000`.
    - _Requirements: 9.1, 9.2, 9.6, 13.3, 15.2_
  - [x] 2.15 Property test P8 in `src/scene/transitions.pbt.test.ts`
    - Governor no-future: for all `arbModelSequence()` runs, after every update and every 16.7 ms sample, each channel's `srcMax` ≤ the current cursor, and its value lies between values the channel had for Models with cursor ≤ the current one.
    - _Requirements: 2.6, 13.3_
  - [x] 2.16 Property tests P9 and P10 in `src/scene/transitions.pbt.test.ts`
    - P9 governor flash safety (`numRuns` 300): lights and beacon levels (times sweep and flicker) sampled at 60 Hz give at most 1 flash per channel and at most 3 summed in every one-second window.
    - P10 governor latency: once the Model stops changing, every channel equals its target within `GATE_MS` plus its ramp (≤ 1300 ms); if the previous change was ≥ `GATE_MS` earlier, lights reach 0 within 300 ms of `lightsOn` becoming false.
    - _Requirements: 5.5, 9.1, 9.6, 13.3_
  - [x] 2.17 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 12.4_

- [x] 3. Internal size, witness parts and picking helpers
  - [x] 3.1 Implement `src/scene/pipeline/internal-size.ts` with example tests `src/scene/pipeline/internal-size.test.ts`
    - `internalSize(cssW, cssH)` exactly as in the design.
    - Tests: 640×480 → 320×240; 1920×1080 → 427×240; 300×150 → 300×150 (smaller than 240 high, ×1 upscale); 4000×300 → width capped at 640; 0, negative and NaN sizes → 1×1.
    - _Requirements: 8.1, 8.5_
  - [x] 3.2 Property test P14 in `src/scene/pipeline/internal-size.pbt.test.ts`
    - For all positive sizes: `h ≤ 240`, `h ≤ cssH`, `w ≤ cssW`, `w ≤ 640`, `|w/h − cssW/cssH| ≤ 1/h` unless capped, and `cssH / h ≥ 1`. P14 is listed as Should in the design; it runs here because it is the only automated check of 8.5.
    - _Requirements: 8.1, 8.5_
  - [x] 3.3 Implement `src/scene/witness-parts.ts`
    - `PartSpec`, `WITNESS_PARTS: Record<Witness, PartSpec>` with the design's labels and hit boxes, `markerAt` above each part, and `PART_ORDER` in the 7.1 table order.
    - _Requirements: 7.1, 7.3_
  - [x] 3.4 Property test P12 in `src/scene/witness-parts.test.ts`
    - `PART_ORDER` holds the seven witnesses once each; every `WITNESS_PARTS` key is in it; labels are unique Static_Text with no time, number or safety wording; hit boxes do not overlap (`Box3.intersectsBox` false for every pair).
    - _Requirements: 3.6, 7.1, 13.6_
  - [x] 3.5 Implement `src/scene/picking.ts`
    - `proxyBoxes()` (a `Box3` per witness from `WITNESS_PARTS`), `ndcFromOffset(offsetX, offsetY, width, height)` (the same formula as r3f's default `events.compute`, S3), `selectTarget(params, witness)` (the witness when `params.selectable`, else null), and `outlineTarget(focused, hovered)` (focus wins over hover). A small addition to the design's module layout so the selection rules are testable in Node.
    - _Requirements: 7.2, 7.4, 7.8_
  - [x] 3.6 Example tests in `src/scene/picking.test.ts`
    - With a `PerspectiveCamera` at the investigation preset and a 427×240 aspect, a ray from `ndcFromOffset` at each hit box's projected centre hits that witness's proxy first (three `Raycaster`, no renderer); a ray at an empty corner hits nothing; every proxy projects to at least about 12×10 internal pixels; a shake offset applied with `setViewOffset` moves the hit point with the image.
    - `selectTarget` returns null in the cold-open phase; `outlineTarget` prefers focus.
    - _Requirements: 7.2, 7.4, 7.8_
  - [x] 3.7 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 12.4_

- [x] 4. PSX material patch and upscale/dither pass
  - [x] 4.1 Implement `src/scene/materials/psx-material.ts`
    - `psxUniforms` (shared `uSnapRes` object), `SNAP_CHUNK`, and `makePsxMaterial(params)` exactly as in the design: `MeshLambertMaterial` with `fog: true`, `onBeforeCompile` adding the uniform declaration and replacing `#include <project_vertex>`, `GS_SNAP` defined only when `FEATURES.snap`, and one `customProgramCacheKey` for every scene material. The patch throws if either include string is missing, so a silent no-op `.replace` cannot ship.
    - _Requirements: 8.3, 8.6, 15.1_
  - [x] 4.2 Implement `src/scene/materials/upscale.ts`
    - The quad vertex and fragment GLSL from the design (`texelFetch`, the 16-entry Bayer table, `toSrgb`, `floor(… * 31.0 + t) / 31.0`), `makeUpscaleMaterial(rtTexture)` (`ShaderMaterial` with `tScene` and `uRes`, `depthTest: false`, `depthWrite: false`, `toneMapped: false`), `makePostScene()` (orthographic camera and a 2×2 plane with `frustumCulled = false`), `RENDER_TARGET_OPTIONS` (`NearestFilter` both ways, `generateMipmaps: false`, `SRGBColorSpace`, depth buffer on, `samples: 0`) and `makeRenderTarget(w, h)`, the factory passed to `buildSceneResources`.
    - _Requirements: 8.1, 8.2, 8.4_
  - [x] 4.3 Shader-string guard test `src/scene/materials/psx-material.test.ts`
    - `ShaderLib.lambert.vertexShader` contains `#include <common>` and `#include <project_vertex>` exactly once each (guards the string patch against a three update).
    - Calling `onBeforeCompile` on `{ vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader, uniforms: {}, defines: {} }` yields a source with `uniform vec2 uSnapRes;`, `#ifdef GS_SNAP` and `floor(ndc * grid + 0.5)`; `shader.uniforms.uSnapRes` is the shared `psxUniforms.uSnapRes` object; `GS_SNAP` is defined when `FEATURES.snap` is true.
    - `customProgramCacheKey()` is identical for every material `makePsxMaterial` returns; `fog` is true.
    - _Requirements: 8.3, 8.6, 13.1, 15.1_
  - [x] 4.4 Example tests in `src/scene/materials/upscale.test.ts`
    - The fragment shader samples only with `texelFetch` (no `texture(` or `texture2D(`); the Bayer table is the standard 4×4 matrix (a permutation of 0–15); quantisation uses 31 steps (5 bits per channel); the material has no time-like uniform, so the dither cannot animate; `RENDER_TARGET_OPTIONS` and the material flags are as in 4.2.
    - _Requirements: 8.1, 8.2, 8.4_
  - [x] 4.5 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 12.4_

- [x] 5. Scene graph, lights and cameras
  - [x] 5.1 Complete `src/scene/look.ts`
    - Colours, light intensities, positions, fog (`0x050607`, 6, 24), clear colour, the motor amber `#ff7a26`, selectable-part albedo ≥ 0.35 against walls and floor ≤ 0.08, and an emissive floor of 0.04 on selectable parts. No value here carries evidence.
    - _Requirements: 3.1, 5.5, 8.3_
  - [x] 5.2 Implement `src/scene/geometry/builders.ts`
    - `buildGeometries()`: one merged `BufferGeometry` per draw group for rows 1–21 of the design's scene-graph table (static parts merged with `mergeGeometries` from `three/addons/utils/BufferGeometryUtils.js`), the seven hit-proxy boxes from `WITNESS_PARTS`, and the 1×8 belt stripe `DataTexture` with `NearestFilter` and no mipmaps.
    - Primitives only: no human figure or body part, no foreign object or jam point, no text, sprite, canvas texture or signage.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.6, 8.4_
  - [x] 5.3 Implement `src/scene/resources.ts`
    - `buildSceneResources(makeTarget)`: meshes with `makePsxMaterial`, the beacon cones (additive, `depthWrite: false`), the focus outline (`LineSegments` of `EdgesGeometry`, `LineBasicMaterial` `#e8f6ff`), the selected marker (4-segment cone), hit proxies with `material.visible = false`, the four lights of the design's Lights table (no shadows), `Fog`, the post scene from 4.2, the render target from `makeTarget`, and one registration list of every disposable.
    - `applyFrame(res, frame, camera)`: belt `map.offset.x`, encoder rotation, motor emissive and light from the glow level, tube emissive, ambient `0.10 + 0.30 × lightsLevel`, overhead `1.6 × lightsLevel × flicker`, beacon lamp, spot and cones from the beacon level, sweep and angle, ink-line `visible` from `notes`, outline and marker placement; the camera: preset pose, `lookAt`, `fov`, `setViewOffset` for a non-zero shake, else `clearViewOffset`, then `updateProjectionMatrix`. Only uniforms, intensities, transforms and `visible` change.
    - `resizeResources(res, cssW, cssH)`: `internalSize`, `target.setSize`, `psxUniforms.uSnapRes` and the quad's `uRes`; nothing is created. `disposeAll(res)` disposes every registered item.
    - _Requirements: 1.5, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 8.1, 8.5, 8.6, 10.2_
  - [x] 5.4 Example tests in `src/scene/resources.test.ts`
    - Budget: visible meshes (draw calls) ≤ 30 including the quad, triangle sum ≤ 3000, exactly 4 lights, no light or mesh with `castShadow`; every texture ≤ 256×256 with `NearestFilter` and `generateMipmaps` false; total texture bytes far below 2 MB.
    - Content: the mesh count equals the design's table; no `Sprite`, `CanvasTexture` or text geometry.
    - `applyFrame` over 500 random frames changes no `material.version`, creates no geometry or material, and never changes a light's `visible`; ink lines follow `notes`; the beacon cones are hidden at level 0; with the lights channel at 0, the ambient intensity is 0.10 and the overhead 0.
    - `resizeResources` calls `setSize` and creates no target; `disposeAll` calls `dispose` on every registered resource (spies).
    - _Requirements: 1.5, 3.2, 3.3, 3.4, 3.6, 5.4, 5.5, 5.6, 8.4, 8.6, 10.2, 17.4_
  - [x] 5.5 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 12.4_

- [x] 6. CanvasContent frame callback, frame-loop rules and visibility pausing
  - [x] 6.1 Implement `src/scene/health/frameloop.ts`
    - `frameloopFor({ visible, animating, busy }) = !visible ? 'never' : (animating || busy) ? 'always' : 'demand'`.
    - _Requirements: 10.3, 10.4_
  - [x] 6.2 Extend property test P7 in `src/scene/mapping.pbt.test.ts`
    - Second part: for all inputs, `frameloopFor` returns `'never'` when not visible, else `'always'` exactly when `animating || busy`; with `animating` from `toVisualParams(m)` for arbitrary Models.
    - _Requirements: 10.3, 10.4, 10.6_
  - [x] 6.3 Create the `Scene.tsx` shell and `src/scene/scene.css`
    - `Scene({ model, onSelectWitness })`: root `div` (`width: 100%`), canvas area (`aspect-ratio: 16 / 9; max-height: min(45vh, 480px)`, fog-colour background) wrapped in `aria-hidden="true"`, and `<Canvas flat dpr={[1, 2]} gl={{ antialias: false, alpha: false, stencil: false, powerPreference: 'default', failIfMajorPerformanceCaveat: true }}>` per S5. Stores `toVisualParams(model)` in a ref and calls `invalidate()` on each Model change (S11); the r3f tree does not re-render on Model changes.
    - Takes no focus on mount and adds no `document` or `window` key listener. Nothing over the 2D panels blocks input while loading. Group 8 adds the robustness paths; nothing reaches this component until task 9.2.
    - _Requirements: 1.3, 1.4, 2.1, 7.6, 10.5, 11.6_
  - [x] 6.4 Implement `src/scene/CanvasContent.tsx`
    - Builds resources once (state initializer) with `makeRenderTarget`; calls `onModel` on each new params ref value; the priority-1 `useFrame` callback exactly as in the design (`stepAnimator`, `applyFrame`, render into the target, render the post scene to the canvas, inside `try/catch` that queues `onFail('frame-error')` with `queueMicrotask`, never `setState` in the loop).
    - Resize effect on r3f `size` → `resizeResources` and one `invalidate`; frame-loop effect → `setFrameloop(frameloopFor(…))`; a governor or camera `wakeAt` schedules one `setTimeout(invalidate)`, cleared on unmount; cleanup calls `disposeAll`.
    - _Requirements: 1.5, 2.1, 8.1, 8.5, 8.6, 9.4, 10.3, 10.5_
  - [x] 6.5 Implement visibility pausing in `src/scene/health/use-visible.ts`
    - `useVisible(rootRef)`: `document.visibilityState === 'visible'` (`visibilitychange`) and an `IntersectionObserver` on the root with threshold 0; listeners removed on unmount. `CanvasContent` feeds it to `frameloopFor`, so hidden or off-screen means `'never'`; becoming visible invalidates once. A small addition to the design's module layout.
    - _Requirements: 10.4_
  - [x] 6.6 Source-rule test `src/scene/source-rules.test.ts`
    - Every non-test scene file: no `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `localStorage`, `sessionStorage`, `indexedDB`, `location`, `document.cookie`, `dangerouslySetInnerHTML`, `innerHTML` or `http(s)://` URL; `console.` only in `health/dev-log.ts` (task 8.4; the test lists it as the only allowed file).
    - The pure modules (`constants`, `look`, `mapping`, `animation`, `transitions`, `animator`, `witness-parts`, `picking`, `pipeline/internal-size`, `health/frameloop`, `health/fps-monitor`, `health/session`, `geometry/builders`, `materials/*`, `resources`): no `performance`, `Date`, `Math.random`, `window`, `document` or `requestAnimationFrame`, and no import of `react`, `@react-three/fiber` or `WebGLRenderer`. The test lists files that do not exist yet as pending, so it can land now.
    - _Requirements: 2.2, 2.3, 11.7, 13.1_
  - [x] 6.7 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 12.4_

- [x] 7. Witness_List overlay, selection and focus
  - [x] 7.1 Implement `src/scene/WitnessList.tsx` and render it from `Scene`
    - `role="toolbar"`, `aria-label="Scene witnesses"`, `aria-orientation="horizontal"`; seven `<button type="button">` in `PART_ORDER`, labelled "<Model name>, <part label>", `aria-pressed` only on the selected witness, roving `tabindex` (selected witness, else the first); ArrowRight/ArrowDown and ArrowLeft/ArrowUp with wrap-around, Home and End, Enter and Space through the native `click`; keys handled only in the toolbar's `onKeyDown`. Activation calls `onSelectWitness` once and keeps focus on the button. Focus and blur report the focused witness to `Scene`; `data-hover` marks the hovered part's button.
    - `scene.css`: buttons at least 24×24 CSS px, `:focus-visible { outline: 2px solid var(--gs-focus, #6ad8ff); outline-offset: 2px }`, `data-hover` as underline plus a 1 px border.
    - Not rendered in the cold-open phase.
    - _Requirements: 1.4, 2.3, 7.3, 7.5, 7.7, 7.8_
  - [x] 7.2 Add hit proxies and pointer handlers in `CanvasContent.tsx`
    - Handlers only on the seven proxies: `onClick` stops propagation and calls `onSelectWitness(selectTarget(params, w))` once when it is non-null; no `onPointerMissed`; `onPointerOver`/`onPointerOut` set `hovered`, set `gl.domElement.style.cursor` to `pointer` or `''`, and report the hovered witness to `Scene`. No proxies are mounted in the cold-open phase.
    - The root's `onMouseDown` calls `preventDefault()` so a canvas click does not blur the focused element.
    - _Requirements: 7.2, 7.4, 7.8, 15.4_
  - [x] 7.3 Wire the focus outline and selected marker
    - The outline goes on `outlineTarget(focused, hovered)`'s hit box; the marker sits at `markerAt` of `selectedPart` and is hidden when null; both are separate shapes (box edges, near-white, versus an amber pyramid) and differ in shape and brightness. Hover, focus and selection changes invalidate a demand frame.
    - _Requirements: 5.7, 7.4_
  - [x] 7.4 Implement `src/scene/health/focus-fallback.ts`
    - `moveFocusToWitnessPanel(witness)`: returns without a query unless `isWitness(witness)`; otherwise `document.querySelector('[data-gs-witness="<witness>"]')` and `focus()` if it is an `HTMLElement`; if nothing matches, focus is left to the browser (confirmed interpretation 4, replacing the label-text match).
    - _Requirements: 11.5_
  - [x] 7.5 DOM test `src/scene/WitnessList.test.ts` (`// @vitest-environment jsdom`)
    - Seven buttons in order with "name, part" labels; one tab stop; arrows with wrap-around, Home and End; Enter and Space each call `onSelectWitness` exactly once with the right witness; `aria-pressed` only on the selected one; focus stays on the activated button; `data-hover` follows the hover prop; nothing rendered in the cold-open phase; no `keydown` listener added to `document` or `window` (spy).
    - 17.3 is Should, but this test runs here because it is the only automated check of Must 7.3, 7.5 and 7.8.
    - _Requirements: 1.4, 7.3, 7.5, 7.8, 17.3_
  - [x] 7.6 DOM test `src/scene/health/focus-fallback.test.ts` (`// @vitest-environment jsdom`)
    - An element with `data-gs-witness="belt"` receives focus for `'belt'`; with no match, `document.activeElement` is unchanged; a non-witness string makes no query (spy on `querySelector`).
    - _Requirements: 11.5_
  - [x] 7.7 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 12.4_

- [x] 8. Robustness: WebGL 2 check, context loss, error boundary, low-fps monitor, session-off
  - [x] 8.1 Implement `src/scene/health/session.ts` with example tests `src/scene/health/session.test.ts`
    - Module-level `sessionDisabled` flag with `isSessionDisabled()` and `disableForSession()` (S8). Tests use `vi.resetModules()` and a fresh dynamic import per case: false at first, true after `disableForSession()`, and it stays true.
    - _Requirements: 11.1, 11.2, 11.3, 11.4_
  - [x] 8.2 Implement `src/scene/health/webgl2.ts`
    - `probeWebGL2()`: `getContext('webgl2', { failIfMajorPerformanceCaveat: true })` on a detached canvas inside `try/catch`, then `WEBGL_lose_context.loseContext()` to free it; result cached for the session. Returns false when the context is null or anything throws.
    - _Requirements: 11.1_
  - [x] 8.3 Implement `src/scene/health/fps-monitor.ts` with example tests `src/scene/health/fps-monitor.test.ts`
    - `initFps()`, `stepFps(state, nowMs)`, `pauseFps(state)` returning `'ok' | 'measuring' | 'too-slow'`: ignore the first 2000 ms, count frames over 5000 ms, reset to warm-up on a gap > 250 ms or a pause, one verdict per mount, no measuring after `'ok'`.
    - Tests: 30 fps → `'ok'`; 20 fps → `'too-slow'`; a 300 ms gap resets; frames in the first 2000 ms are ignored; a pause resets.
    - _Requirements: 11.4_
  - [x] 8.4 Implement `src/scene/SceneBoundary.tsx` and `src/scene/health/dev-log.ts`
    - `SceneBoundary`: class error boundary whose `componentDidCatch` calls `onFail('render-error')` and which renders an empty fragment after an error.
    - `devLog(reason)`: logs the reason code only, and only when `import.meta.env.DEV`; never Model contents.
    - _Requirements: 11.3, 11.7_
  - [x] 8.5 Add the context-loss listener and fps feeding in `CanvasContent.tsx`
    - A `webglcontextlost` listener on `gl.domElement` (added in an effect, removed in its cleanup) calls `onFail('context-lost')`, unless the `unmounting` ref from `Scene` is set (r3f's own release on unmount).
    - The frame callback feeds `stepFps` only while the frame loop is `'always'` and the scene is visible; switching away calls `pauseFps`; `'too-slow'` calls `onFail('too-slow')`.
    - _Requirements: 11.2, 11.4_
  - [x] 8.6 Complete the robustness paths in `Scene.tsx`
    - Render an empty fragment when `isSessionDisabled()`; render no canvas when `probeWebGL2()` is false (disabling the session); `SceneBoundary` around `<Canvas>`; set the `unmounting` ref first in the effect cleanup.
    - `failOnce(reason)`: `disableForSession()`; if `document.activeElement` is inside the Witness_List, `moveFocusToWitnessPanel(model.selectedWitness)`; set `failed`, which renders an empty fragment and unmounts the canvas; `devLog(reason)`. No message, dialog or notice. Runs once per mount.
    - _Requirements: 1.4, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7_
  - [x] 8.7 DOM test `src/scene/Scene.test.ts` (`// @vitest-environment jsdom`)
    - With `vi.mock('./health/webgl2')` returning false: nothing is rendered, no `canvas` element exists, `onSelectWitness` is never called, and the session is disabled.
    - With the probe returning true and `vi.mock('@react-three/fiber')` replacing `Canvas` with a plain `div` (and `vi.mock('./CanvasContent')`): the canvas wrapper has `aria-hidden="true"`; the Witness_List is present in the investigation phase and absent in the cold-open phase; mounting does not change `document.activeElement`; no `keydown` listener is added to `document` or `window`.
    - Failure: a mocked `CanvasContent` that throws makes `SceneBoundary` call `failOnce`; the scene renders nothing afterwards and on a later mount; if focus was in the Witness_List it moves to the `[data-gs-witness]` element of the selected witness; sibling DOM outside the scene is untouched. Each case uses `vi.resetModules()` so session state does not leak.
    - _Requirements: 1.4, 7.6, 7.8, 11.1, 11.3, 11.5_
  - [x] 8.8 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 12.4_

- [x] 9. Scene entry and integration with `SceneSlot`
  - [x] 9.1 Switch `src/scene/model.ts` to the published `src/ui/scene-model.ts`
    - Precondition: `src/ui/scene-model.ts` exists and exports `SceneFlags`, `SceneViewModel`, `SceneProps` and `deriveSceneViewModel` (`investigation-ui` task 11.1). If it does not, stop here, keep the local double, and report to the user.
    - Replace the double with `export type { SceneFlags, SceneViewModel, SceneProps } from '../ui/scene-model';`. If a published field name or type differs from the double, follow the published file (A2): update `mapping.ts`, `test-support/arbitraries.ts` and the affected tests, and update the design's "Consumed interface" block to match. Never edit `src/ui`.
    - _Requirements: 1.1, 2.1_
  - [x] 9.2 Create `src/scene/index.tsx`
    - `export { Scene } from './Scene';` only, with `Scene` typed `(props: SceneProps) => JSX.Element`. No default export.
    - _Requirements: 1.1_
  - [x] 9.3 Check the integration with `SceneSlot` (no `src/ui` edits)
    - Confirm `src/ui/panels/SceneSlot.tsx` discovers `../scene/index.tsx` with `import.meta.glob`, wraps the named `Scene` with `React.lazy`, and renders only after its own WebGL 2 check (D10, D11). If it does not, stop and report to the user.
    - Run `investigation-ui`'s `SceneSlot` tests and the full suite; P11 still passes with the real glob. The 2D Witness_Panel stays complete.
    - Check that the UI's 2D witness radios carry `data-gs-witness="<witness>"` (interpretation 4). If they do not, report it to the user as an open `investigation-ui` item; until it lands, the fallback leaves focus to the browser, which 11.5 allows only as a stopgap.
    - _Requirements: 1.2, 7.7, 11.5, 11.6_
  - [x] 9.4 Contract example test `src/scene/model-contract.test.ts`
    - Uses the D16 test allowance: the default-seed ledger from `runCase('case-1', CASE_1_DEFAULT_SEED)` built once at file scope and the real `deriveSceneViewModel`. Through `toVisualParams`: beacon dark at 379 and lit at 380; lights on at 604 and off at 605; belt rate at 371 lower than at 370; clipboard blank at 339 and written at 340; phase `cold-open` → not selectable.
    - _Requirements: 2.1, 5.10_
  - [x] 9.5 Build with the real scene chunk and inspect the chunk list
    - `npm run build` passes, including `check-bundle` on the real `three` and fiber chunk. If check-bundle flags `AQ. key pattern` there, stop and report as in task 1.7.
    - Manual chunk check (12.2, D15): find the entry chunk from `dist/index.html` and its static imports (`<link rel="modulepreload">` and the entry's top-level `import` statements); none contains `WebGLRenderer`, `@react-three` or code from `src/scene`. List the lazy chunks that do. Give the chunk list and gzip sizes to the user for `docs/kiro-log.md`. Delete `dist/`.
    - _Requirements: 1.2, 12.2, 12.4, 12.7_
  - [x] 9.6 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 12.4_

- [ ] 10. Should items (optional)
  - Every sub-task in this group is optional (`*`) and Should priority. The requirements' cut order is 4 → 15.3 → 15.2 → 17 → 16 → 15.1 → 6; the tasks below are listed in that order, so if time is short, implement from the bottom upward. Requirement 4 is not built (S7) and 15.5 is not built (S8). Every optional task keeps every Must test and property green.
  - [ ]* 10.1 Cold-open drift checks (optional, Should 15.3)
    - Status: automated part done (`animation.test.ts`, "cold-open drift"). OPEN, needs eyes on a GPU: tune `DRIFT_M` by eye. Steps: run `npm run build; npx vite preview`, open the case with the cold open rendering the scene (case already loaded), watch 30 s: the wide view should sway slowly and never feel like shake. If it reads as too strong or too weak, change `DRIFT_M` (at most 0.25; the test caps drift at 0.5 m per 10 s) and re-run `npm test`. Left unchecked until you report.
    - Add to `src/scene/animation.test.ts`: over any 10 s window, the drift displacement is at most 0.5 m, drift is zero under Reduced_Motion and outside the cold-open preset, and drift adds no shake. Tune `DRIFT_M` by eye during the manual check. Cut: `FEATURES.drift = false`.
    - _Requirements: 15.3_
  - [ ]* 10.2 Flicker tuning (optional, Should 15.2)
    - Status: automated part done (P6 runs with `FEATURES.flicker` true; `mapping.test.ts` "flicker (15.2)"). OPEN, needs eyes: in the preview at 01:50:00 watch the overhead light for 15 s; two brief dips (120 ms each, per 7 s) are expected and should read as a flicker, not a flash. Left unchecked until you report.
    - Confirm P6 runs with `FEATURES.flicker` true and add a `mapping.test.ts` case that `flickerDepth` is 0 while `lightsOn` is false or under Reduced_Motion. Look at the flicker in the manual check. Cut: `FEATURES.flicker = false`.
    - _Requirements: 15.2_
  - [x]* 10.3 Threshold cross-check `src/scene/thresholds.test.ts` (optional, Should 17.1)
    - `TMP_IN_BAND_MAX === CASE_1_BANDS.TMP[1]` and `VIB_IN_BAND_MAX === CASE_1_BANDS.VIB[1]`, importing `CASE_1_BANDS` from `src/data/cases/case-1/scenario` under D16.
    - _Requirements: 17.1_
  - [x]* 10.4 Property test P13 in `src/scene/truncation.pbt.test.ts` (optional, Should 17.2)
    - For c in [0, 900] (`numRuns` 50), `toVisualParams(deriveSceneViewModel(L, c, f))` deep-equals the same on `ledgerFromEntries(L.visibleAt(c), L.wireTapAt(c))`, with L built once per file by `runCase('case-1', CASE_1_DEFAULT_SEED)`. Needs task 9.1.
    - _Requirements: 2.6, 17.2_
  - [ ]* 10.5 Quality budgets (optional, Should 16)
    - Status: measured on the build of task 9.5. Scene chunk 946.59 kB / 252.86 kB gzip (+ 0.37 kB gzip CSS) = 253.2 kB gzip, within 300 KB. `public/assets/scene/` is empty. Entry chunk 105.54 kB gzip with `src/scene/index.tsx`, 105.04 kB gzip without it (growth 0.50 kB, within 1 KB). OPEN, needs Chrome on the reference laptop: hold ArrowRight on the Scrubber with the scene visible, record a Performance trace (DevTools, Performance, Record, 5 s), and check that at least 95% of frames are 16.7 ms or less (Frames lane summary). Left unchecked until you report.
    - From the build of task 9.5 or 11.1: scene lazy chunks together ≤ 300 KB gzip; `public/assets/scene/` empty or ≤ 500 KB; entry chunk growth ≤ 1 KB gzip against a build with `src/scene/index.tsx` absent (build once on a scratch branch or with the file moved out temporarily, then restore it). Chrome performance trace while holding an arrow key on the Scrubber with the scene visible: ≥ 95% of frames ≤ 16.7 ms. Give the numbers to the user for `docs/kiro-log.md`.
    - _Requirements: 16.1, 16.2, 16.3, 16.4_
  - [ ]* 10.6 Hover polish (optional, Should 15.4)
    - Status: automated coverage exists (`WitnessList.test.ts` data-hover; `scene.css` pointer cursor and `[data-hover]` style). OPEN, needs eyes: in the preview, move the pointer over each of the seven parts; the cursor becomes a pointer and the matching Witness_List button shows the hover style. Left unchecked until you report.
    - Built in task 7.2. Confirm in the manual check that the cursor becomes a pointer over each part and the matching Witness_List button shows `data-hover`. Cut: drop the cursor style and `data-hover` lines.
    - _Requirements: 15.4_
  - [ ]* 10.7 Vertex snapping tuning (optional, Should 15.1)
    - Status: automated coverage exists (task 4.3, both `FEATURES.snap` values). OPEN, needs a GPU and eyes: in the preview, scrub across 01:56:11 to 01:56:40 and confirm the wobble appears only while the belt or camera moves. Then enable "Emulate CSS prefers-reduced-motion" in DevTools, Rendering, and confirm the still scene does not shimmer. Left unchecked until you report.
    - Confirm by eye that snapping gives the wobble only while something moves, and that the still scene under Reduced_Motion does not shimmer. Cut: `FEATURES.snap = false` (task 4.3 covers both values of the cache key and define).
    - _Requirements: 15.1_
  - [ ]* 10.8 Cold-open preset (optional, Should 6)
    - Status: automated part done (`mapping.test.ts` "cold-open preset", `animator.test.ts` "cold-open to investigation"). OPEN, needs eyes: confirm the cold open is a wide dark view with the beacon, appears only when the case was already loaded when `SceneSlot` first rendered, and that dismissing the UI Cold_Open is not delayed. Left unchecked until you report.
    - Add to `src/scene/mapping.test.ts` and `src/scene/animator.test.ts`: phase `cold-open` selects the cold-open preset with no selectable part (6.2); a phase change to `investigation` moves over 800 ms (≤ 1 s) or cuts under Reduced_Motion (6.3); the cold-open state adds no text (6.4). In the manual check, confirm the cold open is a wide dark view with the beacon, appears only when `SceneSlot` renders it (D12), and that dismissing the UI's Cold_Open is not delayed (6.5, 6.6). Cut: `FEATURES.coldOpenPreset = false` and `FEATURES.drift = false`; the scene then uses the investigation preset in both phases (5.11).
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_
  - [x] 10.9 Checkpoint (only if any task in this group was done): run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 12.4_

- [ ] 11. Final verification
  - [x] 11.1 Run the full gate
    - `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, and `npm run build` (including `check-bundle`) all pass. Confirm `public/assets/scene/` is absent or empty (S7), so no `CREDITS.md` is needed (3.5); if any file was added there, `CREDITS.md` lists each file with pack, author, URL and CC0. Repeat the chunk check of task 9.5 on this build. Delete `dist/`.
    - _Requirements: 3.5, 12.2, 12.4, 12.7_
  - [ ] 11.2 Manual visual check (steps for the user to run and report)
    - Status (2026-11-22, Chrome via browser automation, WebGL 2 available, production preview): passes for steps 2 (belt, beacon dark at 01:56:19 and lit at 01:56:20, motor glow strong at 02:00:04, lights on at 02:00:04 and out at 02:00:05, clipboard blank at 01:55:39 and written at 01:55:40, no text in the 3D view), 3 (cold open stays 2D when the case loads after first render), 4 (clicking the belt selects The Belt, asks for testimony and leaves focus in place), 6 (Reduce effects: two frames 1 s apart are identical), and 10 (forced context loss: canvas removed silently, 2D layer works, focus moved from the Witness_List to the selected witness radio per 11.5, scene stays off after replaying the cold open). Visual note: the machinery sits right of centre with empty floor on the left, and at 02:01:00 the wall note and clipboard are hard to make out (step 5). OPEN: steps 5, 7, 8, 9, 11 need a human or DevTools panels.
    1. On the reference laptop (A1: Iris Xe or Radeon 680M class, current Chrome, 1920×1080), run `npm run build && npx vite preview` and open the printed URL. Note the date, Chrome version and GPU (`chrome://gpu`).
    2. Open the case file. Using the Scrubber, check these cursors (cursor 0 is 01:50:00, 660 is 02:01:00): at 01:50:00 (0) the belt moves, no glow, lights on, beacon dark; at 01:56:10 (370) the belt moves; at 01:56:11 (371) it is slower and shake is visible; at 01:56:19 (379) the beacon is dark and at 01:56:20 (380) it is lit and turning; glow rises after about 01:56:40 and is strong near 02:00:04; at 02:00:04 (604) the lights are on and at 02:00:05 (605) they go out within half a second; at 01:55:39 (339) the clipboard is blank and at 01:55:40 (340) written; the wall note is written throughout. No text, number or time appears in the 3D view, and no person, foreign object or signage is visible.
    3. If the cold open renders the scene (ledger already loaded): a wide dark view with the beacon turning and no witness list, and dismissing it is not delayed. Otherwise the cold open stays 2D.
    4. Click every part, then use the Witness_List with Tab, the arrow keys, Home, End, Enter and Space: one testimony per activation, focus stays where it was, an outline shows on focus or hover, and a separate marker shows on the selection. Clicking empty space does nothing.
    5. At 02:01:00 (660) with the lights out, confirm each of the seven parts can be told apart from its background.
    6. In DevTools → Rendering, turn on "Emulate CSS prefers-reduced-motion": the scene is still (belt, shake, beacon rotation and flicker stopped; beacon steady), and the Performance panel shows no frames while idle.
    7. Watch 10 s around 01:56:20 and 02:00:05, then scrub back and forth across 02:00:05 quickly: no more than three flashes in any one second.
    8. Draw calls and triangles: with the Spector.js extension, or a temporary uncommitted `import.meta.env.DEV` hook that exposes the renderer in `npm run dev`, read `renderer.info.render.calls` (≤ 60) and `.triangles` (≤ 10 000). Remove the hook afterwards.
    9. Performance panel while holding an arrow key on the Scrubber: no main-thread task longer than 4 ms comes from a scene Model update.
    10. Context loss: in the console, run `document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()` on the scene canvas. The scene disappears with no message, the 2D layer keeps working, focus moves to the 2D witness if it was in the Witness_List, and the scene does not come back after returning to and leaving the cold open.
    11. Restart Chrome with `--disable-webgl` (or turn off "Use graphics acceleration when available"): no scene appears, and the case is solvable from the 2D panels.
    12. Give the results to whoever holds `docs/kiro-log.md` to record with date, browser and GPU.
    - _Requirements: 1.3, 3.1, 3.3, 3.4, 5.5, 7.2, 7.4, 7.7, 8.1, 8.2, 9.1, 9.3, 9.4, 10.1, 10.2, 10.5, 11.1, 11.2, 11.5, 11.6, 14.1, 14.2, 14.3_
  - [x] 11.3 Review coverage and close the spec
    - Confirm each requirement and property in the tables below has a passing test or a recorded manual result, check the 2.7 correspondence table in `design.md` against `mapping.ts` (every evidence-bearing field maps to one Model field), report any open item (for example a missing `data-gs-witness` or a check-bundle finding) to the user, and mark the spec complete.
    - _Requirements: 2.6, 2.7, 14.3_

## Correctness property coverage

| Property | Task | Test file | numRuns |
|---|---|---|---|
| P1 Time independence | 2.11 | `src/scene/mapping.pbt.test.ts` | 200 |
| P2 Purity | 2.11 | `src/scene/mapping.pbt.test.ts` | 200 |
| P3 Totality | 2.12 | `src/scene/mapping.pbt.test.ts` | 200 |
| P4 Monotonicity | 2.12 | `src/scene/mapping.pbt.test.ts` | 200 |
| P5 Reduced motion | 2.13 | `src/scene/mapping.pbt.test.ts` | 200 |
| P6 Flash safety, fixed Model | 2.14 | `src/scene/animation.pbt.test.ts` | 200 |
| P7 Frame-loop flag | 2.13 (flag), 6.2 (`frameloopFor`) | `src/scene/mapping.pbt.test.ts` | 200 |
| P8 Governor no-future | 2.15 | `src/scene/transitions.pbt.test.ts` | 200 |
| P9 Governor flash safety | 2.16 | `src/scene/transitions.pbt.test.ts` | 300 |
| P10 Governor latency | 2.16 | `src/scene/transitions.pbt.test.ts` | 200 |
| P11 Import boundary | 1.6 | `src/scene/imports.test.ts` | example test over all files |
| P12 Witness parts | 3.4 | `src/scene/witness-parts.test.ts` | example test |
| P13 Truncation through the mapping (Should) | 10.4 (optional) | `src/scene/truncation.pbt.test.ts` | 50 |
| P14 Internal size | 3.2 | `src/scene/pipeline/internal-size.pbt.test.ts` | 200 |

## Requirement coverage

Must requirements:

| Requirement | Tasks |
|---|---|
| 1.1 | 2.1, 9.1, 9.2 |
| 1.2 | 1.6, 9.3, 9.5 |
| 1.3 | 6.3, 11.2 |
| 1.4 | 6.3, 7.1, 7.5, 8.6, 8.7 |
| 1.5 | 5.3, 5.4, 6.4 |
| 2.1 | 2.1, 2.3, 6.3, 6.4, 9.1, 9.4 |
| 2.2 | 1.6, 6.6 |
| 2.3 | 2.3, 6.6, 7.1 |
| 2.4 | 2.9, 2.11 |
| 2.5 | 2.11 |
| 2.6 | 2.7, 2.15, 11.3 (composition: 1.6, 2.11, 2.12, 2.15; end to end by optional 10.4) |
| 2.7 | 2.3, 11.3 |
| 3.1 | 5.1, 5.2, 11.2 |
| 3.2 | 5.2, 5.4 |
| 3.3 | 5.2, 5.4, 11.2 |
| 3.4 | 5.2, 5.4, 11.2 |
| 3.5 | 11.1 |
| 3.6 | 3.4, 5.2, 5.4 |
| 5.1 | 2.2, 2.3, 2.4, 2.12, 5.3 |
| 5.2 | 2.2, 2.3, 2.4, 2.12, 5.3 |
| 5.3 | 2.2, 2.3, 2.4, 2.5, 2.6, 2.12, 5.3 |
| 5.4 | 2.3, 2.4, 5.3, 5.4 |
| 5.5 | 2.3, 2.7, 2.8, 2.16, 5.1, 5.3, 5.4, 11.2 |
| 5.6 | 2.3, 2.4, 5.3, 5.4 |
| 5.7 | 2.3, 2.4, 5.3, 7.3 |
| 5.8 | 2.12 |
| 5.9 | 2.12 |
| 5.10 | 2.4, 9.4 |
| 5.11 | 2.3, 2.4 |
| 7.1 | 3.3, 3.4 |
| 7.2 | 3.5, 3.6, 7.2, 11.2 |
| 7.3 | 3.3, 7.1, 7.5 |
| 7.4 | 3.5, 3.6, 7.2, 7.3, 11.2 |
| 7.5 | 7.1, 7.5 |
| 7.6 | 6.3, 8.7 |
| 7.7 | 7.1, 9.3, 11.2 |
| 7.8 | 2.3, 2.4, 3.5, 3.6, 7.1, 7.2, 7.5, 8.7 |
| 8.1 | 3.1, 3.2, 4.2, 4.4, 5.3, 6.4, 11.2 |
| 8.2 | 4.2, 4.4, 11.2 |
| 8.3 | 4.1, 4.3, 5.1 |
| 8.4 | 4.2, 4.4, 5.2, 5.4 |
| 8.5 | 3.1, 3.2, 5.3, 6.4 |
| 8.6 | 4.1, 4.3, 5.3, 5.4, 6.4 |
| 9.1 | 2.7, 2.8, 2.14, 2.16, 11.2 |
| 9.2 | 2.2, 2.5, 2.6, 2.14 |
| 9.3 | 2.3, 2.5, 2.6, 2.7, 2.8, 2.9, 2.13, 11.2 |
| 9.4 | 2.13, 6.4, 11.2 |
| 9.5 | 2.13 |
| 9.6 | 2.10, 2.14, 2.16 |
| 10.1 | 11.2 |
| 10.2 | 2.2, 5.3, 5.4, 11.2 |
| 10.3 | 2.3, 2.9, 2.13, 6.1, 6.2, 6.4 |
| 10.4 | 6.1, 6.2, 6.5 |
| 10.5 | 6.3, 6.4, 11.2 |
| 10.6 | 2.13, 6.2 |
| 11.1 | 8.1, 8.2, 8.6, 8.7, 11.2 |
| 11.2 | 8.1, 8.5, 8.6, 11.2 |
| 11.3 | 8.1, 8.4, 8.6, 8.7 (asset failures: none possible, S7) |
| 11.4 | 8.1, 8.3, 8.5, 8.6 |
| 11.5 | 7.4, 7.6, 8.6, 8.7, 9.3, 11.2 |
| 11.6 | 6.3, 8.6, 9.3, 11.2 |
| 11.7 | 6.6, 8.4, 8.6 |
| 12.1 | 1.1, 1.2 |
| 12.2 | 1.6 (static part), 9.5, 11.1 |
| 12.3 | 1.4, 1.5, 1.6 |
| 12.4 | 1.7, 1.8, 9.5, 11.1, every checkpoint |
| 12.5 | 1.1, 1.2, 1.3 |
| 12.6 | 1.4, 1.5 |
| 12.7 | 1.7, 9.5, 11.1 |
| 13.1 | 4.3, 6.6 |
| 13.2 | 2.4 |
| 13.3 | 2.10, 2.11, 2.12, 2.13, 2.14, 2.15, 2.16 |
| 13.4 | 1.6 |
| 13.5 | 1.6 |
| 13.6 | 3.4 |
| 14.1 | 11.2 |
| 14.2 | 11.2 |
| 14.3 | 11.2, 11.3 |

Should requirements (optional unless noted):

| Requirement | Tasks |
|---|---|
| 4.1–4.3 | Not built (design S7: no asset files); 11.1 confirms `public/assets/scene/` is empty |
| 6.1–6.6 | 2.9 (move logic), 10.8 |
| 15.1 | 4.1, 4.3 (built behind `FEATURES.snap`), 10.7 |
| 15.2 | 2.5, 2.6, 2.14 (built behind `FEATURES.flicker`), 10.2 |
| 15.3 | 2.5 (built behind `FEATURES.drift`), 10.1 |
| 15.4 | 7.2 (built), 10.6 |
| 15.5 | Not built (design S8: the scene stays off for the session) |
| 16.1–16.4 | 10.5 |
| 17.1 | 10.3 |
| 17.2 | 10.4 |
| 17.3 | 7.5 (run as part of the Must group) |
| 17.4 | 5.4 (run as part of the Must group) |
