---
inclusion: always
---

# Register map and Modbus contract

Single source of truth for addresses, scaling, status bits, frame layout, and evidence IDs. If code and this file disagree, this file wins. Update this file first, then the code.

## Holding registers (unit ID 1)

All values are **unsigned 16-bit integers, big-endian on the wire**.

| Register | Zero-based offset | Signal | Code | Scaling | Range (raw) | Witness |
|---|---|---|---|---|---|---|
| 40001 | 0 | Motor current | `CUR` | A × 10 | 0–600 | The Drive |
| 40002 | 1 | Winding temperature | `TMP` | °C × 10 | 0–2000 | The Stator |
| 40003 | 2 | Conveyor speed | `SPD` | rpm × 1 | 0–1500 | The Belt |
| 40004 | 3 | Status bits | `STS` | bit field | 0–15 | The Logbook |
| 40005 | 4 | Vibration | `VIB` | mm/s RMS × 100 | 0–5000 | The Bearing |

Requests for any address outside offsets 0–4 return Modbus exception code `0x02` (Illegal Data Address).

## Status bits (40004)

| Bit | Meaning | Set when | Cleared when |
|---|---|---|---|
| 0 | Run | Line running | Trip or E-stop |
| 1 | Torque warning | Current ≥ torque-warning threshold for the configured debounce time | Latched; cleared only by acknowledgement or case reset. Case 1 never acknowledges it. |
| 2 | Thermal trip | I²t motor thermal model exceeds its trip limit | Case reset only |
| 3 | E-stop | Thermal trip, or an E-stop event in the scenario | Case reset only |
| 4–15 | Reserved | — | Always 0; treat any non-zero value as a sim error |

Interlock thresholds are parameters owned by the `incident-sim` spec (`src/data/cases/<case>/`). Do not hard-code them in PLC logic.

## Timing

- PLC scan period: **100 ms** (simulated clock).
- Historian poll period: **1000 ms**. One poll = one evidence sample per signal.
- Context trend: one sample per minute for `VIB` and `TMP` over the 8 hours before the incident window.

## Modbus TCP frames

Only function code **03, Read Holding Registers** is required.

**MBAP header (7 bytes):** transaction ID (2) · protocol ID (2, always `0x0000`) · length (2, the count of bytes that follow, including the unit ID) · unit ID (1).

**FC03 request PDU:** function code `0x03` (1) · starting address (2, zero-based) · quantity of registers (2, 1–125).

**FC03 response PDU:** function code `0x03` (1) · byte count (1, = 2 × quantity) · register values (2 each, big-endian).

**Exception response PDU:** function code `0x83` (1) · exception code (1).

The wire tap in the UI shows these exact bytes in hex. Encoding then decoding any valid frame must return the original values. This is a required property-based test.

## Evidence IDs

| Kind | Format | Example |
|---|---|---|
| Signal sample | `EV-<CODE>-<HHMMSS>` (simulated clock) | `EV-SPD-015610` |
| Status-bit change | `EV-STS-<HHMMSS>-B<bit>` | `EV-STS-015620-B1` |
| Alarm log entry | `EV-ALM-<n>` (1-based, chronological) | `EV-ALM-2` |
| Human note | `EV-NOTE-<n>` (1-based, chronological) | `EV-NOTE-1` |
| Context trend | `EV-TRD-<CODE>-<HHMM>` | `EV-TRD-VIB-2300` |

Every evidence entry records: `id`, `t` (simulated timestamp), `kind`, `witness`, the `raw` value(s), the `register` address (for signal and status evidence), and a short human-readable `summary` in engineering units. IDs are stable for a given seed and case.
