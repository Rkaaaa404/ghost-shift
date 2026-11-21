---
inclusion: manual
---

# Case 1: "The 2:00 AM Line Stop"

Reference with `#case-1` when writing or changing the `incident-sim` or `investigation-engine` specs, scenario data, checker rules, or cached testimony.

This file is the **ground truth**. It must never be sent to the narrator or shown to the player before a supported verdict or an explicit Reveal action.

## Data window

- Incident window: **01:50:00–02:05:00**, 1 Hz, five signals (see `register-map.md`).
- Context trend: 8 hours before 01:50, one sample per minute, `VIB` and `TMP`.
- Three human notes.

## Timestamps

All ledger `t` values are **integer seconds relative to 01:50:00** (the start of the incident window). Positive = within the window; negative = before it. Entries with `t < 0` are always visible regardless of the scrub cursor. The HHMMSS / HHMM portions of evidence IDs are display labels derived from the wall-clock equivalent; they do not change the `t` reference.

| Wall-clock | t (s) |
|---|---|
| 2 days earlier, 14:00 | −129000 |
| 01:50:00 | 0 |
| 01:55:40 | 340 |
| 01:56:10 | 370 |
| 01:56:20 | 380 |
| 01:58:00 | 480 |
| 02:00:05 | 605 |
| 02:01:00 | 660 |

## Timeline

| Time | t (s) | Ground truth | Observable evidence |
|---|---|---|---|
| 2 days earlier, 14:00 | −129000 | — | `EV-NOTE-1` (**The Day Shift**): *"Motor running warm, replaced fan cover — monitor."* (biases toward the motor). `t < 0` → always visible. |
| 01:50:00–01:55:59 | 0–359 | Steady state | About 1200 rpm, 12.0 A, 65.0 °C, 2.10 mm/s, with small seeded noise. 8-hour `VIB` trend flat. |
| 01:55:40 | 340 | Foreign object enters the guide rail | `EV-NOTE-2` (**The Night Watch**): *"rattle near line 3 guide rail."* Intentionally before the first measurable sensor anomaly; the rattle is an audible precursor with no corresponding sensor signal at this timestamp. |
| 01:56:10 | 370 | **Root cause: jam** | Speed falls 1200 → 420 rpm over about 8 s. The drop begins at t=370 (the sample at t=370, `EV-SPD-015610`, still reads 1200 rpm, inside the band, and is the last normal reading); the first below-band sample is `EV-SPD-015611` (speed-fall evidence); brief vibration impact spike, then elevated vibration. |
| 01:56:20 | 380 | Drive reaches its current limit | Current rises 12.0 to 13.6 A during 370-380 (inside band) and then 13.6 to 39 A at the current limit; first elevated CUR sample (`EV-CUR-015621`, the ±1-poll example); torque-warning bit set as a **status-bit-change event** (`EV-STS-015620-B1`). The status-bit-change event and the first elevated CUR signal sample are separate ledger entries and may differ by up to one historian poll (±1 s). The torque warning is **never acknowledged**; the bit remains latched for the entire incident window. There is no acknowledgement event and no player acknowledgement mechanic. |
| 01:58:00 | 480 | Stall | Speed 0 rpm; current held at limit. |
| From ~01:56:40 | ~400 | Winding heats under stall current | Winding temperature starts rising noticeably around t=400 (after a thermal lag), accelerates, reaches 118 °C at the trip. |
| 02:00:05 | 605 | **Red herring: thermal trip** | I²t trip fires: `EV-STS-020005-B2` (thermal trip), `EV-STS-020005-B3` (E-stop), `EV-STS-020005-B0` (run bit cleared — run bit clears only here, not at stall); `EV-ALM-2` `MOTOR OVERTEMP TRIP`; `EV-ALM-3` `E-STOP`. Current 0 A; temperature decays. |
| 02:01:00 | 660 | Case file opens | `EV-NOTE-3` (**The Night Watch**): *"Line 3 down. Overtemp trip. Motor again?"* |

## Alarm log

PLC-generated alarm entries in chronological order. These are the only `EV-ALM` entries for Case 1.

| ID | t (s) | Wall-clock | Text |
|---|---|---|---|
| `EV-ALM-1` | 380 | 01:56:20 | `TORQUE WARNING` (never acknowledged) |
| `EV-ALM-2` | 605 | 02:00:05 | `MOTOR OVERTEMP TRIP` |
| `EV-ALM-3` | 605 | 02:00:05 | `E-STOP` |

## Steady-state bands

Defined as raw register values (before unit conversion). These are the checker's threshold constants and the scenario regression's pass criteria. Live as named constants in `src/data/cases/case-1/`.

| Signal | Code | Steady-state band (raw) | Engineering units |
|---|---|---|---|
| Motor current | `CUR` | 100–140 | 10.0–14.0 A |
| Winding temperature | `TMP` | 630–670 | 63.0–67.0 °C |
| Conveyor speed | `SPD` | 1150–1250 | 1150–1250 rpm |
| Vibration | `VIB` | 180–240 | 1.80–2.40 mm/s RMS |
| Status bits | `STS` | 1 (bit 0 set, all others clear) | Run, no faults |

A sample is "above the steady-state band" when its raw value exceeds the upper bound. For H3 condition (b), "current-rise evidence" = any `CUR` sample with raw value > 140, **or** `EV-STS-015620-B1`.

Exact curve shapes are parameters of the plant model. The orderings below are invariants and must hold for every seed.

## Ordering invariants (scenario regression + property-based tests)

"Begins" means the first 1 Hz historian sample whose raw value falls outside the steady-state band defined above.

1. The first `SPD` sample < 1150 precedes the first `CUR` sample > 140. The plant model must keep at least 2 s between them so the ordering is observable at 1 Hz.
2. The first `CUR` sample > 140 precedes the first `TMP` sample > 670.
3. `EV-ALM-1` (torque warning, `t=380`) precedes `EV-ALM-2` (thermal trip, `t=605`).
4. No `TMP` sample exceeds 670 before `t=370`.
5. All `EV-TRD-VIB-*` samples before `t=0` are within raw 180–240.

## Hypotheses and checker rules

| ID | Hypothesis | Verdict logic |
|---|---|---|
| `H1-motor-thermal` | The motor failed from heat (red herring) | **Contradicted** if the player can see any evidence showing the speed drop or current rise preceding the temperature rise. Otherwise, insufficient. |
| `H2-bearing` | Bearing seizure (decoy) | **Contradicted** when ALL visible `EV-TRD-VIB-*` samples in the 8 hours before `t=0` are within the steady-state band (raw 180–240), establishing a flat trend; or by an abrupt speed loss (any `SPD` sample dropping > 400 rpm within any 10-second window). |
| `H3-jam` | Conveyor jam (truth) | **Supported** only when pins include (a) any `SPD` sample with raw value < 1150 at or after `t=370`, (b) current-rise evidence (any `CUR` sample with raw > 140, or `EV-STS-015620-B1`) at or after `t=370`, and (c) any `SPD` sample within the steady-state band at or before `t=370` that establishes the ordering (`EV-SPD-015610` is the last normal reading before the drop and qualifies). Fewer pins → **insufficient**. |

Contradiction feedback lists the specific evidence IDs that contradict the accusation, including ones the player has not pinned.

## Demo-critical moments

- Accusing `H1` first must produce a clear **contradicted** verdict pointing at the speed drop.
- The unacknowledged torque warning is the story's "ghost". It must be discoverable in the Logbook.
