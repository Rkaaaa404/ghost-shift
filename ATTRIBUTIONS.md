# Third-Party Code & Asset Attributions

In accordance with Kiroween 2026 Official Rules §4 (`DEVELOPMENT.md`), incorporated pre-existing work and third-party dependencies/assets are disclosed below:

## Open-Source Packages & Frameworks
- **React (`react`, `react-dom`)** — MIT License
- **Three.js (`three`)** — MIT License (including `GLTFLoader` and `SkeletonUtils`)
- **Vite (`vite`, `@vitejs/plugin-react`)** — MIT License
- **Vitest (`vitest`)** & **`fast-check`** — MIT License
- **Lucide Icons (`lucide-react`)** — ISC License

## Team Pre-Existing Hackathon Module
- **Ghost Shift (`src/ghost/`)** — Created by the same 3-member ITS team during Kiroween 2026 (`origin/main`, MIT License), providing the deterministic PLC scan simulation, Modbus FC03 codec, historical ledger, causal checker, and offline Séance testimony cache integrated into Line 3 Factory Shed.

## 3D Models, Textures & Audio
- **Character & Prop GLBs (`public/models/`)**: Standard Three.js / Mixamo / ReadyPlayerMe / open-license `.glb` models (`Xbot.glb`, `Soldier.glb`, `Michelle.glb`, `readyplayer.glb`, `BoomBox.glb`, `coffeemat.glb`, `coffeeMug.glb`, `LeePerrySmith.glb`, and low-poly store/NPC `.glb` props).
- **Textures (`public/assets/`)**: Procedurally generated/edited PSX textures (`face_*.png`, `horror_*.png`, `jumpsuit_dirty_tex.png`, tile/wall/shelf textures) created during development.
- **Audio (`public/audio/`)**:
  - Procedural Web Audio cues (`soundEngine.ts`): synthesized 58Hz hum, radio static, footsteps, heartbeat, coffee pour, sirens, and crash thuds.
  - Custom uploaded MP3 cues (`jumpscare.mp3`, `door_sfx.mp3`, `chase_bgm.mp3`): ensure royalty-free / CC0 rights or replace with synthesized Web Audio fallbacks prior to public YouTube submission if copyright status is unverified.
