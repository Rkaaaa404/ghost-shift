# DEAD HOUR: MILE 47 × GHOST SHIFT

> **Kiroween 2026 — Frankenstein Category**  
> A *Fears to Fathom*–inspired 3D PSX/VHS survival horror game stitched together with an industrial 100ms Modbus TCP PLC simulation, a deterministic causal root-cause checker, and live Web Audio microphone stealth.

---

## The Frankenstein Chimera

Instead of a plain horror walking simulator or a flat telemetry dashboard, **Dead Hour: Mile 47 × Ghost Shift** stitches four distinct paradigms inside one seamless 3D complex (**Mile 47 Roadside Mini-Mart & Diner** connected directly to **Line 3 Cold-Chain Factory Shed**):

1. **First-Person 3D PSX/VHS Engine (`src/scene/`):** Three.js PointerLock + drag fallback, AABB collision across store, diner booths, breakroom, and Line 3 factory floor, custom PSX textures, rigged 3D GLB NPCs with varied faces, rigged 3D first-person hands (`readyplayer.glb`) holding a flashlight, and a 68m collapsing corridor chase climax.
2. **100ms Industrial PLC & Modbus FC03 Simulator (`src/ghost/sim/`):** Real-time simulated plant physics, 5 Modbus holding registers (`40001–40005`), byte-level FC03 wire-tap decoding, and 7 machine/human witnesses.
3. **Deterministic Causal Checker & Zero-Future-Knowledge Testimony (`src/ghost/engine/`, `src/sim/scadaBridge.ts`):** Scrubbable `01:50:00–02:05:00` incident terminal (`[E]` at the Factory SCADA Desk) in offline *Séance* mode (`cache` + `template` fallback) enforcing strict citation validation and rejecting red-herring blame (`H1: Motor thermal failure` → `CONTRADICTED`, `H3: Conveyor jammed` → `SUPPORTED`).
4. **Live Web Audio Microphone Stealth (`src/audio/micSensor.ts`):** Real-time `AnalyserNode` decibel detection during hiding sequences (with deterministic keyboard/sprint movement fallback for 100% accessibility without a mic).

---

## 8-Hour Night Shift (`10 PM – 6 AM`) & 4 Clear Endings

* **Shift Progression:** Starts at `10:00:00 PM` (`SHIFT HR 1/8`) and tracks your pace (`SPEEDRUN (~3h Shift)` vs `FULL 8H NIGHT SHIFT`).
* **Anti-Shortcut Branching (`[Tab]` for Mission Paper + 4-Ending Tree):**
  1. **True Ending — Dawn Rescue + Long Way Chase:** Lock the front storefront door, call `911` (`[P]`), stay crouched and silent (`[C]`), then outrun the 3D horror entity down the collapsing service corridor using `[Shift]` sprint stamina until `06:00 AM`.
  2. **Factory Floodlight Override:** Deadbolt the front store door **AND** prove `H3: Conveyor jammed` (`SUPPORTED`) on the Factory SCADA Terminal before flipping the Line 3 Override Breaker.
  3. **Rear Loading Gate Escape (`~3h` Speedrun Route):** Collect Maya's Spare Key (Breakroom table) **AND** learn padlock code `4703` (from Arthur, Foreman Ray, or Ray's Clipboard) to unbolt the Factory Loading Gate during blackout.
  4. **Signal Lost (Bad Ending):** Misdiagnose Line 3 SCADA twice (false klaxon), exceed stealth noise thresholds, or get caught in the dark / chase corridor.

---

## World Interactions (`[E]`)

* **10 Interactive NPCs:** Maya (Evening Clerk), Ray (Line 3 Foreman), Arthur (Traveler), The Stranger, Big Hank (Booth 1 Trucker), Devon (Booth 1 Commuter), Clara (Booth 2 Patron), Sal (Line Cook), Marcus (Night Shopper), and Elena (Fuel Attendant).
* **Store, Hallway, Exterior & Factory Props:** POS Register, Glass Drink Fridge, Front Glass Storefront Door, CCTV Monitor (cycle 3 feeds), Counter Boombox Radio (static toggle), Coffee Machine (`+100%` Stamina), Snack Shelf, Restroom Mirror, Fuel Pump #1, Dark Sedan, Breakroom Back Exit, Spare Key, Line 3 SCADA Terminal, Jammed Crate, Overheated Drive Motor (`118°C`), Foreman Clipboard (`4703`), Factory Override Panel, and Rear Loading Gate.

---

## Run & Verify Locally

Requires **Node.js 20+**.

```bash
npm install
npm run dev
```

Run strict TypeScript check, Vitest unit + `fast-check` property-based tests, and production build:

```bash
npm run typecheck
npm test
npm run build
```

---

## Built with Kiro (`.kiro/` Committed at Root)

* **Specs (`.kiro/specs/`):** `dead-hour-mile-47/`, `store-world-interactions/`, `factory-scada-integration/`
* **Steering (`.kiro/steering/`):** `game-design.md`
* **Agent Hooks (`.kiro/hooks/`):** `verify-game.kiro.hook`, `sim-regression.kiro.hook`, `scene-safety.kiro.hook`
* **Evidence & Disclosures:** [`docs/kiro-log.md`](docs/kiro-log.md) · [`ATTRIBUTIONS.md`](ATTRIBUTIONS.md)

## License

[MIT](LICENSE)
