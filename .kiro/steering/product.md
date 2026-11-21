---
inclusion: always
---

# Product: Ghost Shift

Ghost Shift is a browser-based incident investigation game for **Kiroween 2026 (Frankenstein category)**.

> "Line 3 stopped at 2:00 AM. Nobody was watching. The only witnesses are the machines — and one of them is lying."

A simulated PLC runs a conveyor through a scripted fault and publishes its state as Modbus holding registers. The player questions the graveyard shift's **witnesses** (sensors, the PLC alarm log, human shift notes) on a replay timeline. They pin evidence, then accuse a root cause. A **deterministic causal checker** rules on the accusation. A language model gives each witness a voice, and every claim it makes must cite evidence IDs.

## Audience and problem

- Engineering students and junior maintenance/controls technicians learning root-cause analysis.
- The problem is **first-alarm bias**: the loudest, latest alarm gets blamed, and the earlier, quieter signal that started the cascade is missed.

## Core loop

1. Cold open: alarm sounds, the line has stopped, and the case file opens.
2. Replay: a timeline scrubber drives synchronized signal charts, a Modbus wire tap (raw register bytes), and the alarm log.
3. Question a witness at the current scrub time. Testimony cites evidence IDs.
4. Pin evidence to the board.
5. Accuse: choose a hypothesis and attach pinned evidence.
6. Verdict: **supported**, **contradicted**, or **insufficient**, showing the evidence the player missed.
7. Coroner's report: the causal chain with citations.

## Product rules (non-negotiable)

- **The checker decides, the LLM narrates.** Verdicts come only from the deterministic checker. The narrator never declares a root cause beyond the current verdict.
- **No future knowledge.** At scrub time *t*, nothing anywhere in the UI or narration may reveal evidence with timestamp > *t*.
- **Every claim is cited.** Narration without valid evidence IDs is rejected, never shown.
- **Fully playable offline.** With the LLM disabled ("Séance offline"), the full case must still be solvable using cached testimony and template text.
- **The player can be wrong.** A wrong accusation shows the contradicting evidence; it is never silently corrected.
- **Simulated, and labeled as such.** Every incident view shows a "Simulated incident" label. This is a training and incident-review tool, not industrial control, not a safety system, not a diagnostic product. Never generate safety advice.
- **Spooky theme serves function.** Atmosphere (alarm states, graveyard-shift tone, witness voices) must never hide information or slow the investigation.
- **Accessible.** Keyboard-operable scrubbing and pinning; alarm states never conveyed by color alone; readable contrast in the dark theme; respect `prefers-reduced-motion`.
- **The 3D scene is never required.** The full case must be solvable from the 2D investigation panels alone (keyboard, reduced motion, no WebGL). The scene mirrors the same evidence; it never shows anything the panels cannot.

## Art direction

**Low-poly PSX-style 3D over a 2D investigation layer**, in the spirit of indie horror games: one consistent retro look, no hand-drawn sprites.

- **Scene (top):** Line 3 at 2 AM, in a dim factory with a control booth. Rendered at low resolution (about 320×240) and upscaled with hard pixels, with slight vertex snapping, ordered dithering, flicker and fog, so the 3D reads as pixel art.
- **The scene replays the evidence.** It is driven by the scrub cursor and shows only evidence visible at the cursor: belt motion follows The Belt's speed, motor glow follows The Stator's temperature, vibration shakes the frame, the alarm beacon turns when the torque warning latches, and lights die at the trip.
- **Machines are the witnesses.** Clicking (or keyboard-selecting) a machine part questions that witness; the scene doubles as the witness menu.
- **Cold open:** dark factory, klaxon, beacon, "Line 3 stopped 02:00:05".
- **2D layer (bottom):** CRT-terminal styling for the scrubber, charts, Modbus wire tap, Logbook, witness testimony, evidence board, and verdicts. This is the actual investigation tool.
- **No human characters on screen.** The Day Shift and The Night Watch appear only as handwritten-style notes.

## Witnesses

| Witness | Source | Register |
|---|---|---|
| The Drive | Motor current | 40001 |
| The Stator | Winding temperature RTD | 40002 |
| The Belt | Conveyor speed encoder | 40003 |
| The Logbook | PLC status/alarm bits | 40004 |
| The Bearing | Vibration | 40005 |
| The Day Shift | Day-shift human note (`EV-NOTE-1`) | — |
| The Night Watch | Night-operator human notes (`EV-NOTE-2`, `EV-NOTE-3`) | — |

Register details live in `register-map.md`. Case content lives in `case-1.md` (manual steering; reference it with `#case-1`).

## Coroner's report

Shown only after a **supported** verdict, or when the player triggers an explicit **Reveal** action after any verdict. It is never shown automatically after a contradicted or insufficient verdict, which would reveal the true chain and spoil a re-attempt.

Generated by the checker from the case's ground-truth rules — the causal chain is deterministic. The narrator may add one sentence of flavor per step, citing the same evidence IDs the checker used; it must not add causal claims the checker did not make.

The report shows:
- the true causal chain for the case with evidence IDs at each step;
- confirmation that the pinned evidence covers the required chain (supported path), or the full chain for reference (reveal path).

Contradicted and insufficient verdicts show only the specific contradicting or missing evidence IDs — not the full chain.

## Non-goals

- No real PLC, plant, or network connectivity in the judged path. The Modbus server runs in the browser. A local `pymodbus` mode is an optional stretch.
- No accounts, login, or user-generated content.
- No free-floating chatbot. Witnesses speak only when questioned at a time point.
- No multi-machine platform or dashboard features beyond what the investigation needs.

## Scope priority

**Must ship:** Case 1 playable end to end in the 2D investigation layer with the LLM off.
**Build order:** `incident-sim` → `investigation-engine` → `investigation-ui` (2D) → `investigation-scene` (3D, built on top of a working 2D game).
**Cut order if scope must shrink:** Case 2 → local `pymodbus` mode → MCP → audio → 3D scene polish (keep the cold open and replay) → live LLM (cached testimony stays).
