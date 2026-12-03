# Design: Realism and Flow

Implements `requirements.md` (R1–R4). World coordinates are metres in the same frame as `COLLIDERS` in `src/scene/WorldCanvas.tsx`. Yaw follows `WorldCanvas`: forward is `(-sin yaw, 0, -cos yaw)`, right is `(cos yaw, 0, -sin yaw)`, positive pitch looks up.

## 0. File Map

| File | Status | Symbols |
|---|---|---|
| `src/scene/characterRig.ts` | NEW (pure, imports only types from `three`) | `canonicalBoneName`, `buildBoneNameMap`, `resolveTrackName`, `NpcId`, `NpcSpec`, `NPC_ROSTER`, `BLOCKY_MODEL_URLS`, `subtleTint`, `GlanceState`, `createGlanceState`, `stepGlance`, `breathOffsets` |
| `src/scene/characterRig.test.ts` | NEW | R1.1, R1.3–R1.10, R1.15–R1.17 |
| `src/scene/jumpscarePreload.ts` | NEW | `GHOST_IMAGE_URLS`, `GhostImageUrl`, `GHOST_IMAGE_SIZE`, `preloadGhostImages`, `getDecodedGhostImage`, `buildGhostTextures`, `prewarmObject`, `resetGhostPreloadForTests` |
| `src/scene/jumpscarePreload.test.ts` | NEW | R2.1–R2.4 |
| `src/scene/playerMotion.ts` | NEW (pure, no imports) | `MOTION`, `PlayerMotionState`, `PlayerMotionInput`, `PlayerMotionFrame`, `createPlayerMotion`, `stepPlayerMotion`, `applyCollisionFeedback`, `targetSpeedFor`, `damp` |
| `src/scene/playerMotion.test.ts` | NEW | R3.1–R3.17 |
| `src/sim/objectiveGuide.ts` | NEW (pure) | `GoalId`, `GoalInteract`, `GoalNpc`, `Vec3`, `ObjectiveTarget`, `ObjectiveGuide`, `GOAL_POINTS`, `HIDE_SPOTS`, `getObjectiveGuide`, `Bearing`, `bearingTo`, `formatGoalStrip`, `PromptTag`, `classifyPrompt` |
| `src/sim/objectiveGuide.test.ts` | NEW | R4.1–R4.8, R4.11 |
| `src/scene/sceneHygiene.test.ts` | NEW (static source scan) | R1.1, R1.2, R1.12, R1.18, R2.6, R2.7 |
| `src/scene/gltfLoader.ts` | MODIFY | `getGLTF` cache, `retargetXbotClips`, `NPCAppearanceOptions`, `loadNormalizedGLB` (material pass, face hack removal, rimGlow removal, idle layer, `setLookTarget`), `loadRiggedFirstPersonArms` `updateMotion` (`externalSway`) |
| `src/scene/chaseCorridorBuilder.ts` | MODIFY | `FirstPersonHandsRig.update` optional 6th arg |
| `src/scene/WorldCanvas.tsx` | MODIFY | `spawnRiggedNPC` (roster), light shadows, `strangerFlashlight`, ghost textures, apparition framing and flicker, movement block, camera height/roll, FP hands, goal marker, `onMotionSample` pose, new props `goalMarker` |
| `src/App.tsx` | MODIFY | preload on mount, persistent jumpscare layer, `handleMotionSample` pose, HUD goal strip, prompt tag, `goalMarker` prop |
| `src/index.css` | MODIFY | `.jumpscare-*` rules and keyframes, `.chase-flashlight-tunnel` |
| `docs/kiro-log.md` | MODIFY (last) | evidence row |
| `src/sim/gameState.ts`, `src/sim/jumpscareDirector.ts`, `src/ghost/**`, `.kiro/steering/**`, `LICENSE`, `public/**` | UNTOUCHED | |

New test files: 5. Expected final count: **62 files**, `591 + new` tests.

---

## 1. Sculpted Characters (R1)

### 1.1 Root cause of the frozen NPCs (C1) and the fix

three r172 `GLTFLoader.createUniqueName` calls `PropertyBinding.sanitizeNodeName`, which removes `[ ] . : /`. So at runtime:

| asset | runtime bone names | runtime track names |
|---|---|---|
| `Xbot.glb` | `mixamorigHips`, `mixamorigSpine` … | `mixamorigHips.quaternion` … |
| `readyplayer.glb` | `Hips`, `Spine` … | (no clips) |
| `Michelle.glb` | `mixamorigHips` … | `mixamorigHips.quaternion` (SambaDance, TPose) |

`retargetXbotClips` strips `/^mixamorig:/` (colon form) and looks the result up in the target's object names. For readyplayer nothing matches (0 of 67 bones), the clip has no tracks, `hasUsableAnim` becomes `true`, and `updatePose` returns before the procedural pose. Measured with the real loader in Node:

```
xbot track sample: [ 'mixamorigHips.position', 'mixamorigHips.quaternion', 'mixamorigHips.scale' ]
current-regex matches vs readyplayer names: 0 of 201
```

The fix compares canonical names on both sides and writes the target's own bone name:

```ts
// characterRig.ts
export function canonicalBoneName(name: string): string {
  return name.replace(/^mixamorig[:_]?/i, "");
}

/** canonical -> actual target bone name (first occurrence wins). */
export function buildBoneNameMap(targetBoneNames: Iterable<string>): Map<string, string> {
  const map = new Map<string, string>();
  for (const n of targetBoneNames) {
    const c = canonicalBoneName(n);
    if (c && !map.has(c)) map.set(c, n);
  }
  return map;
}

/** Returns the retargeted track name, or null when the track must be dropped. */
export function resolveTrackName(trackName: string, map: ReadonlyMap<string, string>): string | null {
  const dot = trackName.lastIndexOf(".");
  if (dot <= 0) return null;
  const prop = trackName.slice(dot);
  if (prop !== ".quaternion") return null; // R1.5: never move hips/scale
  const target = map.get(canonicalBoneName(trackName.slice(0, dot)));
  return target ? `${target}${prop}` : null;
}
```

`retargetXbotClips(sourceClips, targetRoot)` in `gltfLoader.ts` collects names only from `(obj as THREE.Bone).isBone` objects, builds the map, clones the resolved tracks, and returns `{ clips, coverage }`, where `coverage` = resolved bones of `idle` ÷ quaternion bones of `idle`. IF `coverage < 0.5`, THEN it returns no clips and warns once per URL (R1.6). Expected coverage: readyplayer 67/67, Michelle 65/67 (`LeftEye`/`RightEye` have no Michelle bone).

### 1.2 `NPC_ROSTER` (pure data, positions unchanged from today)

```ts
export type NpcId =
  | "maya" | "clara" | "elena"
  | "arthur" | "ray" | "stranger" | "sal" | "trucker" | "commuter" | "marcus"
  | "apparition" | "chaser";

export interface NpcAppearance {
  skinColor?: number; outfitTopColor?: number; outfitBottomColor?: number;
  footwearColor?: number; hairColor?: number; headwearColor?: number;
  hideHeadwear?: boolean; hideBeard?: boolean;
  bodyTint?: number; tintStrength?: number; // Michelle only
}

export interface NpcSpec {
  id: NpcId;
  url: "/models/Michelle.glb" | "/models/readyplayer.glb";
  height: number;
  pos: readonly [number, number, number];
  rotY: number;
  seated: boolean;
  horror: boolean;
  appearance: NpcAppearance;
}

export const BLOCKY_MODEL_URLS = [
  "/models/woman_casual.glb", "/models/woman_worker.glb", "/models/man_casual.glb",
  "/models/man_casual2.glb", "/models/man_suit.glb", "/models/man_worker.glb",
] as const;
```

| id (slot in `WorldCanvas`) | url | height | pos | rotY | seated | appearance |
|---|---|---|---|---|---|---|
| `maya` (`mayaSlot`) | Michelle | 1.68 | (-1.1, 0, -1.75) | 0 | no | `bodyTint 0xffd9c2, tintStrength 0.16` |
| `clara` (`patronSlot`) | Michelle | 1.66 | (-4.4, 0.42, 3.12) | 0 | yes | `bodyTint 0xc7d2fe, tintStrength 0.20` |
| `elena` (`pumpSlot`) | Michelle | 1.72 | (2.2, 0, 7.4) | π | no | `bodyTint 0xfdba74, tintStrength 0.22` |
| `arthur` (`oldManSlot`) | readyplayer | 1.72 | (-6.8, 0, -2.4) | 0 | no | `skin 0xe0b49a, top 0x6b5b4b, bottom 0x3f3f46, headwear 0x57534e, hair 0xd4d4d8` |
| `ray` (`foremanSlot`) | readyplayer | 1.78 | (-14.6, 0, -2.4) | π/3 | no | `skin 0xd4a582, top 0xd97706, bottom 0x1e293b` (today's values) |
| `stranger` (`strangerSlot`) | readyplayer | 1.82 | (0, 0, 14) | 0 | no | `skin 0xb8bcc2, top 0x166534, bottom 0x1c1917, headwear 0x18181b, hideBeard` |
| `sal` (`cookSlot`) | readyplayer | 1.74 | (-3.4, 0, -4.4) | π | no | `skin 0xc68e6a, top 0xf5f5f4, bottom 0x44403c, hair 0x292524, hideHeadwear` |
| `trucker` (`truckerSlot`) | readyplayer | 1.72 | (-4.4, 0.42, 1.96) | π | yes | `skin 0xd6a283, top 0x991b1b, bottom 0x1e3a8a, headwear 0x78350f, hair 0x57534e` |
| `commuter` (`boothGuestSlot`) | readyplayer | 1.74 | (-4.4, 0.42, 0.74) | 0 | yes | `skin 0xdfb496, top 0x365314, bottom 0x1f2937, hideBeard, hideHeadwear` (today's values) |
| `marcus` (`shopperSlot`) | readyplayer | 1.73 | (0.9, 0, -1.2) | π/2 | no | `skin 0xc28f6c, top 0x1d4ed8, bottom 0x334155, hideHeadwear` (today's values) |
| `apparition` | readyplayer | 1.84 | (0, 0, 0) | 0 | no | horror |
| `chaser` (in `chaseRig.chaser`) | readyplayer | 1.84 | (0, 0, 0) local | 0 | no | horror, retargeted |

The Stranger's green top matches the dialogue line about "a guy in a green striped sweater". readyplayer has no scalp-hair mesh, so `hairColor` tints `Wolf3D_Beard` only (C3).

### 1.3 Material pass (replaces the tint block in `loadNormalizedGLB`)

Rules, applied per cloned material, by exact name:

| model | material | action |
|---|---|---|
| readyplayer | `Wolf3D_Skin`, `Wolf3D_Body` | `skinColor` |
| readyplayer | `Wolf3D_Outfit_Top` / `_Bottom` / `_Footwear` | `outfitTopColor` / `outfitBottomColor` / `footwearColor` |
| readyplayer | `Wolf3D_Beard` | hide if `hideBeard` or horror, else `hairColor` |
| readyplayer | `Wolf3D_Headwear` | hide if `hideHeadwear` or horror, else `headwearColor` |
| readyplayer | `Wolf3D_Eye`, `Wolf3D_Teeth` | unchanged (horror keeps emissive eyes/teeth) |
| Michelle | `Ch03_Body` | `color.setHex(subtleTint(bodyTint, tintStrength))`; mesh always visible |
| any | unknown name | unchanged, visible |

```ts
/** Multiply tint that never strays far from white. strength is clamped to [0, 0.22]. */
export function subtleTint(tint: number, strength: number): number {
  const s = Math.min(0.22, Math.max(0, strength));
  const ch = (shift: number) => {
    const t = (tint >> shift) & 0xff;
    return Math.round(255 + (t - 255) * s) & 0xff;
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
```

Mesh flags for characters (`isCharacter`): `receiveShadow = false` for every mesh; `castShadow = true` except meshes using `Wolf3D_Eye`/`Wolf3D_Teeth` (R1.11). The `/^(Mesh|Headwear)$/i` mesh-name test is deleted (R1.7).

Texture filters for characters (R1.13): for each of `map`, `normalMap`, `roughnessMap`, `metalnessMap`, `emissiveMap`, `aoMap` that exists: `minFilter = LinearMipmapLinearFilter`, `generateMipmaps = true`; `magFilter = NearestFilter` for `map` only. The setting is idempotent, so it is safe on textures shared between clones. Props (non-character) keep today's filters.

Horror textures `jumpsuit_dirty_tex.png` and `horror_skin_tex.png` move into a module-level `Map<string, THREE.Texture>` so each is loaded once.

Deleted: `faceTexCache`, `getFaceTexture`, `replaceFace`, the `SphereGeometry` head mask, the `faceTextureUrl` option, and the horror `rimGlow` `PointLight` with its `horrorAnchor` group (R1.2, R1.18).

### 1.4 Parse once, clone per instance (R1.14)

```ts
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

const gltfCache = new Map<string, Promise<GLTF | null>>();
function getGLTF(url: string): Promise<GLTF | null> {
  let p = gltfCache.get(url);
  if (!p) {
    p = new Promise((resolve) => loader.load(url, resolve, undefined, () => resolve(null)));
    gltfCache.set(url, p);
  }
  return p;
}

const retargetCache = new Map<string, THREE.AnimationClip[]>(); // key: model URL
```

`loadNormalizedGLB` becomes `void getGLTF(url).then((gltf) => { if (!gltf) return; const root = cloneSkinned(gltf.scene) as THREE.Group; … })`. Everything after that (material pass, `aimBoneToward`, scale, anchoring) runs on the clone, as today. Native clips are filtered to `/idle|walk|run|agree/i`, which drops Michelle's `SambaDance` and `TPose` (R1.5). Retargeted clips are computed once per URL and shared: an `AnimationMixer` binds tracks by name per root, so instances can share clip objects. `Xbot.glb` and `Michelle.glb` are prefetched at module load, like Xbot is today.

`shouldRetargetXbot` becomes `!options.seated && (options.retargetXbot ?? /readyplayer|michelle/i.test(url))`.

### 1.5 Shadows (R1.12)

In `WorldCanvas.tsx` lighting setup:

```ts
ceilingLight1.castShadow = true;
ceilingLight1.shadow.mapSize.set(512, 512);
ceilingLight1.shadow.bias = -0.002;
ceilingLight1.shadow.normalBias = 0.035;
breakroomLight.castShadow = false;   // was true: 6 extra depth passes per frame
```

Depth passes per frame go from 12 to 6. Because characters no longer receive shadows, `normalBias` only has to suit the floor, counter and walls. `renderer.shadowMap.type` stays `PCFSoftShadowMap`. The R2.13 fallback (a downward `SpotLight` shadow, 1 pass) is only implemented if the R2.12 benchmark fails.

### 1.6 Idle layer (R1.15–R1.17)

Pure math in `characterRig.ts`:

```ts
export interface GlanceState {
  yaw: number; pitch: number;          // current, radians
  targetYaw: number; targetPitch: number;
  nextSwitchAt: number;                // seconds
  switchIndex: number;
  seed: number;
}
export const GLANCE = {
  maxYaw: 0.45, maxPitch: 0.18, rate: 3.0,
  noticeDist: 3.0, noticeHalfAngle: (100 * Math.PI) / 180,
  wanderYaw: 0.35, wanderPitchUp: 0.06, wanderPitchDown: -0.08,
  minHold: 3.5, maxHold: 6.0,
} as const;

export function createGlanceState(seed: number): GlanceState;

/** player: direction to the player's head in NPC-local space, or null when unknown. */
export function stepGlance(
  s: GlanceState,
  input: { timeSec: number; dt: number; player: { yaw: number; pitch: number; dist: number } | null }
): GlanceState;

/** Breath offsets in radians: spine1/spine2 pitch at 0.20–0.30 Hz (frequency chosen from seed). */
export function breathOffsets(timeSec: number, seed: number, seated: boolean): { spine1: number; spine2: number };
```

`stepGlance` behaviour:

1. IF `player` is set AND `dist ≤ 3.0` AND `|player.yaw| ≤ 100°`, THEN target = `(clamp(player.yaw, ±0.45), clamp(player.pitch, ±0.18))`.
2. Otherwise, WHEN `timeSec ≥ nextSwitchAt`, draw the next wander target from `mulberry32(seed * 7919 + switchIndex)`: yaw in `[-0.35, 0.35]`, pitch in `[-0.08, 0.06]`, hold time in `[3.5, 6.0]` s.
3. `yaw += (targetYaw - yaw) · (1 - e^(-3·dt))`, same for pitch. Results are clamped to the limits.

`breathOffsets`: `f = 0.20 + 0.10 · frac(seed · 0.618)`; `spine1 = 0.018 · sin(2π f t)`, `spine2 = 0.012 · sin(2π f t - 0.5)`. Seated NPCs use ×1.2 (still ≤ 0.025 rad).

Integration in `loadNormalizedGLB`:

- `LoadedGLB` gains `setLookTarget(target: THREE.Vector3 | null): void`. `WorldCanvas` calls `loaded.setLookTarget(camera.position)` once in `spawnRiggedNPC`'s `onReady`. The live `camera.position` vector is read every frame, so no per-frame wiring is needed. Horror entities ignore it.
- Each frame in `updatePose`, the look vector is computed in NPC-local space as `v = root.worldToLocal(copy of target) − root.worldToLocal(copy of headWorldPos)`, using reused temporaries. This yields `{ yaw: atan2(v.x, v.z), pitch: atan2(v.y, hypot(v.x, v.z)), dist: |v| in world metres }`.
- **Mixer-driven branch:** after `playClip(...)`, multiply the mixer output: `head.quaternion.multiply(q(glance.pitch, glance.yaw, 0))`, `spine1.quaternion.multiply(q(breath.spine1, 0, 0))`, `spine2.quaternion.multiply(q(breath.spine2, 0, 0))`. `mixer.update` runs at the top of `animate` and overwrites every animated bone, so the multiply never accumulates. A per-instance guard `if (lastLayerTime === timeSec) return;` prevents a double layer if `updatePose` is called twice in one frame. Bones are layered only if they appear in the resolved track set; otherwise they are first reset from a cached base quaternion.
- **Procedural branch:** the existing `Math.sin(timeSec · 0.72) · 0.15` head yaw is replaced by the glance state, and the torso lean term by `breathOffsets`. For `mode === "sit"`, `sitReach` amplitude becomes 0.02 and the seated elbow term becomes `0.03 · sin(1.4 t)` (R1.17).
- Horror twitch stays as it is (R1.18).

### 1.7 `WorldCanvas.tsx` wiring

`spawnRiggedNPC(spec: NpcSpec, onLoaded?: (l: LoadedGLB) => void)` reads everything from the roster and passes `{ isCharacter: true, seated, horrorEntity, appearance, retargetXbot }`. The 10 call sites become `spawnRiggedNPC(NPC_ROSTER.maya)` and so on, keeping the existing slot variable names, so the rest of `animate` is untouched. The chaser keeps its direct `loadNormalizedGLB` call with `NPC_ROSTER.chaser`.

### 1.8 Tests (`characterRig.test.ts`)

- `canonicalBoneName`: `mixamorig:Hips`, `mixamorigHips`, `mixamorig_Hips`, `Hips` → `Hips`.
- `resolveTrackName`: Xbot `mixamorigHips.quaternion` → `Hips.quaternion` (readyplayer map) and → `mixamorigHips.quaternion` (Michelle map); `.position`/`.scale` → `null`; unknown bone → `null`.
- **Real-asset coverage (C1 regression):** read the JSON chunk of `public/models/{Xbot,readyplayer,Michelle}.glb` with `fs`, sanitize node names with `THREE.PropertyBinding.sanitizeNodeName`, build maps from the skin joints, and assert resolved `idle` quaternion bones: readyplayer = 67/67, Michelle ≥ 65/67. Also assert the old `/^mixamorig:/` rule resolves 0 for readyplayer, which documents the bug.
- Roster: no URL in `BLOCKY_MODEL_URLS`; `maya`, `clara`, `elena` → Michelle; all others → readyplayer; positions, heights, `rotY` and `seated` equal the table in §1.2; R1.10 pairwise variety over non-horror readyplayer specs; `tintStrength ≤ 0.22` and the three `bodyTint` values are distinct.
- `subtleTint(0x000000, 0.22)` = `0xc7c7c7`; strength 0 → `0xffffff`; strength 5 is clamped to 0.22.
- `stepGlance` (fast-check, 500 runs, random dt in [0, 0.05], random player input): |yaw| ≤ 0.45, |pitch| ≤ 0.18; per-step change ≤ `|target − current| · (1 − e^(−3·dt))` + 1e-9; same seed and inputs give identical sequences; player in range for 2 s gives a yaw within 0.02 of the clamped player yaw.
- `breathOffsets`: |spine1|, |spine2| ≤ 0.025 for seated and standing; frequency within [0.20, 0.30] Hz (zero crossings over 20 s).

---

## 2. Zero-Lag, Always-Visible Jumpscares (R2)

### 2.1 Cause → fix

| finding | cause | fix | req |
|---|---|---|---|
| J1 | `<img>` mounted at frame 0; cold fetch + decode; zero layout size | decoded preload + persistent `<img>` with `width`/`height` | R2.1, R2.2, R2.5 |
| J1 | `TextureLoader.load` on first scare; GPU upload at frame 0 | `THREE.Texture` from decoded image + `renderer.initTexture` at load | R2.3 |
| J2 | `rimGlow` `PointLight` under hidden apparition changes light count → recompile of every lit program | delete `rimGlow`; `strangerFlashlight` moved to scene level; reuse scene-level `jumpscareLight` | R2.6, R1.18 |
| J2 | apparition programs and textures compile on first show | `prewarmObject` (compile + initTexture) after load | R2.4 |
| J3 | 2 cube shadow casters = 12 depth passes | 1 caster = 6 passes | R1.12 |
| J4 | animated `filter`, `drop-shadow`, `mix-blend-mode: screen`, chase `backdrop-filter` | transform/opacity-only keyframes, static gradient glow, normal blending | R2.7 |
| J5 | face plane hidden for `front_face`; App skips `hallway_jumpsuit` image; apparition on yaw-only ray at y = 0 | always-on overlay; face on full forward ray at eye level | R2.8, R2.9 |
| J6 | 65 ms strobe | 340 ms period | R2.10 |

### 2.2 `jumpscarePreload.ts`

```ts
import * as THREE from "three";

export const GHOST_IMAGE_URLS = [
  "/assets/ghost_cracked.png",
  "/assets/ghost_void.png",
  "/assets/ghost_stalker.png",
  "/assets/ghost_jumpsuit.png",
  "/assets/ghost_jumpsuit_face.png",
] as const;
export type GhostImageUrl = (typeof GHOST_IMAGE_URLS)[number];

export const GHOST_IMAGE_SIZE: Readonly<Record<GhostImageUrl, { w: number; h: number }>> = {
  "/assets/ghost_cracked.png": { w: 512, h: 512 },
  "/assets/ghost_void.png": { w: 512, h: 512 },
  "/assets/ghost_stalker.png": { w: 512, h: 512 },
  "/assets/ghost_jumpsuit.png": { w: 512, h: 768 },
  "/assets/ghost_jumpsuit_face.png": { w: 512, h: 512 },
};

/** Minimal surface of HTMLImageElement used here, so tests can inject fakes. */
export interface DecodableImage {
  src: string;
  decoding: "sync" | "async" | "auto";
  decode(): Promise<void>;
}
export interface PreloadDeps {
  createImage: () => DecodableImage;
  warn: (message: string) => void;
}
export interface PreloadReport { loaded: GhostImageUrl[]; failed: GhostImageUrl[] }

export function preloadGhostImages(deps?: Partial<PreloadDeps>): Promise<PreloadReport>;
export function getDecodedGhostImage(url: GhostImageUrl): DecodableImage | undefined;
export function buildGhostTextures(
  renderer: Pick<THREE.WebGLRenderer, "initTexture">,
  cache: Map<string, THREE.Texture>
): number;                      // returns textures created
export function prewarmObject(
  renderer: Pick<THREE.WebGLRenderer, "compile" | "initTexture">,
  scene: THREE.Scene,
  camera: THREE.Camera,
  root: THREE.Object3D
): void;
export function resetGhostPreloadForTests(): void;
```

Behaviour:

- `preloadGhostImages` stores one module-level promise (idempotent). For each URL it creates an image, sets `decoding = "async"` and `src`, then awaits `decode()`. It uses `Promise.allSettled`, so one failure never rejects the batch. Failed URLs get one `warn` each. Decoded images are kept in a module-level `Map`, which keeps the decoded bitmap alive. The default `createImage` is `() => new Image()` and returns a rejected report if `Image` is undefined (Node).
- `buildGhostTextures` creates `new THREE.Texture(img as HTMLImageElement)` for each decoded image that is not already cached. It sets `colorSpace = SRGBColorSpace`, `magFilter = NearestFilter`, `needsUpdate = true`, calls `renderer.initTexture(tex)`, and stores it in `cache` under the URL.
- `prewarmObject` calls `renderer.compile(scene, camera)` once. three compiles materials of all objects, visible or not, and uses the visible light set, which is now constant. It then calls `initTexture` for each unique texture found on `root`'s mesh materials (`map`, `normalMap`, `roughnessMap`, `metalnessMap`, `emissiveMap`). Visibility is not toggled, so nothing renders on screen (R2.4).

Call sites:

- `App.tsx`: `useEffect(() => { void preloadGhostImages(); }, [])`.
- `WorldCanvas.tsx`: after renderer creation, `void preloadGhostImages().then(() => buildGhostTextures(renderer, ghostTexCache))`. `getGhostTex(url)` returns the cached texture and falls back to today's `loader.load` path only on a cache miss (offline-safe). `spawnRiggedNPC(NPC_ROSTER.apparition, (l) => prewarmObject(renderer, scene, camera, l.group))`.

### 2.3 Persistent overlay in `App.tsx` (replaces lines ~1043–1063)

```tsx
const activeScare = director.activeJumpscare;
<div className="jumpscare-layer" aria-hidden="true">
  <div className={`jumpscare-tint${activeScare ? " is-active" : ""}`} />
  <div className={`jumpscare-glow${activeScare ? " is-active" : ""}`} />
  {GHOST_IMAGE_URLS.map((url) => (
    <img
      key={url}
      src={url}
      width={GHOST_IMAGE_SIZE[url].w}
      height={GHOST_IMAGE_SIZE[url].h}
      alt=""
      loading="eager"
      decoding="async"
      className={`jumpscare-ghost-img${activeScare?.ghostImage === url ? " is-active" : ""}`}
    />
  ))}
</div>
```

The `hallway_jumpsuit` exception is removed (R2.8). The inline `mixBlendMode: "screen"` style is removed.

### 2.4 CSS (`index.css`, replaces lines ~172–206 and the tunnel rule)

```css
.jumpscare-tint,
.jumpscare-glow {
  position: fixed;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  will-change: opacity;
}
.jumpscare-tint {
  z-index: 23;
  background: radial-gradient(circle, rgba(239, 68, 68, 0.1) 15%, rgba(127, 29, 29, 0.55) 100%);
}
.jumpscare-glow {
  z-index: 26;
  background: radial-gradient(circle at 50% 50%, rgba(220, 38, 38, 0.45) 0%, rgba(220, 38, 38, 0) 42%);
}
.jumpscare-tint.is-active,
.jumpscare-glow.is-active {
  animation: jumpscare-pulse 0.7s steps(2, end) infinite alternate;
}
@keyframes jumpscare-pulse {
  from { opacity: 0.8; }
  to { opacity: 1; }
}

.jumpscare-ghost-img {
  position: fixed;
  top: 50%;
  left: 50%;
  height: 86vh;
  width: auto;
  max-width: 90vw;
  object-fit: contain;
  pointer-events: none;
  z-index: 27;
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.72);
  will-change: transform, opacity;
}
.jumpscare-ghost-img.is-active {
  opacity: 1;
  animation: jumpscare-lunge 0.36s steps(4, end) infinite alternate;
}
@keyframes jumpscare-lunge {
  0%   { transform: translate(-50%, -50%) scale(0.72) rotate(-4deg); }
  20%  { transform: translate(-48%, -52%) scale(1.24) rotate(3deg); }
  45%  { transform: translate(-52%, -48%) scale(1.12) rotate(-3deg); }
  70%  { transform: translate(-49%, -51%) scale(1.28) rotate(2deg); }
  100% { transform: translate(-50%, -50%) scale(1.14) rotate(-2deg); }
}

@media (prefers-reduced-motion: reduce) {
  .jumpscare-ghost-img.is-active {
    animation: none;
    transform: translate(-50%, -50%) scale(1.08);
  }
  .jumpscare-tint.is-active,
  .jumpscare-glow.is-active {
    animation: none;
    opacity: 1;
  }
}

.chase-flashlight-tunnel {
  /* unchanged position/inset/z-index */
  background: radial-gradient(circle at 50% 45%,
    rgba(255, 255, 255, 0.03) 0%, rgba(0, 0, 0, 0.32) 26%, rgba(0, 0, 0, 0.93) 64%);
  /* backdrop-filter removed (R2.7) */
}
```

The tint pulse changes opacity every 0.35 s, about 1.4 flashes per second, and only between 0.8 and 1.0 (R2.10). The lunge keyframes are the same transforms as today, without `filter`. The static contrast boost is dropped; the PNGs are already high contrast.

### 2.5 `WorldCanvas.tsx` scare changes

- **Lights (R2.6):** `strangerFlashlight` and `sfTarget` are added to `scene`, not to `strangerSlot.root`. Each frame, WHEN the Stranger is visible: `strangerSlot.root.localToWorld(tmp.set(0.28, 1.35, 0.25))` → light position, and `localToWorld(tmp.set(0, 1.1, 4))` → target. Otherwise `intensity = 0` (it is already 0 outside the blackout).
- **Framing (R2.9):** reuse module-scope temporaries (no `new THREE.Vector3()` per frame).

```ts
const APPARITION_FACE_Y = 1.62; // apparitionFace local y
const cp = Math.max(-0.35, Math.min(0.35, pitch));
fwd3.set(-Math.sin(yaw) * Math.cos(cp), Math.sin(cp), -Math.cos(yaw) * Math.cos(cp));
if (jsPos === "front_face") {
  facePt.copy(camera.position).addScaledVector(fwd3, isHallwayJumpsuit ? 1.15 : 1.05);
  apparitionSlot.root.position.set(facePt.x, facePt.y - APPARITION_FACE_Y, facePt.z);
} // other positions unchanged
apparitionSlot.root.lookAt(camera.position.x, apparitionSlot.root.position.y, camera.position.z);
apparitionFace.visible = true;
```

  When crouched (eye 0.92 m), the root sinks 0.70 m below the floor so that the face stays on the view ray; the lower body is outside the 52° FOV at 1.05 m.
- **Flicker (R2.10):** `const on = Math.floor(now / 340) % 2 === 0; jumpscareLight.color.setHex(on ? 0x991b1b : 0x7f1d1d); jumpscareLight.intensity = on ? 6.5 : 3.0;`
- Camera shake and the FOV punch to 52° stay as they are.

### 2.6 Tests (`jumpscarePreload.test.ts`)

- `GHOST_IMAGE_URLS` contains every `ghostImage` in `JUMPSCARE_SCENARIOS` and has no duplicates.
- Each file exists in `public/assets/` and its PNG IHDR width/height equal `GHOST_IMAGE_SIZE`.
- With a fake `createImage` whose `decode` resolves: report lists all 5 as loaded; a second call returns the same promise; `getDecodedGhostImage` returns each.
- With one fake that rejects: 4 loaded, 1 failed, `warn` called once, promise resolves.
- `buildGhostTextures` with a fake renderer: `initTexture` called 5 times; second call creates 0.
- `prewarmObject` with a fake renderer and a group holding two meshes that share one `map`: `compile` called once, `initTexture` called once per unique texture.

---

## 3. Natural First-Person Movement (R3)

### 3.1 API (`playerMotion.ts`)

```ts
export interface PlayerMotionState {
  vx: number; vz: number;           // world velocity, m/s
  bobPhase: number;                 // rad, distance-integrated
  bobWeight: number;                // 0..1
  bobAmp: number;                   // damped A_y, m
  breathPhase: number;              // rad
  height: number;                   // eye height, m
  roll: number;                     // rad
  armX: number; armY: number;       // m
  armRotX: number; armRotY: number; armRotZ: number; // rad
}

export interface PlayerMotionInput {
  dt: number;              // seconds; clamped to [0, 0.05]
  yaw: number;
  moveForward: number;     // -1..1 (W = +1)
  moveRight: number;       // -1..1 (D = +1)
  sprinting: boolean;      // already gated by caller (R3.2)
  crouching: boolean;
  chase: boolean;
  exhausted: boolean;
  lookYawRate: number;     // rad/s, clamped to ±12
  lookPitchRate: number;   // rad/s, clamped to ±12
  reducedMotion?: boolean;
}

export interface PlayerMotionFrame {
  state: PlayerMotionState;
  dx: number; dz: number;  // world displacement this frame, before collision
  bobX: number; bobY: number;
  pitchOffset: number;
  roll: number;
  eyeHeight: number;
  arm: { x: number; y: number; rotX: number; rotY: number; rotZ: number };
  footstep: boolean;
  speed: number;
}

export function damp(current: number, target: number, rate: number, dt: number): number;
export function targetSpeedFor(i: Pick<PlayerMotionInput, "chase" | "sprinting" | "crouching">): number;
export function createPlayerMotion(eyeHeight?: number): PlayerMotionState;
export function stepPlayerMotion(s: PlayerMotionState, i: PlayerMotionInput): PlayerMotionFrame;
export function applyCollisionFeedback(s: PlayerMotionState, blockedX: boolean, blockedZ: boolean): PlayerMotionState;
```

### 3.2 Step algorithm

1. `dt = clamp(i.dt, 0, 0.05)`. Wish vector `w = forward · moveForward + right · moveRight`; normalise when its length is > 0 (diagonals are not faster, as today).
2. Target velocity `t = w · targetSpeedFor(i)`. Rate `k`: chase 14; explore 9.5 while `|w| > 0`, 15 when `|w| = 0`.
3. Exact exponential integration per axis (frame-rate independent for constant input):
   `a = 1 − e^(−k·dt)`; `dx = t.x·dt + (vx − t.x)·a/k`; `vx' = t.x + (vx − t.x)·(1 − a)`. Same for z. IF `|w| = 0` AND `hypot(vx', vz') < 0.02`, THEN both are set to 0.
4. `speed = hypot(vx', vz')`, `vRight = vx'·cos yaw − vz'·sin yaw`.
5. Bob: `stepLen = 0.75 + 0.12·speed`; `φ' = φ + π·speed·dt/stepLen`. `footstep = speed > 0.3 && floor((φ' − π/2)/π) > floor((φ − π/2)/π)`. `bobWeight = damp(bobWeight, min(1, speed / walkRef), 8, dt)` with `walkRef` = 3.55 in chase, else 3.0. `bobAmp = damp(bobAmp, speed > 0.3 ? A_y : 0, 6, dt)`. `bobY = −bobAmp·bobWeight·sin²φ'`, `bobX = 0.5·bobAmp·bobWeight·sin φ'`. Reduced motion multiplies both by 0.35.
6. Breathing: `f = exhausted ? 0.55 : 0.23`; `breathPhase += 2π·f·dt`; `bw = 1 − bobWeight`; `breathY = 0.0045·m·bw·sin(breathPhase)`, `pitchOffset = 0.0025·m·bw·sin(breathPhase − 0.6)` with `m = exhausted ? 2.2 : 1`. `bobY += breathY`.
7. Roll: `roll = damp(roll, reducedMotion ? 0 : −clamp(vRight / 4.8, −1, 1)·0.026, 7, dt)`.
8. Height: `height = damp(height, crouching ? 0.92 : 1.65, 10, dt)`.
9. Arms (rate 9): `armX → clamp(−vRight·0.0045, ±0.025)`; `armY → clamp(0.55·bobY, ±0.04)`; `armRotY → clamp(−lookYawRate·0.012, ±0.06)`; `armRotX → clamp(−lookPitchRate·0.01, ±0.04)`; `armRotZ → clamp(−vRight·0.006, ±0.03)`.
10. The function never mutates `s`; it returns a new state object.

`applyCollisionFeedback` returns a copy with `vx = 0` if `blockedX` and `vz = 0` if `blockedZ` (R3.5).

### 3.3 Constants (`MOTION`, starting values per A5)

| name | value | note |
|---|---|---|
| speeds | crouch 1.85, walk 3.0, sprint 4.8, chase walk 3.55, chase sprint 7.1 | unchanged (R3.2) |
| `kAccel` / `kDecel` / `kChase` | 9.5 / 15 / 14 | t90 = 0.242 s / stop < 0.05 m/s: sprint 0.304 s / chase t90 = 0.164 s, stop 0.354 s, deficit 7.1/14 = 0.51 m |
| `A_y` | crouch 0.012, walk 0.028, sprint 0.038, chase walk 0.032, chase sprint 0.042 | today 0.035 / 0.048 |
| step length | `0.75 + 0.12·speed` | walk 1.11 m (2.7 steps/s), sprint 1.33 m, chase sprint 1.60 m, crouch 0.97 m |
| breathing | 0.0045 m, 0.0025 rad, 0.23 Hz; exhausted 0.55 Hz ×2.2 | |
| roll | max 0.026 rad, rate 7 | ≤ 0.035 bound |
| crouch | 1.65 ↔ 0.92, rate 10 | t90 = 0.23 s |

Largest per-frame bob change at 60 Hz: chase sprint `A_y·φ'max/60 = 0.042 × 13.9 / 60 ≈ 0.0097 m` (≤ 0.012, R3.7).

### 3.4 `WorldCanvas.tsx` integration (movement block ~L1290–1332 and camera block ~L1396–1430)

```ts
let motion = createPlayerMotion(camera.position.y);
let lastBobX = 0, lastBobZ = 0;            // world lateral offset applied last frame
let prevYaw = yaw, prevPitch = pitch;
const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

// in animate, chase entry block: motion = createPlayerMotion(1.65); lastBobX = lastBobZ = 0;

// movement block
camera.position.x -= lastBobX; camera.position.z -= lastBobZ;      // R3.16: back to body position
const canMove = !p.paused && p.phase !== "title" && p.phase !== "survived" && p.phase !== "caught";
const mf = canMove ? (+(keys.has("KeyW") || keys.has("ArrowUp")) - +(keys.has("KeyS") || keys.has("ArrowDown"))) : 0;
const mr = canMove ? (+(keys.has("KeyD") || keys.has("ArrowRight")) - +(keys.has("KeyA") || keys.has("ArrowLeft"))) : 0;
isMoving = mf !== 0 || mr !== 0;                                     // key-based, unchanged semantics
isSprinting = isMoving && wantsSprint && !p.crouching && !p.staminaExhausted;
const frame = stepPlayerMotion(motion, {
  dt, yaw, moveForward: mf, moveRight: mr, sprinting: isSprinting, crouching: p.crouching,
  chase: p.phase === "chase", exhausted: p.staminaExhausted,
  lookYawRate: dt > 0 ? (yaw - prevYaw) / dt : 0, lookPitchRate: dt > 0 ? (pitch - prevPitch) / dt : 0,
  reducedMotion,
});
prevYaw = yaw; prevPitch = pitch;
const blocked = p.phase === "chase"
  ? (x: number, z: number) => isChaseBlocked(x, z, chaseObstacles)
  : isBlocked;
const nx = camera.position.x + frame.dx;
const bx = blocked(nx, camera.position.z);
if (!bx) camera.position.x = nx;
const nz = camera.position.z + frame.dz;
const bz = blocked(camera.position.x, nz);
if (!bz) camera.position.z = nz;
motion = applyCollisionFeedback(frame.state, bx, bz);
if (frame.footstep) soundEngine.playFootstep(p.crouching);

// camera block (replaces baseHeight/bob damping)
camera.position.y = frame.eyeHeight + frame.bobY;
lastBobX = Math.cos(yaw) * frame.bobX; lastBobZ = -Math.sin(yaw) * frame.bobX;
camera.position.x += lastBobX; camera.position.z += lastBobZ;
camera.rotation.order = "YXZ";
camera.rotation.y = yaw + shakeX;
camera.rotation.x = pitch + shakeY + frame.pitchOffset;
camera.rotation.z = frame.roll;
```

`stepTimer` is deleted. Zone and interaction checks keep reading `camera.position`; the lateral bob is at most 0.021 m, which does not change any of them in practice. Collision itself always runs on the body position because the offset is removed first.

### 3.5 First-person arms

- `fpHands.root.position.set(frame.arm.x, (1 - handRaiseAlpha) * -0.28 + frame.arm.y, 0)` and `fpHands.root.rotation.set(frame.arm.rotX, frame.arm.rotY, frame.arm.rotZ)`.
- `FirstPersonHandsRig.update(timeMs, isMoving, isSprinting, exhausted, showLeftArm, opts?: { externalSway?: boolean })`. With `externalSway: true`, `updateMotion` sets the shoulder swing amplitude to 0 and keeps only the exhausted tremor. Without the option, behaviour is unchanged. `WorldCanvas` passes `{ externalSway: true }`.

### 3.6 Tests (`playerMotion.test.ts`)

- Speeds: steady state for each of the 5 modes equals the table within 0.01 m/s after 2 s.
- Acceleration: explore t90 in [0.20, 0.28] s; chase t90 ≤ 0.18 s; chase displacement deficit after 3 s ≤ 0.6 m.
- Deceleration: from walk and sprint (explore) below 0.05 m/s by 0.32 s; from chase sprint by 0.36 s; then exactly 0.
- Frame-rate independence: 1 s of constant input at 30, 60, 144 Hz; velocities within 0.01 m/s, summed displacement within 0.03 m.
- Collision feedback zeroes the blocked axis only.
- Footsteps: walking 11.1 m in a straight line yields 10 ± 1 footsteps; none while speed ≤ 0.3.
- Continuity: no `|ΔbobY| > 0.012` between 60 Hz frames, including start, stop, and sprint toggles.
- Bounds (fast-check, 300 random input sequences of 120 frames): |bobY| ≤ 0.05, |bobX| ≤ 0.03, |roll| ≤ 0.035, arm bounds per R3.12, `eyeHeight` in [0.92, 1.65].
- Breathing: at rest, `bobY` oscillates with amplitude 0.0045 ± 0.0005 at 0.23 Hz; exhausted at 0.55 Hz.
- Crouch: 90 % of the height change within 0.25 s.
- Reduced motion: roll stays 0; bob amplitude is 0.35× the normal run.
- Determinism: two runs of the same input array give deep-equal frames. A source scan of `playerMotion.ts` finds no `Math.random`, `Date`, `performance` or `import`.

---

## 4. Guided Goals (R4)

### 4.1 API (`objectiveGuide.ts`)

```ts
import {
  canFlipFactoryOverride, canUnlockBackGate,
  CHASE_CORRIDOR_CENTER_X, CHASE_CORRIDOR_LENGTH,
  type GameState,
} from "./gameState";

export type Vec3 = readonly [number, number, number];
export type GoalId =
  | "talk_maya" | "restock_fridge" | "check_register" | "lock_back_door" | "talk_foreman"
  | "await_visitor" | "talk_stranger"
  | "lock_front_door" | "hide" | "diagnose_scada" | "flip_override" | "call_911" | "escape_gate"
  | "chase_exit" | "talk_arthur" | "spare_key";
/** Subset of WorldCanvas InteractTarget (string-compatible, no scene import). */
export type GoalInteract =
  | "maya" | "fridge" | "register" | "back_door" | "foreman" | "stranger" | "front_door"
  | "scada" | "factory_override" | "back_gate" | "oldman" | "spare_key";
export type GoalNpc = "maya" | "foreman" | "stranger" | "oldman";

export interface ObjectiveTarget {
  id: GoalId;
  stepText: string;          // "STEP 1/5", "HIDE", "ESCAPE", "VISITOR", "BRANCH", "OPTIONAL"
  title: string;
  room: string;
  worldPos: Vec3 | null;     // null only for call_911
  urgent: boolean;
  interact?: GoalInteract;
  followNpc?: GoalNpc;
  keyHint?: string;          // "[P]" for call_911
}
export interface ObjectiveGuide {
  primary: ObjectiveTarget | null;
  branches: readonly ObjectiveTarget[];
  optional: readonly ObjectiveTarget[];
}

export function getObjectiveGuide(state: GameState, player?: { x: number; z: number }): ObjectiveGuide;
```

### 4.2 Goal table

Marker heights sit about 0.5 m above the object or the NPC's head.

| id | title | room | worldPos | interact | followNpc | urgent |
|---|---|---|---|---|---|---|
| `talk_maya` | Talk to Maya | Store Counter | (-1.1, 2.25, -1.75) | `maya` | `maya` | no |
| `restock_fridge` | Restock the drinks fridge | Drinks Fridge | (4.5, 2.1, -2.5) | `fridge` | | no |
| `check_register` | Check the POS register | Store Counter | (-2.0, 1.75, -3.1) | `register` | | no |
| `lock_back_door` | Lock the breakroom back exit | Breakroom | (-8.8, 2.45, -5.2) | `back_door` | | no |
| `talk_foreman` | Talk to Ray on Line 3 | Line 3 Factory Shed | (-14.6, 2.35, -2.4) | `foreman` | `foreman` | no |
| `await_visitor` | Return to the counter | Store Counter | (-2.0, 1.75, -3.1) | `register` | | no |
| `talk_stranger` | Speak with the Stranger | Store Counter | (-1.8, 2.4, -1.7) | `stranger` | `stranger` | no |
| `lock_front_door` | Lock the front glass door | Front Glass Door | (0, 2.3, 4.4) | `front_door` | | yes |
| `hide` | Hide and crouch [C] / Stay silent: police in Ns | nearest `HIDE_SPOTS` name | spot pos | | | yes |
| `diagnose_scada` | Diagnose Line 3 SCADA | Line 3 SCADA Desk | (-14.0, 1.95, -3.5) | `scada` | | no |
| `flip_override` | Flip the factory override | Line 3 Override Panel | (-15.8, 2.1, -5.0) | `factory_override` | | yes |
| `call_911` | Call 911 [P] | Phone | `null` | | | no |
| `escape_gate` | Escape via the loading gate | Loading Gate | (-22.2, 2.2, 2.8) | `back_gate` | | no |
| `chase_exit` | Sprint to the exit [Shift] | Corridor Exit | (`CHASE_CORRIDOR_CENTER_X`, 2.2, `-(CHASE_CORRIDOR_LENGTH - 3)`) = (-30, 2.2, -65) | | | yes |
| `talk_arthur` (optional) | Talk to Arthur (gate code) | Breakroom Doorway | (-6.8, 2.3, -2.4) | `oldman` | `oldman` | no |
| `spare_key` (optional) | Pick up the spare key | Breakroom | (-8.6, 1.5, -1.0) | `spare_key` | | no |

`HIDE_SPOTS` (keep in sync with `checkIsHidden` in `WorldCanvas.tsx`):

| name | pos | zone it lies in |
|---|---|---|
| Behind the Counter | (-2.95, 1.0, -4.45) | x ∈ [-5.2, -0.7], z ∈ [-5.2, -3.7] |
| Behind the Snack Rack | (2.55, 1.0, -0.05) | x ∈ [1.3, 3.8], z ∈ [-0.7, 0.6] |
| Breakroom Corner | (-9.8, 1.0, 2.6) | x ∈ [-11.4, -8.2], z ≥ 1.2 |
| Behind the Pallets | (-19.2, 1.0, 2.2) | x ≤ -18.4, z ≥ 1.5 |

The nearest spot is chosen by XZ distance to `player`; without `player` it is "Behind the Counter".

Decision logic (mirrors `getActiveObjective` so text and marker never disagree):

```ts
const MUNDANE_ORDER = [
  ["talk_maya", (t) => t.talkedToMaya], ["restock_fridge", (t) => t.fridgeRestocked],
  ["check_register", (t) => t.registerChecked], ["lock_back_door", (t) => t.backDoorLocked],
  ["talk_foreman", (t) => t.talkedToForeman],
] as const;

switch (state.phase) {
  case "mundane": {
    const done = MUNDANE_ORDER.filter(([, d]) => d(t)).length;
    const next = MUNDANE_ORDER.find(([, d]) => !d(t));
    primary = next ? goal(next[0], `STEP ${done + 1}/5`) : goal("await_visitor", "STEP 5/5");
    break;
  }
  case "visitor": primary = goal("talk_stranger", "VISITOR"); break;
  case "blackout":
    if (!t.frontDoorLocked) primary = goal("lock_front_door", "STEP 1/3");
    else if (t.called911) primary = hideGoal(state, player);
    else if (!t.scadaSolved) primary = goal("diagnose_scada", "STEP 2/3");
    else if (canFlipFactoryOverride(t) && !t.breakerRestored) primary = goal("flip_override", "STEP 3/3");
    else primary = null;
    if (!t.called911) branches.push(goal("call_911", "BRANCH"));
    if (canUnlockBackGate(t)) branches.push(goal("escape_gate", "BRANCH"));
    break;
  case "chase": primary = goal("chase_exit", "ESCAPE"); break;
  default: primary = null;  // title, survived, caught
}
// optional (mundane | visitor | blackout, never chase):
//   talk_arthur while !talkedToOldMan and phase is mundane or visitor (Arthur is visible then)
//   spare_key while !hasSpareKey
```

`call_911` is listed as a branch whenever `!called911` during the blackout, including before the front door is locked. `App.tsx` already accepts [P] at that point, and `getActiveObjective` names it from the SCADA step on. The guide only describes abilities that exist; it does not add or remove any (R4.6).

### 4.3 Bearing and strip

```ts
export type Arrow = "↑" | "↗" | "→" | "↘" | "↓" | "↙" | "←" | "↖";
export interface Bearing { distance: number; relAngle: number; arrow: Arrow }
const ARROWS: readonly Arrow[] = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];

export function bearingTo(p: { x: number; z: number; yaw: number }, t: Vec3): Bearing {
  const dx = t[0] - p.x, dz = t[2] - p.z;
  const fwd = -Math.sin(p.yaw) * dx + -Math.cos(p.yaw) * dz;
  const right = Math.cos(p.yaw) * dx + -Math.sin(p.yaw) * dz;
  const relAngle = Math.atan2(right, fwd);
  const idx = ((Math.round(relAngle / (Math.PI / 4)) % 8) + 8) % 8;
  return { distance: Math.hypot(dx, dz), relAngle, arrow: ARROWS[idx] };
}

export function formatGoalStrip(target: ObjectiveTarget, b: Bearing | null): string {
  const label = target.stepText.startsWith("STEP ") ? target.stepText.slice(5) : target.stepText;
  const where = b === null ? "" : b.distance < 1.8 ? " — here" : ` — ${Math.round(b.distance)}m ${b.arrow}`;
  return `GOAL [${label}] • ${target.room}${where}`;
}
```

Worked example (also a test): spawn `(-2.5, -4.3)`, `yaw = π` (facing +Z), Maya at `(-1.1, -1.75)`. `dx = 1.4`, `dz = 2.55`, `fwd = 2.55`, `right = -1.4`, `relAngle = -0.502` → index 7 → `↖`; distance 2.91 → `GOAL [1/5] • Store Counter — 3m ↖`. Facing +Z, +X is on the player's left, so up-left is correct.

### 4.4 Prompt tags

```ts
export type PromptTag = "main" | "branch" | "optional" | null;
export const PROMPT_TAG_TEXT = { main: "[MAIN TASK]", branch: "[BRANCH]", optional: "(Optional)" } as const;

export function classifyPrompt(
  label: string | null, target: string | null, guide: ObjectiveGuide
): { tag: PromptTag; text: string | null } {
  if (!label) return { tag: null, text: label };
  if (!label.includes("[E]")) return { tag: null, text: label };
  if (target && guide.primary?.interact === target) return { tag: "main", text: label };
  if (target && guide.branches.some((b) => b.interact === target)) return { tag: "branch", text: label };
  return { tag: "optional", text: label };
}
```

Examples: `[E] Talk to Maya` at STEP 1 → main; `[E] Pour Hot Coffee (+25 Stamina)` → optional; `Lock Front Store Door First` → no tag; `[E] Enter Code 4703 & Escape via Loading Gate!` during the blackout with key and code → branch.

### 4.5 Waypoint marker (`WorldCanvas.tsx`)

New prop: `goalMarker?: { pos: Vec3; urgent: boolean; followNpc?: GoalNpc } | null`.

```ts
const goalMat = new THREE.MeshBasicMaterial({
  color: 0xfde047, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false,
});
const goalDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), goalMat);
goalDiamond.scale.y = 1.35;
const goalChevron = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 4, 1), goalMat);
goalChevron.rotation.x = Math.PI;
goalChevron.position.y = -0.17;
goalDiamond.renderOrder = goalChevron.renderOrder = 999;
const goalMarker = new THREE.Group();
goalMarker.add(goalDiamond, goalChevron);
goalMarker.visible = false;
scene.add(goalMarker);
```

Per frame:

1. Anchor: IF `followNpc` maps to a visible slot (`maya → mayaSlot`, `foreman → foremanSlot`, `stranger → strangerSlot`, `oldman → oldManSlot`), THEN `slot.root.position + (0, NPC_ROSTER[id].height + 0.45, 0)`; otherwise `pos`.
2. `hidden = !goal || p.paused || Boolean(p.activeJumpscare) || p.phase === "title" || p.phase === "survived" || p.phase === "caught"`.
3. `d` = horizontal distance from the camera. `target = hidden ? 0 : 0.85 · smoothstep(1.2, 1.8, d)`. `goalMat.opacity = damp(opacity, target, 10, dt)`; `goalMarker.visible = goalMat.opacity > 0.01`.
4. Bob `y + 0.06·sin(2.2·tSec)`, spin `rotation.y += 1.6·dt`, scale `clamp(d / 6, 1, 2.5)` so it stays readable at 20 m+. Colour `urgent ? 0xef4444 : 0xfde047`.

The marker is unlit and adds no light (R4.9). `depthTest: false` keeps it visible through walls; this is what makes cross-room guidance work. `MeshBasicMaterial` programs are covered by the `renderer.compile` call in §2.2, so the first show does not compile.

### 4.6 App HUD and prompt

- `onMotionSample` sample type gains optional `x?: number; z?: number; yaw?: number`. `WorldCanvas` sends `camera.position.x - lastBobX`, `camera.position.z - lastBobZ` and `yaw`. `handleMotionSample` already stores into `motionRef`; its parameter type widens.
- In render: `const guide = getObjectiveGuide(state, motionRef.current.x !== undefined ? { x: motionRef.current.x, z: motionRef.current.z ?? 0 } : undefined);`. It is recomputed on every App re-render, which happens on the 100 ms tick, so the strip refreshes at 10 Hz without new timers.
- Under `{getActiveObjective(state)}` (unchanged): IF `guide.primary`, THEN render `<div className="goal-strip">` with `formatGoalStrip(guide.primary, guide.primary.worldPos && pose ? bearingTo(pose, guide.primary.worldPos) : null)`. Style: 12 px, `#fde047` (or `#f87171` when urgent), letter-spacing 0.04em, tabular numbers.
- The interact prompt renders `classifyPrompt(interactLabel, interactTarget, guide)`: a tag `<span>` (main: dark text on `#fde047`; branch: dark text on `#67e8f9`; optional: `#a1a1aa` text, no background) followed by the label.
- `<WorldCanvas goalMarker={guide.primary?.worldPos ? { pos: guide.primary.worldPos, urgent: guide.primary.urgent, followNpc: guide.primary.followNpc } : null} … />`.

### 4.7 Tests (`objectiveGuide.test.ts`)

- Table test per phase, starting from `createInitialState()`: title → null; mundane steps 1–5 in order, with `stepText` `STEP 1/5` … `STEP 5/5`; out of order (back door locked first) → primary `talk_maya`, `STEP 2/5`; visitor → `talk_stranger` following `stranger`; blackout sequence `STEP 1/3` → `STEP 2/3` → `STEP 3/3`; `called911` → `hide`, urgent; chase → `(-30, 2.2, -65)`; survived and caught → null.
- Gates (fast-check over random `ShiftTasks` in blackout): `escape_gate ∈ branches` iff `canUnlockBackGate`; primary `flip_override` only if `canFlipFactoryOverride`; primary always has a non-null `worldPos`.
- Agreement with `getActiveObjective`: for each blackout case, the text mentions the primary's verb (`Lock Front`, `HIDE`/`STAY SILENT`, `SCADA`, `Override`).
- `bearingTo`: the worked example in §4.3; target straight ahead → `↑`, behind → `↓`, right → `→`; `relAngle` in (−π, π].
- `formatGoalStrip`: exact string `GOAL [1/5] • Store Counter — 3m ↖`; `here` under 1.8 m; `GOAL [ESCAPE] • Corridor Exit — 65m ↑` from the chase start facing −Z (yaw 0, player at (-30, -0.5): 64.5 rounds to 65); null bearing → no distance part.
- `classifyPrompt`: the four examples in §4.4.
- `HIDE_SPOTS`: each lies inside its zone rectangle and `blockedByAny(PROP_COLLIDERS, x, z, 0.34)` is false. The nearest-spot choice from a factory position is "Behind the Pallets".

### 4.8 `sceneHygiene.test.ts` (static source scan, Node `fs`)

- No `src/**/*.{ts,tsx}` file except `*.test.ts` contains any blocky model basename (R1.1).
- `gltfLoader.ts` contains no `SphereGeometry`, `faceTextureUrl`, `getFaceTexture` or `new THREE.PointLight` (R1.2, R1.18).
- In `WorldCanvas.tsx`, `/\b\w*Light\d*\.castShadow\s*=\s*true/g` matches exactly once, on `ceilingLight1` (R1.12).
- In `index.css`, rule blocks whose selector contains `jumpscare` or `chase-flashlight-tunnel`, and `@keyframes jumpscare-*` blocks, contain no `filter`, `backdrop-filter` or `mix-blend-mode` (R2.7).
- `App.tsx` contains no `mixBlendMode` and no `!== "hallway_jumpsuit"` (R2.7, R2.8).
- `WorldCanvas.tsx` does not contain `strangerSlot.root.add(strangerFlashlight` (R2.6).

---

## 5. Implementation Order and Kiro CLI Tier Routing

Each task ends with `npm run typecheck` plus the listed tests. The full suite runs after T3, T5, T7, T9 and T10.

| # | task | files | tier | acceptance |
|---|---|---|---|---|
| T1 | Pure rig helpers + roster | `characterRig.ts`, `characterRig.test.ts` | sonnet | `vitest run src/scene/characterRig.test.ts` |
| T2 | Loader: cache/clone, retarget, material pass, flags, filters, idle layer, remove face hack and rimGlow, `setLookTarget`, `externalSway` | `gltfLoader.ts`, `chaseCorridorBuilder.ts` | sonnet (opus review of diff) | typecheck; `handGrip.test.ts` unchanged and green |
| T3 | Roster wiring + shadows | `WorldCanvas.tsx` | sonnet | full suite; visual `?cam=booths`, `?cam=kitchen`, `?cam=factory` |
| T4 | Preload module | `jumpscarePreload.ts`, `.test.ts` | sonnet | targeted test |
| T5 | Overlay, CSS, framing, flicker, stranger light | `App.tsx`, `index.css`, `WorldCanvas.tsx` | sonnet | full suite; `?jumpscare=stalker|void|jumpsuit|ambush` |
| T6 | Motion module | `playerMotion.ts`, `.test.ts` | sonnet | targeted test |
| T7 | Motion integration + arms | `WorldCanvas.tsx` | sonnet | full suite; walk/sprint/crouch/chase check |
| T8 | Guide module | `objectiveGuide.ts`, `.test.ts` | sonnet; haiku for extra table rows | targeted test |
| T9 | Marker, HUD strip, prompt tags, pose sample | `WorldCanvas.tsx`, `App.tsx` | sonnet | full suite; play mundane → chase |
| T10 | Static hygiene test | `sceneHygiene.test.ts` | haiku | full suite: 62 files green |
| T11 | Evidence row | `docs/kiro-log.md` | haiku | n/a |

Escalation follows the skill policy: haiku fails once → sonnet with the failing diff; sonnet fails twice → opus diagnosis.

## 6. Verification Commands

```bash
# 1. Types and targeted tests
npm run typecheck
npx vitest run src/scene/characterRig.test.ts src/scene/jumpscarePreload.test.ts \
  src/scene/playerMotion.test.ts src/sim/objectiveGuide.test.ts src/scene/sceneHygiene.test.ts

# 2. Full regression: expect "Test Files 62 passed (62)" and Tests >= 591 + new, 0 failed
npm test

# 3. Build
npm run build

# 4. Static guards (each should print nothing)
grep -rnE "woman_casual|woman_worker|man_casual|man_suit|man_worker" src --include=*.ts --include=*.tsx | grep -v "\.test\.ts"
grep -n "SphereGeometry\|faceTextureUrl\|new THREE.PointLight" src/scene/gltfLoader.ts
grep -n "mixBlendMode" src/App.tsx

# 5. Visual and performance checks (dev server)
#   ?cam=booths      Clara (Michelle) and trucker/commuter seated, breathing, glancing; no black torso bands
#   ?cam=kitchen     Sal sculpted, idle mocap, white top, no face sphere
#   ?cam=factory     Ray plays Xbot idle (not frozen), turns head toward the player within 3 m
#   ?cam=storefront  Elena walking pump loop with mocap walk
#   ?jumpscare=stalker | void | jumpsuit | ambush   image visible immediately; crouch [C] and look up/down: face stays centred
#   Performance panel: close the fridge until fridge_reflection fires; frames 0–10 each <= 33 ms; no "Compile shader" entries
#   10 s FPS meter at 1920x1080 in ?cam=booths and ?cam=factory: >= 55 average
#   Walk: smooth start/stop, bob in step with footsteps, slight bank when strafing, arms trail mouse turns
#   Guide: spawn shows "GOAL [1/5] • Store Counter — 3m ↖"; marker over Maya fades as you approach; hidden in dialogue
```

## 7. Risks and Mitigations

| risk | impact | mitigation |
|---|---|---|
| readyplayer rest pose differs from Xbot's for some bones | arms or fingers twist when mocap plays | Visual check in T3. If needed, add per-bone rest correction `q = restT · restS⁻¹ · qS` computed once at retarget time from both bind poses; the canonical map from §1.1 is reused. |
| `SkeletonUtils.clone` and `aimBoneToward` on clones | seated pose differs from today | `aimBoneToward` already works in root space with `updateMatrixWorld(true)`; `?cam=booths` comparison in T3. |
| Breakroom loses its shadows | flatter breakroom | Accepted by the brief ("at most 1 shadow-casting light"). The breakroom keeps its light and fixture. |
| `renderer.compile` during the title screen | one 100–400 ms hitch before play | Runs once after the apparition loads, while the title overlay is up. |
| Mipmaps add memory | +33 % per character texture | Offset by R1.14: each texture is uploaded once instead of once per NPC. |
| `depthTest: false` marker reads as non-diegetic | immersion | Small, fades within 1.8 m, hidden in modals and scares. A single constant can switch it to `depthTest: true`. |
| Motion feels sluggish to speed-runners | slower routes | Explore t90 is 0.24 s; chase acceleration is faster; R3.4 caps the chase loss at 0.6 m. |
| Michelle download (3.2 MB) on slow links | female NPCs appear late | Prefetched at module load like Xbot; NPC slots exist and simply fill in when ready, as today. |
| Owner wants the blocky files kept as fallbacks | none | Deletion is owner-gated (R1.19); this work only stops referencing them. |
