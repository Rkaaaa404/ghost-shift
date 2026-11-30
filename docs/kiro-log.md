# Kiro Development Evidence Log — Dead Hour: Mile 47 × Ghost Shift

| Date | Task / Bug | Kiro Action & Artifact | Verified Outcome |
|---|---|---|---|
| 2026-11-29 | Core 3D Horror + Mic Stealth | Created `.kiro/steering/game-design.md` & `dead-hour-mile-47` EARS spec + `fast-check` properties P1–P4 | 16 initial unit/PBT tests + WebGL build passing |
| 2026-11-29 | Long Way Chase & Corridor Safety | Added `planFallingFurniture()` + property P7 (`>= 1.2m` weave gap) + `stepStamina()` P6 | Guaranteed solvable collapsing hallway |
| 2026-11-30 | Booth Seating Clipping & Primitive Hands | Diagnosed via `gltfLoader.ts` inspection + CDP WebGL screenshots; anchored seated NPCs by `hipsBone` & replaced primitive hands with rigged `readyplayer.glb` arms | Verified visually in `verify-booths.png` and `verify-flashlight-hand.png` |
| 2026-11-30 | Ghost Shift Integration | Merged `src/ghost/sim` + `src/ghost/engine` + `ScadaTerminalModal.tsx` behind `scadaBridge.ts` + added `factory-scada-integration` spec & `sim-regression.kiro.hook` | `H1` contradicted, `H3` supported, FC03 decoded, zero future leak verified |
| 2026-11-30 | Anti-Shortcut 8h Shift & 29 `[E]` World Props | Added P5 (8-hour shift progress) & P8 (conjunction gates), expanded `DIALOGUE_TREE` to 10 NPCs + 10 prop interactions + `store-world-interactions` spec | `tsc --noEmit`, unit/PBT tests, and `vite build` green |
