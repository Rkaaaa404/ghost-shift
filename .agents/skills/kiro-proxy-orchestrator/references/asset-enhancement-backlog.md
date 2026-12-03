# 4,000-Credit Asset Enhancement Backlog (`Dead Hour: Mile 47 × Ghost Shift`)

Prioritized backlog designed to maximize **Kiroween 2026** judging scores (**Design 20%**, **Innovation 20%**, **Technological Implementation 20%**, **Presentation 20%**) before **Dec 4, 2026 2:00 PM PST (Dec 5, 05:00 WIB)**.

---

## Sprint 1 — Advisor Audit & Asset Spec (`Opus`, ~200–400 credits)
- **Task 1.1:** Inspect `src/scene/WorldCanvas.tsx`, `src/scene/factoryBuilder.ts`, `src/scene/propsBuilder.ts`, `src/scene/gltfLoader.ts`, and `src/audio/soundEngine.ts`.
- **Output:** `.kiro/specs/asset-enhancement/requirements.md` and `design.md` defining visual cohesive targets without breaking 60 FPS WebGL or AABB colliders.

---

## Sprint 2 — High-Impact 3D, Shader & Copyright-Free Audio (`Sonnet`, ~2,200–2,800 credits)
1. **Upgrade Remaining Box Placeholders with Existing GLBs (`public/models/`):**
   - Diner kitchen grill / prep counter → `prop_oven.glb`, `prop_sink.glb`, `prop_kitchen_cabinet.glb`
   - Breakroom table & clutter → `prop_drawer.glb`, `prop_trashcan.glb`, `coffeeMug.glb`
   - Storefront exterior lighting → `prop_streetlight.glb` beside canopy/highway edge
2. **PSX Ordered Bayer Dithering & Subtle VHS CRT Shader Pass:**
   - Add lightweight Three.js shader pass (respecting `prefers-reduced-motion` toggle and low-res 0.65 pixelRatio aesthetic) matching `.kiro/steering/product.md`.
3. **POV Right-Hand Flashlight Grip Tuning (`src/scene/gltfLoader.ts`):**
   - Adjust `RightHand` finger curl and `flashGroup` local offset/rotation so fingers wrap naturally around the flashlight barrel (fixing the gap seen in Chase View 3).
4. **Line 3 Factory Atmospheric Particles & Beacon Flare:**
   - Subtle cold-chain vapor drift particles & rotating amber/red industrial warning beacon light cone in `src/scene/factoryBuilder.ts`.
5. **100% Copyright-Safe Web Audio Horror Stingers & Chase Tension (`src/audio/soundEngine.ts`):**
   - Replace dependency on `/audio/chase_bgm.mp3`, `/audio/door_sfx.mp3`, and `/audio/jumpscare.mp3` with rich multi-layered Web Audio synthesis (metallic door latch/creak, pulsing sub-bass chase synth, screech/stinger chord) so Devpost YouTube video has zero copyright claim risk.

---

## Sprint 3 — Batch Polish & Evidence (`Haiku`, ~500–800 credits)
1. **PSX Canvas Hazard & Signage Decals (`src/scene/propsBuilder.ts`):**
   - Batch-generate crisp weathered canvas textures: `LINE 3 — HIGH VOLTAGE`, `LOADING GATE CODE LOG`, `MILE 47 HIGHWAY DINER`, and `NO ENTRY — COLD CHAIN`.
2. **Ambient NPC Micro-Dialogue Flavor (`src/sim/gameState.ts`):**
   - Add optional follow-up lore lines connecting Diner/Store rumors to Line 3's 01:56:10 conveyor jam.
3. **Unit Tests & Kiroween Submission Log:**
   - Add unit tests covering new procedural decals/audio cues and update `docs/kiro-log.md` + `ATTRIBUTIONS.md` with full Kiro CLI evidence.
