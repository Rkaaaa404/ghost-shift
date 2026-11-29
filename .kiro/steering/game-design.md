# DEAD HOUR: MILE 47 — Kiroween Steering & Architecture

## Category: Kiroween (Frankenstein Track)
A *Fears to Fathom*-inspired first-person VHS psychological horror game combining three distinct systems:
1. **First-Person 3D PSX/VHS World (`src/scene/`)**: Real-time Three.js PointerLock movement (WASD + Mouse Look + Sprint + Crouch + Flashlight), dynamic fridge/fluorescent lighting, custom generated textures, and CRT/VHS scanline post-overlay.
2. **Real-World Microphone Stealth Sensor (`src/audio/micSensor.ts`)**: Web Audio API `AnalyserNode` tracking real-time player microphone decibels during hiding sequences (with automatic keyboard/sprint noise fallback for accessibility).
3. **Deterministic Narrative & Survival State Machine (`src/sim/gameState.ts`)**: Seeded/deterministic shift progression from mundane tasks -> uncanny visitor -> power outage & stealth survival -> 911 survival or caught ending.

## Core Rules
- **No Unfair Jumpscares**: Tension is built through audio cues, lighting, uncanny NPC behavior, and real-time stealth.
- **Always Playable**: Works 100% offline with or without microphone permission.
- **Separation of Concerns**: `src/sim/` has zero DOM/Three.js dependencies and is fully unit-tested via Vitest.
