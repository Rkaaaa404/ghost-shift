# Design Document: scene-assets

## Overview

A headless Blender script (`art/blender/build_line3.py`) builds the 19 draw groups of the Line 3 shed as flat-shaded, vertex-coloured low-poly meshes and exports them as one `public/models/line3.glb` plus a manifest. The lazy scene chunk loads that file with `GLTFLoader`, clones each group's geometry into the existing `buildSceneResources`, and renders it through the unchanged PSX material, upscale and dither pipeline. Blender is a developer tool: the GLB and manifest are committed, and tests, CI and `npm run build` never start it.

The work is staged so the app works after every task. First the script ports the legacy `builders.ts` shapes one-to-one (the baseline). Then the runtime switches to the GLB while the art is still the baseline, which proves the whole pipeline and shows no visual change except the encoder fix. Only after that does the art improve, group by group, by editing Python and regenerating the file.

Ground truth: `requirements.md` of this spec, `investigation-scene` (`requirements.md`, `design.md`), `investigation-room` design (Camera framing, hit-box sizes), `structure.md`, `tech.md`, `product.md`, `#case-1`.

## Facts and what is still unconfirmed

No shell or network was available when this spec was written, so nothing about Blender 5.3 was run. "Confirm in" names the task that checks each fact. When a probe disagrees with this document, the probe wins and the task records the change in `art/README.md`.

| # | Fact | Source | Confirm in |
|---|---|---|---|
| F1 | `blender.exe -b --factory-startup --python-exit-code 1 -P x.py -- args` runs headless, passes args after `--`, and exits non-zero when the script raises | Blender CLI manual | 1.1 |
| F2 | `bpy.ops.export_scene.gltf` accepts `export_format='GLB'`, `export_yup`, `export_apply`, `export_normals`, `export_texcoords`, `export_materials`, `export_vertex_color`, `export_active_vertex_color_when_no_material`, `export_cameras`, `export_lights`, `export_animations`, `export_skins`, `export_extras`, `export_draco_mesh_compression_enable`, `use_selection`, `check_existing` | Blender 4.2 manual; 5.3 not read | 1.1 (`get_rna_type().properties`) |
| F3 | `mesh.color_attributes.new(name, 'FLOAT_COLOR', 'CORNER')` stores linear values, but the exporter writes `COLOR_0` as normalised `UNSIGNED_SHORT` (componentType 5123, 1/65535 steps), not float. Readers use `getX`/`getY`/`getZ`, which de-normalise. Changed in 1.1. | Blender 5.3 probe | 1.1 (read `COLOR_0` back) |
| F4 | A mesh made with `from_pydata` and no material exports `NORMAL` per face (flat) when its polygons are flat shaded | Blender Python API | 1.1 (all three normals of a triangle equal) |
| F5 | The exporter's Y-up conversion maps Blender (x, y, z) to glTF (x, z, −y), and a Blender object location becomes the node translation | glTF spec; Blender manual | 1.1 |
| F6 | The glTF importer brings `COLOR_0` back as a colour attribute that Workbench can show with `color_type='VERTEX'` | Blender manual | 1.1, 2.3 |
| F7 | `GLTFLoader.parseAsync(arrayBuffer, '')` runs in Node for a glb with no images | three r187 source | 1.2 |
| F8 | three removes `.`, `:`, `/`, `[`, `]` from node names and turns spaces into `_`, so group names must be plain camelCase | three `PropertyBinding.sanitizeNodeName` | 1.2 |
| F9 | `three/addons/loaders/GLTFLoader.js` resolves in the installed `three@~0.187.0` | `builders.ts` already imports `three/addons/utils/BufferGeometryUtils.js` | 1.2 |

Documentation to consult: Blender manual "glTF 2.0" import/export page, Blender Python API `bpy.ops.export_scene`, three.js `GLTFLoader` page. They were not read in this session.

## Decisions

| # | Decision | Reason / alternative rejected |
|---|---|---|
| S1 | Port first, improve second. Task 2.2 ports every `builders.ts` function to `geom.py` calls with the same numbers and the legacy colours. | The first GLB then passes every contract test, and the runtime swap can be proven before any art effort. Rejected: modelling and swapping at once, which mixes pipeline bugs with art bugs. |
| S2 | Pure-Python geometry (`geom.py`), then one conversion into `bpy` objects. Not `bpy.ops` and not `bmesh` modelling. | No context or mode dependence in background mode, deterministic, and the maths is testable by `--selftest`. Rejected: `bpy.ops.mesh.primitive_*`, which need an active object and context. |
| S3 | Colour per face, stored as a `FLOAT_COLOR` corner attribute. | Flat per-face colour is the PSX look. Linear values reach `COLOR_0` as normalised 16-bit integers with no colour-space guess; a `BYTE_COLOR` attribute would depend on Blender's sRGB handling. |
| S4 | No materials and no textures in the GLB. Materials stay in `resources.ts`. | Keeps the file parseable in Node, keeps `makePsxMaterial` as the one shader patch, and makes "no text or signage in a texture" mechanically true. |
| S5 | Group origin in the glTF node. `encoder`, `beaconLamp` and `beaconCones` have their origin on their pivot; the rest sit at (0, 0, 0). | Fixes the encoder orbit and removes the `BEACON_LAMP_AT` positioning from `resources.ts`. |
| S6 | `resources.ts` clones the loaded geometry per mount. The loader's copy is never uploaded or disposed. | The cold-open scene and the investigation scene can overlap briefly (investigation-scene Risks). Sharing one geometry across two WebGL contexts would couple their disposal. |
| S7 | The loader gates the scene in `CanvasContent`: an outer component loads, an inner component (the current code) builds resources. | `Scene.tsx` and `Scene.test.ts` (which stubs `CanvasContent`) stay unchanged. `Canvas` mounts at once, so the fog-coloured box shows while the file loads. |
| S8 | `loadLine3()` memoises its promise and `peekLine3()` returns the result synchronously once known. | The cold-open to investigation switch remounts the scene (investigation-scene interpretation 5); the second mount must not show a blank frame. |
| S9 | Triangle-vs-box tests use three's `Box3.intersectsTriangle`, not vertex-only checks. | A large face can span a zone with all its vertices outside it. |
| S10 | The Manifest is also verified against the GLB by a test. | The script writes it, but a test that recomputes triangles, bounds and Albedo_Stats from the real file catches exporter loss (colour space, vertex splitting, wrong axes). |
| S11 | No npm script wraps Blender. `art/build.ps1` does. | `package.json` scripts are listed in `tech.md` and used by hooks; Blender is optional for everyone but the artist. |

## Repository layout

```
art/
├─ README.md                     how to build and preview, confirmed exporter settings, vendoring rules
├─ CREDITS.md                    only when a kit is vendored
├─ build.ps1                     wrapper: -Preview, -Closeups, -SelfTest, -BlenderExe
├─ blender/
│  ├─ geom.py                    pure Python geometry core (no bpy)
│  ├─ build_line3.py             entry: builds 19 groups, exports GLB, writes manifest, verifies the file
│  ├─ render_preview.py          imports the GLB and renders PNGs from the game camera
│  └─ line3.manifest.json        generated, committed
├─ previews/                     generated, git-ignored
└─ vendor/<kit>/                 optional, with licence
public/models/line3.glb          generated, committed
src/scene/assets/
├─ groups.ts                     GEOMETRY_GROUPS, GeometryGroup, VERTEX_COLOR_GROUPS, WITNESS_GROUPS
├─ read-glb.ts                   readGlb(data): GLTFLoader.parseAsync → Group
├─ line3.ts                      LINE3_URL, extractParts, parseLine3, loadLine3, peekLine3
├─ use-line3.ts                  React hook: parts | null, reports 'asset-error'
├─ fixtures/probe-cube.glb       tiny file from task 1.1, for read-glb.test.ts
└─ *.test.ts                     see Tests
src/scene/geometry/overlays.ts   proxies, outline box, marker, belt stripe texture (moved out of builders.ts)
src/scene/test-support/          glb-json.ts, line3-disk.ts, line3-stats.ts
```

`builders.ts` is deleted in task 4.3. Nothing else under `src/scene/geometry/` remains except `overlays.ts`.

## Coordinates

Authoring and the manifest use three.js world axes: X right, Y up, Z toward the camera, metres. This matches `witness-parts.ts`, `look.ts` and the old builders, so every legacy number can be copied.

`geom.py` produces meshes in those axes. `build_line3.py` converts each vertex once with `to_blender(x, y, z) = (x, −z, y)`, which is a rotation (determinant +1) and keeps the winding. The exporter's Y-up conversion `(x, y, z) → (x, z, −y)` then returns the original numbers. Group origins convert the same way. The probe in 1.1 checks this by exporting a box at (1, 2, 3) and reading the glTF position bounds.

## Geometry_Core (`geom.py`)

Pure Python, standard library only. Tuples and lists, no classes beyond one small `Mesh`.

```python
Vec3 = tuple[float, float, float]

class Mesh:
    verts: list[Vec3]
    faces: list[tuple[int, ...]]        # 3 or 4 indices, counter-clockwise seen from outside
    colors: list[Vec3]                  # one linear RGB per face
    uvs: list[list[tuple[float, float]]] | None   # per face, per corner; only `belt` sets it

srgb_hex(0x6fa8c8) -> Vec3                       # sRGB hex to linear RGB
box(center, size, color) -> Mesh                 # 8 verts, 6 quads (12 triangles)
bevel_box(center, size, bevel, color) -> Mesh    # box with one chamfer step (3 to 5 cm)
cyl(axis, center, radius, length, segments, color, radius2=None, caps=True) -> Mesh   # axis 'x' | 'y' | 'z'
cone_open(axis, apex, radius, length, segments, color) -> Mesh   # no cap
prism(points_xz, y0, y1, color) -> Mesh          # extrude a convex polygon in the XZ plane
merge(*meshes) -> Mesh
recolor(mesh, color) -> Mesh
shade(mesh, up=1.0, side=1.0, down=1.0, floor=None) -> Mesh   # per-face brightness factors (baked light)
planar_uv_top_down(mesh, x0, x1, z0, z1) -> Mesh # u from x, v from z
triangle_count(mesh) -> int                      # sum(len(face) - 2)
bounds(mesh) -> (Vec3, Vec3)
signed_volume(mesh) -> float                     # positive for a closed, outward-wound mesh
albedo_stats(mesh) -> (mean, max)                # see Albedo_Stats
```

`selftest()` checks: box 12 triangles and volume `sx·sy·sz`; `cyl` with n segments and caps has `4n − 4` triangles and positive volume; `cone_open` has `n` triangles; `bevel_box` is closed and wound outward; `merge` keeps counts; `shade` keeps every factor in [0.6, 1.0]; `planar_uv_top_down` gives u = (x − x0)/(x1 − x0); `albedo_stats` of a white box is (1, 1).

## Asset_Script (`build_line3.py`)

Sections in order, so a task can add groups without touching the rest:

1. **Constants.** `GROUPS` (the 19 names in `GEOMETRY_GROUPS` order), `BUDGET` (table below), `PIVOT` (encoder, lamp, cones), `PALETTE` (name → sRGB hex, at most 40 entries), `SEED = 1103` for any `random.Random(SEED)`.
2. **Group builders.** One function per group, `def build_<group>() -> Mesh`, returning a mesh in world coordinates. A group whose origin is not (0, 0, 0) is built in world coordinates too; the conversion step subtracts `PIVOT[group]`.
3. **Registry.** `BUILDERS = {name: build_name, ...}`; `main` fails if its keys differ from `GROUPS`.
4. **Self-checks (pre-export).** For each group: triangles ≤ budget; bounds inside the Layout_Envelope; selectable and background mean albedo thresholds with a safety margin (selectable mean ≥ 0.37, background mean ≤ 0.07); total ≤ 8,000; face colours present for every group except `belt` and `beaconCones`; UVs present only for `belt`.
5. **Blender objects.** Clear the default scene (`bpy.ops.wm.read_factory_settings(use_empty=True)` or delete all objects), then for each group: `mesh.from_pydata`, flat shading, the colour attribute, the UV map for `belt`, an object named exactly the group name, linked to the scene collection, location `to_blender(PIVOT)`. No parent, modifier or material.
6. **Export.** `bpy.ops.export_scene.gltf(**kwargs)` with the settings below, kwargs filtered by `get_rna_type().properties`.
7. **Post-export verification.** Read the GLB back with `struct` and `json` (no `bpy`): JSON chunk has exactly 19 nodes with the right names; `images`, `textures`, `materials`, `cameras`, `animations`, `skins`, `extensionsUsed` absent; each mesh has one primitive; triangle counts equal `triangle_count`; `COLOR_0` exists exactly for the colour groups; `TEXCOORD_0` only on `belt`; POSITION accessor `min`/`max` (plus the node translation) give the bounds.
8. **Manifest.** Write sorted-key JSON, five decimals, `\n` line endings, no timestamps.

### Exporter settings (to confirm in 1.1)

| Option | Value | Why |
|---|---|---|
| `export_format` | `'GLB'` | One file |
| `export_yup` | `True` | three is Y-up |
| `use_selection` | `False` | The scene holds only the 19 objects |
| `export_apply` | `True` | No modifiers exist; harmless |
| `export_normals` | `True` | Flat normals for Lambert |
| `export_texcoords` | `True` | `belt` only; the others have no UV map |
| `export_materials` | `'NONE'` | No materials (S4) |
| `export_vertex_color` | `'ACTIVE'` | Export the active colour attribute although no material uses it (name per Blender 4.2; 5.3 unconfirmed) |
| `export_active_vertex_color_when_no_material` | `True` | Same purpose, older name |
| `export_cameras`, `export_lights`, `export_animations`, `export_skins`, `export_extras` | `False` | Nothing to export |
| `export_draco_mesh_compression_enable` | `False` | The runtime has no Draco decoder |
| `check_existing` | `False` | Overwrite |

Options missing in 5.3 are dropped with a printed notice. The script fails if `export_format`, `export_yup`, `export_normals` or `export_texcoords` is missing, or if the post-export verification fails (for example no `COLOR_0`).

## Layout_Envelope, budgets and brief per group

World bounds (min, max) in game axes. The legacy shapes (`builders.ts`) define the "must still be there" volume; the envelope allows detail around it. Budgets are triangle maxima and sum to 7,124 (limit 8,000, so about 10% headroom).

| Group | Origin | Envelope x | Envelope y | Envelope z | Budget | Brief |
|---|---|---|---|---|---|---|
| `floor` | 0,0,0 | −8.6…8.6 | −0.3…0.05 | −7.6…5.1 | 300 | Concrete slab (top on y = 0), 2 m panel seams as darker strips at least 8 cm wide, a floor drain, two plain walkway bands. No hazard stripes. |
| `walls` | 0,0,0 | −8.6…8.6 | 0…6.2 | −7.6…5.1 | 900 | Slabs outside the inner planes x = ±8 and z = −7. Wainscot panels, pilasters, pipe runs, a fuse box, a vent. Relief at most 0.15 m. Right wall flat for z > 1 (camera clearance). |
| `ceiling` | 0,0,0 | −8.6…8.6 | 4.1…6.2 | −7.6…5.1 | 900 | The legacy beams (y 4.7 to 4.9) and the two fixture housings at x −2 and 1.5 (y 4.24 to 4.36), plus trusses, a duct, cable trays, a roof deck at y ≥ 5.2. Nothing below y 4.7 except the housings. |
| `tubes` | 0,0,0 | −3.0…2.5 | 4.0…4.4 | −0.4…0.4 | 120 | Lens bars only (they glow). Housings and hangers go in `ceiling`. |
| `conveyor` | 0,0,0 | −4.3…2.4 | 0…1.3 | −1.0…0.9 | 1100 | Side rails, legs with feet plates and cross braces, rollers, drive shaft toward the motor, the guide rail and four brackets (y up to 1.04 at z ≈ 0.64), encoder mounting bracket. |
| `belt` | 0,0,0 | −4.1…2.1 | 0.75…0.95 | −0.4…0.6 | 120 | Top face at y = 0.9 from x = −4 to 2, z −0.3 to 0.5, chamfered edges. UV: u from x, v from z. No vertex colour (stripes come from the code texture). |
| `encoder` | wheel axis (−3.7, 0.83, 0.58) | −3.9…−3.5 | 0.65…1.0 | 0.45…0.7 | 120 | Wheel with a cross arm centred on the axis: point-symmetric, so the bounds centre stays on the pivot while it turns. Mount hardware goes in `conveyor`. |
| `motor` | 0,0,0 | 1.55…2.45 | 0.4…1.45 | −2.1…−0.9 | 650 | Barrel on the z axis (centre (2.0, 0.9, −1.4), radius 0.32), cooling fins, end bells, fan cover, foot plate, terminal box on top. |
| `bearing` | 0,0,0 | 1.7…2.3 | 0.55…1.15 | −0.9…−0.4 | 250 | Pillow block on the shaft at (2.0, 0.9, −0.65): base with bolt pads, housing, collar. |
| `drive` | 0,0,0 | 2.7…3.5 | 0…1.55 | −1.7…−1.1 | 500 | Cabinet 0.6 × 1.4 × 0.4 at (3.1, 0.7, −1.4): door, handle, louvre block, a conduit stub on top. Nothing at x < 2.7 (the motor hit box ends at x = 2.4). |
| `booth` | 0,0,0 | 3.3…7.3 | 0…3.0 | −6.2…−2.8 | 1000 | Slab, back and right walls, roof, two front pillars (front face at z = −3.0, so the note stays on it), sill (y 0.15 to 0.5), header (y 2.3 to 2.5), beacon base on the roof at (5.2, 2.7, −4.5), a plain shelf in the back corner. Left side and front window open. |
| `plc` | 0,0,0 | 3.7…4.7 | 0.1…1.95 | −5.95…−5.2 | 450 | Cabinet 0.8 × 1.7 × 0.6 at (4.2, 1.0, −5.6): door, rack units, neutral lamps (no status colours). |
| `desk` | 0,0,0 | 4.5…6.3 | 0.1…0.85 | −4.4…−3.5 | 350 | Top at y 0.75 to 0.8 (x 4.6 to 6.2, z −4.35 to −3.55), legs, drawer front, a stool pushed under. |
| `clipboard` | 0,0,0 | 5.1…5.7 | 0.78…1.35 | −4.15…−3.75 | 100 | Board 0.45 × 0.45 standing at (5.4, 1.025, −3.9) facing +z, clip on top, a small foot or stand behind it. |
| `clipboardInk` | 0,0,0 | 5.2…5.6 | 0.885…1.2 | −3.9…−3.8 | 40 | Three plain bars on the board front (lengths 0.32, 0.32, 0.22). |
| `wallNote` | 0,0,0 | 3.55…4.05 | 1.3…1.9 | −3.02…−2.93 | 40 | Paper 0.4 × 0.5 on the front-left pillar at (3.8, 1.6, −2.985). |
| `noteInk` | 0,0,0 | 3.6…4.0 | 1.4…1.8 | −2.99…−2.93 | 40 | Three plain bars proud of the paper face (z −2.965). |
| `beaconLamp` | lamp (5.2, 2.8, −4.5) | 5.03…5.37 | 2.65…2.95 | −4.67…−4.33 | 120 | Dome or short cylinder (radius 0.14, height 0.24) with a dark ring. |
| `beaconCones` | lamp (5.2, 2.8, −4.5) | 2.2…8.2 | 2.15…3.45 | −5.15…−3.85 | 24 | Two open 12-segment cones, apex at the lamp, 3 m long, radius 0.6, along ±x. Unchanged from legacy. |

Witness to Group mapping (`WITNESS_GROUPS`, used by tests): `drive → [drive]`, `stator → [motor]`, `belt → [belt, encoder]`, `logbook → [plc]`, `bearing → [bearing]`, `day-shift → [wallNote, noteInk]`, `night-watch → [clipboard, clipboardInk]`.

### Art rules

- **Size of detail.** One internal pixel is about 5 cm at the line (A7). No feature smaller than 6 cm, and a coloured strip or patch must be at least 8 cm wide, or it flickers under vertex snapping.
- **Silhouette first.** Chamfer the large edges once (3 to 5 cm). Use 8 to 12 segments for round parts. Prefer colour patches on faces over geometry for screws and seams.
- **Baked light.** `shade(up=1.0, side=0.85, down=0.7)` on background groups and the booth; at most a 10% effect on Selectable_Groups, which must still reach their albedo floor.
- **Palette.** One named palette, at most 40 colours, dull industrial hues. Accent colours are rare and small. Group base colours start from the legacy `COLORS` values; Selectable_Group bases are raised slightly so dark details keep the mean at 0.37 or more (the legacy motor base sits at 0.356, so any dark detail would fall below 0.35).
- **Set dressing** is allowed on `walls`, `ceiling`, `booth`, `floor` and `desk` only, and never inside a Keep_Out_Zone or within 1 m (in plan) of the belt footprint.
- **Not allowed anywhere:** people or anything shaped like a torso, head, limb, coat, hat, glove or boot; debris, tools, crates or pallets near the conveyor; letters, numerals, pictograms, arrows, logos, hazard stripes, dials, gauges, clock faces; transparency or glass; coloured lamps that suggest run or fault.

## Keep_Out_Zones

| Zone | Box (x, y, z) | Rule |
|---|---|---|
| `Z_belt` | x −4.2…2.2, y 0.95…1.8, z −0.35…0.50 | No triangle of any Group |
| `Z_rail` | x −4.2…2.2, y 0.93…1.8, z 0.52…0.85 | Only `conveyor` and `encoder`; every triangle there has max y ≤ 1.1 |
| `Z_line` | x −5.0…3.0, y 0.05…2.2, z −1.3…1.5 | Only `conveyor`, `belt`, `encoder`, `motor`, `bearing`, `drive` and `floor` |
| `Z_window` | x 4.15…6.35, y 0.55…2.25, z −3.2…−2.8 | No triangle of any Group (the booth front stays open) |
| Hit boxes | each `WITNESS_PARTS` box | Only the witness's own Groups plus `floor`, `conveyor`, `booth`, `desk` may intersect it |
| Camera | investigation preset position | Distance to every triangle: at least 0.6 m for Groups other than `floor` and `walls`, at least 0.05 m for those two; no `walls` vertex with x in (7.0, 7.99) and z > 1.0 |
| Camera | cold-open preset position | Same distances |

Triangle-box tests use `Box3.intersectsTriangle` (S9); distances use `Triangle.closestPointToPoint`. Rules for belt, rail and line carry the content rule 3.4: nothing can sit on or against the conveyor.

## Albedo_Stats

For a Group with vertex colours, `mean = Σ_t area(t) · avg(L(v₁), L(v₂), L(v₃)) / Σ_t area(t)` and `max = max over vertices of L`, where `L(r, g, b) = 0.2126 r + 0.7152 g + 0.0722 b` on the linear colour values. This is the same luminance `resources.test.ts` uses on three `Color`s, so thresholds carry over: `SELECTABLE_MIN_ALBEDO = 0.35`, `BACKGROUND_MAX_ALBEDO = 0.08`.

The `belt` mean is computed from `beltLight` and `beltDark` in `look.ts`, as `lights-out.test.ts` does today.

`lights-out.test.ts` keeps its formula. Its part albedo comes from `mean` of the part's Group (belt: stripe mean) and each neighbour's albedo from its Group `max` (conservative). With the emissive floor of 0.13 on parts, the 3:1 ratio has a wide margin.

## Manifest schema (`art/blender/line3.manifest.json`)

```json
{
  "schema": 1,
  "generator": "art/blender/build_line3.py",
  "blender": "5.3.x",
  "units": "metres, three.js world axes (Y up)",
  "glb": { "file": "public/models/line3.glb", "bytes": 0 },
  "totals": { "groups": 19, "triangles": 0, "vertices": 0 },
  "groups": {
    "floor": {
      "triangles": 0, "vertices": 0, "budget": 300,
      "origin": [0, 0, 0],
      "bounds": { "min": [0, 0, 0], "max": [0, 0, 0] },
      "albedo": { "mean": 0.0, "max": 0.0 }
    }
  }
}
```

`bounds` are world bounds including the origin. `albedo` is `null` for `belt` and `beaconCones`. `vertices` and `bytes` come from the post-export read-back. Keys are sorted; numbers have at most five decimals.

## Preview_Script (`render_preview.py`)

1. Parse `--glb`, `--look`, `--out`, `--closeups`, `--flat`.
2. Read `CAMERA_PRESETS` from `look.ts` with a regex on the `investigation` and `cold-open` entries (`position: [..]`, `target: [..]`, `fov: n`). Print the parsed numbers. Exit non-zero if a value is missing or not finite, so a format change in `look.ts` fails loudly.
3. Clear the scene, import the GLB with `bpy.ops.import_scene.gltf`. If the importer drops the colour attribute (F6), fall back to calling the Asset_Script's object builder (the objects are the same).
4. Camera: location `to_blender(position)`; rotation `(to_blender(target) − location).to_track_quat('-Z', 'Y').to_euler()`; `sensor_fit = 'VERTICAL'` and `angle_y = radians(fov)`, because three's `fov` is the vertical angle; resolution from the image size so the aspect matches.
5. Workbench engine: `shading.light = 'STUDIO'` (`'FLAT'` with `--flat`), `shading.color_type = 'VERTEX'`, `render_aa = 'OFF'`, view transform `Standard`, near-black world. These are not the game's look (no fog, no dim lights, no dither); the browser task judges the real look.
6. Outputs: `investigation_427x240.png`, `investigation_x3.png` (1281 × 720, built by repeating each pixel 3 × 3 with numpy, so hard pixels), `investigation_320x240.png` (aspect 4:3, as the 1024 × 768 notebook-closed case), `cold-open_427x240.png`. With `--closeups`, for each of `motor`, `drive`, `plc`, `booth`, `desk`, `clipboard`, `wallNote`, `conveyor`, `beaconLamp`: a 640 × 360 render from a camera framed on that Group's bounds (distance 2.5 × the bounds diagonal, from the investigation camera's side, looking at the bounds centre).

### Preview_Checklist (used by every art task)

Open each PNG with the file-view tool and answer yes or no. A "no" means the task is not done.

1. Seven witness parts are each identifiable by shape alone (drive cabinet, motor, belt with wheel, PLC cabinet, bearing block, wall note, clipboard).
 2. The whole line is centred and nothing solid cuts off or hides a witness part. The `beaconCones` are a translucent light sweep that rotates at runtime; they are judged only on hiding no witness part, not on crossing the booth (advisor decision, 5.6).
3. No person, body part, clothing or helmet shape appears anywhere.
4. Nothing sits on or against the belt or guide rail except the rail and its four brackets.
5. No letter, number, symbol, arrow, hazard stripe, dial or gauge appears.
6. Nothing in the booth looks like a status light (red, green or amber lamps).
7. The lower third of the 427 × 240 image reads as a floor and machines, not as noise.

## Runtime

### `groups.ts`

```ts
export const GEOMETRY_GROUPS = [ /* the 19 names, same order as today */ ] as const;
export type GeometryGroup = (typeof GEOMETRY_GROUPS)[number];
export const VERTEX_COLOR_GROUPS: readonly GeometryGroup[] = GEOMETRY_GROUPS.filter((g) => g !== 'belt' && g !== 'beaconCones');
export const WITNESS_GROUPS: Record<Witness, readonly GeometryGroup[]>;   // table above
```

### `line3.ts`

```ts
export interface Line3Part { geometry: BufferGeometry; origin: Vec3 }
export type Line3Parts = Record<GeometryGroup, Line3Part>;
export const LINE3_URL = `${import.meta.env.BASE_URL}models/line3.glb`;
export function extractParts(root: Object3D): Line3Parts;      // validation of requirement 6.3
export function parseLine3(data: ArrayBuffer): Promise<Line3Parts>;   // readGlb + extractParts
export function loadLine3(): Promise<Line3Parts>;              // memoised; clears the memo on rejection
export function peekLine3(): Line3Parts | null;                // set when a load or parse succeeds
```

`loadLine3` calls `new GLTFLoader().loadAsync(LINE3_URL)` and then `extractParts(gltf.scene)`. The file is statically imported, so `GLTFLoader` lands in the existing lazy scene chunk. No Draco, KTX2 or meshopt loader is configured. The module contains no `fetch`, `location` or `http` text (`source-rules.test.ts`), uses no dynamic `import()` (P11), and imports only `three`, `three/addons/*` and files in `src/scene`.

`extractParts` checks: each top-level child is a `Mesh`; no child has children; names equal `GEOMETRY_GROUPS` exactly once each; quaternion is identity within 1e-6 and scale is 1; `position` and `normal` exist; `color` exists for `VERTEX_COLOR_GROUPS` and an itemSize-4 colour is rewritten as itemSize 3; `belt` has `uv`; origin is `mesh.position`.

### `use-line3.ts`

```ts
export function useLine3(onFail: (reason: FailReason) => void): Line3Parts | null
```

State starts from `peekLine3()`. Otherwise an effect calls `loadLine3()` and sets the state; a rejection calls `onFail('asset-error')` once. A `live` flag ignores a result after unmount (React StrictMode runs the effect twice; the memoised promise makes that harmless). `FailReason` gains `'asset-error'`.

### `CanvasContent.tsx`

The current component body moves unchanged into `LoadedScene` (same file) and receives `parts`. The exported `CanvasContent` becomes:

```tsx
export function CanvasContent(props: CanvasContentProps): JSX.Element | null {
  const parts = useLine3(props.onFail);
  return parts === null ? null : <LoadedScene {...props} parts={parts} />;
}
```

While `parts` is null, `Canvas` is mounted and the frame loop is `demand` with nothing to render; the fog-coloured `.gs-scene-canvas` background shows. When `LoadedScene` mounts, its existing effects invalidate a frame.

### `resources.ts`

`buildSceneResources(makeTarget, parts?)`. In the swap task the parameter is optional and the old `buildGeometries()` path stays; in the cleanup task it becomes required.

- Group geometry: `part.geometry.clone()`, registered for disposal. `mesh.position.set(...part.origin)`. The lines `parts.beaconLamp.position.set(...BEACON_LAMP_AT)` and `parts.beaconCones.position.set(...BEACON_LAMP_AT)` go away; `BEACON_LAMP_AT` stays in `look.ts` for the spot light and for the manifest test.
- Materials: `makePsxMaterial({ color: 0xffffff, vertexColors: true, emissive })` for every `VERTEX_COLOR_GROUPS` entry. `belt` keeps `{ color: 0xffffff, map: beltTexture }`. `beaconCones` keeps its `MeshBasicMaterial`.
- Proxies, outline box, marker and the belt texture come from `geometry/overlays.ts`, unchanged.
- `applyFrame` is unchanged. The encoder rotation now turns about the wheel axis because the mesh origin is on it.

`psx-material.ts` is unchanged. `vertexColors` changes the program parameters, and three includes them in its program key next to `customProgramCacheKey`, so the shared key stays correct. `psx-material.test.ts` keeps passing.

## Tests

All run in Vitest's `node` project, need no GPU and no Blender, and read the committed GLB and manifest. A missing file fails with "run art/build.ps1".

| File | Asserts |
|---|---|
| `read-glb.test.ts` | The fixture parses in Node; has `color` and flat normals; JSON chunk has no images or materials (F7, F8) |
| `line3.test.ts` | Real GLB parses to 19 parts; one rejection case per 6.3 item (synthetic `Group`s); itemSize-4 colour becomes 3; `loadLine3` memoises, clears after failure, and `peekLine3` follows (fetch stubbed with the file's bytes) |
| `use-line3.test.ts` (`// @vitest-environment jsdom`) | Initial `peekLine3` value; success sets the parts; rejection calls `onFail('asset-error')` once; no call after unmount |
| `line3.manifest.test.ts` | Manifest groups equal `GEOMETRY_GROUPS`; GLB nodes equal the same; triangles per group equal the GLB and are within budget; total ≤ 8,000; bytes ≤ 1.5 MB and equal the manifest; bounds and origins equal the GLB within 0.001 and lie inside the Layout_Envelope; **each witness hit box intersects its Groups' bounds, contains their centre, and holds at least 60% of their volume** |
| `line3.content.test.ts` | JSON-chunk content rules (3.5); the Keep_Out_Zones and hit-box clutter rule; camera clearance; belt UV; encoder symmetry and pivot; wall relief |
| `line3.look.test.ts` | Albedo_Stats from the GLB equal the manifest within 0.001; selectable means ≥ 0.35; background means ≤ 0.08; lights-out contrast ≥ 3:1 |
| `resources.test.ts` (migrated) | Existing cases, built from the disk GLB; triangle target 8,000; encoder bounds centre stays on the pivot at belt phases 0 and 0.37 |
| `picking.test.ts`, `lights-out.test.ts`, `framing.test.ts` (migrated) | Existing cases; `framing.test.ts` replaces the copied `HANGING` and `ROOM` constants with the GLB camera-clearance check |

`src/scene/test-support/line3-disk.ts` (`loadLine3FromDisk()`, `readManifest()`) uses `node:fs`; Requirement 14.3 allows that for `test-support`. `line3-stats.ts` holds triangle iteration, bounds, area, Albedo_Stats and the zone helpers.

## Behaviour map (what must not change)

| Behaviour | Where | Kept by |
|---|---|---|
| Belt scroll | `applyFrame`: `beltTexture.offset.x` | `belt` UV u = x (test) and the stripe texture `repeat` 12 |
| Encoder spin | `applyFrame`: `parts.encoder.rotation.z` | Origin on the wheel axis (fixes the orbit) |
| Motor glow, tube level, beacon | `applyFrame`: emissive on `motor`, `tubes`, `beaconLamp`; light intensities | Group names; `tubes` holds only lens bars |
| Cones | visibility, `rotation.y`, opacity | Origin at the lamp; 24 triangles, open cones |
| Ink and note | `visible` of `clipboardInk`, `noteInk` | Group names |
| Lights-out | ambient and overhead levels, selectable emissive floor | Unchanged code; albedo test |
| Picking and outline | proxies, outline box, marker | `witness-parts.ts` and `overlays.ts` unchanged |
| Disposal | `registry` | Clones registered; the loader's copy untouched |
| 2D fallback | `failOnce`, `onUnavailable` | New reason code only |

## Bundle and size

- GLB: expected 450 to 750 KB (about 14k vertices at 40 bytes plus indices); hard limit 1.5 MB. If larger than 1 MB, check that no `TEXCOORD_0` exists outside `belt`, no tangents are written, and no group has duplicated faces.
- `GLTFLoader` is about 15 to 20 KB gzip in the scene chunk, offset a little by deleting `builders.ts`. Expect 265 to 275 KB gzip against the 300 KB limit (baseline 252.92 kB).
- `check-bundle` scans `dist/models/line3.glb` as latin1. A binary file would need the literal bytes `AQ.` followed by 20 key characters to trip the `AQ.` rule, so a hit is very unlikely; if it happens, requirement 10.4 applies.

## Ownership

`structure.md` gets this row (task 0.1):

| Spec | Owns |
|---|---|
| `scene-assets` | `art/**`, `public/models/**`, `src/scene/assets/**`, `src/scene/test-support/{glb-json,line3-disk,line3-stats}.ts`. In `src/scene` it may also change `resources.ts`, `CanvasContent.tsx`, `look.ts` (group colours and `BEACON_LAMP_AT` only), `health/fail-reason.ts`, `geometry/**` (extract `overlays.ts`, delete `builders.ts`) and the tests that read geometry, group colours or copied room constants: `resources.test.ts`, `picking.test.ts`, `lights-out.test.ts`, `framing.test.ts`, `source-rules.test.ts`. Also the test-support block of `eslint.config.js` and its case in `scripts/lint-rules.test.ts`, the README Credits section, and `.gitignore` (`art/previews/`). It never changes `src/sim`, `src/engine`, `src/data`, `api`, `src/ui`, other `scripts/`, `mapping.ts`, `animation.ts`, `animator.ts`, `transitions.ts`, `constants.ts`, `picking.ts`, `witness-parts.ts`, `materials/**` or `WitnessList.tsx`. |

## Risks

| Risk | Mitigation |
|---|---|
| Blender 5.3 differs from the 4.x API this design assumed (exporter option names, colour attribute handling, flat shading) | Task 1.1 probes every item before any dependent work; the Asset_Script filters options and verifies the written file |
| The exporter writes `COLOR_0` in a colour space that darkens or washes the scene | `line3.look.test.ts` recomputes Albedo_Stats from the GLB and compares them with the numbers the script computed before export |
| `GLTFLoader.parseAsync` does not run in Node | Task 1.2 proves it first. Fallback: parse in the `jsdom` environment for those test files only; no shipped code changes |
| Authored detail below the pixel size shimmers under vertex snapping | Art rules (6 cm, 8 cm strips), `shade` kept mild, and the browser task at both sizes |
| A new prop hides a witness part | `picking.test.ts` raster check (visible and hidden shares), hit-box clutter rule, Preview_Checklist 1 and 2 |
| Stale browser cache serves an old GLB after regeneration | Accepted for a static demo host; a hard reload fixes it. If it matters at deploy time, add a version query to `LINE3_URL` |
| The preview regex breaks when `look.ts` is reformatted | The script prints the parsed values and exits non-zero on failure |
| `blender.exe` returns before the export finishes in some launchers | The wrapper calls `blender.exe` directly (not `blender-launcher.exe`) and checks the exit code and the output files |

## Requirement traceability

| Requirement | Design section | Verified by |
|---|---|---|
| 1 Asset_Script | Asset_Script, Exporter settings, `build.ps1` | 2.1, 2.2 commands; hash equality |
| 2 Layout fidelity | Layout_Envelope, Keep_Out_Zones | `line3.manifest.test.ts`, `line3.content.test.ts` |
| 3 Content rules | Art rules, Keep_Out_Zones, Preview_Checklist | `line3.content.test.ts`, checklist |
| 4 Look and budgets | Budgets, Albedo_Stats, Bundle | `line3.manifest.test.ts`, `line3.look.test.ts` |
| 5 Preview renders | Preview_Script | 2.3 command, checklist |
| 6 Runtime loading | Runtime | `line3.test.ts`, `use-line3.test.ts`, `resources.test.ts` |
| 7 Behaviour preserved | Behaviour map | Existing scene tests, encoder test |
| 8 Remove primitives | Repository layout | `rg builders` empty, typecheck |
| 9 Tests | Tests | The files above |
| 10 Bundle and size | Bundle and size | `npm run build`, chunk sizes |
| 11 Credits | Ownership | README diff |
| 12 Browser verification | task 7.2 | Screenshots and recorded results |
| 13 Optional kit | Asset_Script, Art rules | Same tests |
| 14 Steering | Ownership | Task 0.1, 0.2, 1.3 |
