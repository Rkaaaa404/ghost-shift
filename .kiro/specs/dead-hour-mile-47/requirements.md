# Requirements: DEAD HOUR: MILE 47 × GHOST SHIFT

## 1. Unified Store + Factory Line 3 Exploration
- **R1.1**: The player SHALL move freely in 1st-person POV (`WASD` / Arrows, PointerLock or Drag look) across the Mile 47 Storefront (with clearly framed double glass entrance & neon `OPEN 24H` sign), Breakroom, and connected Line 3 Factory Shed (`x = -23.2..-11.8`).
- **R1.2**: Seated customers inside diner booths SHALL sit with hips flush on the `y = 0.42` bench cushions, unique faces, and natural animations; standing/roaming NPCs SHALL have distinct faces and smooth motion.
- **R1.3**: First-person hands SHALL render real rigged 3D forearm+hand+finger geometry from `readyplayer.glb` rather than primitive cylinders/boxes.

## 2. 8-Hour Night Shift (`22:00 PM – 06:00 AM`) & Anti-Shortcut 4 Endings
- **R2.1**: Shift clock starts at `10:00:00 PM` (`SHIFT HR 1/8`) and progresses to `06:00:00 AM` (`SHIFT HR 8/8`).
- **R2.2**: Ending 1 (`survived_911`) SHALL require locking the front door, calling 911, surviving stealth (`C` + low noise), and outrunning the 3D horror entity down the collapsing Long Way corridor using `[Shift]` stamina.
- **R2.3**: Ending 2 (`hero_breaker`) SHALL require BOTH locking the front door AND proving `H3: Conveyor jammed` (`SUPPORTED`) on the Line 3 SCADA Causal Checker.
- **R2.4**: Ending 3 (`escaped_backdoor`, Speedrun ~3h route) SHALL require BOTH Maya's Spare Key AND Gate Padlock Code `4703` learned from Arthur or Ray.
- **R2.5**: Ending 4 (`caught_stalker`) SHALL trigger on sustained mic/movement noise, exposed hiding, misdiagnosing SCADA twice, or corridor capture.

## 3. Line 3 SCADA Terminal & Zero Future Knowledge
- **R3.1**: The SCADA Terminal SHALL scrub `01:50:00–02:05:00`, decode Modbus FC03 registers `40001–40005`, cite only `t <= cursor` evidence IDs, and reject unsupported speculation.
