# Requirements: DEAD HOUR: MILE 47

## 1. First-Person Exploration & Physics
- **R1.1**: The player SHALL move freely in 1st-person POV (`WASD` / Arrows, Mouse Look via PointerLock or Drag fallback) inside the Mile 47 convenience store.
- **R1.2**: The player SHALL NOT pass through walls, the POS counter, snack aisles, or the drink fridge (AABB collision).
- **R1.3**: The player SHALL be able to toggle Crouch (`C`), Sprint (`Shift`), Flashlight (`F`), and Interact (`E`).

## 2. Mundane-to-Tense Horror Loop
- **R2.1**: In `mundane` phase (01:45 AM), the player must complete 3 closing tasks: restock fridge, check POS register, and lock the back storage door.
- **R2.2**: Upon completion, `visitor` phase (02:00 AM) begins: the Stranger in a green striped sweater enters and engages in branching dialogue.
- **R2.3**: After dialogue concludes, `blackout` phase (02:15 AM) cuts store power; the player must lock the front door, call 911 via the in-game phone (`Tab`/`P`), hide (`C` behind counter/rack), and stay quiet until police arrive.

## 3. Real-World Microphone Stealth & Accessibility
- **R3.1**: Optional Web Audio `AnalyserNode` microphone sensor tracks real-world noise (`0..100`).
- **R3.2**: If microphone permission is denied or disabled, movement/sprint noise acts as a deterministic fallback so the game remains 100% playable.
