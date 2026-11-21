# Requirements Document: investigation-scene

## Introduction

The investigation scene is the low-poly PSX-style 3D view of Line 3 at 2 AM that sits above the 2D investigation layer. It replays the evidence at the scrub cursor (belt motion, motor glow, vibration shake, the alarm beacon, the lights dying at the trip) and doubles as a witness menu: selecting a machine part selects that witness.

The scene is optional by design. `product.md` says the full case must be solvable from the 2D panels alone and that the scene never shows anything the panels cannot. `product.md`'s build order puts this spec last, and its cut order removes "3D scene polish" before the live LLM, keeping only the cold open and the replay. This spec ships only after the 2D game (`investigation-ui`) works, before the **Dec 4, 2026** deadline, so the Must requirements are the smallest set that gives a working, safe, accessible scene. Everything else is Should and can be cut without breaking a Must.

Ground truth: `product.md` (Art direction, product rules, Scope priority), `tech.md` (3D scene stack), `structure.md` (dependency rules and ownership), `register-map.md`, `#case-1`, and Requirement 16 of `.kiro/specs/investigation-ui/requirements.md`.

### Consumed interface (read-only)

From `investigation-ui` Requirement 16 (`src/ui/scene-model.ts`, D3 of that spec):

- `SceneProps = { model: SceneViewModel; onSelectWitness(witness: Witness): void }`.
- `SceneViewModel`, produced by the pure `deriveSceneViewModel(ledger, cursor, flags)`, holds: the Cursor and its Wall_Clock_Label; the raw CUR, TMP, SPD and VIB sample values at the Cursor; the four status bits at the Cursor; `beaconOn` (torque-warning bit set); `lightsOn` (thermal-trip and E-stop bits clear); per witness, its name and whether it is silent at the Cursor; the selected witness; Reduced_Motion; and the phase (`cold-open` or `investigation`).
- `investigation-ui` 16.5 already proves that `deriveSceneViewModel` on the full Ledger deep-equals the same call on the Ledger truncated at the Cursor (scene no-future property).
- `SceneSlot` (16.8) discovers `src/scene/index.tsx` with `import.meta.glob` and wraps that module's named `Scene` export in `React.lazy` (D10). No UI file passes a loader. It renders nothing unless the module exists and a WebGL 2 context is available (D11), and renders nothing if loading fails.
- On the Cold_Open screen, `SceneSlot` renders the Scene with phase `cold-open` only when the Ledger is already loaded; otherwise the cold open stays 2D (D12).
- Activating a part calls `onSelectWitness`. `investigation-ui` then selects that witness, asks the default intent (observe) at the current Cursor, and keeps focus in the Scene (D13).

Exact field names follow `src/ui/scene-model.ts` when it is published. This spec refers to the fields by meaning.

### Verified library versions (checked 2026-11-21)

| Package | Version to use | Evidence |
|---|---|---|
| `three` | **r187** (`0.187.x`), marked Latest, released Oct 30 | https://github.com/mrdoob/three.js/releases |
| `@react-three/fiber` | **9.8.x** (9.8.2 marked Latest, Oct 15). `@react-three/fiber@9` pairs with `react@19`. Peer ranges at the v9.8.2 tag: `react` and `react-dom` `>=19 <19.4`, `three >=0.156` | https://github.com/pmndrs/react-three-fiber/releases · https://r3f.docs.pmnd.rs/getting-started/installation · https://raw.githubusercontent.com/pmndrs/react-three-fiber/v9.8.2/packages/fiber/package.json |
| `@react-three/drei` | **10.7.9** if used (Latest, Sep 25). Peers: `@react-three/fiber ^9`, `react ^19`, `three >=0.159`. Not added by default (Decision D1) | https://github.com/pmndrs/drei/releases · https://raw.githubusercontent.com/pmndrs/drei/v10.7.9/package.json |

Not used: `@react-three/fiber@10` (alpha.6, pre-release) and `@react-three/drei@11` (alpha). Fiber v10 makes the WebGPU renderer the default and needs an import from `@react-three/fiber/legacy` for custom GLSL (https://github.com/pmndrs/react-three-fiber/releases, https://r3f.docs.pmnd.rs/next/getting-started/installation).

The npm registry could not be queried from this session (the registry JSON and npmjs.com pages were not fetchable), so the versions come from the GitHub "Latest" release markers. Confirm them with `npm view` when the dependencies are installed.

### Constraints found for low-resolution render targets and custom shaders

1. **Taking over the render loop.** A `useFrame` callback with a positive priority disables r3f's automatic rendering, and the callback must then call `gl.render` itself. This is how a pass renders the scene into a small render target and then draws it to the screen (https://raw.githubusercontent.com/pmndrs/react-three-fiber/master/docs/API/hooks.mdx, "Taking over the render-loop").
2. **On-demand rendering.** `<Canvas frameloop="demand">` renders only when props change or `invalidate()` is called. Mutations made outside React (for example uniforms changed in a callback) need an explicit `invalidate()` (https://r3f.docs.pmnd.rs/advanced/scaling-performance). `frameloop` accepts `always`, `demand` and `never`, and `Canvas` has a `fallback` prop for when GL is unsupported (https://r3f.docs.pmnd.rs/api/canvas).
3. **Draw calls.** Each mesh is one draw call. The r3f docs give 1000 as an absolute maximum and "a few hundred or less" as the target (https://r3f.docs.pmnd.rs/advanced/scaling-performance). This spec's budget is far lower.
4. **Render target helper.** drei's `useFBO` only creates and disposes a `THREE.WebGLRenderTarget` (https://drei.docs.pmnd.rs/misc/fbo-use-fbo). That is a few lines of plain three, which is why drei is not needed for it.
5. **WebGL 2 only.** three's `WebGLRenderer` has not supported WebGL 1 since r163 (https://threejs.org/docs/pages/WebGLRenderer.html). A check that only finds WebGL 1 is not enough. The same page documents `forceContextLoss()` and `forceContextRestore()`, which the manual check uses to simulate context loss.
6. **Picking against a scaled image.** r3f raycasts from the canvas offset, the canvas size and the camera, and the event manager's `compute` can be overridden (https://raw.githubusercontent.com/pmndrs/react-three-fiber/master/docs/API/events.mdx). If the low-resolution image is drawn to fill the canvas at the same aspect ratio as the scene camera, default picking hits what is displayed; otherwise a custom `compute` is required.
7. **CSS upscaling.** If the design upscales with CSS instead of a full-screen quad, `image-rendering: pixelated` scales by nearest neighbour to an integer multiple and then smooths the remainder, while `crisp-edges` uses nearest neighbour throughout (https://developer.mozilla.org/en-US/docs/Web/CSS/image-rendering).
8. **Custom GLSL** (vertex snapping, dithering) works with Fiber v9's default `WebGLRenderer` through `ShaderMaterial` or `onBeforeCompile`. This is one more reason not to use Fiber v10.

## Assumptions

1. **A1 · Reference laptop.** Same as `investigation-ui` A1: a 2022-or-later laptop with Intel Iris Xe or AMD Radeon 680M class graphics, current stable Chrome, 1920×1080.
2. **A2 · Interface stability.** `SceneProps`, `SceneViewModel` and `SceneSlot` are as described in `investigation-ui` Requirement 16. If that spec's design changes them, this spec follows.
3. **A3 · React version.** The project uses `react ^19.3.1` today. Fiber 9.8.x declares `react <19.4`, so this spec pins `react` and `react-dom` to `~19.3.x` (D9). A React 19.4 install stays out until Fiber widens its range.
4. **A4 · WebGL 2 required** (constraint 5). Browsers without WebGL 2 get the 2D layer only. `SceneSlot` checks for WebGL 2 as well (D11), and the Scene checks again (11.1).
5. **A5 · No audio and no text in 3D.** The klaxon belongs to `investigation-ui` Requirement 23. The scene draws no 3D text, so it needs no font loader.
6. **A6 · Animation clock.** Animation phase (belt scroll offset, beacon angle, shake phase, flicker) uses the browser frame clock. `tech.md`'s determinism rule covers `src/sim` and `src/engine`, not `src/scene`. The animation phase carries no evidence (Requirement 2).
7. **A7 · Tests run in Node.** Vitest includes `src/**/*.test.ts` in the `node` environment today (`vite.config.ts`), so pure scene tests named `*.test.ts` and `*.pbt.test.ts` run without config changes and without WebGL.

## Decisions made (override if you disagree)

1. **D1 · No drei at first.** The only helper in view is a render target (constraint 4), which plain three covers. drei stays out unless the design names a helper it actually uses, with a one-line reason in `design.md`.
2. **D2 · Fixed camera.** One investigation viewpoint and one cold-open viewpoint. No orbit or free camera, so no controls library and no motion the player did not ask for.
3. **D3 · Humans as paper.** The Day Shift is a note pinned to the control-booth wall; The Night Watch is a clipboard on the booth desk. No human figure is modelled.
4. **D4 · Fallback means the scene goes away.** On any failure (Requirement 11), the scene unmounts and stays off for the page session. The 2D layer is already on screen, so nothing else changes and no message is shown.
5. **D5 · Visual scales are scene constants.** Full-scale and threshold values for glow, shake and belt speed are fixed constants in `src/scene`. They never depend on Ledger data. Their in-band thresholds match the `#case-1` steady-state bands (TMP ≤ 670 raw, VIB ≤ 240 raw), copied as constants because `src/scene` may not import `src/data`.
6. **D6 · Selection is disabled during the cold open.** Witnesses are questioned in the Investigation_Layer, so the cold-open phase has no selectable parts and no witness list.
7. **D7 · Low-fps threshold.** The scene falls back if, after a 2 s warm-up, the average frame rate over the next 5 s is below 24 fps.
8. **D8 · ESLint block (ruled 2026-11-21, was Q1).** `investigation-scene` owns the `src/scene` block of `eslint.config.js`. It allows `react`, `three` and `@react-three/fiber`. It bans `src/engine`, `src/data`, `api`, `scripts`, `planning`, `@google/genai` and value imports from `src/ui`. It allows `import type` from `src/ui/scene-model.ts`. This spec also adds its cases to `scripts/lint-rules.test.ts`. `structure.md` lists this in the ownership table (12.6).
9. **D9 · `package.json` and `tsconfig` (ruled 2026-11-21, was Q2).** `investigation-scene` adds `three` and `@react-three/fiber` (runtime) and `@types/three` (dev) to `package.json`, with reasons in its `design.md`. It adds `src/scene` to the `tsconfig.app.json` include. It pins `react` and `react-dom` to `~19.3.x` to stay inside Fiber's peer range (A3). `structure.md` records these as "scene dependencies in `package.json` and the `src/scene` include in `tsconfig.app.json`" (12.5).
10. **D10 · Loader wiring (ruled 2026-11-21, was Q3).** No UI file passes a loader. `investigation-ui` design U6 discovers `src/scene/index.tsx` with `import.meta.glob`. That module exports a named component `Scene: (props: SceneProps) => JSX.Element`, and `SceneSlot` wraps the named export with `React.lazy` (1.1).
11. **D11 · WebGL 2 in `SceneSlot` (ruled 2026-11-21, was Q4).** `SceneSlot` checks for a WebGL 2 context only, because three requires WebGL 2 since r163 (constraint 5). The Scene still checks for itself (11.1).
12. **D12 · Scene during the cold open (ruled 2026-11-21, was Q5, as Should).** On the Cold_Open screen, `SceneSlot` renders the Scene with phase `cold-open` only when the Ledger is already loaded. Otherwise the cold open stays 2D. Requirement 6 is therefore Should. Selection stays off in the cold open (D6, 7.8).
13. **D13 · What selection does (ruled 2026-11-21, was Q6).** Activating a machine part calls `onSelectWitness`. `investigation-ui` then selects that witness, asks the default intent (observe) at the current Cursor, and keeps focus in the Scene (7.2).
14. **D14 · README credits (ruled 2026-11-21, was Q7).** The public README is written outside the specs. It links to `public/assets/scene/CREDITS.md` if any asset is used. `CREDITS.md` stays in this spec (3.5).
15. **D15 · Bundle checks (ruled 2026-11-21, was Q8).** Bundle and chunk checks for the scene stay manual and are recorded in `docs/kiro-log.md`. `scripts/check-bundle.ts` and `vite.config.ts` are not changed (12.7, 16.4).
16. **D16 · Test-only value imports (ruled 2026-11-21, was Q9).** Scene test files (never shipped code) may import values from `src/sim`, `src/ui/scene-model.ts` and `src/data`. A lint override for `*.test.ts` and `*.test.tsx` in `src/scene` only allows this (12.3, 12.6, 17).

## Decisions needed

None. Q1–Q9 were ruled on 2026-11-21 and are recorded above as D8–D16.

## Glossary

- **Scene**: Everything this spec ships: the lazily loaded module under `src/scene/**` and any files under `public/assets/scene/`.
- **Scene_Entry**: `src/scene/index.tsx`, the module `SceneSlot` discovers with `import.meta.glob`. It exports the named component `Scene: (props: SceneProps) => JSX.Element` (D10).
- **Model**: The `SceneViewModel` received in `SceneProps.model`.
- **Visual_Params**: The plain data the Scene derives from the Model each time it changes: belt rate, motor glow, shake amplitude, beacon state, light state, camera preset, selected part, per-note marks, the PSX effect switches, and the animating flag.
- **Mapping_Function**: The pure function in `src/scene` from a Model to Visual_Params. It uses no React, DOM, WebGL or network API.
- **Animation_Time**: The frame-clock time used only for animation phase (A6).
- **Selectable_Part**: A 3D object that stands for one witness (Requirement 7).
- **Witness_List**: The DOM list of buttons, one per witness, inside the scene region, that gives keyboard and screen-reader access to selection.
- **Internal_Resolution**: The size of the low-resolution render: 240 px high, with a width that keeps the display aspect ratio and square pixels (320 at 4:3, 427 at 16:9).
- **PSX_Look**: Rendering at the Internal_Resolution with nearest-neighbour upscaling, ordered dithering and fog, plus the Should extras of Requirement 15.
- **Flash**: As in WCAG 2.2 success criterion 2.3.1, a pair of opposing changes in relative luminance of 10% or more of the maximum, where the darker state is below 0.80.
- **Reduced_Motion**: The Model's reduced-motion flag is true.
- **Fallback**: The Scene unmounting itself and rendering nothing for the rest of the page session (D4).
- **Simulated time labels** (Wall_Clock_Label, Cursor) and the evidence terms keep their meanings from `investigation-ui`.

## Requirements

### Requirement 1: Lazy entry and props contract

**Priority: Must**

**User Story:** As the UI developer, I want the scene to plug into the existing `SceneSlot` through one lazy import, so that the 2D game loads and works exactly as before.

#### Acceptance Criteria

1. THE Scene_Entry SHALL be `src/scene/index.tsx` and SHALL export a named component `Scene: (props: SceneProps) => JSX.Element`, with `SceneProps` imported from `src/ui/scene-model.ts` using `import type`. It SHALL have no default export. `SceneSlot` wraps the named export with `React.lazy` (D10).
2. THE Scene SHALL be reachable only through `SceneSlot`'s lazy `import.meta.glob` entry (compiled to a dynamic `import()`). No file outside `src/scene` SHALL import `src/scene`, `three` or `@react-three/*` statically.
3. THE Scene SHALL size itself to the container `SceneSlot` gives it and SHALL not change the layout of any 2D panel.
4. THE Scene SHALL not take focus when it mounts, SHALL not register global keyboard listeners, and SHALL not intercept keys outside its own Witness_List.
5. WHEN the Scene unmounts, THE Scene SHALL dispose of its renderer, render targets, geometries, materials and textures.

### Requirement 2: Render only the view model (no future knowledge)

**Priority: Must**

**User Story:** As a player, I want the 3D scene to show only what was true at the cursor, so that it never hints at what happens next.

#### Acceptance Criteria

1. THE Scene SHALL derive every evidence-bearing visual (belt rate, motor glow, shake amplitude, beacon state, light state, note marks, selection) from the Model alone, through the Mapping_Function.
2. THE Scene SHALL read no Ledger, evidence entry, wire-tap record, testimony, verdict, case file, URL parameter or storage value, and SHALL fetch nothing except static assets under `/assets/scene/`.
3. THE Scene SHALL show no text, number, time or evidence ID in 3D. Any DOM text it renders SHALL come from the Model's witness names or from fixed Static_Text in `src/scene`.
4. FOR ALL Models m and all Animation_Times a1 and a2, the evidence-bearing fields of the Visual_Params for (m, a1) SHALL equal those for (m, a2): Animation_Time changes only animation phase, never what the scene shows (time-independence property).
5. FOR ALL Models m, the Mapping_Function SHALL return deep-equal Visual_Params for m and for a deep copy of m, and SHALL not mutate m (purity property).
6. Because the Visual_Params are a function of the Model only (criteria 1, 2, 4 and 5), and `investigation-ui` 16.5 proves the Model at Cursor c is the same whether built from the full Ledger or from the Ledger truncated at c, the Scene at Cursor c SHALL show nothing derived from evidence with t > c. THE `design.md` SHALL state this composition argument and the tests that carry each part.
7. THE Scene SHALL show nothing that the 2D panels do not also show at the same Cursor: each evidence-bearing visual SHALL correspond to a Model field, and each Model field is shown in a 2D panel by `investigation-ui`.

### Requirement 3: Scene content

**Priority: Must**

**User Story:** As a player, I want to see Line 3 at 2 AM, so that the machines feel like witnesses at the scene of the stop.

#### Acceptance Criteria

1. THE Scene SHALL show, in one dim factory bay with fog: a belt conveyor with a visible belt surface, a drive motor with its drive cabinet and bearing housing, a guide rail along the belt, and a control booth with a PLC cabinet, an alarm beacon, a wall note and a desk clipboard.
2. THE Scene SHALL build its geometry from three.js primitives in code. Assets from CC0 packs are optional (Requirement 4).
3. THE Scene SHALL contain no human figure or body part.
4. THE Scene SHALL not show the foreign object, the jam point or any other ground-truth cause from `#case-1`. Only what the Model carries is shown.
5. IF any file other than code is shipped under `public/assets/scene/`, THEN `public/assets/scene/CREDITS.md` SHALL list each file with its source pack, author, URL and the CC0 licence. This spec keeps `CREDITS.md`; the public README is written outside the specs and links to it if any asset is used (D14).
6. THE Scene SHALL give no safety advice and show no safety signage text.

### Requirement 4: CC0 asset packs

**Priority: Should**

**User Story:** As the developer, I want to use a few CC0 models where primitives look too plain, so that the scene looks finished without original modelling work.

#### Acceptance Criteria

1. WHERE an asset pack is used, THE asset SHALL be CC0 (for example Kenney or Quaternius), stored under `public/assets/scene/`, credited per 3.5, and loaded from the same origin.
2. WHERE an asset is used, THE asset SHALL fit the triangle and texture budgets of Requirement 10 and SHALL use nearest-neighbour texture filtering.
3. IF an asset fails to load, THEN THE Scene SHALL apply the Fallback (Requirement 11).

### Requirement 5: Mapping the view model to visuals

**Priority: Must**

**User Story:** As a learner, I want the machines to move, glow and shake the way the sensors recorded, so that the scene replays the incident at the cursor.

#### Acceptance Criteria

1. THE belt rate SHALL be proportional to the Model's SPD raw value, clamped to the register range 0–1500, and SHALL be zero when SPD is 0.
2. THE motor glow SHALL be a value in [0, 1] that is 0 for TMP raw ≤ 670, rises with TMP above 670, and is 1 at and above a fixed full-scale constant (D5). It SHALL be shown as emissive light on the motor housing.
3. WHILE not Reduced_Motion, THE shake amplitude SHALL be 0 for VIB raw ≤ 240, rise with VIB above 240, and be capped at 2 Internal_Resolution pixels at and above a fixed full-scale constant (D5). It SHALL move the camera frame, not individual parts.
4. THE alarm beacon SHALL be lit WHILE `beaconOn` is true and dark WHILE it is false. Lit and dark SHALL differ in brightness and in the visible light cone, not by colour alone.
5. WHILE `lightsOn` is true, THE overhead lights SHALL be on. WHEN `lightsOn` becomes false, THE overhead lights SHALL go out within 500 ms with no Flash, and WHILE it is false only the beacon and a low ambient level SHALL light the bay. Every Selectable_Part SHALL stay distinguishable from its background with the lights out (checked in Requirement 14).
6. THE wall note SHALL appear written WHILE The Day Shift is not silent and blank WHILE it is silent; THE desk clipboard SHALL do the same for The Night Watch. The Scene SHALL show no note count, date or text.
7. THE Selectable_Part of the Model's selected witness SHALL be marked as selected (Requirement 7.4).
8. FOR ALL Models, including raw values outside the register ranges and non-finite numbers, the Mapping_Function SHALL return finite values within each field's range and SHALL not throw (totality property).
9. FOR ALL pairs of Models that differ only in one raw value, the belt rate SHALL be non-decreasing in SPD, the glow non-decreasing in TMP, and the shake amplitude non-decreasing in VIB (monotonicity property).
10. Examples (default seed, via the Model of `investigation-ui` 16.6): the beacon is dark at Cursor 379 and lit at 380; the overhead lights are on at 604 and off at 605; the belt rate at 371 is lower than at 370; the clipboard is blank at 339 and written at 340. The scene tests SHALL express these as Models built by hand with the same field values, not from the Ledger, so the Must tests need no Ledger (Requirement 17 may use one, D16).
11. THE Scene SHALL render the Model by criteria 1–9 in both phases. Only the camera preset and the transition between presets depend on the phase (Requirement 6, Should). IF Requirement 6 is not built, THEN THE Scene SHALL use the investigation camera preset in both phases.

### Requirement 6: Cold-open state

**Priority: Should**

**User Story:** As a player, I want the opening to show a dark factory with the beacon turning, so that the case starts with the line already stopped.

#### Acceptance Criteria

1. WHILE the Model's phase is `cold-open`, THE Scene SHALL use the cold-open camera preset (a wide view of the dark bay and the booth beacon) and SHALL render the Model as in Requirement 5, so the lights and beacon match the Cursor the UI passes.
2. WHILE the phase is `cold-open`, selection stays disabled as 7.8 (Must) requires (D6).
3. WHEN the phase changes to `investigation`, THE Scene SHALL switch to the investigation camera preset: a cut WHILE Reduced_Motion, otherwise a move of at most 1 s.
4. THE cold-open state SHALL add no text, time or value of its own; the line "Line 3 stopped 02:00:05" belongs to the UI's Cold_Open.
5. THE Scene SHALL not delay or block dismissal of the UI's Cold_Open.
6. `investigation-ui` renders the Scene on the Cold_Open screen only when the Ledger is already loaded; otherwise the cold open stays 2D (D12). THE Scene SHALL not depend on being mounted during the cold open.

### Requirement 7: Machine parts as witnesses

**Priority: Must**

**User Story:** As a player, I want to click a machine, or pick it from a list with the keyboard, to select that witness, so that the scene works as the witness menu for everyone.

#### Acceptance Criteria

1. THE Scene SHALL map each of the seven witnesses to exactly one Selectable_Part:

   | Witness | Selectable_Part |
   |---|---|
   | The Drive | Drive cabinet beside the motor |
   | The Stator | Motor housing |
   | The Belt | Belt and its encoder wheel |
   | The Logbook | PLC cabinet in the control booth |
   | The Bearing | Bearing housing at the motor's drive end |
   | The Day Shift | Wall note in the booth |
   | The Night Watch | Clipboard on the booth desk |

   The mapping SHALL be a `Record<Witness, …>` so the compiler rejects a missing witness.
2. WHEN the player clicks or taps a Selectable_Part in the investigation phase, THE Scene SHALL call `onSelectWitness` exactly once with that part's witness, and SHALL not move focus. Clicks that hit no Selectable_Part SHALL do nothing. `investigation-ui` then selects that witness, asks the default intent (observe) at the current Cursor, and keeps focus in the Scene (D13).
3. THE Scene SHALL render the Witness_List in the DOM over or beside the canvas: one button per witness in the order of the table above, labelled with the Model's witness name and the part (for example "The Belt, conveyor belt"), with `aria-pressed` true only for the selected witness. Activating a button SHALL call `onSelectWitness` exactly as criterion 2, and focus SHALL stay on that button.
4. WHEN a Witness_List button has keyboard focus or the pointer hovers a Selectable_Part, THE Scene SHALL draw a focus outline on that part, and THE selected part SHALL carry a separate selected marker. Both SHALL differ by shape or brightness, not by colour alone.
5. THE Witness_List SHALL be one tab stop. Arrow keys SHALL move focus between its buttons, Home and End SHALL go to the first and last, and Enter or Space SHALL activate. Its buttons SHALL be at least 24×24 CSS pixels with a visible focus indicator that meets `investigation-ui` 17.2.
6. THE canvas SHALL be hidden from assistive technology (`aria-hidden="true"`), because the Witness_List and the 2D panels carry everything it shows.
7. Selecting a witness in the Scene SHALL never be the only way to select it; the 2D Witness_Panel of `investigation-ui` remains complete.
8. WHILE the Model's phase is `cold-open`, THE Scene SHALL offer no Selectable_Part and no Witness_List, and SHALL never call `onSelectWitness` (D6).

### Requirement 8: PSX look

**Priority: Must**

**User Story:** As a player, I want the 3D view to look like a late-90s console horror game, so that the scene reads as pixel art that matches the CRT panels.

#### Acceptance Criteria

1. THE Scene SHALL render the 3D view at the Internal_Resolution and upscale it to the display size with nearest-neighbour filtering, so each internal pixel shows as a hard-edged block.
2. THE Scene SHALL apply a 4×4 ordered (Bayer) dither in screen space and quantise colour to at most 5 bits per channel. The dither pattern SHALL be fixed to the screen and SHALL not animate.
3. THE Scene SHALL use distance fog in a near-black colour.
4. THE Scene SHALL use nearest-neighbour filtering and no mipmaps for every texture.
5. IF the display container is smaller than the Internal_Resolution, THEN THE Scene SHALL render at the container's size and still use nearest-neighbour upscaling of at least ×1.
6. WHEN the Model changes, THE Scene SHALL update uniforms, transforms and light values only, and SHALL not create or recompile geometries, materials or render targets.

### Requirement 9: Motion safety and reduced motion

**Priority: Must**

**User Story:** As a player who is sensitive to motion or flashing, I want the scene to be safe to look at and fully still when I ask for reduced motion, so that atmosphere never harms me.

#### Acceptance Criteria

1. THE Scene SHALL never produce more than three Flashes in any one-second period, across the beacon, the lights going out, the cold open and any flicker.
2. THE lit beacon SHALL rotate with a period of at least 1 s.
3. WHILE Reduced_Motion, THE Scene SHALL set the belt rate, shake amplitude, beacon rotation and flicker to zero, use camera cuts instead of moves, and show the lit beacon as a steady light.
4. WHILE Reduced_Motion, THE Scene SHALL render only when the Model changes or the container resizes.
5. FOR ALL Models with Reduced_Motion true, the Mapping_Function SHALL report no animation and zero for every motion field (reduced-motion property).
6. FOR ALL Models and all start times, the luminance of the beacon and of each light, sampled at 60 Hz over 10 s of Animation_Time from the pure animation functions, SHALL contain at most three Flashes in every one-second window (flash-safety property, failing seed printed).

### Requirement 10: Performance and frame loop

**Priority: Must**

**User Story:** As a player on an ordinary laptop, I want the scene to stay smooth and to cost nothing when it has nothing to animate, so that scrubbing the 2D panels never stutters.

#### Acceptance Criteria

1. THE Scene SHALL target 60 fps on the reference laptop (A1).
2. THE Scene SHALL stay within these per-frame budgets: at most 60 draw calls including the upscale pass; at most 10 000 triangles; at most 4 lights; no real-time shadow maps; at most 2 MB of texture data, with no texture larger than 256×256.
3. THE Mapping_Function SHALL report whether anything animates (belt rate, shake, beacon rotation, flicker or a camera move above zero). WHILE nothing animates, THE Canvas SHALL use `frameloop="demand"` and render only on a Model change or resize; otherwise it SHALL render every frame.
4. WHILE the document is hidden or the scene container is off-screen (Intersection Observer), THE Scene SHALL render no frames.
5. WHILE the player scrubs, THE Scene SHALL accept a new Model on every Cursor change without blocking the main thread for more than 4 ms per update.
6. FOR ALL Models, the animating flag SHALL be false exactly when every motion field is zero (frame-loop property).

### Requirement 11: Robustness and silent fallback

**Priority: Must**

**User Story:** As a player, I want any 3D problem to make the scene disappear quietly, so that the investigation is never blocked.

#### Acceptance Criteria

1. IF a WebGL 2 context cannot be created, THEN THE Scene SHALL apply the Fallback without rendering a canvas.
2. IF the WebGL context is lost (`webglcontextlost`), THEN THE Scene SHALL apply the Fallback.
3. IF rendering the Scene throws, or an asset under `/assets/scene/` fails to load, THEN an error boundary inside the Scene SHALL catch it and apply the Fallback.
4. IF the average frame rate over 5 s after a 2 s warm-up is below 24 fps (D7), THEN THE Scene SHALL apply the Fallback.
5. THE Fallback SHALL show no error message, dialog or notice, SHALL not move focus (except that IF focus was inside the Witness_List, THEN focus SHALL move to the 2D Witness_Panel's selected witness), and SHALL leave every 2D panel working.
6. WHILE the Scene chunk or its assets are loading, THE Scene SHALL render nothing that blocks input, and the 2D layer SHALL stay fully usable.
7. THE Scene SHALL not log evidence, Model contents or errors with Model contents to the console in production builds.

### Requirement 12: Bundle and dependencies

**Priority: Must**

**User Story:** As the maintainer, I want the 3D code kept in its own chunk with a small dependency list, so that the 2D game loads as fast as before.

#### Acceptance Criteria

1. THE Scene SHALL add only `three` and `@react-three/fiber` as runtime dependencies (plus `@react-three/drei` only under D1), and `@types/three` as a dev dependency, to `package.json`, each with a one-line reason in this spec's `design.md` (`tech.md`), at the versions verified above (D9).
2. `three`, `@react-three/fiber` and every `src/scene` module SHALL appear only in lazily loaded chunks, never in the entry chunk or in a chunk the entry imports statically. This check is manual: after `npm run build`, a person inspects the chunk list and records the result in `docs/kiro-log.md` (D15).
3. Non-test files in `src/scene` SHALL import only: `react`; `three` and its `three/addons/*` modules; `@react-three/fiber`; `@react-three/drei` under D1; other files in `src/scene`; `import type` from the `src/sim` barrel; and `import type` from `src/ui/scene-model.ts`. They SHALL never import `src/engine`, `src/data`, any other file in `src/ui`, `api`, `scripts`, `planning` or `@google/genai`. Test files (`*.test.ts`, `*.test.tsx`) in `src/scene` MAY additionally import values from the `src/sim` barrel, `src/ui/scene-model.ts` and `src/data` (D16), and nothing else that is banned above.
4. `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` (including `check-bundle`) SHALL pass with the Scene present, with the changes of 12.5 and 12.6 in place.
5. THE Scene SHALL add `src/scene` to the `tsconfig.app.json` include so `npm run typecheck` covers it, and SHALL pin `react` and `react-dom` to `~19.3.x` in `package.json` to stay inside Fiber's peer range, with a one-line reason in `design.md` (D9, A3).
6. THE Scene SHALL own the `src/scene` block of `eslint.config.js` (D8). It SHALL allow `react`, `three` and `@react-three/fiber`; ban `src/engine`, `src/data`, `api`, `scripts`, `planning`, `@google/genai` and value imports from `src/ui`; and allow `import type` from `src/ui/scene-model.ts`. It SHALL add a lint override for `*.test.ts` and `*.test.tsx` in `src/scene` only, allowing the test-file imports of 12.3 (D16). THE Scene SHALL add cases for each ban and allowance to `scripts/lint-rules.test.ts`.
7. THE Scene SHALL not change `scripts/check-bundle.ts` or `vite.config.ts` (D15).

### Requirement 13: Automated tests

**Priority: Must**

**User Story:** As the team, I want the scene's rules tested in Node without a GPU, so that the 3D layer cannot leak future evidence or break the build unnoticed.

#### Acceptance Criteria

1. THE Mapping_Function and the animation functions SHALL live in pure modules in `src/scene` that import no React, DOM, WebGL or `three` renderer code, so they run in Vitest's `node` environment (A7).
2. Unit tests SHALL cover each mapping of Requirement 5 at the in-band edges (TMP 670 and 671, VIB 240 and 241, SPD 0), at full scale, and with the examples of 5.10.
3. The properties in 2.4, 2.5, 5.8, 5.9, 9.5, 9.6 and 10.6 SHALL be fast-check tests in `*.pbt.test.ts` files over arbitrary Models built by a scene-local arbitrary, and SHALL print the failing seed.
4. An import-boundary test in `src/scene` SHALL parse every non-test `.ts` and `.tsx` file under `src/scene` with the TypeScript compiler API and fail on any import, re-export or dynamic `import()` outside the allow-list of 12.3, including a value import where only `import type` is allowed.
5. THE same test SHALL scan `src/ui`, `src/main.tsx`, `src/sim`, `src/engine`, `api` and `scripts` and fail if any of them imports `three` or `@react-three/*`, or reaches `src/scene` other than through the lazy `import.meta.glob` or a dynamic `import()` in `src/ui`.
6. THE witness-to-part table SHALL be checked by a test that every witness has exactly one part and every part one witness.

### Requirement 14: Manual visual check

**Priority: Must**

**User Story:** As the team, I want one recorded look at the real scene in a browser, so that we know the visuals, fallback and motion rules work where tests cannot reach.

#### Acceptance Criteria

1. On the reference laptop (A1), a person SHALL check and record: the scene at Cursors 0, 370, 380, 605 and 660 matches Requirement 5; WHERE Requirement 6 is built, the cold open matches Requirement 6, and otherwise the cold open stays 2D or uses the investigation camera (5.11); every part is selectable by pointer and through the Witness_List with visible outlines; the parts stay distinguishable with the lights out; Reduced_Motion makes the scene still; no visible flashing exceeds Requirement 9.1; the draw-call and triangle counts from `renderer.info` are within 10.2.
2. THE check SHALL also force a context loss with `WEBGL_lose_context` (`forceContextLoss()`) and confirm the Fallback leaves the 2D layer working, and SHALL load the app with WebGL disabled and confirm no scene appears and the case is solvable.
3. THE result, with date, browser and GPU, SHALL be recorded later in `docs/kiro-log.md` by whoever holds that file at the time (not by this spec's drafting).

### Requirement 15: PSX extras

**Priority: Should**

**User Story:** As a player, I want the extra retro touches, so that the scene looks like the reference games.

#### Acceptance Criteria

1. WHERE vertex snapping is enabled, THE Scene SHALL snap each vertex's projected position to the Internal_Resolution pixel grid in the vertex shader. Snapping SHALL stay on under Reduced_Motion because, with nothing moving, it produces no motion.
2. WHERE flicker is enabled and not Reduced_Motion, THE overhead lights SHALL flicker as a pure function of Animation_Time within 9.1 and 9.6, and only WHILE `lightsOn` is true.
3. WHERE the cold-open camera move is enabled, Requirement 6 is built and not Reduced_Motion, THE cold-open view SHALL drift slowly (at most 0.5 m over 10 s) with no shake.
4. WHERE the pointer hovers a Selectable_Part, THE cursor SHALL change to a pointer and the part's name SHALL appear as the Witness_List button's visible highlight.
5. WHERE the context is restored (`webglcontextrestored`) during the same session, THE Scene MAY remount once; it SHALL not remount after a second loss.

### Requirement 16: Quality budgets

**Priority: Should**

**User Story:** As the team, I want measured size and frame-rate numbers, so that the scene is proven light on a judge's laptop.

#### Acceptance Criteria

1. THE Scene's lazy chunks together SHALL be at most 300 KB gzip, and assets under `public/assets/scene/` at most 500 KB in total.
2. THE entry chunk's gzip size SHALL grow by at most 1 KB compared with a build without the Scene.
3. WHILE the player holds an arrow key on the Scrubber with the Scene visible, at least 95% of frames SHALL take at most 16.7 ms on the reference laptop, from a Chrome performance trace.
4. THE results of 16.1–16.3 SHALL be recorded in `docs/kiro-log.md`. These bundle and chunk checks are manual (D15).

### Requirement 17: Extra tests

**Priority: Should**

**User Story:** As the team, I want a few more tests that use the test-file import allowance (D16), so that the composition argument of Requirement 2 is also checked end to end.

#### Acceptance Criteria

1. THE scene tests MAY import values from `src/sim`, `src/ui/scene-model.ts` and `src/data` (D16), so a test SHALL check that the D5 in-band thresholds equal the upper bounds of `CASE_1_BANDS` for TMP and VIB.
2. A fast-check property SHALL check that, for all Cursors c in [0, 900], the Visual_Params of `deriveSceneViewModel(ledger, c, flags)` equal those of `deriveSceneViewModel(Truncated_Ledger(c), c, flags)`, with the Ledger built once per file.
3. THE Witness_List SHALL have a React Testing Library test in a `.test.ts` file with a `// @vitest-environment jsdom` comment (so no Vitest config change is needed), covering roving focus, Home and End, activation by Enter and Space, `aria-pressed`, and one `onSelectWitness` call per activation.
4. WHERE the scene graph is built by plain functions, a Node test SHALL build it and assert the mesh count and triangle count are within 10.2.

## Priority summary

| Priority | Requirements |
|---|---|
| Must | 1 Lazy entry and props · 2 No future knowledge · 3 Scene content · 5 View-model mapping · 7 Machine parts as witnesses · 8 PSX look (low resolution, nearest upscale, dither, fog) · 9 Motion safety and reduced motion · 10 Performance and frame loop · 11 Silent fallback · 12 Bundle and dependencies · 13 Automated tests · 14 Manual visual check |
| Should | 4 CC0 asset packs · 6 Cold-open state · 15 PSX extras (vertex snapping, flicker, cold-open drift, hover) · 16 Quality budgets · 17 Extra tests |

Suggested cut order, first to go: 4 → 15.3 → 15.2 → 17 → 16 → 15.1 → 6. If the whole spec must go, `product.md` keeps the cold open and replay in the 2D layer, and `investigation-ui` 16.7 already makes the case solvable with no scene.
