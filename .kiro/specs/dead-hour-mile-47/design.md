# Design: DEAD HOUR: MILE 47 × GHOST SHIFT

## Correctness Properties (Verified via `fast-check` + Vitest)
- **P1**: `computeNoiseLevel` is always bounded in `[0, 100]`.
- **P2**: Crouching movement noise never exceeds standing or sprinting noise.
- **P3**: `stepBlackoutSurvival` keeps `blackoutSurvivalRemaining >= 0`, `stalkerAlert` in `[0, 100]`, and transitions to `caught` when `stalkerAlert >= 100`.
- **P4**: `formatClock` always outputs valid 12-hour `HH:MM:SS AM/PM` across multi-day wrap.
- **P5**: `getShiftProgress` always keeps shift hour in `1..8` and percent in `0..100`.
- **P6**: `stepStamina` always keeps stamina in `[0, 100]` and blocks exhausted sprint until recovery `>= 25`.
- **P7**: `planFallingFurniture` always leaves `>= 1.2m` passable gap inside the Long Way corridor.
- **P8**: Anti-shortcut gates (`canFlipFactoryOverride`, `canUnlockBackGate`) strictly enforce conjunction prerequisites.
- **Ghost Shift Engine PBT**: `codec.pbt.test.ts`, `check.pbt.test.ts`, `validator.pbt.test.ts`, `case-1.pbt.test.ts`.
