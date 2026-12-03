# Design: Asset Enhancement

Implements `requirements.md` (R1–R5). All coordinates are world metres, in the same frame as `COLLIDERS` in `src/scene/WorldCanvas.tsx`. `rotY` is in radians. A prop's front faces local +Z (the convention of the existing back-wall props at `rotY = 0` and the restroom sinks at `rotY = π`).

## 0. File Map

| File | Status | Symbols |
|---|---|---|
| `src/scene/propPlacements.ts` | NEW (pure, no DOM) | `BoxCollider`, `GLB_NATIVE_DIMS`, `PropPlacement`, `STATIC_PROP_PLACEMENTS`, `PROP_COLLIDERS`, `KEEP_OUT_ZONES`, `NPC_PATHS`, `footprintOf()`, `blockedByAny()` |
| `src/scene/propPlacements.test.ts` | NEW | R1.2–R1.12 |
| `src/scene/handGrip.ts` | NEW (three math only) | `GRIP`, `RightHandBones`, `collectRightHandBones()`, `distanceToAxis()`, `applyRightHandFlashlightGrip()`, `GripResult` |
| `src/scene/handGrip.test.ts` | NEW | R2.1–R2.5 |
| `src/scene/psxPostFX.ts` | NEW | `PsxPostFX`, `PsxPostFXOptions`, `isPsxPostFXEnabled()`, `createPsxPostFX()`, `PSX_FRAGMENT_SHADER` |
| `src/scene/psxPostFX.test.ts` | NEW | toggle and shader-string checks |
| `src/scene/factoryFx.ts` | NEW (pure) | `MIST_BOUNDS`, `MIST_COUNT`, `MistField`, `createMistField()`, `stepMist()`, `mistOpacityFor()`, `BeaconState`, `beaconStateFor()` |
| `src/scene/factoryFx.test.ts` | NEW | R4.1–R4.5 |
| `src/audio/synthVoices.ts` | NEW | `getNoiseBuffer()`, `playDoorSequence()`, `playStingerHit()`, `playKnockTriplet()`, `playCreakScare()`, `playShriek()`, `ChaseLoop` |
| `src/audio/synthVoices.test.ts`, `src/audio/soundEngine.test.ts` | NEW | R5.1–R5.8 |
| `src/scene/WorldCanvas.tsx` | MODIFY | `COLLIDERS`, `placeGLB`, GLB placement block (~L556–590), streetlight, `camPreset`, `onResize`, `animate` render call, cleanup |
| `src/scene/gltfLoader.ts` | MODIFY | new `loadCroppedPropGLB()`; `loadRiggedFirstPersonArms()` grip section (~L626–668) |
| `src/scene/factoryBuilder.ts` | MODIFY | `FactoryRig` (+`disposeFx`), `createScadaScreenTexture`, beacon block, `update` |
| `src/audio/soundEngine.ts` | MODIFY | `export class SoundEngine`; remove 3 `HTMLAudioElement` fields; `startChaseBgm`, `stopChaseBgm`, `playDoorOpenClose`, `playJumpscare`; header comment |
| `ATTRIBUTIONS.md`, `docs/kiro-log.md` | MODIFY (last) | audio provenance, evidence row |
| `src/App.tsx`, `src/sim/**`, `src/ghost/**`, `.kiro/steering/**`, `LICENSE` | UNTOUCHED | |

---

## 1. GLB Props (R1)

### 1.1 Footprint math

`loadNormalizedGLB` scales a model to `targetHeight`, puts `min.y` on the floor, and recentres the bbox in XZ. The world footprint is therefore deterministic:

```ts
export function footprintOf(p: PropPlacement): BoxCollider {
  const d = GLB_NATIVE_DIMS[p.model];
  const s = p.height / d.h;
  const hw = (d.w * s) / 2, hd = (d.d * s) / 2;
  const c = Math.abs(Math.cos(p.rotY)), sn = Math.abs(Math.sin(p.rotY));
  const ex = hw * c + hd * sn, ez = hw * sn + hd * c;
  return { minX: p.x - ex, maxX: p.x + ex, minZ: p.z - ez, maxZ: p.z + ez };
}
```

A rotation by π gives the same AABB. If a GLB turns out to face backwards in the visual check, flip `rotY` by π and the colliders stay valid.

### 1.2 `GLB_NATIVE_DIMS` (measured from GLB accessor min/max with node TRS applied)

| model | w | h | d | notes |
|---|---|---|---|---|
| `prop_oven.glb` | 1.011 | 1.617 | 1.120 | same kit module as the cabinet |
| `prop_kitchen_cabinet.glb` | 1.011 | 1.625 | 1.120 | |
| `prop_upper_cabinet.glb` | 1.011 | 1.567 | 1.071 | |
| `prop_sink.glb` | 1.389 | 1.447 | 0.815 | native minY 0.15; the loader drops it to the floor |
| `prop_drawer.glb` | 4.153 | 1.577 | 1.336 | wide 3-drawer sideboard |
| `prop_trashcan.glb` | 1.223 | 1.846 | 1.223 | |
| `prop_streetlight.glb` | 0.132 | 1.090 | 0.132 | |
| `prop_door.glb` | 1.736 | 4.188 | 0.420 | hinge pivot; the loader recentres it |
| `prop_table.glb` | 1.941 | 1.147 | 1.941 | |
| `coffeeMug.glb` (raw) | 10.000 | 3.168 | 10.000 | contains a 10×1×10 baked slab, see §1.6 |

### 1.3 `STATIC_PROP_PLACEMENTS` (exact values)

"Change" refers to the current `placeGLB` line in `WorldCanvas.tsx`. Each prop moved into the table SHALL be deleted from the inline `placeGLB` block, so nothing is placed twice. Props not listed stay inline and unchanged.

| id | model | height | x | y | z | rotY | footprint x | footprint z | collider | change |
|---|---|---|---|---|---|---|---|---|---|---|
| `diner_cab_a` | kitchen_cabinet | 0.92 | -4.00 | 0 | -5.32 | 0 | -4.286..-3.714 | -5.637..-5.003 | kitchen | NEW |
| `diner_oven` | oven | **0.92** | -3.40 | 0 | **-5.32** | 0 | -3.688..-3.112 | -5.639..-5.001 | kitchen | was h 1.15, z -5.15 (F6) |
| `diner_cab_b` | kitchen_cabinet | 0.92 | -2.80 | 0 | -5.32 | 0 | -3.086..-2.514 | -5.637..-5.003 | kitchen | NEW |
| `diner_sink` | sink | 0.92 | -2.02 | 0 | -5.38 | 0 | -2.462..-1.578 | -5.639..-5.121 | kitchen | NEW |
| `br_cab_a` | kitchen_cabinet | 0.92 | **-9.60** | 0 | **-5.32** | 0 | -9.886..-9.314 | -5.637..-5.003 | `br_cab_a` | was x -9.5, z -5.25 (F4) |
| `br_cab_b` | kitchen_cabinet | 0.92 | **-7.95** | 0 | **-5.32** | 0 | -8.236..-7.664 | -5.637..-5.003 | `br_cab_b` | was x -8.3 (F4) |
| `br_upper_cab` | upper_cabinet | 0.75 | **-9.60** | 2.0 | **-5.39** | 0 | -9.842..-9.358 | -5.646..-5.134 | — (wall-hung) | was x -9.5, z -5.4 |
| `br_drawer` | drawer | **0.62** | **-11.38** | 0 | **-3.00** | π/2 | -11.643..-11.118 | -3.816..-2.184 | `br_drawer` | was h 1.45 at (-11.1,-1.6) (F2) |
| `br_door_w1` | door | 2.25 | -11.60 | 0 | **1.00** | π/2 | -11.713..-11.487 | 0.534..1.466 | — | was z 0.8 (F5) |
| `br_trash` | trashcan | 0.70 | -6.50 | 0 | -4.80 | 0.2 | -6.774..-6.226 | -5.074..-4.526 | `br_trash` | collider only |
| `store_trash` | trashcan | 0.72 | 4.10 | 0 | 3.80 | -0.4 | 3.787..4.413 | 3.487..4.113 | `store_trash` | collider only |
| `ext_light_w` | streetlight | 4.8 | -6.50 | 0 | 10.50 | 0.4 | -6.88..-6.12 | 10.12..10.88 | — | emissive head only |
| `ext_light_e` | streetlight | 4.8 | **6.50** | 0 | 10.50 | -0.4 | 6.12..6.88 | 10.12..10.88 | — | NEW |
| `mug_counter` | coffeeMug (cropped) | 0.095 | **-3.55** | 1.05 | **-2.72** | 0.4 | — | — | — | replaces the raw mug at (-2.95,1.05,-2.85) |
| `mug_breakroom` | coffeeMug (cropped) | 0.095 | -9.05 | 0.785 | -1.35 | -0.6 | — | — | — | NEW, on the `prop_table` top |

Clearances checked: diner neighbour gaps are 0.026 / 0.026 / 0.052 m. `br_cab_a` clears the back door (`x ≥ -9.267`) by 0.047 m, and the door clears `br_cab_b` by 0.097 m. `br_drawer` clears the fridge (`z ≤ -4.55`) by 0.73 m and the doorway jamb (`z ≥ -1.66`) by 0.52 m. `br_door_w1` clears the jamb (`z ≤ 0.46`) by 0.07 m. `ext_light_e` clears the canopy edge (`x ≤ 6.0`) by 0.12 m. The counter mug clears `coffeemat` (`x ≤ -3.651`) by 0.05 m and the procedural mug at -3.05 by 0.45 m. The cardboard boxes (`x ≤ -4.425`) clear `diner_cab_a` by 0.14 m.

### 1.4 `PROP_COLLIDERS`

```ts
export const PROP_COLLIDERS: readonly BoxCollider[] = [
  { minX: -4.30,  maxX: -1.56,  minZ: -5.65, maxZ: -4.98 }, // kitchen (union of diner_* props)
  { minX: -9.90,  maxX: -9.30,  minZ: -5.65, maxZ: -4.98 }, // br_cab_a
  { minX: -8.25,  maxX: -7.65,  minZ: -5.65, maxZ: -4.98 }, // br_cab_b
  { minX: -11.66, maxX: -11.10, minZ: -3.83, maxZ: -2.17 }, // br_drawer
  { minX: -6.78,  maxX: -6.22,  minZ: -5.08, maxZ: -4.52 }, // br_trash
  { minX: 3.78,   maxX: 4.42,   minZ: 3.48,  maxZ: 4.12 },  // store_trash
];
```

In `WorldCanvas.tsx`, replace the local `interface BoxCollider` with `import { type BoxCollider, PROP_COLLIDERS, STATIC_PROP_PLACEMENTS } from "./propPlacements"` and append `...PROP_COLLIDERS` as the last spread in the `COLLIDERS` array literal. `isBlocked()` and `checkIsHidden()` stay unchanged.

The existing table and fridge colliders already cover `prop_table` and `prop_fridge`, so no new entries are needed for them.

### 1.5 Keep-out zones and NPC paths (test data)

```ts
export const KEEP_OUT_ZONES = {
  factoryDoorway:  { minX: -12.10, maxX: -11.30, minZ: -1.65, maxZ: 0.45 },
  storeBreakDoor:  { minX: -6.30,  maxX: -5.40,  minZ: -3.40, maxZ: -1.40 },
  backDoor:        { minX: -9.27,  maxX: -8.33,  minZ: -5.71, maxZ: -4.90 },
  frontDoor:       { minX: -1.25,  maxX: 1.25,   minZ: 4.00,  maxZ: 5.30 },
  loadingGate:     { minX: -23.10, maxX: -21.60, minZ: 1.60,  maxZ: 4.00 },
} as const;
export const NPC_PATHS: Record<string, ReadonlyArray<readonly [number, number]>> = {
  ray:    [[-14.6, -2.4], [-11.8, -0.6], [-8.8, -4.8]],
  maya:   [[-1.1, -1.75], [0.0, 5.2], [0.0, 9.8]],
  arthur: [[-6.8, -2.4], [-5.8, -2.4], [0.0, 5.2], [0.0, 9.8]],
  marcus: [[0.8, -1.3], [3.9, -2.5], [3.9, 1.2], [0.4, 2.2], [-0.4, -1.6], [0.8, -1.3]],
};
export const COOK_STAND: readonly [number, number] = [-3.4, -4.4];
```

`NPC_PATHS` copies the inline waypoints in `animate()`. A comment in both places SHALL say "keep in sync". The smallest clearance found is Ray's segment against the drawer collider corner `(-11.10, -2.17)`: 0.34 m, which meets R1.10's 0.30 m minimum.

### 1.6 Code changes

**`WorldCanvas.tsx`**
1. Make `placeGLB` take an optional callback without breaking existing calls: `placeGLB(url, height, x, y, z, rotY = 0, onLoaded?: (g: THREE.Group) => void)`.
2. Iterate the table:
   ```ts
   for (const p of STATIC_PROP_PLACEMENTS) {
     if (p.loader === "cropped") {
       loadCroppedPropGLB(p.url, p.height, { maxAbsX: 1.6, maxAbsZ: 1.6 }, (g) => {
         g.position.set(p.x, p.y, p.z); g.rotation.y = p.rotY; scene.add(g);
       });
     } else {
       placeGLB(p.url, p.height, p.x, p.y, p.z, p.rotY, p.emissiveLamp ? applyLampGlow : undefined);
     }
   }
   ```
   Here `applyLampGlow` traverses the group and, for every `MeshStandardMaterial` named `Light`, sets `emissive = 0xfde68a` and `emissiveIntensity = 1.4`. It adds no `THREE.Light`.
3. Delete the inline lines that the table now owns: coffeeMug, oven, the two breakroom kitchen cabinets, the upper cabinet, the drawer, door #1 at `z 0.8`, both trashcans, and the streetlight.
4. Optional verification presets, added to the existing `camPreset` chain:
   - `kitchen`: `(-2.5, 1.65, -3.95)`, `yaw = 0`, `pitch = -0.2`
   - `breakroom`: `(-7.0, 1.65, -0.6)`, `yaw = π/2`, `pitch = -0.1`
   - `storefront`: `(0, 1.65, 4.3)`, `yaw = π`, `pitch = 0.05`

**`gltfLoader.ts`: new `loadCroppedPropGLB`**
```ts
export interface PropCrop { maxAbsX: number; maxAbsZ: number }
export function loadCroppedPropGLB(url: string, targetHeight: number, crop: PropCrop,
  onReady: (group: THREE.Group) => void): void
```
For each mesh, build a new index that keeps only triangles whose three vertices all satisfy `|x| ≤ maxAbsX && |z| ≤ maxAbsZ` in geometry space. This handles indexed and non-indexed geometry; for non-indexed geometry, the index is built from `i*3..i*3+2`. Then call `geometry.setIndex(kept)`, `computeBoundingBox()`, and `computeBoundingSphere()`. Normalize like `loadNormalizedGLB` (scale to height, `min.y → 0`, recentre XZ, wrap in a `Group`), and set the `NearestFilter` maps. Guard: if fewer than 30 triangles are kept in total, call `console.warn("[props] crop removed mesh", url)` and do not call `onReady`. The coffeeMug slab is 8 + 12 vertices at `|x| = 5` or `|z| = 5`, and the mug core (handle included) is within `|x| ≤ 1.478`, `|z| ≤ 0.967`.

### 1.7 Tests (`propPlacements.test.ts`)

1. No floor prop (`y === 0`) footprint intersects any `KEEP_OUT_ZONES` rectangle.
2. Every `collider !== null` placement is contained by its named collider. Slack is ≤ 0.06 m per side against the union of the footprints sharing that collider.
3. `blockedByAny(PROP_COLLIDERS, x, z, 0.34)` is false for the R1.9 sample points: spawn `(-2.5,-4.3)`; corridor `z = -4.40` with `x` stepping by 0.1 over `[-4.4,-1.0]`; factory doorway `z = -0.6` over `x ∈ [-12.2,-10.8]`; store-breakroom doorway `z = -2.4` over `x ∈ [-6.4,-5.2]`; `(-8.8,-4.6)`; `(-1.3, 2.2)`; `(-13.2,-0.5)`.
4. For every `NPC_PATHS` segment and `COOK_STAND`, point-to-AABB distance to every collidable footprint is ≥ 0.30 m.
5. (R1.12) Re-derive the native dimensions from the GLB files and compare with `GLB_NATIVE_DIMS` within 1 %. This runs in node: `readFileSync`, `buf.readUInt32LE(12)` gives the JSON length, `JSON.parse(buf.subarray(20, 20 + len))`, then walk `scenes[0].nodes` with `THREE.Matrix4.compose` and `Box3.expandByPoint` over the 8 corners of each `POSITION` accessor's min/max. Type the JSON with a minimal `GltfJson` interface (no `any`).

---

## 2. Right-Hand Flashlight Grip (R2)

### 2.1 Root cause (F8)

`readyplayer.glb` finger bones extend along local +Y, and the bind-pose curl is about local +X. `curlFinger` adds to `rotation.z`, which spreads the fingers sideways. `flashGroup.rotation.set(π/2, 0, 0)` with the barrel built along Z puts the barrel parallel to the fingers, sticking out of the fingertips, so no curl can wrap it.

### 2.2 Algorithm (`handGrip.ts`, runs once at load)

The mount is a fresh `Group` at identity and is not yet parented, so world space equals mount space.

1. **Snapshot** the `quaternion` of every touched bone, so the fallback can restore it.
2. **Palm roll.** Let `F = normalize(hand_w − forearm_w)`.
   - Palm normal: `n0 = normalize(cross(I1 − W, P1 − W))`. For the right hand this points to the palm side; checked against the bind-pose offsets I1 `(+0.035, 0.097, ·)` and P1 `(−x, ·, ·)`.
   - Target: `n1 = normalize(projectOnPlane(cos α·(0,−1,0) + sin α·(−1,0,0), F))`, with `α = GRIP.PALM_INWARD_DEG`. This means palm 55° inward, thumb up and forward.
   - Rotate `hand` about world axis `F` by the signed angle from `n0` to `n1`, clamped to `±GRIP.MAX_ROLL_DEG`. Use the same parent-space conjugation as `aimBoneToward`: `local = parentQ⁻¹ · q · parentQ`, then `hand.quaternion.premultiply(local)`.
3. **Grip frame**, recomputed after the roll:
   - `k = normalize(I1 − P1)`
   - `axis = normalize(k + F·GRIP.AXIS_FORWARD_WEIGHT)`, then orthogonalize: `axis = normalize(axis − n·dot(axis, n))`
   - IF `dot(axis, (0,0,−1)) < 0`, negate `axis`. IF it is still `< 0.5`, use `axis = F`.
   - `center = lerp(W, (I1 + P1)/2, 0.78) + n·(R + GRIP.PALM_PAD) + axis·GRIP.LENS_SHIFT`
4. **Finger wrap**, for each `Index|Middle|Ring|Pinky` with segments `[b1, b2, b3]` and tip `b4`:
   - World curl axis: `c = normalize(cross(normalize(b2 − b1), n))`. Rotating the finger by +θ about `c` moves it toward the palm side.
   - For each segment `i`, precompute at θ = 0: `localAxis_i = c · parentWorldQ_i⁻¹` and `base_i`. Rotating an ancestor about `c` leaves `c` fixed in world space, so `localAxis_i` stays valid as θ changes.
   - `setCurl(θ)`: `b_i.quaternion = Q(localAxis_i, θ·w_i) · base_i` with `w = GRIP.SEGMENT_WEIGHTS`, then `b1.updateMatrixWorld(true)`.
   - `f(θ) = distanceToAxis(b4_w, center, axis) − (R + GRIP.FINGER_PAD)`.
   - March θ from 0 in steps of `GRIP.MARCH_STEP_RAD` until `f ≤ 0` or θ > `GRIP.MAX_CURL_RAD`. Then bisect the last step for `GRIP.BISECT_ITERS` iterations. A first-contact march is used because `f` is not monotonic: it would pass through the barrel.
5. **Thumb**, with segments `[t1, t2, t3]` and tip `t4`: the curl axis is `normalize(cross(normalize(t2 − t1), toAxis))`, where `toAxis` is the unit vector from `t2` to its closest point on the barrel axis. Weights are `GRIP.THUMB_SEGMENT_WEIGHTS`, with the same target and march/bisect. The side check `dot(t4_w − center, n) ≥ 0` is recorded in `tipGaps`.
6. **Attach the flashlight.**
   - Build the barrel, bezel, and lens in metres along +Z, with the current dimensions: barrel `Cylinder(0.022, 0.020, 0.22)` with `rotation.x = π/2`, bezel at `z 0.13`, lens at `z 0.156`.
   - Set `flashGroup.position = center` and `flashGroup.quaternion.setFromUnitVectors(+Z, axis)`.
   - Call `mount.add(flashGroup)`, then `mount.updateMatrixWorld(true)`, then `hand.attach(flashGroup)`.
   - Lens guard: `|center + axis·0.156| ≥ 0.15`.
7. **Fallback.** IF any bone is missing, OR any intermediate vector has length < 1e-6 or contains NaN, THEN restore the snapshot and return `{ ok: false, reason }`. The caller then runs the legacy path from §2.4.

### 2.3 Constants (starting values; signed off visually)

```ts
export const GRIP = {
  BARREL_RADIUS: 0.021, FINGER_PAD: 0.009, PALM_PAD: 0.014,
  TIP_BAND: [0.024, 0.040] as const,
  PALM_INWARD_DEG: 55, MAX_ROLL_DEG: 75, AXIS_FORWARD_WEIGHT: 1.6, LENS_SHIFT: 0.035,
  MAX_CURL_RAD: 1.9, MARCH_STEP_RAD: 0.05, BISECT_ITERS: 10,
  SEGMENT_WEIGHTS: [1.0, 1.1, 0.8] as const, THUMB_SEGMENT_WEIGHTS: [0.35, 1.0, 0.9] as const,
} as const;
```

Cost: 5 chains × (≤ 38 march + 10 bisect) evaluations, each one subtree `updateMatrixWorld`. This takes well under 1 ms, once.

### 2.4 Integration in `loadRiggedFirstPersonArms`

- Keep the four `aimBoneToward` calls, the `curlFinger` definition, and `curlFinger("LeftHand", -0.45)`.
- Replace `curlFinger("RightHand", -0.85)` and the whole `if (handR) { … flashGroup … }` block with:
  ```ts
  const bones = collectRightHandBones(root, (re) => findBone(root, re));
  const flashGroup = buildFlashlightMeshes(1);            // metres
  const grip = bones ? applyRightHandFlashlightGrip(mount, bones, flashGroup) : { ok: false, reason: "bones", tipGaps: {} };
  if (!grip.ok && handR) {                                // legacy path, unchanged behaviour
    curlFinger("RightHand", -0.85);
    const legacy = buildFlashlightMeshes(scale);
    legacy.position.set(0, 0.08 / scale, 0.02 / scale);
    legacy.rotation.set(Math.PI / 2, 0, 0);
    handR.add(legacy);
  }
  if (new URLSearchParams(window.location.search).get("debugGrip") === "1") console.info("[grip]", grip);
  ```
  Here `buildFlashlightMeshes(div)` is a local helper that holds the existing barrel, bezel, and lens code, with every dimension divided by `div`.
- `lArmBaseY`, `rBaseRot`, and `updateMotion` are unchanged. `updateMotion` only rotates `RightArm`, so the grip moves rigidly with the arm.

### 2.5 Tests (`handGrip.test.ts`, node, no WebGL)

Build a synthetic right hand from `THREE.Bone`s. The local frames are deliberately not RPM-like (identity rotations, fingers along −Z, palm down) to prove the solver is axis-agnostic.
- Forearm at `(0.02, −0.02, 0.25)`; hand at the origin.
- `Index1 (−0.030, 0, −0.095)`, `Middle1 (−0.008, 0, −0.100)`, `Ring1 (0.012, 0, −0.095)`, `Pinky1 (0.032, 0, −0.085)`.
- Segment lengths 0.045 / 0.028 / 0.024 / tip 0.022 (pinky × 0.8).
- Thumb1 at `(−0.03, −0.012, −0.03)`, direction `(−0.6, 0, −0.8)`, segments 0.035 / 0.03 / 0.025.

Assertions:
1. `ok === true`. Every `tipGaps[name]` (tip distance to the axis) is in `GRIP.TIP_BAND`. The thumb's side check holds.
2. No intermediate joint (`*2`, `*3`) is closer than `R + FINGER_PAD − 0.006` to the axis, so nothing penetrates the barrel.
3. `dot(axis, (0,0,−1)) ≥ 0.5` and the lens distance is ≥ 0.15.
4. Remove `RightHandRing3`: the result is `ok === false` and every bone quaternion equals its snapshot.
5. Running twice from the same snapshot gives bit-identical quaternions (deterministic).

---

## 3. PSX Bayer Dither + Subtle CRT Pass (R3)

### 3.1 Why hand-rolled instead of `EffectComposer`

`EffectComposer` with `RenderPass`, `ShaderPass`, and `OutputPass` allocates two ping-pong targets and runs three passes. This design uses one `WebGLRenderTarget`, one full-screen triangle draw, and explicit disposal, with no new imports from `three/examples`.

### 3.2 API (`psxPostFX.ts`)

```ts
export interface PsxPostFXOptions {
  colorLevels?: number;   // 32 (15-bit PSX)
  ditherStrength?: number;// 1.0
  scanline?: number;      // 0.045
  vignette?: number;      // 0.22
  grain?: number;         // 0.018
  chromaPx?: number;      // 0.5
  animate?: boolean;      // default !matchMedia("(prefers-reduced-motion: reduce)").matches
}
export interface PsxPostFX {
  readonly enabled: boolean;
  render(scene: THREE.Scene, camera: THREE.Camera, timeSec: number): void;
  setSize(drawingBufferWidth: number, drawingBufferHeight: number): void;
  dispose(): void;
}
export function isPsxPostFXEnabled(search: string, storage: Pick<Storage, "getItem"> | null): boolean;
export function createPsxPostFX(renderer: THREE.WebGLRenderer, opts?: PsxPostFXOptions): PsxPostFX;
```

Internals:
- **Render target:** `new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false })`. Half float avoids 8-bit linear banding in the dark scenes.
- **Full-screen triangle:** a `BufferGeometry` with positions `(-1,-1,0) (3,-1,0) (-1,3,0)`. Mesh `frustumCulled = false`. Material `ShaderMaterial` with `depthTest: false, depthWrite: false`. Camera: `OrthographicCamera(-1, 1, 1, -1, 0, 1)`. Uses its own `postScene`.
- **`render()`:** when disabled, `renderer.render(scene, camera)`. Otherwise: `setRenderTarget(rt)`, `render(scene, camera)`, `setRenderTarget(null)`, set `uTime = animate ? timeSec : 0`, `render(postScene, postCamera)`. `postScene` has no lights, so no shadow work is repeated.
- **Toggle:** `enabled = isPsxPostFXEnabled(location.search, safeLocalStorage)`, where `?psx=0` or `"dh47:psx" === "0"` means off. `localStorage` access is wrapped in try/catch (private mode).
- **Reduced motion:** `matchMedia` is read once at creation. If `window.matchMedia` is missing, assume `animate = true`.

### 3.3 Shaders

```glsl
// vertex
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
```
```glsl
// fragment (PSX_FRAGMENT_SHADER), no colorspace_fragment include
uniform sampler2D tScene; uniform vec2 uResolution; uniform float uTime, uLevels, uDither, uScan, uVignette, uGrain, uChromaPx;
varying vec2 vUv;
vec3 toSRGB(vec3 c) { c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
float bayer2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  float dx = uChromaPx / uResolution.x;
  vec3 lin = vec3(texture2D(tScene, vUv + vec2(dx, 0.0)).r, texture2D(tScene, vUv).g, texture2D(tScene, vUv - vec2(dx, 0.0)).b);
  vec3 s = toSRGB(lin);
  float n = fract(sin(dot(gl_FragCoord.xy + uTime * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
  s += (n - 0.5) * uGrain;
  vec2 d = vUv - 0.5; s *= 1.0 - uVignette * smoothstep(0.18, 0.62, dot(d, d) * 2.0);
  s *= 1.0 - uScan * step(1.0, mod(gl_FragCoord.y, 2.0));
  float steps = uLevels - 1.0;
  s = floor(s * steps + mix(0.5, bayer4(gl_FragCoord.xy), uDither)) / steps;
  gl_FragColor = vec4(clamp(s, 0.0, 1.0), 1.0);
}
```

`gl_FragCoord` is in drawing-buffer pixels. At `pixelRatio 0.65`, the dither and scanlines lock to the low-res PSX pixel grid. The HUD is DOM, so it is not affected.

### 3.4 `WorldCanvas.tsx` integration (five edits)

1. `import { createPsxPostFX } from "./psxPostFX";`
2. After `container.appendChild(renderer.domElement)`:
   ```ts
   const bufSize = renderer.getDrawingBufferSize(new THREE.Vector2());
   const postFx = createPsxPostFX(renderer);
   postFx.setSize(bufSize.x, bufSize.y);
   ```
3. In `onResize`, after `renderer.setSize(...)`: `renderer.getDrawingBufferSize(bufSize); postFx.setSize(bufSize.x, bufSize.y);`
4. In `animate`: replace `renderer.render(scene, camera)` with `postFx.render(scene, camera, tSec)`.
5. In cleanup, before `renderer.dispose()`: `postFx.dispose(); factoryRig.disposeFx();`

Context loss: `WebGLRenderer.render` is a no-op while the context is lost. After restore, three re-creates the render target and program lazily on the next use. No extra handler is needed; §7 checks this.

### 3.5 Budget

At 1920×1080 × 0.65 the buffer is 1248×702 (0.88 MP). The pass does 3 texture fetches and about 40 ALU ops per pixel, an estimated < 0.3 ms on the RTX-class GPU. Render-target memory is about 7 MB colour plus depth.

### 3.6 Tests (`psxPostFX.test.ts`)

- `isPsxPostFXEnabled("", null) === true`
- `isPsxPostFXEnabled("?psx=0", null) === false`
- storage returning `"0"` gives `false`
- storage that throws gives `true`
- `PSX_FRAGMENT_SHADER` contains `bayer4` and `toSRGB`, and does NOT contain `colorspace_fragment`

---

## 4. Line 3 Mist and Rotating Beacon (R4)

### 4.1 `factoryFx.ts` (pure, testable)

```ts
import { nextUint32 } from "../ghost/sim/prng";       // reuse existing mulberry32
export const MIST_COUNT = 160;
export const MIST_BOUNDS = { minX: -22.9, maxX: -12.4, minY: 0.05, maxY: 0.85, minZ: -5.5, maxZ: 4.8 } as const;
export interface MistField { count: number; positions: Float32Array; baseY: Float32Array; vx: Float32Array; vz: Float32Array; phase: Float32Array }
export function createMistField(count: number, seed: number, b: typeof MIST_BOUNDS): MistField;
export function stepMist(f: MistField, dt: number, timeSec: number, b: typeof MIST_BOUNDS): void;
export function mistOpacityFor(o: { blackout: boolean; breakerRestored: boolean }): number; // 0.20 / 0.10 / 0.14
export type BeaconMode = "off" | "idle" | "alarm";
export interface BeaconState { mode: BeaconMode; color: number; revPerSec: number; coneOpacity: number; haloOpacity: number; spotIntensity: number }
export function beaconStateFor(o: { motorHot: boolean; blackout: boolean; breakerRestored: boolean; scadaSolved: boolean }): BeaconState;
```

- `createMistField`: `count` is clamped to `[0, 200]`. Initial values, with `u` drawn as `nextUint32(state).value / 2**32`:
  - `x` uniform over the bounds
  - `z` uniform
  - `baseY = minY + (maxY − minY − 0.15)·u²` (biased toward the floor)
  - `vx ∈ [0.05, 0.14]`, `vz ∈ [−0.03, 0.03]`, `phase ∈ [0, 2π)`
- `stepMist`:
  - `dt` is clamped to `[0, 0.05]`.
  - `x += vx·dt`; if `x > maxX`, set `x = minX + (x − maxX)`.
  - `z += vz·dt`, reflecting `vz` at the bounds.
  - `y = clamp(baseY + 0.06·sin(0.6·t + phase), minY, maxY)`.
- `beaconStateFor`, in priority order:

| condition | mode | color | rev/s | cone | halo | spot |
|---|---|---|---|---|---|---|
| `scadaSolved` | off | `0x451a03` | 0 | 0 | 0 | 0 |
| `motorHot` OR (`blackout` AND NOT `breakerRestored`) | alarm | `0xdc2626` | 0.75 | 0.16 | 0.85 | 7 |
| otherwise | idle | `0xf59e0b` | 0.50 | 0.10 | 0.55 | 4 |

With two cones, the flash rate is `2 × rev/s`: 1.5/s in alarm and 1.0/s idle, both under the WCAG 2.3.1 limit of 3/s.

### 4.2 `factoryBuilder.ts` changes

- **`createScadaScreenTexture`:** after the `PRESS [E]` line, add `ctx.fillStyle = "#94a3b8"; ctx.font = "11px monospace"; ctx.fillText("SIMULATED TRAINING DATA", 14, 176);` (R4.9).
- **Soft-dot texture:** a local `createSoftDotTexture()`, a 64×64 canvas radial gradient from white α1 to α0. It is shared by the mist and the halo.
- **Mist:**
  ```ts
  const mistField = createMistField(MIST_COUNT, 47, MIST_BOUNDS);
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute("position", new THREE.BufferAttribute(mistField.positions, 3).setUsage(THREE.DynamicDrawUsage));
  mistGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(-17.65, 0.45, -0.35), 7.9);
  const mistMat = new THREE.PointsMaterial({ map: softDot, color: 0xcfe3f0, size: 0.6, sizeAttenuation: true,
    transparent: true, opacity: 0.14, depthWrite: false, fog: true });
  const mist = new THREE.Points(mistGeo, mistMat); mist.renderOrder = 2; group.add(mist);
  ```
- **Beacon raise**, keeping the `torqueBeacon` material object:
  - `beaconPost` becomes `CylinderGeometry(0.03, 0.03, 1.62, 8)` at `(-16.75, 1.585, -3.9)`, spanning `y 0.775..2.395`.
  - `beaconMesh` moves to `(-16.75, 2.47, -3.9)`.
- **Rotor** `beaconRotor: Group` at `(-16.75, 2.47, -3.9)`:
  ```ts
  const BEACON_TILT = 0.14; // 8° down
  const coneGeo = new THREE.ConeGeometry(0.34, 1.2, 16, 1, true);
  coneGeo.translate(0, -0.6, 0);               // apex at origin
  coneGeo.rotateZ(Math.PI / 2 - BEACON_TILT);  // opens toward +X, 8° down
  const coneMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
  const coneA = new THREE.Mesh(coneGeo, coneMat); const coneB = new THREE.Mesh(coneGeo, coneMat); coneB.rotation.y = Math.PI;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot, color: 0xf59e0b, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.setScalar(0.75);
  beaconRotor.add(coneA, coneB); group.add(beaconRotor, halo /* at head */);
  ```
  - Cone end centre is at `y = 2.47 − 0.167 = 2.303`, lowest edge about 1.96 m, which is above eye height 1.65 m (R4.7). The highest edge is about 2.64 m, below the ceiling at 3.6 m.
- **Spot:**
  - `beaconSpot = new THREE.SpotLight(0xf59e0b, 0, 9, Math.PI / 9, 0.55, 1.7)` with `castShadow = false`, at the beacon head.
  - Add `beaconTarget: Object3D` to `group` and set `beaconSpot.target = beaconTarget`.
  - Created at build time and never hidden (R4.6). Feature flag `const BEACON_SPOTLIGHT = true`: if R3.8 fails, set it to `false`, which keeps the cones and halo but skips creating the light.
- **`update` additions** (signature unchanged; the existing body is kept except the torque-beacon blink):
  ```ts
  stepMist(mistField, dt, timeSec, MIST_BOUNDS);
  (mistGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  mistMat.opacity = mistOpacityFor(opts);
  const st = beaconStateFor(opts);
  rotorAngle = (rotorAngle + dt * st.revPerSec * Math.PI * 2) % (Math.PI * 2);
  beaconRotor.rotation.y = rotorAngle;
  coneMat.color.setHex(st.color); coneMat.opacity = st.coneOpacity;
  haloMat.color.setHex(st.color); haloMat.opacity = st.haloOpacity;
  torqueBeacon.color.setHex(st.color);         // replaces the old 1.5 Hz floor(t*3) blink
  beaconSpot.color.setHex(st.color); beaconSpot.intensity = st.spotIntensity;
  beaconTarget.position.set(-16.75 + Math.cos(rotorAngle) * 3, 2.05, -3.9 - Math.sin(rotorAngle) * 3);
  ```
- **`FactoryRig`** gains `mist: THREE.Points`, `beaconRotor: THREE.Group`, `beaconSpot: THREE.SpotLight | null`, and `disposeFx(): void`. `disposeFx` disposes `mistGeo`, `mistMat`, `softDot`, `coneGeo`, `coneMat`, `haloMat`, the SCADA canvas texture, and calls `beaconSpot?.dispose()`.
- **Budget:** 160 × 3 floats uploaded per frame (1.9 KB), 3 extra draw calls, and +1 non-shadow spot light. The light count is now fixed, so there are no runtime shader recompiles.

### 4.3 Tests (`factoryFx.test.ts`)

1. The same seed gives identical `positions`; a different seed gives different positions.
2. After 10 000 steps with `dt` drawn from `[0, 0.2]` (clamped internally), every particle stays inside `MIST_BOUNDS` and `count` is unchanged.
3. `createMistField(500, …)` has `count === 200`.
4. Each row of the `beaconStateFor` table above is checked, including `scadaSolved` taking priority over `motorHot`.
5. `2 × revPerSec ≤ 1.5` for every reachable state.
6. The `mistOpacityFor` mapping is checked.

---

## 5. Procedural Audio (R5)

### 5.1 `synthVoices.ts`

All one-shots have the signature `(ctx: BaseAudioContext, out: AudioNode, t0: number) => number`, returning the end time. Each node is stopped explicitly, and `onended` disconnects it.

`getNoiseBuffer(ctx)` returns a 1 s mono white-noise buffer cached in a `WeakMap<BaseAudioContext, AudioBuffer>` and filled with `nextUint32` (seed 4747), so it is deterministic.

| voice | layers (gain values are peaks; all ≤ 0.35) | end |
|---|---|---|
| `playDoorSequence` | **latch** @t0: noise 25 ms → bandpass 2400 Hz Q6, gain 0.18; triangle 1100→320 Hz 40 ms, 0.08. **creak** @t0+0.08, 0.95 s: sawtooth 95→150→110 Hz × square LFO 22 Hz (AM depth 0.5) → bandpass 700→1500→1000 Hz Q8, gain 0.12 (attack 0.06). **thud** @t0+1.12: triangle 72→36 Hz 0.22 s, 0.30; noise → lowpass 180 Hz 0.15 s, 0.20. **latch** again @t0+1.20 | ≤ t0+1.45 |
| `playStingerHit` | 6 saws `[55, 58.27, 110, 233.08, 349.23, 466.16]` Hz, ±7 cent detune, each 0.05 → lowpass 5200→700 Hz over 0.9 s; attack 4 ms, exp decay to 0.001 @1.4 s; noise → highpass 2000 Hz 0.25 s, 0.12; sine 41 Hz 0.6 s, 0.25. Option `{ low: true }` drops the 3 upper voices | ≤ t0+1.45 |
| `playKnockTriplet` | 3 hits @t0, +0.24, +0.46: sine 140→70 Hz 0.09 s, 0.28; noise → lowpass 400 Hz 0.07 s, 0.20 | ≤ t0+0.60 |
| `playCreakScare` | slow creak (sawtooth 70→120→85 Hz, AM 18 Hz, bandpass 600→1300 Hz Q8) for 1.4 s, 0.14; sub sine 41 Hz swell 1.2 s, 0.18 | ≤ t0+1.60 |
| `playShriek` | saw 1180 Hz, square 1245 Hz, saw 1870 Hz, each pitch ×1.35 over 0.7 s with vibrato LFO 11 Hz ±70 Hz → bandpass 2300 Hz Q3, gain 0.14; noise → highpass 3500 Hz 0.5 s, 0.10; sine 45 Hz 0.5 s, 0.25 | ≤ t0+1.20 |

`ChaseLoop` (originally composed, 132 BPM, 16th step = 0.1136 s, 64-step cycle):

```ts
export class ChaseLoop {
  constructor(ctx: BaseAudioContext, out: AudioNode,
    timers: Pick<typeof globalThis, "setInterval" | "clearInterval" | "setTimeout"> = globalThis);
  get running(): boolean;
  start(): void;              // bus gain 0 → 0.8 over 1.5 s; drone on; nextStepTime = now + 0.06; setInterval(tick, 25)
  stop(fadeSec = 0.3): void;  // cancelScheduledValues; ramp bus → 0.0001; stop drones at now+fade+0.05; clearInterval; setTimeout(disconnect, fade*1000+100)
}
```

- **Drone:** two saws at 110 Hz and 116.54 Hz (a minor second) → lowpass 380 Hz Q2, with an LFO at 0.13 Hz ±120 Hz on the cutoff; gain 0.03.
- **Kick ("heartbeat"):** on `step % 16 ∈ {0, 2, 8, 10}`, sine 58→34 Hz 0.22 s, gain 0.30 / 0.18 / 0.30 / 0.18.
- **Bass:** on even steps, sawtooth note from `[55.0, 55.0, 58.27, 51.91][bar % 4]` → lowpass envelope 900→160 Hz over 0.09 s; gain 0.09, length 0.10 s.
- **Tick:** on `step % 16 ∈ {4, 12}`, noise → highpass 6500 Hz, 30 ms, gain 0.05.
- **Scrape:** at step 48, noise → bandpass sweep 400→2400 Hz over 1.2 s, gain 0.04.
- **Scheduler** (`tick()`), using lookahead `LOOKAHEAD = 0.12`:
  ```ts
  const now = ctx.currentTime;
  if (nextStepTime < now - 0.05) nextStepTime = now + 0.05;   // R5.4 resync, no burst
  while (nextStepTime < now + LOOKAHEAD) { scheduleStep(step, nextStepTime); nextStepTime += STEP; step = (step + 1) % 64; }
  ```
  At most 6 nodes are created per step.

### 5.2 `soundEngine.ts` changes

- Change `class SoundEngine` to `export class SoundEngine`. Keep the `soundEngine` singleton export.
- Delete the fields `chaseAudio`, `doorAudio`, and `jumpscareAudio`. Add:
  - `chaseLoop: ChaseLoop | null`
  - `sfxBus: DynamicsCompressorNode | null`
  - `lastDoorAt = -Infinity`
  - `lastScareAt = -Infinity`
- `getSfxBus(ctx)` is lazy and created once per context: threshold −14 dB, knee 8, ratio 6, attack 0.003, release 0.2, connected to `ctx.destination`.
- `startChaseBgm()`:
  ```ts
  this.stopCalmTheme();
  if (this.muted) return;
  if (this.chaseLoop?.running) return;
  const ctx = this.ensureCtx();
  if (!ctx) return;
  this.chaseLoop = new ChaseLoop(ctx, this.getSfxBus(ctx));
  this.chaseLoop.start();
  ```
- `stopChaseBgm()`: `this.chaseLoop?.stop(0.3); this.chaseLoop = null;`. It is safe when idle, and `setMuted`, `stopAll`, and `playSiren` already call it.
- `playDoorOpenClose()`: muted/ctx guards, then a 0.15 s debounce on `ctx.currentTime`, then `playDoorSequence(ctx, bus, now + 0.01)`. The 3.2 s `setTimeout` pause hack and the `playClick(210)` fallback are removed.
- `playJumpscare(kind)`: muted/ctx guards, then a 0.20 s debounce, then:
  - `stinger` → `playStingerHit`
  - `knock` → `playKnockTriplet`
  - `creak` → `playCreakScare` (it no longer calls `playDoorOpenClose`)
  - `shriek` → `playShriek` + `playStingerHit(..., { low: true })`
- The calm theme, hum, radio, and the other cues are unchanged.
- Update the header comment to say "100 % procedural Web Audio; no external audio files".
- Bus-level gains (chase bus at most 0.8) are ≤ 1.0. Voice gains are ≤ 0.35 (R5.6).

### 5.3 Tests

`FakeAudioContext` is a test-local class implementing only the members used: `currentTime`, `state`, `sampleRate`, `destination`, `resume`, `createOscillator`, `createGain`, `createBiquadFilter`, `createBufferSource`, `createBuffer`, `createDynamicsCompressor`. `FakeAudioParam` records every `setValueAtTime`, `linearRampToValueAtTime`, `exponentialRampToValueAtTime`, `setTargetAtTime`, and `value` write. Oscillators and sources record `start(t)` and `stop(t)`. Use `vi.stubGlobal("window", { AudioContext: FakeAudioContext, addEventListener: vi.fn(), setInterval, clearInterval })`, `vi.stubGlobal("Audio", vi.fn())`, and `vi.useFakeTimers()`.

`synthVoices.test.ts`:
1. For each one-shot, the max recorded gain is ≤ 0.35, and the max `stop(t)` is ≤ the end time in the §5.1 table (≤ t0 + 2.0).
2. `getNoiseBuffer(ctx)` returns the same object twice for the same context.
3. `ChaseLoop`: after `start()` and advancing timers by 1 s, the step times are strictly increasing with spacing ≈ 0.1136 s. Jump `currentTime` forward by 5 s and tick once: fewer than 3 steps are scheduled (no burst). After `stop()`, no further nodes are created as timers advance.

`soundEngine.test.ts`:
1. Exercise every public method, both muted and unmuted: `Audio` is never constructed.
2. `unlockFromGesture(); startChaseBgm(); startChaseBgm();` gives exactly 2 drone oscillators (one loop). `stopChaseBgm()` twice does not throw.
3. With `setMuted(true)`, calling `startChaseBgm`, `playDoorOpenClose`, and `playJumpscare("shriek")` creates zero nodes.
4. Two `playJumpscare("stinger")` calls at the same `currentTime` create nodes for one voice only. Advancing `currentTime` by 0.25 s allows a second.
5. Static guard: `readFileSync("src/audio/soundEngine.ts")` contains neither `"/audio/"` nor `"new Audio("`.

### 5.4 MP3 removal (R5.9, owner-gated)

This step runs only after §7 steps 1–3 pass and the owner approves:
- Move `public/audio/chase_bgm.mp3`, `door_sfx.mp3`, and `jumpscare.mp3` out of the repository; delete `public/audio/` if it is empty.
- Update `ATTRIBUTIONS.md` lines 18–20 to: "All audio is synthesized at runtime by `src/audio/soundEngine.ts` / `synthVoices.ts`; no audio files are shipped."

---

## 6. Implementation Order and Kiro CLI Tier Routing

| # | Task | Files | Tier | Gate |
|---|---|---|---|---|
| T1 | Props table, colliders, cropped mug | `propPlacements.ts(+test)`, `WorldCanvas.tsx`, `gltfLoader.ts` (`loadCroppedPropGLB`) | Sonnet | §7 steps 1–2, plus `?cam=kitchen` / `breakroom` / `storefront` visual |
| T2 | Right-hand grip solver | `handGrip.ts(+test)`, `gltfLoader.ts` (arms) | Sonnet | `handGrip.test.ts`, visual check with `F` and `?debugGrip=1` |
| T3 | Mist, beacon, SCADA label | `factoryFx.ts(+test)`, `factoryBuilder.ts`, `WorldCanvas.tsx` (cleanup line) | Sonnet | `factoryFx.test.ts`, `?cam=factory` visual |
| T4 | PSX pass | `psxPostFX.ts(+test)`, `WorldCanvas.tsx` | Sonnet | FPS A/B, resize, context-loss checks (§7 steps 5–7) |
| T5 | Procedural audio | `synthVoices.ts(+test)`, `soundEngine.ts(+test)` | Sonnet | audio tests, plus a listening pass over blackout, chase, front-door lock, and caught |
| T6 | Evidence docs | `docs/kiro-log.md`, `ATTRIBUTIONS.md` | Haiku | markdown only |
| T7 | Remove MP3s | `public/audio/` | Owner | explicit approval |

T1, T3, and T4 all edit `WorldCanvas.tsx`, so run them one after another in that order. T2 and T5 are independent of them and of each other. Escalation: a Haiku failure goes to Sonnet; a second Sonnet failure goes to Opus, with the failing diff and stderr.

## 7. Verification Commands

Node is installed on Windows. Run these in PowerShell from `C:\Users\LOQ\Downloads\dead-hour-mile-47`. From WSL, prefix each with `cmd.exe /c`.

```powershell
# 1. Types + targeted tests
npm run typecheck
npx vitest run src/scene/propPlacements.test.ts src/scene/handGrip.test.ts src/scene/factoryFx.test.ts src/scene/psxPostFX.test.ts src/audio/synthVoices.test.ts src/audio/soundEngine.test.ts

# 2. Full regression (existing PBT: P1–P8, Ghost Shift engine)
npm test
npm run build

# 3. Copyright guard: expect NO output
Get-ChildItem src -Recurse -Include *.ts,*.tsx | Select-String -Pattern '/audio/|new Audio\(|HTMLAudioElement'
# after T7 only: expect NO output
Get-ChildItem dist -Recurse -Filter *.mp3

# 4. Visual checks (dev server on :5174)
npm run dev
#   http://localhost:5174/?cam=kitchen      kitchen line flush, tops aligned at 0.92, cook not clipping
#   http://localhost:5174/?cam=breakroom    drawer on west wall, doorway clear, cabinets clear of back door
#   http://localhost:5174/?cam=storefront   both streetlights glowing, no new light pools
#   http://localhost:5174/?cam=factory      mist low on floor, beacon sweeping above head height
#   http://localhost:5174/?cam=booths       regression: seated NPCs unchanged
#   Start shift, press F, add ?debugGrip=1  fingers wrap barrel; console [grip] ok:true, gaps in 0.024–0.040
#   Walk: spawn → behind counter → breakroom → factory doorway → loading gate; Ray exits through the doorway
```

```js
// 5. FPS A/B (DevTools console, 10 s; compare default vs ?psx=0 and ?cam=factory vs ?cam=booths)
let n = 0; const t0 = performance.now();
(function f(t) { n++; if (t - t0 < 10000) requestAnimationFrame(f); else console.log("avg fps", (n / ((t - t0) / 1000)).toFixed(1)); })(t0);

// 6. Context loss and restore (expect the scene to come back with the PSX look and no console errors)
const gl = document.querySelector("canvas").getContext("webgl2");
const ext = gl.getExtension("WEBGL_lose_context"); ext.loseContext(); setTimeout(() => ext.restoreContext(), 1500);

// 7. Resize: toggle DevTools device toolbar 1280x720 → 1920x1080 → 390x844;
//    the dither grid stays crisp (no stretching) and the console has no warnings.
```

Pass criteria:
- Steps 1–3 exit 0 with no output where none is expected.
- Step 5 average is ≥ 58 FPS, with the PSX delta ≤ 1 FPS.
- Steps 4, 6, and 7 match their stated expectations.

## 8. Risks and Mitigations

| Risk | Mitigation |
|---|---|
| A kit GLB faces −Z instead of +Z | Flip `rotY` by π; AABB footprints and colliders stay valid (§1.1) |
| Kitchen line looks low next to the 1.05 m counter | Intentional real-world heights; the counter is a separate front counter |
| Grip constants look stiff on the real RPM rig | Tune only `GRIP.*`; tests keep the tip band and the no-penetration rule |
| Half-float render target unsupported on an old GPU | Three r172 needs WebGL2, and `EXT_color_buffer_float`/`half_float` is near-universal there; `?psx=0` is the fallback |
| Extra spot light costs frame time | `BEACON_SPOTLIGHT = false` keeps the cones and halo, with no light |
| Procedural chase loop is too sparse for the video | Raise the drone/bass gains within the ≤ 0.35 voice cap, or add layers to `scheduleStep`; the public API is unchanged |
| `NPC_PATHS` drifts from the inline waypoints | "keep in sync" comment in both places; the path test fails if a prop is moved into a path |
