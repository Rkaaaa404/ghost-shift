# Implementation Plan: scene-assets

Conventions for every task. Run commands from the repository root. This spec owns `art/**`, `public/models/**`, `src/scene/assets/**`, the three test-support files named in `design.md` (Ownership), and the listed edits in `src/scene`, `eslint.config.js`, `scripts/lint-rules.test.ts`, `README.md`, `.gitignore` and the two steering files. It never changes `src/sim`, `src/engine`, `src/data`, `api`, `src/ui`, other `scripts/`, `mapping.ts`, `animation.ts`, `animator.ts`, `transitions.ts`, `constants.ts`, `picking.ts`, `witness-parts.ts`, `materials/**` or `WitnessList.tsx`. If a task needs more, stop and report it. No git commands, no new dependency, no network download, no `.env` access. Values, tables and file lists come from `design.md`; `requirements.md`, `product.md`, `register-map.md` and `#case-1` win on any disagreement.

PowerShell 5.1 has no `&&`. Use these:

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'   # or $env:BLENDER_EXE
& $blender -b --factory-startup --python-exit-code 1 -P <script.py> -- <args>
if ($LASTEXITCODE -ne 0) { throw "blender failed ($LASTEXITCODE)" }
```

Use `blender.exe`, not `blender-launcher.exe`. After task 2.2 use `powershell -NoProfile -File art/build.ps1` instead. Blender prints a lot of text; read the lines that start with `[line3]`, `[probe]` or `[preview]`.

**The app must keep working after every task.** Any task that touches `src/**` ends with `npm run typecheck`, `npm run lint` and `npx vitest run src/scene` green. Until task 4.1 nothing in `src` reads the GLB, so the running game is unchanged.

**Looking at previews.** A "Preview_Checklist" step means: open each named PNG in `art/previews/` with the file-view tool, answer the seven questions in `design.md` (Preview_Checklist) with yes or no and one line of evidence each, and fix the Python until all are yes. Previews are not the game's look (no fog, dim light or dither); the final judgement is task 7.2.

**Tests never loosen.** When a contract test fails on new art, change the art. The only edits to existing tests are the ones task 4.2 lists.

**Stop and report** (do not work around) when: Blender cannot be started; the exporter cannot write `COLOR_0` without a material (task 1.1); `GLTFLoader` cannot parse in Node (task 1.2); `check-bundle` flags the GLB (Requirement 10.4); a file outside the ownership list must change.

**Log.** The last task of each group appends one row to `docs/kiro-log.md` in the format `| date | task | Kiro action | Artifact | Effect |`. Get the date with `Get-Date -Format yyyy-MM-dd`; never guess it.

A task is done when its own acceptance commands pass and, for `src` changes, `npm run typecheck` and `npm run lint` stay green.

## Tasks

- [x] 0. Steering and ownership
  - [x] 0.1 Update `.kiro/steering/structure.md`
    - Layout: add `art/` (blender scripts, `build.ps1`, manifest, previews git-ignored, vendor), `public/models/line3.glb` and `src/scene/assets/`. Dependency rules: one sentence that `src/scene/assets` loads the GLB by URL and never imports it.
    - Ownership table: add the `scene-assets` row exactly as in `design.md` (Ownership).
    - Acceptance: `Select-String -Path .kiro/steering/structure.md -Pattern 'scene-assets','art/blender','public/models'` finds all three; no other line of the file changed.
    - _Requirements: 14.1_
  - [x] 0.2 Update `.kiro/steering/tech.md`
    - In the 3D scene bullet add: geometry is authored by `art/blender/build_line3.py` (headless Blender), committed as `public/models/line3.glb`, loaded with `GLTFLoader` from `three/addons` inside the lazy chunk; Blender is needed only to regenerate it; the tests never run Blender. Keep "Geometry is built in code from primitives or taken from CC0 packs" true by naming the script as the code.
    - Acceptance: `Select-String -Path .kiro/steering/tech.md -Pattern 'line3.glb'` finds the line.
    - _Requirements: 14.2_

- [x] 1. Facts, spikes and lint
  - [x] 1.1 Probe Blender 5.3 and the glTF exporter (`design.md` facts F1 to F6)
    - Create `art/blender/probe_export.py`. It prints `[probe] blender <version>`, the exporter option names from `bpy.ops.export_scene.gltf.get_rna_type().properties` that match the options in `design.md` (Exporter settings), and the ones missing. It builds one object `probe` (a 1 m cube, local coordinates ±0.5, six faces with six different linear face colours, a UV map) at three-world position (1, 2, 3), converted with `(x, -z, y)`, from pure `from_pydata` data, flat shaded, with a `FLOAT_COLOR` corner attribute. It exports to the `--out` path with the settings of `design.md`, then reads the GLB back with `struct` and `json` and prints: node names and translation; `POSITION` min and max; `COLOR_0` present, its `componentType`, `normalized` and values; whether every triangle's three normals are equal (flat); `TEXCOORD_0` present; counts of `images`, `materials`, `textures`. Finally it imports the file with `bpy.ops.import_scene.gltf` into an empty scene and prints the mesh's colour attribute names.
    - Run: `& $blender -b --factory-startup --python-exit-code 1 -P art/blender/probe_export.py -- --out "$env:TEMP\probe-cube.glb"`.
    - Expected: exit 0; node `probe` with translation [1, 2, 3] (so Y-up conversion and object origins work, F5); `POSITION` bounds ±0.5 around the origin; `COLOR_0` present with the values you set (F3); flat normals true (F4); `TEXCOORD_0` present; images, materials and textures all 0; import lists a colour attribute (F6).
    - Record every confirmed or changed fact in a new section "Confirmed exporter settings" of `art/README.md` (a table: option name, value used, confirmed or changed). Copy `$env:TEMP\probe-cube.glb` to `src/scene/assets/fixtures/probe-cube.glb` (under 10 KB: `(Get-Item src/scene/assets/fixtures/probe-cube.glb).Length`). Delete `art/blender/probe_export.py`.
    - If `COLOR_0` is not written without a material under any option combination: stop. The fallback (one shared material with a Color Attribute node) changes requirement 3.5 and needs the user's decision.
    - _Requirements: 1.5, 1.6, A3_
  - [x] 1.2 Parse a glb in Node
    - Create `src/scene/assets/read-glb.ts`: `export async function readGlb(data: ArrayBuffer): Promise<Group>` using `new GLTFLoader().parseAsync(data, '')` from `three/addons/loaders/GLTFLoader.js` and returning `gltf.scene`.
    - Create `src/scene/test-support/glb-json.ts`: `readGlbJson(data: ArrayBuffer)` that checks the `glTF` magic and returns the parsed JSON chunk (plain `DataView` and `TextDecoder`; no Node import).
    - Create `src/scene/assets/read-glb.test.ts` (node environment): reads the fixture with `node:fs`; asserts one top-level `Mesh` named `probe`; `position` has 24 vertices; `color` attribute exists; for every triangle the three normals are equal (flat); `uv` exists; the JSON has no `images`, `materials` or `textures`; the node translation is (1, 2, 3).
    - Acceptance: `npx vitest run src/scene/assets/read-glb.test.ts` passes; `npm run typecheck`; `npm run lint`; `npx vitest run src/scene/imports.test.ts src/scene/source-rules.test.ts` pass (the new shipped file imports only `three/addons/*` and `three`).
    - If `parseAsync` throws in Node: stop and report (design Risks).
    - _Requirements: 6.1, 9.3, A5_
  - [x] 1.3 Let test-support helpers import Node built-ins
    - In `eslint.config.js` append, after the existing scene blocks, a block for `src/scene/test-support/**/*.ts` identical to the existing scene test block (`paths: scenePaths`, `patterns: scenePatterns`). In `scripts/lint-rules.test.ts` add cases: `import { readFileSync } from 'node:fs'` in `src/scene/test-support/x.ts` gives 0 errors; the same line in `src/scene/x.ts` still gives an error; `import '../engine'` in `src/scene/test-support/x.ts` still gives an error.
    - Acceptance: `npx vitest run scripts/lint-rules.test.ts` passes; `npm run lint` passes.
    - _Requirements: 14.3_
  - [x] 1.4 Checkpoint: `npm run typecheck`, `npm run lint`, `npx vitest run src/scene scripts`; all pass. Append a `docs/kiro-log.md` row for group 0 and 1 (facts confirmed, any changed exporter setting).

- [x] 2. Generator and baseline port
  - [x] 2.1 Geometry core `art/blender/geom.py` and `--selftest`
    - Implement the API in `design.md` (Geometry_Core): `srgb_hex`, `box`, `bevel_box`, `cyl`, `cone_open`, `prism`, `merge`, `recolor`, `shade`, `planar_uv_top_down`, `triangle_count`, `bounds`, `signed_volume`, `albedo_stats`, and `selftest()` with the checks listed there plus: a box wound inward has negative `signed_volume`, so the check can fail. No `bpy` import, no `random`, no clock.
    - Create `art/blender/build_line3.py` with only argument parsing (`argv` after `--`; `sys.path` gets the script's directory so `import geom` works) and `--selftest`, which runs `geom.selftest()` and prints `[geom] selftest ok (<n> checks)`.
    - Acceptance: `& $blender -b --factory-startup --python-exit-code 1 -P art/blender/build_line3.py -- --selftest` prints `[geom] selftest ok`, `$LASTEXITCODE` is 0. Then temporarily change one expected count in `selftest()`, run again, see exit code 1, and revert.
    - _Requirements: 1.4_
  - [x] 2.2 Baseline port, export, manifest, wrapper
    - In `build_line3.py` implement the sections of `design.md` (Asset_Script, sections 1 to 8). Port every function of `src/scene/geometry/builders.ts` to a `build_<group>()` with the same numbers and the legacy colours (`COLORS` in `look.ts`) as `srgb_hex` values, with these exact differences: `walls` and `floor` become 0.2 m slabs outside the inner planes (floor top on y = 0; wall inner faces on x = ±8 and z = −7); `encoder`, `beaconLamp` and `beaconCones` get the pivots of design S5 (`PIVOT`); `belt` gets `planar_uv_top_down(-4, 2, -0.3, 0.5)` and no colours; `beaconCones` has no colours; `motor` base becomes `0x7cb4d4` (mean albedo 0.417, so details can darken it without falling under 0.35). Everything else is a faithful copy.
    - Create `art/build.ps1` (parameters `-Preview`, `-Closeups`, `-SelfTest`, `-BlenderExe`; `$ErrorActionPreference = 'Stop'`; sets location to the repo root; checks `$LASTEXITCODE` after each Blender call and the existence of the outputs; prints the output sizes). Add `art/previews/` to `.gitignore`. Create `art/README.md` with: purpose, how to run, the confirmed exporter table from 1.1, the rule "never edit the GLB by hand", and the vendoring rules of requirement 13.
    - Acceptance:
      ```powershell
      powershell -NoProfile -File art/build.ps1
      $a = Get-FileHash public/models/line3.glb, art/blender/line3.manifest.json -Algorithm SHA256
      powershell -NoProfile -File art/build.ps1
      $b = Get-FileHash public/models/line3.glb, art/blender/line3.manifest.json -Algorithm SHA256
      Compare-Object $a.Hash $b.Hash    # no output: byte-identical (requirement 1.3)
      ```
      The output has 19 `[line3] group=` lines and one `[line3] total tris=… glb_bytes=…` line; the total is about 1,000 to 1,300 and well under 8,000; the GLB is under 100 KB. `npm run build` passes and `dist/models/line3.glb` exists. `npx vitest run src/scene` still passes (nothing reads the GLB yet).
    - _Requirements: 1.1 to 1.9, 2.3, 2.4, 2.6_
  - [x] 2.3 Preview script `art/blender/render_preview.py`
    - Implement the Preview_Script of `design.md`, including the `look.ts` parser (print the parsed numbers; non-zero exit on failure), GLB import, camera maths, Workbench settings, the nearest-neighbour 3 x enlargement and the close-ups.
    - Acceptance:
      ```powershell
      powershell -NoProfile -File art/build.ps1 -Preview -Closeups
      Get-ChildItem art/previews | Select-Object Name, Length
      Select-String -Path src/scene/look.ts -Pattern 'position|target|fov'
      ```
      The printed `[preview] investigation position=… target=… fov=…` equals the numbers in `look.ts`; the four main PNGs and nine close-ups exist; `investigation_x3.png` is 1281 × 720. Run the Preview_Checklist on `investigation_427x240.png` and `investigation_x3.png`; on the baseline it must read as the current primitive scene (items 1 to 7 yes). If the importer drops vertex colours (F6), switch the script to the documented fallback and record that in `art/README.md`.
    - _Requirements: 5.1 to 5.5_
  - [x] 2.4 Checkpoint: `npm run typecheck`, `npm run lint`, `npx vitest run src/scene`; all pass. Append a `docs/kiro-log.md` row (baseline GLB size and triangles, hash equality result).

- [x] 3. Runtime contract and tests (rendering still uses `builders.ts`)
  - [x] 3.1 Extract shared names without changing behaviour
    - Create `src/scene/assets/groups.ts` with `GEOMETRY_GROUPS`, `GeometryGroup`, `VERTEX_COLOR_GROUPS` and `WITNESS_GROUPS` (`design.md`: groups.ts). `builders.ts` imports and re-exports `GEOMETRY_GROUPS` and `GeometryGroup` from it.
    - Add `BEACON_LAMP_AT` to `look.ts` (the same expression: `BEACON_AT` with y + 0.05); `builders.ts` re-exports it from `look.ts`.
    - Create `src/scene/geometry/overlays.ts` with `buildBeltTexture` (moved), and `buildOverlayGeometries()` returning `{ proxies, outlineBox, marker }` (moved code). `buildGeometries()` in `builders.ts` calls it; its return type and values stay the same.
    - Acceptance: `npx vitest run src/scene` passes with no test edited; `npm run typecheck`; `npm run lint`.
    - _Requirements: 6.5, 8_
  - [x] 3.2 Loader `src/scene/assets/line3.ts` with `src/scene/assets/line3.test.ts`
    - Implement `LINE3_URL`, `extractParts`, `parseLine3`, `loadLine3(url = LINE3_URL)`, `peekLine3` as in `design.md`. Add `assets/groups.ts` and `assets/line3.ts` to `PURE_MODULES` in `source-rules.test.ts`. The file must not contain the words `fetch`, `location` or `http`, and must use no dynamic `import()`.
    - Tests: the real `public/models/line3.glb` (read with `node:fs`) parses to 19 parts, `belt` has `uv`, colour groups have a 3-component `color`; one case per rejection in requirement 6.3 using synthetic `Group`s (missing group, duplicate, unexpected mesh, nested child, non-identity rotation, non-unit scale, missing normal, missing colour, belt without uv); an itemSize-4 colour becomes 3. For `loadLine3`, `vi.resetModules()` and a dynamic import per case, `vi.stubGlobal('fetch', …)` returning `new Response(bytes)`, and an absolute test URL such as `http://localhost/models/line3.glb` (Node's `Request` rejects a relative URL): first call fetches once, second returns the same promise, `peekLine3()` is set after success; a failing fetch rejects and the next call fetches again.
    - Acceptance: `npx vitest run src/scene/assets/line3.test.ts src/scene/source-rules.test.ts src/scene/imports.test.ts` pass; typecheck; lint.
    - _Requirements: 6.1 to 6.4, 9.3_
  - [x] 3.3 Test-support helpers
    - Create `src/scene/test-support/line3-disk.ts` (`loadLine3FromDisk(): Promise<Line3Parts>` reading `public/models/line3.glb`, `readManifest()`, `readGlbBytes()`; every read that fails throws an `Error` whose message says to run `powershell -File art/build.ps1`) and `src/scene/test-support/line3-stats.ts` (world-space triangle iteration from geometry plus origin; `groupBounds`, `triangleCount`, `albedoStats` per `design.md`, `intersectsBox` using `Box3.intersectsTriangle`, `minDistanceTo(point)`), with `src/scene/test-support/line3-stats.test.ts`: a white unit box has 12 triangles, area 6, `albedoStats` (1, 1); a triangle that spans a box with no vertex inside it still intersects (S9); `minDistanceTo` from the point (0, 1, 0) to a unit box centred at the origin is 0.5; and the baseline GLB's triangle total equals the manifest total.
    - Acceptance: `npx vitest run src/scene/test-support/line3-stats.test.ts`; typecheck; lint.
    - _Requirements: 9.2, 9.4_
  - [x] 3.4 Manifest contract test `src/scene/assets/line3.manifest.test.ts`
    - Implement the "manifest" row of `design.md` (Tests): groups equal `GEOMETRY_GROUPS` in both files; GLB node names equal them; per-group triangles equal GLB and are within the manifest `budget`; total ≤ 8,000; bytes ≤ 1.5 MB and equal the manifest; bounds and origins equal the GLB within 0.001; bounds inside the Layout_Envelope table (copy the table into the test as constants with a comment naming `design.md`); origins as requirement 2.3; each witness hit box intersects its Groups' union bounds, contains the union centre and holds at least 60% of the union volume (`WITNESS_PARTS`, `WITNESS_GROUPS`).
    - Acceptance: `npx vitest run src/scene/assets/line3.manifest.test.ts` passes on the baseline GLB. To prove it can fail: temporarily rename a group in the Python baseline, rebuild, see the test fail, revert, rebuild.
    - _Requirements: 2.1 to 2.3, 4.1, 4.5, 4.7, 9.1, 9.2_
  - [x] 3.5 Content and zone tests `src/scene/assets/line3.content.test.ts`
    - Implement the "content" row: JSON-chunk rules (3.5); `Z_belt`, `Z_rail`, `Z_line`, `Z_window` and the hit-box clutter rule from the Keep_Out_Zones table; camera clearance for both presets with the wall-relief rule; belt UV u = (x − x_min)/(x_max − x_min) within 0.001; the encoder Group is point-symmetric about its axis (its bounds centre, relative to the origin, is within 0.01 in x and y).
    - Acceptance: passes on the baseline. Prove it can fail: add a 0.1 m box at (−1, 1.0, 0.1) to `build_conveyor` temporarily, rebuild, see `Z_belt` fail, revert, rebuild.
    - _Requirements: 2.4 to 2.7, 3.1 to 3.6, 9.2_
  - [x] 3.6 Look test `src/scene/assets/line3.look.test.ts`
    - Albedo_Stats recomputed from the GLB equal the manifest within 0.001 (this proves the colours survived the export); selectable Groups (`drive`, `motor`, `bearing`, `plc`, `clipboard`, `wallNote`, `encoder`) have mean ≥ `SELECTABLE_MIN_ALBEDO`; `floor`, `walls`, `ceiling` have mean ≤ `BACKGROUND_MAX_ALBEDO`; the belt stripe mean ≥ 0.35; the lights-out ratio of `lights-out.test.ts` (same formula, part mean against neighbour max from `ADJACENT`) is ≥ 3 for every witness; the selectable emissive floor and fog come from `look.ts`.
    - Acceptance: passes on the baseline.
    - _Requirements: 4.3, 4.4, 4.7, 9.2_
  - [x] 3.7 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test`; all pass. Append a `docs/kiro-log.md` row.

- [x] 4. Switch the app to the GLB and remove the primitives
  - [x] 4.1 Load and use the GLB (`builders.ts` stays as the fallback path)
    - Add `'asset-error'` to `FailReason`. Create `src/scene/assets/use-line3.ts` and `src/scene/assets/use-line3.test.ts` (`// @vitest-environment jsdom`, `React.createElement`, RTL `renderHook`, `cleanup()` in `afterEach`; `loadLine3` mocked): initial `peekLine3` value returned at once; a resolved load sets the parts; a rejection calls `onFail('asset-error')` exactly once; nothing is called after unmount.
    - `CanvasContent.tsx`: move the current component into `LoadedScene` (gains a `parts` prop); the exported `CanvasContent` calls `useLine3(props.onFail)` and renders `LoadedScene` or `null` (design S7).
    - `resources.ts`: `buildSceneResources(makeTarget, parts?)`. With `parts`: clone each geometry, register the clones, set `mesh.position` from `part.origin`, use `makePsxMaterial({ color: 0xffffff, vertexColors: true, emissive })` for `VERTEX_COLOR_GROUPS`, keep the belt and cones materials, drop the two `BEACON_LAMP_AT` position lines for that path. Without `parts`, the old `buildGeometries()` path runs unchanged (so existing tests pass).
    - Add resource tests (new `describe` in `resources.test.ts`, built from `loadLine3FromDisk()` with top-level `await`): mesh names equal the groups; each mesh position equals its origin; colour groups use `vertexColors`; the loader's geometry is not the mesh's geometry (cloned); `disposeAll` disposes the clones and not the originals; `applyFrame` over 200 random frames changes no `material.version`.
    - Acceptance: `npx vitest run src/scene` passes; `npm run typecheck`; `npm run lint`; `npm run build`. Optional smoke when a browser can be driven: `npx vite preview`, open the printed URL, dismiss the cold open, confirm the scene draws, `/models/line3.glb` returns 200 and the belt, beacon and lights behave as before. Otherwise the check waits for 7.2.
    - _Requirements: 6.1, 6.2, 6.5 to 6.8, 7.2, 7.3_
  - [x] 4.2 Migrate the tests that read geometry
    - Allowed edits only: `resources.test.ts`, `picking.test.ts`, `lights-out.test.ts` and `framing.test.ts` build from `loadLine3FromDisk()` (top-level `await`) and pass `parts`; in `resources.test.ts` the triangle target becomes 8,000 and the colour test reads `albedoStats` (selectable mean ≥ 0.35, background mean ≤ 0.08) instead of `COLORS` and `PART_COLOR`; in `lights-out.test.ts` the part and neighbour albedo come from `albedoStats` (belt: stripe mean from `COLORS.beltLight` and `COLORS.beltDark`; neighbours use `max`); in `framing.test.ts` the copied `ROOM` and `HANGING` constants are replaced by the GLB camera-clearance check (0.05 m margin, as before) and every other case stays; add a case in `resources.test.ts` that after `applyFrame` at belt phase 0 and at 0.37 the world-space bounds centre of the encoder is within 0.02 m of (−3.7, 0.83, 0.58).
    - Do not delete or weaken any other assertion. In the report list every edited assertion.
    - Acceptance: `npx vitest run src/scene` passes (the raster picking tests take about a minute); every `buildSceneResources(` call in `src` passes `parts`.
    - _Requirements: 7.3, 7.4, 9.2_
  - [x] 4.3 Delete `builders.ts` and the superseded colours
    - Make `parts` required in `buildSceneResources`; remove the old path and the `buildGeometries()` call. Delete `src/scene/geometry/builders.ts`. Remove the group entries of `COLORS` and `PART_COLOR` from `look.ts` (keep `beltLight`, `beltDark`, `SELECTABLE_MIN_ALBEDO`, `BACKGROUND_MAX_ALBEDO`); drop the unused colour lookups in `resources.ts`. Update comments that name `builders.ts` as a source.
    - Acceptance: `Get-ChildItem src -Recurse -Include *.ts,*.tsx | Select-String -Pattern 'geometry/builders','buildGeometries','PART_COLOR'` prints nothing; `Test-Path src/scene/geometry/builders.ts` is False; `npm run typecheck`; `npm run lint`; `npx vitest run src/scene`; `npm run build`.
    - _Requirements: 8.1 to 8.3_
  - [x] 4.4 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, `npm run build` (including `check-bundle`) all pass. From the `vite build` output record the entry chunk gzip size (baseline 121.15 kB) and the scene chunk gzip size (baseline 252.92 kB). Append a `docs/kiro-log.md` row with both numbers.
    - _Requirements: 10.1 to 10.3_

- [ ] 5. Art, group by group (edit Python, regenerate, test, look)
  Each task: replace the baseline `build_<group>()` functions named below with authored ones following the matching row of `design.md` (Layout_Envelope table) and the Art rules; then run `powershell -NoProfile -File art/build.ps1 -Preview -Closeups`; `npx vitest run src/scene` (includes the manifest, content, look and raster picking tests); run the Preview_Checklist on `investigation_427x240.png`, `investigation_x3.png` and the close-ups of the groups you touched; report triangles against budget for each group. A task is done only when every test passes and every checklist answer is yes. If a contract test fails, fix the art, not the test.
  - [x] 5.1 Room shell: `floor`, `walls`, `ceiling`, `tubes`
    - `floor`: slab with top on y = 0, 2 m panel seams as darker strips at least 8 cm wide, one drain (grate raised at most 3 cm), two plain walkway bands in a muted colour. No hazard stripes, no arrows.
    - `walls`: keep the inner planes; add wainscot panels (a darker lower band, relief at most 0.1 m), pilasters every 4 m on the back and left walls, two pipe runs on the back wall at y 2.6 and 3.3, a fuse-box block and a vent grille on the left wall. The right wall stays flat for z > 1.
    - `ceiling`: keep the legacy beams and the two fixture housings (x −2 and 1.5); add trusses between beams, one rectangular duct and one cable tray along the back, a roof deck at y ≥ 5.2. Nothing hangs below y 4.7 except the housings.
    - `tubes`: two lens bars at the legacy positions, nothing else.
    - Budgets: 300 / 900 / 900 / 120.
    - _Requirements: 2.4, 2.5, 3, 4_
  - [x] 5.2 The line: `conveyor`, `belt`, `encoder`
    - `conveyor`: side rails with a lower flange, legs with foot plates and one cross brace per leg pair, head and tail rollers with end caps, the drive shaft toward the motor, the guide rail (y up to 1.04, z about 0.64) with four brackets, and a small bracket that holds the encoder. Nothing inside `Z_belt`; nothing above y 1.1 in `Z_rail`.
    - `belt`: chamfered box, top at y = 0.9, UV as in 2.2, no colours.
    - `encoder`: 12-segment wheel and a centred cross arm, origin on the wheel axis (−3.7, 0.83, 0.58); mount hardware stays in `conveyor`.
    - Budgets: 1100 / 120 / 120.
    - _Requirements: 2.3, 2.6, 3.2, 4_
  - [x] 5.3 Drive train: `motor`, `bearing`, `drive`
    - `motor`: barrel on the z axis at (2.0, 0.9, −1.4), radius 0.32, three ring bands (thickness at least 8 cm) for cooling fins, end bell (radius 0.26) at the far end, fan cover (radius 0.3, darker) at z −1.9 to −2.0, foot plate and two lugs, a chamfered terminal box on top. Base colour `0x7cb4d4` or brighter; mean albedo stays at or above 0.37.
    - `bearing`: pillow block on the shaft at (2.0, 0.9, −0.65): base with two bolt pads, housing, collar ring.
    - `drive`: cabinet 0.6 × 1.4 × 0.4 at (3.1, 0.7, −1.4) with a chamfered door on the camera side, handle, a louvre block of 4 slats at least 8 cm tall, a conduit stub on top. Nothing at x < 2.7. No lamps.
    - Budgets: 650 / 250 / 500.
    - _Requirements: 2.1, 2.2, 2.7, 3.4, 4_
  - [x] 5.4 Booth: `booth`, `plc`, `desk`
    - `booth`: slab, back wall, right wall, roof with a lip, two front pillars (front face on z = −3.0, so the note stays on it), sill (y 0.15 to 0.5), header (y 2.3 to 2.5), beacon base on the roof at (5.2, 2.7, −4.5), a plain shelf (boards and brackets only, no objects on it) in the back-right corner, away from the PLC. Left side and the front window stay open: nothing inside `Z_window`.
    - `plc`: cabinet 0.8 × 1.7 × 0.6 at (4.2, 1.0, −5.6) with a door, a rack-unit block of plain coloured panels, neutral dark lamps or none (no status colours).
    - `desk`: top at y 0.75 to 0.8, four legs, a drawer front with a plain handle, a stool pushed under (a seat on a post; no backrest).
    - Budgets: 1000 / 450 / 350.
    - _Requirements: 2.1, 2.2, 2.7, 3.1, 3.4, 4_
  - [x] 5.5 Paper: `clipboard`, `clipboardInk`, `wallNote`, `noteInk`
    - `clipboard`: board 0.45 × 0.45 standing at (5.4, 1.025, −3.9) facing +z, clip on top, a small stand behind it (z up to −4.15). `clipboardInk`: three plain bars on the board front (0.32, 0.32, 0.22 long, 8 cm tall) with z in [−3.885, −3.875]. `wallNote`: paper 0.4 × 0.5 at (3.8, 1.6, −2.985) with one folded corner. `noteInk`: three plain bars proud of the paper face, z about −2.965. The bars must not look like letters.
    - Budgets: 100 / 40 / 40 / 40.
    - _Requirements: 3.3, 4_
  - [x] 5.6 Beacon: `beaconLamp`, `beaconCones`
    - `beaconLamp`: dome or short cylinder, radius 0.14, height 0.24, a dark ring; origin at (5.2, 2.8, −4.5). `beaconCones`: the legacy two open 12-segment cones (apex at the lamp, 3 m along ±x, radius 0.6; 24 triangles), unchanged.
    - Acceptance adds: `line3.manifest.test.ts` origin check for both groups passes.
    - Budgets: 120 / 24.
    - _Requirements: 2.3, 4_
  - [x] 5.7 Consistency pass
    - Print and check: palette size ≤ 40 colours; every `shade` factor in [0.6, 1.0]; total triangles ≤ 8,000 and each group within budget; GLB size (aim 750 KB or less, hard limit 1.5 MB; if over 1 MB inspect `TEXCOORD_0` and duplicated faces). View all previews, including `investigation_320x240.png` and `cold-open_427x240.png`, run the Preview_Checklist once more, and look for details that shimmer at 427 × 240 (strips narrower than 8 cm, bolts below 6 cm); remove or enlarge them.
    - Run `npm test` once. Append a `docs/kiro-log.md` row with triangles, bytes, palette size and what changed since the baseline.
    - _Requirements: 4.1, 4.2, 4.5, 4.6_

- [x] 6. Documentation and credits
  - [x] 6.1 README and `art/README.md`
    - README Credits: replace "All 3D geometry is built from code primitives" with a sentence that the 3D models are generated by `art/blender/build_line3.py` with Blender and committed as `public/models/line3.glb`, add Blender to the tool list, and keep the rest. If a kit was vendored, link `art/CREDITS.md`.
    - `art/README.md`: final commands, determinism note (identical hashes), the Preview_Checklist, the content rules, how to add a group, and the confirmed exporter table.
    - Acceptance: `Select-String -Path README.md -Pattern 'build_line3'` finds the line and `Select-String -Path README.md -Pattern 'code primitives'` finds nothing.
    - _Requirements: 11.1, 11.2_
  - [x] 6.2 Checkpoint: `npm run lint` and `npx vitest run src/scene scripts` pass. Append a `docs/kiro-log.md` row.

- [ ] 7. Final gate and browser verification
  - [ ] 7.1 Full gate
    - ```powershell
      foreach ($c in 'typecheck','lint','test','test:scenario','build') { npm run $c; if ($LASTEXITCODE -ne 0) { throw "npm run $c failed" } }
      ```
    - From the build output record the entry chunk gzip size (must be within 1 kB of 121.15 kB), the scene chunk gzip size (must be 300 kB or less), and `(Get-Item dist/models/line3.glb).Length`. Confirm `check-bundle` printed "dist/ is clean.".
    - Re-run `powershell -NoProfile -File art/build.ps1` and compare `Get-FileHash` of `public/models/line3.glb` and `art/blender/line3.manifest.json` before and after: equal (the committed files are what the script produces).
    - _Requirements: 10.1 to 10.3_
  - [ ] 7.2 Browser verification at 1280×720 and 1024×768
    - Method: the same as the investigation-room browser check logged on 2026-11-23: build, serve with `npx vite preview --port 4173 --strictPort` (background), drive Chrome over the DevTools protocol with a throwaway script under `node_modules/.cache/` (not committed). Use a Chrome where the scene mounts (WebGL 2 without a major performance caveat; headed if headless cannot). If no browser can be driven, stop and hand these steps to the user; do not tick the task.
    - Run each step at both viewports, `deviceScaleFactor` 1. Save screenshots as `art/previews/browser-<width>x<height>-<step>.png` and view them.
      1. Open the page, dismiss the cold open, skip the guide. Network: `/models/line3.glb` is 200 and at most 1.5 MB; no failed request; console shows no error or warning other than the known `THREE.Clock` deprecation.
      2. Cursor 0: the whole line is centred, the seven parts are distinguishable, the belt is moving, the encoder wheel turns on its own axis (it does not travel around the room).
      3. Cursor 370 then 380: belt slows; at 380 the beacon lights and the cones sweep.
      4. Cursor 605 and 660: lights go out; every part is still distinguishable (screenshot).
      5. Select each part by pointer (centres of `drive`, `belt`, `logbook`, `day-shift`, `night-watch`; `stator` and `bearing` through the Witness_List because other hit boxes cover their centres) and then by the Witness_List: each selects its witness and the outline and marker appear.
      6. With the Notebook open (the room narrows) the line is still centred and the Witness_List covers no part.
      7. Failure path: block `/models/line3.glb` (DevTools protocol `Network.setBlockedURLs`) and reload: no scene, no message, the 2D backdrop and the case still work.
    - Record in a `docs/kiro-log.md` row: date, Chrome version, GPU line from `chrome://gpu` if available, both viewport results, the GLB size, the two gzip sizes, and anything that looked wrong (with the screenshot name).
    - _Requirements: 12.1 to 12.3_
