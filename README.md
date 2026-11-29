# DEAD HOUR: MILE 47

> **Kiroween 2026 — Frankenstein Category**  
> A *Fears to Fathom*–inspired first-person VHS psychological horror game built with Three.js, Web Audio real-time microphone stealth, and a deterministic survival state machine.

---

## What It Is

You took the 2:00 AM graveyard shift at a lonely roadside mini-mart on Highway 47. Inspired by *Fears to Fathom*, the game grounds terror in mundane late-night chores before escalating into a claustrophobic stealth survival sequence:

1. **01:45 AM — Mundane Shift:** Walk freely in 1st-person POV (`WASD` + Mouse Look). Restock the glowing drink fridge, balance the POS register, lock the back storage door, and read texts on your smartphone (`Tab` / `P`).
2. **02:00 AM — The Uncanny Visitor:** Headlights pull up under the canopy. A stranger in a green striped sweater walks in and questions you at the counter.
3. **02:15 AM — Blackout & Mic Stealth:** The breaker trips. Lock the front glass door (`E`), call `911` on your phone, crouch (`C`) behind the counter or snack rack, and **stay silent**—with optional **real-world microphone detection**—until police sirens arrive.

---

## Frankenstein Tech Chimera

- **Real-Time 3D PSX/VHS Engine (`src/scene/WorldCanvas.tsx`):** Three.js first-person controller with PointerLock + drag fallback, AABB furniture collision, dynamic fridge light spill, flashlight cone, and CRT/VHS scanline overlay.
- **Web Audio Microphone Stealth Sensor (`src/audio/micSensor.ts`):** Live `AnalyserNode` RMS decibel tracking that turns your real-world voice or gasp into an in-game detection trigger (with automatic movement-noise fallback if mic is off).
- **Deterministic Survival State Machine (`src/sim/gameState.ts`):** Pure TypeScript simulation decoupled from rendering, verified by unit tests and `fast-check` property-based tests.
- **Procedural Web Audio SFX (`src/audio/soundEngine.ts`):** 100% synthesized 60Hz fluorescent hum, door chime, footsteps, heartbeat, power cut, and police sirens with zero external audio files.

---

## Controls

| Key | Action |
|---|---|
| `Click` | Lock mouse to look (or click-and-drag fallback) |
| `W A S D` / Arrows | Move |
| `Shift` | Sprint (louder) |
| `C` | Toggle Crouch (quieter + hide behind counter/rack) |
| `F` | Toggle Flashlight |
| `E` | Interact (Fridge, Register, Doors, Stranger, Key, Breaker) |
| `Tab` | Open / Close Indie Paper Mission Checklist |
| `P` | Open / Close Smartphone (`Call 911` during blackout) |

---

## Run Locally

Requires Node.js 20+.

```bash
npm install
npm run dev
```

## Verification & Property-Based Testing

```bash
npm run typecheck
npm test
npm run build
```

---

## Built with Kiro

All Kiro artifacts are committed under [`.kiro/`](.kiro/):
- [`.kiro/steering/game-design.md`](.kiro/steering/game-design.md) — Core rules, Frankenstein architecture, and separation of concerns.
- [`.kiro/specs/dead-hour-mile-47/`](.kiro/specs/dead-hour-mile-47/) — `requirements.md`, `design.md` (with numbered correctness properties P1–P4), and `tasks.md`.
- [`.kiro/hooks/verify-game.kiro.hook`](.kiro/hooks/verify-game.kiro.hook) — Pre-submit verification gate (`typecheck` + `vitest` + `build`).

## License

[MIT](LICENSE)
