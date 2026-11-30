# DEAD HOUR: MILE 47 × GHOST SHIFT — Kiroween 2026 Steering

## Category: Kiroween 2026 — Frankenstein Track
A seamless chimera combining four paradigms into one playable browser experience:
1. **First-Person 3D PSX/VHS World (`src/scene/`)**: Mile 47 convenience store + Breakroom + connected Line 3 Cold-Chain Factory Shed + 68m Long Way Collapsing Corridor, with rigged GLB NPCs, varied faces, and rigged 3D first-person arms/hands holding a flashlight.
2. **Industrial PLC Simulation & Modbus TCP FC03 (`src/ghost/sim/`)**: 100ms PLC scan cycle, 5 holding registers (`40001–40005`), deterministic seeded physics, and byte-level wire tap decoding.
3. **Deterministic Causal Checker & Grounded Witnesses (`src/ghost/engine/`, `src/sim/scadaBridge.ts`)**: Replay cursor with zero future knowledge, citation-enforced offline Séance testimony, and causal proof rules (`H1`/`H2`/`H3`).
4. **Real-World Microphone Stealth & 8-Hour Shift State Machine (`src/audio/micSensor.ts`, `src/sim/gameState.ts`)**: `22:00 PM – 06:00 AM` 8-hour shift progression, anti-shortcut 4-ending branch gates, and Shift sprint stamina.

## Guardrails
- **Simulated Incident Boundary**: SCADA/PLC displays always label the Line 3 incident as simulated training data.
- **No Unfair / Instant Shortcuts**: Neither Factory Override nor Loading Gate Escape can be triggered in 15 seconds; every survival branch requires earning keys/codes or solving the causal proof.
- **Always Playable Offline**: Works 100% without external API keys (`Séance offline` testimony cache + template fallback) and without microphone permission (movement noise fallback).
