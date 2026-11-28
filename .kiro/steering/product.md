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

1. Cold open: alarm sounds, the line has stopped, and the case file opens with a one-line hook. A first-time player is coached by the night foreman through four live leads.
2. **Watch the replay:** the replay deck plays the night forward and backward (rewind, −1 s, play/pause, +1 s, one speed button for 1x/4x/16x, a timeline you can drag). The machine readings, the Modbus wire tap and the alarm log follow the same cursor.
3. **Ask machines:** click a machine in the room. Each machine wears a marker that shows whether you have questioned it. Its panel opens with the reading, the conversation and an ask box. Testimony cites evidence IDs.
4. **Collect clues:** pin readings and answers from the panel. The notebook's Clues page sorts them into a three-slot proof chain: normal before, first change, resulting strain.
5. **Accuse:** in two acts, pick a cause (the night shift's claim is the first suspect), then show the proof. The checker rules on the pinned evidence.
6. Verdict: **supported**, **contradicted**, or **insufficient**, showing the evidence the player missed.
7. Coroner's report: the causal chain with citations.

## Product rules (non-negotiable)

- **The checker decides, the LLM narrates.** Verdicts come only from the deterministic checker. The narrator never declares a root cause beyond the current verdict.
- **No future knowledge.** At scrub time *t*, nothing anywhere in the UI or narration may reveal evidence with timestamp > *t*.
- **Every claim is cited.** Narration without valid evidence IDs is rejected, never shown.
- **Fully playable offline.** With the LLM disabled ("Séance offline"), the full case must still be solvable using cached testimony and template text.
- **The player can be wrong.** A wrong accusation shows the contradicting evidence; it is never silently corrected.
- **Not a control system.** This is a training and incident-review tool, not industrial control, not a safety system, not a diagnostic product. The About dialog in the Menu says so. Never generate safety advice.
- **Spooky theme serves function.** Atmosphere (alarm states, graveyard-shift tone, witness voices) must never hide information or slow the investigation.
- **Accessible.** Keyboard-operable scrubbing and pinning; alarm states never conveyed by color alone; readable contrast in the dark theme; respect `prefers-reduced-motion`.
- **First-time players are coached.** A guided first case, spoken by a night foreman in shift notes (never a visible person and never evidence), follows what the player actually does through four non-linear leads, skips the ones already done, and can be skipped or replayed. A plain-language glossary and a three-tier hint button are always available. Coaching never reveals evidence later than the cursor and never decides a verdict.
- **The 3D scene is never required.** The full case must be solvable without it: from the 2D backdrop, the notebook and the replay deck alone (keyboard, reduced motion, no WebGL). The scene mirrors the same evidence; it never shows anything the notebook cannot.

## Art direction

**The room is the main screen.** The player stands in the shed at Line 3: the low-poly PSX-style 3D scene fills the screen, or a static 2D illustrated backdrop of the same shed when WebGL is unavailable or the scene fails. The notebook and the replay deck are the interface over it. One consistent retro look, in the spirit of indie horror games, no hand-drawn sprites.

- **The shed (full screen):** Line 3 at 2 AM, in a dim factory with a control booth, framed so the whole line is centred and every witness part is readable, including with the lights out. Rendered at low resolution (about 320×240) and upscaled with hard pixels, with slight vertex snapping, ordered dithering, flicker and fog, so the 3D reads as pixel art. The 2D backdrop has keyboard-reachable machine hotspots.
- **The scene replays the evidence.** It is driven by the replay cursor and shows only evidence visible at the cursor: belt motion follows The Belt's speed, motor glow follows The Stator's temperature, vibration shakes the frame, the alarm beacon turns when the torque warning latches, and lights die at the trip.
- **Machines are the witnesses.** Clicking (or keyboard-selecting) a machine part questions that witness; the room doubles as the witness menu.
- **Cold open:** dark factory, klaxon, beacon, "Line 3 stopped 02:00:05", and a one-line hook.
- **Replay deck (bottom bar):** rewind, −1 s, play/pause, +1 s, one speed button (1x, 4x, 16x), the timeline with alarm ticks up to the cursor, and the clock. Start/end, previous event, jump to the furthest time and stop at alarms are keyboard shortcuts listed in the menu.
- **Notebook (opens beside the room):** two pages, Clues (the three-slot proof chain, supporting notes and alarms, the alarm log, shift notes) and Accuse (two acts: the cause and the proof, then the verdict and the coroner's report).
- **Witness panel (opens beside the room when a machine is clicked):** plain-language readings with a sparkline, the conversation, three quick questions (timeline, peak, cause), a one-row text field, one Pin per reading, and the raw Modbus wire tap in a collapsed disclosure.
- **Top bar:** objective, a notebook button and a menu button. The séance switch and About live in the menu.
- **Witness markers:** each of the seven machines wears a 24 px marker, in the 3D scene and on the 2D backdrop: an empty diamond until you have a reply from it at the cursor, a check mark after.
- **Tone:** dry graveyard-shift mischief that always makes the next tap clear. Scare me, then make it easy.
- **No human characters on screen.** The Day Shift and The Night Watch appear only as handwritten-style notes, and the night foreman only as guide notes.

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
