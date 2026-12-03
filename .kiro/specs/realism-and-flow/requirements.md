# Requirements: Realism and Flow (Characters, Jumpscares, Player Motion, Guided Goals)

Author: Kiro Technical Advisor (Opus), read-only audit. No file under `src/` was modified while writing this spec.
Companion: `design.md` (exact symbols, constants, code sketches, test plans, verification commands).
Baseline: `vitest run` on the current tree reports **57 test files, 591 tests, all passing**. Every requirement below keeps that suite green.

## 0. Audit Findings (baseline the requirements are written against)

Facts come from reading `src/scene/gltfLoader.ts`, `src/scene/WorldCanvas.tsx`, `src/App.tsx`, `src/index.css`, `src/sim/gameState.ts`, `src/sim/jumpscareDirector.ts`, `src/scene/propsBuilder.ts`, `src/scene/chaseCorridorBuilder.ts`, the three r172 sources in `node_modules/three`, and from parsing the JSON chunk of every GLB in `public/models/`. One finding (C1) was confirmed by parsing `Xbot.glb` with the real `GLTFLoader` in Node.

### Characters (R1)

- **C1. Mocap retargeting silently produces empty clips for every `readyplayer.glb` NPC, which is why they stand frozen.** three's `GLTFLoader` passes every node name through `PropertyBinding.sanitizeNodeName`, which deletes `:`. At runtime the Xbot tracks are named `mixamorigHips.quaternion`, not `mixamorig:Hips.quaternion`. `retargetXbotClips` strips only `/^mixamorig:/`, so the bone part stays `mixamorigHips` and never matches the readyplayer bone `Hips`. Measured: **0 of 67** Xbot `idle` quaternion tracks survive for readyplayer. The loader then sets `hasUsableAnim = true`, so `updatePose` returns early and the procedural fallback stops. Result: the foreman, commuter, shopper, apparition and chaser freeze in their load-time pose about one second after spawn.
- **C2. Michelle works with the current code only by accident.** Michelle's runtime bones are also `mixamorigHips` etc., so unstripped names match (65 of 67 tracks; `LeftEye`/`RightEye` have no Michelle bone). A mapping that handles prefixed, colon and stripped names on both sides resolves 67/67 for readyplayer and 65/67 for Michelle.
- **C3. Runtime object names differ from the brief.** Michelle's mesh *definition* is named `Mesh`, but the runtime `SkinnedMesh` takes the node name `Ch03`. Its only material is `Ch03_Body`, a single atlas covering skin, hair and clothes. readyplayer's headwear mesh definition is also named `Mesh`; its runtime name is `Wolf3D_Headwear`. The `/^(Mesh|Headwear)$/i` mesh-name test in `loadNormalizedGLB` therefore never matches, and hiding must be keyed to the material name `Wolf3D_Headwear`. Measured joint counts: readyplayer 67, Michelle 65, Xbot 67, Soldier 49. readyplayer has no scalp-hair mesh or material.
- **C4. The six low-poly models are the source of the blocky look.** `woman_casual`, `woman_worker`, `man_casual`, `man_casual2`, `man_suit` and `man_worker` (49 to 51 joints, box-like limb meshes) are used for Maya, Clara, Elena, Arthur, the Stranger, Sal and the trucker. For these, `replaceFace` hides the `Eye`/`Eyebrows` meshes and attaches a `SphereGeometry(0.104·scale)` with a photo texture to the head bone. The sphere bulges through the low-poly skull and its `emissive` term makes the face glow differently from the body.
- **C5. Material tint rules overlap.** The regex `/skin|head|body/i` also matches `Wolf3D_Headwear`, so a visible hat is painted with `skinColor`. On Michelle the same regex matches `Ch03_Body` and paints the whole atlas (clothes and hair included) with the full skin hex.
- **C6. Torso self-shadow acne.** Every character mesh gets `receiveShadow = true`. Two cube-map `PointLight` casters (`ceilingLight1`, `breakroomLight`) use default `bias = 0` and `normalBias = 0`. Normal-mapped skinned torsos self-shadow into black bands.
- **C7. Character textures shimmer.** The loader forces `minFilter = NearestFilter` on every map. readyplayer ships 1024² base colour maps; without mipmaps they alias into crawling noise beyond 2 m.
- **C8. Each NPC re-parses its GLB.** `spawnRiggedNPC` calls `loader.load` once per instance. Five readyplayer instances plus the first-person arms parse the same 1.8 MB file six times, decoding 19 embedded images and uploading them to the GPU each time. Moving four more NPCs to readyplayer and three to Michelle (3.2 MB) without caching would roughly double this cost.

### Jumpscares (R2)

- **J1. Ghost PNGs are fetched and decoded on the first frame of the scare.** `.jumpscare-ghost-img` mounts a new `<img>` only when `director.activeJumpscare` becomes non-null. Sizes: `ghost_cracked.png` 515 KB, `ghost_stalker.png` 356 KB, `ghost_jumpsuit_face.png` 189 KB, `ghost_jumpsuit.png` 183 KB, `ghost_void.png` 153 KB (RGBA, 512×512 except `ghost_jumpsuit` at 512×768). The element has `width: auto` and no `width`/`height` attributes, so it has zero size until the bytes arrive. With scare durations of 1.10 to 1.40 s, a cold fetch can consume most of the scare. The 3D `getGhostTex` path also calls `TextureLoader.load` on first use, so the face plane is blank and then stalls on GPU upload.
- **J2. Showing the apparition triggers a full shader recompile.** `loadNormalizedGLB` adds a `PointLight` (`rimGlow`) under the head bone of every `horrorEntity`. `apparitionSlot.root` is hidden until a scare. three collects lights with `traverseVisible`, so making the root visible changes the point-light count, and every lit material program is rebuilt on that frame. The same applies to `strangerFlashlight`, a `SpotLight` under the toggled `strangerSlot.root`.
- **J3. 12 shadow depth passes per frame.** `ceilingLight1` and `breakroomLight` are both shadow-casting `PointLight`s. Each cube shadow renders the caster set 6 times, every frame.
- **J4. Expensive CSS on top of the WebGL canvas.** `@keyframes jumpscare-lunge` animates `filter: contrast() brightness()`, the image also has `filter: drop-shadow(0 0 36px …)`, the full-screen red overlay uses `mixBlendMode: "screen"`, and `.chase-flashlight-tunnel` applies `backdrop-filter: saturate() contrast()` for the whole chase. Animated filters, blend modes and backdrop filters cannot be guaranteed to stay on the compositor; they cause main-thread repaints of large layers every animation step.
- **J5. Some scares show no image at all.** `WorldCanvas` sets `apparitionFace.visible = jsPos !== "front_face" && !isHallwayJumpsuit`, and `App.tsx` skips the `<img>` when `id === "hallway_jumpsuit"`. The 3D apparition is placed at `y = 0` along the yaw-only forward vector. When the player is crouched (eye height 0.92 m, which is the hiding posture during `blackout_ambush`) or pitched, the head is outside the 52° jumpscare FOV. For `hallway_jumpsuit`, nothing image-based renders.
- **J6. The jumpscare light strobes at about 7.7 Hz.** `jumpscareLight.intensity` alternates 6.5/1.5 on `Math.floor(now / 65) % 2`, above the WCAG 2.3.1 limit of 3 flashes per second.

### Movement (R3)

- **M1. Movement is instantaneous.** Velocity jumps from 0 to 3.0/4.8/7.1 m/s in one frame and back to 0 on key release.
- **M2. Head-bob is time-based.** `Math.sin(now · 0.01)` runs on wall-clock time, so it does not match stride, and it snaps to 0 when movement stops. There is no idle breathing, no strafe roll, and the first-person arms sway on their own timer (`updateMotion`), unrelated to body velocity or mouse look.
- **M3. Footsteps come from a timer** (`stepTimer` threshold 0.62 at rates 1.0/1.7/2.8), which works out to about 1.06 to 1.15 m per footstep. The new model keeps that stride length so audio cadence barely changes.

### Guidance (R4)

- **G1. Only a text objective exists.** `getActiveObjective(state)` returns one string, which `gameState.test.ts` asserts on. There is no step count, no location, no direction, and no in-world marker.
- **G2. Interaction prompts do not say what matters.** `[E] Pour Hot Coffee` and `[E] Talk to Maya` look identical, although only one advances the shift.
- **G3. `WorldCanvas` reports no player position or yaw to `App`.** `onMotionSample` carries only booleans. `App` re-renders on a 100 ms tick, which is enough for a HUD compass without new render pressure.

## 1. Glossary

- **Blocky models**: the six GLBs listed in C4.
- **Sculpted models**: `readyplayer.glb` (male and horror NPCs) and `Michelle.glb` (female NPCs).
- **Canonical bone name**: a bone name with any leading `mixamorig`, `mixamorig:` or `mixamorig_` removed, for example `Hips`.
- **Light-count invariance**: the number of visible lights of each type stays the same between two frames. three then reuses compiled programs.
- **Frame 0**: the first animation frame rendered after `director.activeJumpscare` changes from `null` to a scenario.
- **Primary goal**: the single target the guide points at. **Branch goal**: an alternative that is equally valid for finishing the current phase. **Optional**: anything else the player can interact with.
- **Reference machine**: the owner's Lenovo LOQ laptop on Chrome stable at 1920×1080 (same as `asset-enhancement` A2).

## 2. Requirements (EARS)

### R1. Sculpted characters with no blocky shapes

User story: As a player, I want every person in Mile 47 to look like a sculpted human who breathes and glances around, so the night feels inhabited instead of populated by statues and boxes.

- **R1.1** The system SHALL NOT load any blocky model. No source file under `src/` SHALL contain the strings `woman_casual`, `woman_worker`, `man_casual`, `man_casual2`, `man_suit` or `man_worker`.
- **R1.2** The system SHALL remove the `replaceFace` path from `loadNormalizedGLB`: no `SphereGeometry` face mask, no `getFaceTexture`, no `faceTextureUrl` option, and no hiding of `Eye`/`Eyebrows` meshes.
- **R1.3** All NPC spawn data SHALL come from one pure table, `NPC_ROSTER` (design §1.2). Maya, Clara and Elena SHALL use `/models/Michelle.glb`. Arthur, Ray, the Stranger, Sal, the trucker, the commuter, Marcus, the apparition and the chaser SHALL use `/models/readyplayer.glb`. Spawn positions, rotations, seated flags and heights SHALL stay as they are today.
- **R1.4** Bone matching for clip retargeting SHALL compare canonical bone names on both sides and write the *target's actual* bone name into the track. WHEN Xbot clips are retargeted, at least 67 of 67 quaternion bones of `idle` SHALL resolve for readyplayer and at least 65 of 67 for Michelle.
- **R1.5** WHERE a model is Michelle, THE system SHALL retarget Xbot clips (`retargetXbot: true`) for standing NPCs and SHALL discard Michelle's native `SambaDance` and `TPose` clips. Only `.quaternion` tracks SHALL be retargeted, so hip height never pops.
- **R1.6** IF retargeting resolves fewer than 50 % of a clip's quaternion bones, THEN THE system SHALL keep the procedural pose path active (`hasUsableAnim` stays `false`) and log one `console.warn` per model URL. A character SHALL never end up both mixer-driven and frozen.
- **R1.7** Mesh visibility SHALL be decided only from material names, never from the mesh name `Mesh`. The Michelle mesh (`Ch03` / `Ch03_Body`) SHALL always stay visible. Headwear SHALL be hidden only on readyplayer, only through material `Wolf3D_Headwear`, and only when `hideHeadwear` or `horrorEntity` is set.
- **R1.8** readyplayer appearance SHALL be applied by exact material name: `Wolf3D_Skin` and `Wolf3D_Body` take `skinColor`; `Wolf3D_Outfit_Top` takes `outfitTopColor`; `Wolf3D_Outfit_Bottom` takes `outfitBottomColor`; `Wolf3D_Outfit_Footwear` takes `footwearColor`; `Wolf3D_Beard` takes `hairColor`; `Wolf3D_Headwear` takes `headwearColor`. A visible hat SHALL NOT take `skinColor` (fixes C5).
- **R1.9** Michelle appearance SHALL be one whole-body multiply tint on `Ch03_Body`: `color = lerp(#ffffff, bodyTint, strength)` with `strength ≤ 0.22`. Maya, Clara and Elena SHALL each get a different `bodyTint`.
- **R1.10** Every non-horror readyplayer NPC SHALL differ from every other non-horror readyplayer NPC in at least two of: `outfitTopColor`, `outfitBottomColor`, `skinColor`, headwear shown/hidden, beard shown/hidden.
- **R1.11** Skinned character meshes SHALL set `receiveShadow = false`. Body and clothing meshes SHALL keep `castShadow = true`. `EyeLeft`, `EyeRight` and `Wolf3D_Teeth` SHALL set `castShadow = false`.
- **R1.12** The scene SHALL have at most one shadow-casting light: `ceilingLight1`, with `shadow.mapSize = 512×512`, `shadow.bias = -0.002`, `shadow.normalBias = 0.035`. `breakroomLight.castShadow` SHALL be `false`. `addPendantLamp` (currently not called) SHALL NOT be called by this work.
- **R1.13** Every character texture map SHALL use `minFilter = LinearMipmapLinearFilter` with `generateMipmaps = true`. `magFilter` SHALL stay `NearestFilter` to keep the PSX look close up.
- **R1.14** The loader SHALL parse each character GLB URL at most once per page load and create instances with `SkeletonUtils.clone`. Materials SHALL be cloned per instance; textures SHALL be shared. Retargeted clips SHALL be cached per model URL.
- **R1.15** WHILE a character is mixer-driven, THE system SHALL layer an additive idle on top of the clip after `mixer.update` and before render: a head glance (yaw ≤ 0.45 rad, pitch ≤ 0.18 rad) and a spine breath (`Spine1`/`Spine2` pitch ≤ 0.025 rad at 0.20 to 0.30 Hz). The layer SHALL be computed from the mixer output each frame and SHALL NOT accumulate.
- **R1.16** WHILE the player is within 3.0 m of a standing or seated NPC and inside ±100° of the NPC's facing, the glance target SHALL be the player's head. Otherwise the target SHALL change every 3.5 to 6.0 s to a seeded pseudo-random direction. The glance SHALL follow its target with exponential damping (rate 3.0/s), so it never snaps.
- **R1.17** Seated NPCs (Clara, the trucker, the commuter) SHALL use the procedural seated pose with breathing and head glance. Their arm and elbow oscillation SHALL be at most 0.03 rad (today: up to 0.08 rad).
- **R1.18** Horror entities SHALL keep their existing look (jumpsuit/skin textures, glowing eyes, bounded head twitch) but SHALL NOT create a `PointLight` (see R2.6).
- **R1.19** (SHOULD) Deleting the six blocky GLBs and the `public/assets/face_*.png` files from the repository is hard to reverse. It SHALL happen only after R1.1 to R1.18 pass and only with the project owner's explicit approval.

### R2. Zero-lag, always-visible jumpscares

User story: As a player, I want every scare image to hit on its first frame without the game stuttering, so the scare lands instead of hitching.

- **R2.1** On app mount, the system SHALL start preloading all five `/assets/ghost_*.png` files (`cracked`, `void`, `stalker`, `jumpsuit`, `jumpsuit_face`) with `new Image()` followed by `img.decode()`, and SHALL keep a reference to each decoded image for the page lifetime.
- **R2.2** Preloading SHALL be idempotent (one shared promise) and SHALL tolerate failures: IF any image fails to load or decode, THEN the others SHALL still resolve, the game SHALL stay playable, and one `console.warn` SHALL be logged per failed URL.
- **R2.3** WHEN preloading finishes and the WebGL renderer exists, THE system SHALL create one `THREE.Texture` per ghost image from the decoded `HTMLImageElement` (no second fetch), with `colorSpace = SRGBColorSpace`, and SHALL call `renderer.initTexture()` on each so the GPU upload happens before any scare.
- **R2.4** WHEN the apparition GLB has loaded, THE system SHALL pre-warm it once: call `renderer.compile(scene, camera)` and `renderer.initTexture()` for every map on its materials. The pre-warm SHALL NOT render the apparition on screen.
- **R2.5** The 2D overlay SHALL keep one persistent `<img>` per ghost image mounted for the whole session, with explicit `width`/`height` attributes and `opacity: 0`. Frame 0 SHALL only toggle a class. No `<img>` SHALL be created or removed when a scare starts or ends.
- **R2.6** The number of visible lights of each type SHALL be the same on frame 0 as on the frame before. No light SHALL be a descendant of `apparitionSlot.root`, `strangerSlot.root` or any character model. Scene-level lights SHALL be switched with `intensity`, never with `visible`. (`chaseRig.group` visibility at phase change is out of scope.)
- **R2.7** Jumpscare CSS SHALL animate only `transform` and `opacity`. No jumpscare or chase overlay SHALL use `filter`, `drop-shadow`, `backdrop-filter` or `mix-blend-mode`. The red glow SHALL be a static radial-gradient element whose `opacity` animates.
- **R2.8** Every scenario in `JUMPSCARE_SCENARIOS` SHALL show its `ghostImage` in the 2D overlay, including `hallway_jumpsuit`.
- **R2.9** WHILE a scare is active, the 3D face plane SHALL be visible for every `apparitionPos`. For `front_face`, the face centre SHALL lie on the camera's full 3D forward ray (pitch clamped to ±0.35 rad) at 1.05 m (1.15 m for `hallway_jumpsuit`), whether the player is standing or crouched.
- **R2.10** Luminance flicker from `jumpscareLight` and the overlay SHALL stay at or below 3 flashes per second.
- **R2.11** WHILE `prefers-reduced-motion: reduce` matches, the overlay SHALL appear without the lunge and flicker animations (static image, static tint).
- **R2.12** On the reference machine with the shadow change from R1.12, average FPS over 10 s SHALL be at least 55 in `?cam=booths` and `?cam=factory`. During a natural scare (fridge close or hallway entry), no frame between frame 0 and frame 10 SHALL exceed 33 ms in the Chrome Performance panel.
- **R2.13** (SHOULD) IF R2.12 fails after R1.12, THEN `ceilingLight1`'s shadow SHALL be replaced by a downward `SpotLight` shadow (1 depth pass instead of 6), with the `PointLight` kept for illumination at `castShadow = false`.
- **R2.14** `jumpscareDirector.ts` behaviour (probabilities, cooldowns, durations, one-shot guard) SHALL be unchanged. `jumpscareDirector.test.ts` SHALL pass unmodified.

### R3. Natural first-person movement and camera feel

User story: As a player, I want walking, sprinting and crouching to have weight, with a head that bobs in step and arms that lag slightly behind my turns, so moving through the store feels physical.

- **R3.1** All movement feel SHALL come from a pure, deterministic module `src/scene/playerMotion.ts`. It SHALL NOT import `three`, React or DOM APIs, and SHALL NOT use `Math.random`, `Date` or `performance`.
- **R3.2** Target speeds SHALL equal today's values: explore crouch 1.85, walk 3.0, sprint 4.8 m/s; chase walk 3.55, chase sprint 7.1 m/s. Sprint eligibility (`wantsSprint && !crouching && !staminaExhausted`) and the `isMoving` sent to `onMotionSample` (key-based) SHALL be unchanged.
- **R3.3** WHEN movement starts from rest, horizontal speed SHALL reach 90 % of target in 0.20 to 0.28 s while exploring and in at most 0.18 s in the chase. WHEN all movement keys are released, speed SHALL fall below 0.05 m/s within 0.32 s while exploring and within 0.36 s in the chase, and then snap to exactly 0.
- **R3.4** In the chase, the distance lost to acceleration compared with instant speed SHALL be at most 0.6 m, so the chaser balance (chaser 4.45 m/s, 14 m start gap) is preserved.
- **R3.5** WHEN a collision blocks an axis, THE system SHALL zero the velocity component on that axis, so the player never builds up speed against a wall.
- **R3.6** Head-bob phase SHALL advance with distance travelled, by π per footstep, with step length `0.75 + 0.12 · speed` metres. Bob SHALL be a figure-8: vertical `-A_y · sin²φ`, lateral `A_x · sin φ` with `A_x = 0.5 · A_y`, and `A_y` per design §3.3 (0.012 to 0.042 m).
- **R3.7** Bob weight SHALL follow speed through damping, so bob fades out smoothly when stopping. No bob term SHALL change by more than 0.012 m between consecutive 60 Hz frames (the current code snaps by up to 0.035 m).
- **R3.8** A footstep event SHALL fire each time φ crosses `π/2 + kπ` (lowest head point). It SHALL replace the `stepTimer` logic and drive `soundEngine.playFootstep(crouching)`.
- **R3.9** WHILE speed is below 0.3 m/s, an idle breathing sway SHALL apply (vertical 0.0045 m, pitch 0.0025 rad, 0.23 Hz). WHILE `staminaExhausted`, breathing SHALL run at 0.55 Hz with 2.2× amplitude.
- **R3.10** Strafing SHALL bank the camera by at most 0.035 rad, proportional to lateral velocity, with damping (rate 7/s).
- **R3.11** Eye height SHALL move between 1.65 m and 0.92 m with damping (rate 10/s) when crouching toggles, reaching 90 % in ≤ 0.25 s.
- **R3.12** First-person arm sway SHALL be velocity- and look-coupled: lateral offset and roll from lateral velocity, vertical offset from bob and breathing, and yaw/pitch lag from mouse yaw/pitch rate. Bounds: |x| ≤ 0.025 m, |y| ≤ 0.04 m, |rotX| ≤ 0.04 rad, |rotY| ≤ 0.06 rad, |rotZ| ≤ 0.03 rad.
- **R3.13** Outputs SHALL be bounded for any input: |bob y| ≤ 0.05 m, |bob x| ≤ 0.03 m, |roll| ≤ 0.035 rad. Stepping 1 s of identical input at 30, 60 and 144 Hz SHALL give velocities within 0.01 m/s and positions within 0.03 m of each other.
- **R3.14** WHERE `prefers-reduced-motion: reduce` matches, bob amplitude SHALL be scaled by 0.35 and roll SHALL be 0.
- **R3.15** Mouse look SHALL stay unsmoothed (raw `movementX/Y`), to add no input latency.
- **R3.16** The lateral bob SHALL NOT affect collision, hide-zone or interaction distance checks. Collision SHALL use the un-bobbed body position.
- **R3.17** WHEN the chase starts (camera teleport), the motion state SHALL reset to rest.

### R4. Clear character flow and guided goals

User story: As a player, I want to always know my next main task, where it is and how far, and to tell main tasks apart from optional flavour, so I never wander the store lost.

- **R4.1** A pure module `src/sim/objectiveGuide.ts` SHALL map `GameState` (plus optional player XZ) to `{ primary, branches, optional }`. Each target SHALL have `id`, `stepText`, `title`, `room`, `worldPos: [x, y, z]`, `urgent`, and an optional `interact` id and `followNpc`.
- **R4.2** In `mundane`, the primary goal SHALL be the first unfinished task in the order Maya → fridge → register → back door → foreman, with `stepText = "STEP n/5"` where `n` = completed count + 1. Completing tasks out of order SHALL still point at the first unfinished one.
- **R4.3** In `visitor`, the primary goal SHALL be the Stranger, following the Stranger NPC's live position.
- **R4.4** In `blackout`, the primary goal SHALL follow the decision order of `getActiveObjective`: lock the front door (`STEP 1/3`, urgent) → if `called911`, the nearest hide spot (`HIDE`, urgent) → diagnose SCADA (`STEP 2/3`) → flip the factory override (`STEP 3/3`). Branches SHALL list "Call 911 [P]" (no world position) and the loading gate.
- **R4.5** In `chase`, the primary goal SHALL be the corridor exit at `(-30, 2.2, -65)` with `stepText = "ESCAPE"` and `urgent = true`. In `title`, `survived` and `caught`, `primary` SHALL be `null`.
- **R4.6** The guide SHALL NOT point past an anti-shortcut gate: the loading gate SHALL appear only when `canUnlockBackGate(tasks)`, and the factory override only when `canFlipFactoryOverride(tasks)`. The guide is informational and SHALL NOT change any gate.
- **R4.7** `bearingTo(player, target)` SHALL return horizontal distance in metres, a signed relative angle (0 = ahead, positive = right, using the `WorldCanvas` yaw convention where forward is `(-sin yaw, -cos yaw)`), and one of eight arrows `↑ ↗ → ↘ ↓ ↙ ← ↖`.
- **R4.8** `formatGoalStrip` SHALL produce `GOAL [1/5] • Store Counter — 3m ↖`. Step forms SHALL print as `n/m`, word forms (`HIDE`, `ESCAPE`, `VISITOR`) as the word. Distances below 1.8 m SHALL print `here` instead of metres and arrow.
- **R4.9** WorldCanvas SHALL render one unlit waypoint marker (diamond plus downward chevron) about 0.5 m above the primary target, or above the followed NPC's head. Its opacity SHALL fade to 0 within 1.8 m of the target and SHALL be 0 WHILE `paused` (any modal or dialogue), WHILE a jumpscare is active, and in `title`/`survived`/`caught`. It SHALL ignore fog, use amber for normal and red for urgent goals, and add no light.
- **R4.10** The HUD SHALL show the goal strip under the existing objective line, refreshed on the existing 100 ms App tick, using the player pose reported by `onMotionSample`.
- **R4.11** Interaction prompts SHALL carry a tag: `[MAIN TASK]` WHEN the target is the primary goal's `interact`, `[BRANCH]` WHEN it is a branch goal's `interact`, `(Optional)` for any other `[E]` action, and no tag for status labels that have no `[E]`.
- **R4.12** `getActiveObjective` SHALL stay unchanged and `gameState.test.ts` SHALL pass unmodified.

## 3. Global Constraints

- Strict TypeScript, no `any`. `npm run typecheck`, `npm test` and `npm run build` stay green. The final run reports **62 test files** (57 existing + 5 new) and **≥ 591 + new** tests, all passing, with no existing test edited.
- 100 % offline. No new npm dependencies (`SkeletonUtils` ships with `three`). No new binary assets.
- Steering guardrails hold: SCADA/PLC displays keep the simulated-incident label; no change shortens the Factory Override or Loading Gate routes (R4.6); the game stays playable without API keys and without microphone permission (the key-based `isMoving` fallback is unchanged by R3.2).
- `.kiro/steering/`, `LICENSE`, `src/ghost/**` and `src/sim/gameState.ts` are not edited.

## 4. Out of Scope

- The first-person arms GLB load path (it may share the R1.14 cache as a SHOULD; its grip solver is untouched).
- `chaseRig.group` light visibility at chase start, the static `.vhs-scanlines`/`.vhs-vignette` overlays, and the unused `.pov-hand` CSS.
- New dialogue, new NPCs, new tasks, or any change to phase transitions in `App.tsx`.
- Lip sync, facial morph targets and IK foot placement.

## 5. Assumptions (non-interactive session)

- A1. The brief's facts that differ from the files (joint counts; "single mesh named `Mesh`" for Michelle) are taken from measurement as recorded in C3. The brief's intent, "never hide Michelle's body mesh", is kept as R1.7.
- A2. "At most 1 shadow-casting light" keeps `ceilingLight1` because it covers the counter, booths and spawn, where NPCs and the player spend most time. R2.13 is the fallback if FPS still misses the target.
- A3. `[BRANCH]` is added next to `[MAIN TASK]` and `(Optional)` because labelling the loading-gate escape "(Optional)" during the blackout would mislead players about a valid ending.
- A4. "src/audio_or_assets" in the brief is read as the requested final path `src/scene/jumpscarePreload.ts`.
- A5. Tuning constants (bob amplitudes, tint strengths, glance limits) are starting values. Final sign-off is a visual check on the reference machine.
