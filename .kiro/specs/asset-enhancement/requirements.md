# Requirements: Asset Enhancement (Props, POV Grip, PSX Post-FX, Factory FX, Procedural Audio)

Author: Kiro Technical Advisor (Opus), read-only audit. No source files were modified while writing this spec.
Companion: `design.md` (exact coordinates, symbols, shader/voice parameters, verification commands).

## 0. Audit Findings (baseline the requirements are written against)

These facts come from reading `src/scene/WorldCanvas.tsx`, `factoryBuilder.ts`, `propsBuilder.ts`, `gltfLoader.ts`, `src/audio/soundEngine.ts`, and from parsing the GLB JSON chunks in `public/models/` (accessor min/max with node transforms applied).

- **F1. The listed GLBs are not unused.** `prop_oven`, `prop_sink` (x2), `prop_kitchen_cabinet` (x2), `prop_drawer`, `prop_trashcan` (x2), `prop_streetlight`, and `coffeeMug` are already placed through `placeGLB(...)` in `WorldCanvas.tsx` (lines ~556–590). Requirement 1 is therefore scoped as *correct the broken placements, then extend the set* (diner kitchen line, second streetlight, breakroom mug), not as a first-time swap.
- **F2. `prop_drawer.glb` stands in the Factory service doorway.** Native size is 4.153 × 1.577 × 1.336. Normalized to 1.45 m tall it becomes 3.82 m wide. At `(-11.1, 0, -1.6)` with `rotY = π/2` it spans `z = -3.51..+0.31`, covering most of the doorway opening (`z = -1.6..+0.4`) and Ray's exit waypoint `(-11.8, -0.6)`. It has no collider, so the player walks through it.
- **F3. `coffeeMug.glb` contains a baked 10 × 1 × 10 base slab.** At `targetHeight = 0.12` the slab renders as a 0.38 m square tile on the counter. The mug floats 3.8 cm above it, and it sits 10 cm from the procedural `addCeramicMug(-3.05, 1.05, -2.8)`.
- **F4. Breakroom kitchen cabinets clip the back exit door.** `prop_door` at `(-8.8, -5.6)` covers `x = -9.27..-8.33`. The cabinet at `x = -8.3` covers `x = -8.59..-8.02`, an overlap of 0.26 m. The cabinet at `x = -9.5` overlaps by 0.05 m.
- **F5. West-wall restroom door #1 overlaps the factory doorway jamb.** `prop_door` at `(-11.6, 0.8)` with `rotY = π/2` spans `z = 0.33..1.27`, while the jamb sits at `z = 0.30..0.46`.
- **F6. The diner oven is out of scale with its kit.** `prop_oven` and `prop_kitchen_cabinet` share one kit module size (1.011 × ~1.62 × 1.12). The oven is normalized to 1.15 m tall and the cabinets to 0.92 m, so the oven is 26 % larger than the cabinets.
- **F7. Placed GLB props have no colliders**, except where an older box collider happens to match (table, fridge).
- **F8. Wrong finger-curl axis on the right hand.** In `readyplayer.glb`, finger bones point along local +Y, and the bind pose's natural curl is a +X rotation (for example `RightHandIndex1` has quaternion x = 0.091). `curlFinger` adds to `rotation.z`, which spreads the fingers sideways instead of flexing them. `flashGroup` points the barrel along the finger direction, so the fingers cannot close around it. This is the root cause of the grip gap.
- **F9. Rendering.** There is one `renderer.render(scene, camera)` per frame, no post-processing, and `toneMapping = NoToneMapping`. `outputColorSpace` is the default sRGB, `pixelRatio = 0.65`, `antialias: false`. Resize goes through `onResize`, and cleanup calls `renderer.dispose()`.
- **F10. The in-world SCADA screen texture (`createScadaScreenTexture`) has no "simulated" label.** This breaks the steering guardrail *Simulated Incident Boundary*. The modal UI is labeled; the 3D screen is not.
- **F11. `soundEngine.ts` streams three MP3s through `HTMLAudioElement`.** These are `/audio/chase_bgm.mp3`, `/audio/door_sfx.mp3`, and `/audio/jumpscare.mp3`. `startChaseBgm()` runs on both `blackout` and `chase` and is called repeatedly from an `App.tsx` effect. `vite build` copies `public/audio/*.mp3` (4.3 MB) into `dist/`, so the files ship even when they are not played.
- **F12. Dead exports.** `addKitchenGrillAndHood`, `addBreakroomFurniture`, and `addTrashBin` are exported but never called. They are left untouched (out of scope).

## 1. Glossary

- **Footprint**: the world-space XZ AABB of a placed GLB. It is computed as `nativeW/H × height` by `nativeD/H × height`, then rotated by `rotY` (see design §1.1).
- **Keep-out zone**: an XZ rectangle that no prop footprint may intersect, such as a doorway opening or an interaction stand point.
- **Player radius**: `r = 0.34 m`, as used by `isBlocked()` in `WorldCanvas.tsx`.
- **Kit scale**: one shared scale for modules from the same GLB kit, so countertops line up.

## 2. Requirements (EARS)

### R1. GLB prop placement correctness and extension (Diner / Store / Breakroom / Exterior)

User story: As a player, I want props that look solid, sit at believable scale, and never block a doorway or an NPC's exit, so the world reads as real and stays navigable.

- **R1.1** The system SHALL place every prop listed in design §1.3 at the exact position, `rotY`, and `targetHeight` given there.
- **R1.2** WHEN `prop_drawer.glb` is placed, THE system SHALL use `targetHeight = 0.62` at `(-11.38, 0, -3.00)`, `rotY = π/2`, so its footprint is `x = -11.643..-11.118`, `z = -3.816..-2.184`. The footprint SHALL NOT intersect the Factory doorway keep-out zone (`x = -12.10..-11.30`, `z = -1.65..+0.45`).
- **R1.3** The diner kitchen line along the store back wall SHALL use a single kit scale (`targetHeight = 0.92` for `prop_oven`, `prop_kitchen_cabinet`, and `prop_sink`), with backs flush to the wall's inner face (`z = -5.65`) and no gap or overlap greater than 0.06 m between neighbours.
- **R1.4** The breakroom base cabinets SHALL be moved to `x = -9.60` and `x = -7.95`, and the upper cabinet to `x = -9.60`, so no cabinet footprint intersects the back-door footprint `x = -9.27..-8.33`.
- **R1.5** West-wall restroom door #1 SHALL move to `z = 1.00` so its footprint (`z = 0.534..1.466`) clears the doorway jamb (`z ≤ 0.46`).
- **R1.6** WHEN `coffeeMug.glb` loads, THE system SHALL drop every triangle that has a vertex with `|x| > 1.6` or `|z| > 1.6` in mesh-local space (this removes the baked base slab) before normalizing height. IF fewer than 30 triangles remain, THEN THE system SHALL skip the placement and log one `console.warn`; the procedural mug stays as the fallback.
- **R1.7** A second `prop_streetlight.glb` SHALL be placed at `(6.50, 0, 10.50)` with `rotY = -0.40` and `targetHeight = 4.8`. Both streetlights SHALL get an emissive lamp head (material name `Light`) and SHALL NOT add any new `THREE.Light`.
- **R1.8** Each prop marked `collider: true` in design §1.3 SHALL be fully contained by one `PROP_COLLIDERS` entry. Slack SHALL be at most 0.06 m per side, measured against the union AABB of the props that entry covers (the diner kitchen line uses one union collider). `COLLIDERS` in `WorldCanvas.tsx` SHALL include every `PROP_COLLIDERS` entry.
- **R1.9** With `PROP_COLLIDERS` active, these points SHALL remain unblocked for the player radius: the spawn point `(-2.5, -4.3)`, the behind-counter corridor `z = -4.40` for `x ∈ [-4.4, -1.0]`, the Factory doorway centreline `z = -0.6` for `x ∈ [-12.2, -10.8]`, the Store→Breakroom doorway centreline `z = -2.4` for `x ∈ [-6.4, -5.2]`, the back-door approach `(-8.8, -4.6)`, and the camera presets `?cam=booths` and `?cam=factory`.
- **R1.10** Every collidable prop footprint SHALL keep at least 0.30 m from these NPC polylines in `WorldCanvas.tsx`: Ray `(-11.8,-0.6)→(-8.8,-4.8)`; Maya `(0,5.2)→(0,9.8)`; Arthur `(-5.8,-2.4)→(0,5.2)→(0,9.8)`; Marcus's shopper loop; and the cook stand point `(-3.4,-4.4)`.
- **R1.11** The hidden-zone semantics of `checkIsHidden()` SHALL be unchanged. Specifically, the behind-counter region (`z ∈ [-5.2,-3.7]`) SHALL stay reachable through the corridor in R1.9.
- **R1.12** (SHOULD) A unit test SHALL re-derive the native GLB dimensions from `public/models/*.glb` and fail if any value in `GLB_NATIVE_DIMS` drifts by more than 1 %.

### R2. Right-hand flashlight grip (`src/scene/gltfLoader.ts`)

User story: As a player, I want my first-person right hand to close around the flashlight barrel, with no gap and no fingers passing through it.

- **R2.1** The system SHALL pose the right-hand fingers with a geometric solver that does not depend on the bones' local axes. The curl axis SHALL be derived from bone world positions (palm normal × finger direction) instead of a fixed Euler channel.
- **R2.2** After posing, the distance from each fingertip end bone (`RightHand{Index,Middle,Ring,Pinky}4`) to the barrel axis SHALL be in `[0.024, 0.040] m`. The thumb tip (`RightHandThumb4`) SHALL be in the same band and on the opposite side of the barrel from the palm.
- **R2.3** The barrel SHALL be attached to `RightHand` with `Object3D.attach()` after being positioned in mount space in metres. All `/ scale` compensation SHALL be removed from the new path.
- **R2.4** The flashlight lens direction SHALL satisfy `dot(axis, (0,0,-1)) ≥ 0.5` in mount space, and the lens centre SHALL be at least 0.15 m from the mount origin (the camera near plane is 0.1 m).
- **R2.5** IF any required bone is missing (`RightHand`, `RightForeArm`, `RightHand{Index,Middle,Ring,Pinky}{1,2,3,4}`, `RightHandThumb{1,2,3,4}`), THEN THE system SHALL fall back to the existing `curlFinger("RightHand", -0.85)` plus the legacy `flashGroup` transform, so the rig never ends up half-posed.
- **R2.6** The left hand (`curlFinger("LeftHand", -0.45)`), `updateMotion()`, and the camera-mounted `SpotLight` beam SHALL be unchanged.
- **R2.7** The solver SHALL run once at load. It SHALL add no per-frame cost.

### R3. PSX ordered Bayer dithering and subtle CRT pass

User story: As a player, I want an authentic PSX/VHS look (15-bit colour with ordered dithering, faint scanlines, vignette) without losing frame rate.

- **R3.1** The system SHALL add exactly one full-screen post pass: scene → one `WebGLRenderTarget` → one full-screen triangle → canvas.
- **R3.2** The pass SHALL apply, in sRGB display space, 4×4 ordered Bayer dithering with quantization to 32 levels per channel, scanlines (≤ 5 % darkening on alternating drawing-buffer rows), a vignette (≤ 22 %), and optional ±0.5 px horizontal chroma offset and grain (≤ 2 %).
- **R3.3** The pass SHALL convert linear → sRGB exactly once (manual OETF in the shader) and SHALL NOT include `colorspace_fragment`. With the pass disabled, frame mean luminance SHALL match the enabled pass within ±3 %.
- **R3.4** WHEN the window resizes, THE system SHALL resize the render target to `renderer.getDrawingBufferSize()` and update the resolution uniform in the same handler as `renderer.setSize`.
- **R3.5** WHEN `WorldCanvas` unmounts, THE system SHALL dispose the render target, the full-screen geometry, and the material before `renderer.dispose()`.
- **R3.6** WHEN the URL has `?psx=0` OR `localStorage["dh47:psx"] === "0"`, THE system SHALL render directly to the canvas, as before.
- **R3.7** WHILE `prefers-reduced-motion: reduce` matches, THE system SHALL freeze the time-based terms (grain and any rolling line). Static dithering, scanlines, and vignette stay on.
- **R3.8** On the reference machine, the pass SHALL cost no more than 1 FPS against `?psx=0` and SHALL hold at least 58 FPS average over 10 s in `?cam=factory` and `?cam=booths` at 1920×1080.
- **R3.9** WHEN a WebGL context is lost and then restored, rendering SHALL resume with the pass active, with no exception.

### R4. Line 3 cold-chain mist and rotating warning beacon (`src/scene/factoryBuilder.ts`)

User story: As a player, I want low cold-chain vapour drifting across the Line 3 floor and a rotating amber/red warning beacon sweeping the shed, so the factory feels alive and dangerous.

- **R4.1** The system SHALL add one `THREE.Points` mist field of 160 particles (hard cap 200) inside `x ∈ [-22.9, -12.4]`, `y ∈ [0.05, 0.85]`, `z ∈ [-5.5, 4.8]`. It SHALL drift in +X (from the loading gate toward the breakroom) and respawn at the west edge.
- **R4.2** Mist initial state SHALL come from a seeded PRNG (seed 47), so screenshots are reproducible. Mist stepping SHALL be a pure function in `src/scene/factoryFx.ts`.
- **R4.3** Mist opacity SHALL be 0.14 normally, 0.20 WHILE blackout is active and the breaker is not restored, and 0.10 WHEN the breaker is restored.
- **R4.4** The torque beacon SHALL be raised to a head height of 2.47 m. It SHALL get a rotor with two opposed additive light cones (length 1.2 m, end radius 0.34 m, tilted 8° down) plus a halo sprite, and one non-shadow `SpotLight` whose target orbits the beacon.
- **R4.5** Beacon state SHALL follow `beaconStateFor(opts)`: off WHEN `scadaSolved`; red at 0.75 rev/s WHEN `motorHot` OR (`blackout` AND NOT `breakerRestored`); amber at 0.5 rev/s otherwise. The sweep rate SHALL stay ≤ 1.5 flashes/s (WCAG 2.3.1 limit: 3 flashes/s).
- **R4.6** The number of lights SHALL be fixed at build time. The beacon light SHALL be turned off by `intensity = 0`, never by `visible = false`, to avoid shader recompile stalls.
- **R4.7** The beacon cones SHALL stay above the standing eye height (1.65 m) at every point within the 1.2 m cone length, so the camera can never be inside a cone.
- **R4.8** `FactoryRig` SHALL expose `disposeFx()` to free the mist geometry, materials, and generated textures, and `WorldCanvas` cleanup SHALL call it.
- **R4.9** The in-world SCADA screen texture SHALL show `SIMULATED TRAINING DATA` (guardrail fix for F10).
- **R4.10** The `FactoryRig.update(...)` signature and the existing fields (`torqueBeacon`, `slats`, `jammedCrate`, `factoryLights`, …) SHALL stay backward compatible.

### R5. 100 % procedural Web Audio for chase BGM, door, and jumpscare

User story: As the submitter, I want every sound in the Devpost video to be original synthesis, so there is no third-party copyright risk.

- **R5.1** `soundEngine.ts` SHALL create no `HTMLAudioElement` and SHALL reference no `/audio/` URL. `startChaseBgm`, `stopChaseBgm`, `playDoorOpenClose`, and `playJumpscare(kind)` SHALL produce sound only from Web Audio nodes.
- **R5.2** The public `SoundEngine` API used by `App.tsx` SHALL be unchanged (same method names, parameters, and return types). `App.tsx` SHALL NOT be edited.
- **R5.3** `startChaseBgm()` SHALL be idempotent: repeated calls while running SHALL NOT start a second loop. `stopChaseBgm()` SHALL fade out within 0.35 s, clear the scheduler timer, and be safe to call when nothing is running.
- **R5.4** The chase scheduler SHALL use `AudioContext.currentTime` lookahead. WHEN the timer fires late (for example a throttled background tab), it SHALL resynchronise forward and SHALL NOT burst-schedule missed steps.
- **R5.5** Each `playJumpscare` kind (`stinger`, `knock`, `creak`, `shriek`) SHALL have a distinct voice that ends within 2.0 s. `playDoorOpenClose` (latch → creak → thud → latch) SHALL end within 1.6 s.
- **R5.6** All new voices SHALL route through one lazily created `DynamicsCompressorNode` bus. No voice-level `GainNode` SHALL be scheduled above 0.35, and no bus-level gain (the chase loop bus) above 1.0.
- **R5.7** WHILE muted, OR before the first user gesture unlocks audio, no node SHALL be created.
- **R5.8** Repeat calls SHALL be debounced: door ≥ 0.15 s apart, jumpscare ≥ 0.20 s apart (measured on `ctx.currentTime`).
- **R5.9** Removing `public/audio/*.mp3` from the repository and build output is a hard-to-reverse step. It SHALL be done only after R5.1–R5.8 pass, and only with the project owner's explicit approval. `ATTRIBUTIONS.md` SHALL then state that all audio is procedural.

## 3. Global Constraints

- Strict TypeScript with no `any`; `npm run typecheck`, `npm test`, and `npm run build` stay green.
- 100 % offline. No new npm dependencies. No new binary assets; textures are generated on a canvas.
- Steering guardrails are preserved: simulated-incident labelling, anti-shortcut gates (no collider or prop change shortens the Factory Override or Loading Gate routes), and offline/no-mic fallbacks.
- `.kiro/`, `LICENSE`, and `App.tsx` gameplay logic are untouched (only `WorldCanvas.tsx`, scene modules, and audio modules change).

## 4. Out of Scope

- Left-hand pose, NPC rigs, chase-corridor furniture, the exterior fuel pumps and car, and the box shelves and drink fridge.
- Fixing the pump attendant's waypoint `(2.4, 9.2)`, which overlaps pump #2. This is an existing issue, noted only.
- Deleting dead exports in `propsBuilder.ts`.
- Existing light-visibility toggles (`chaseRig.group.visible`, horror `rimGlow` under a toggled parent) that already cause one-time shader recompiles.

## 5. Assumptions (non-interactive session)

- A1. "Replace boxy placeholders with unused GLBs" is read as *fix and extend the existing GLB placements* because of F1.
- A2. The reference machine for R3.8 is the owner's Lenovo LOQ laptop running Chrome stable.
- A3. Grip tuning constants (design §2.3) are starting values. Final sign-off is a visual check with the flashlight on (`F`).
- A4. MP3 deletion (R5.9) is left to the owner.
