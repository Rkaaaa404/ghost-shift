# Design: DEAD HOUR: MILE 47 (Frankenstein Architecture)

## Architecture Overview
Stitches together three distinct systems:
1. **Pure Deterministic Simulation (`src/sim/gameState.ts`)**: State machine, dialogue graph, noise calculation, and blackout survival math. Zero DOM/Three.js dependencies.
2. **Real-Time 3D PSX/VHS Scene (`src/scene/WorldCanvas.tsx`)**: Three.js renderer with AABB collision, hinged fridge door & dynamic point light, uncanny Stranger NPC, flashlight cone, and police siren lights.
3. **Web Audio Synthesis & Mic Sensor (`src/audio/`)**: Procedural sound effects (`soundEngine.ts`) and live microphone RMS sensor (`micSensor.ts`).

## Correctness Properties (Verified via `fast-check`)
- **P1**: `computeNoiseLevel` is always bounded in `[0, 100]`.
- **P2**: Crouching movement noise never exceeds standing or sprinting noise.
- **P3**: `stepBlackoutSurvival` keeps `blackoutSurvivalRemaining >= 0`, `stalkerAlert` in `[0, 100]`, and transitions to `caught` when `stalkerAlert >= 100`.
- **P4**: `formatClock` always outputs `HH:MM:SS AM`.
