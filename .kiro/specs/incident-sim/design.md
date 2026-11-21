# Design Document: incident-sim

## Overview

`incident-sim` precomputes the whole Case 1 incident at load time from a seed. A 100 ms tick loop steps the plant model, runs one PLC scan, and on poll ticks lets the historian read the PLC's holding registers through encoded FC03 frames. The output is an immutable evidence ledger plus the retained wire-tap bytes. Nothing in the loop reads wall-clock time or `Math.random()`.

```
tick k (τ = startMs + 100·k)
  stepPlant(prev plant, prev PLC run bit)      noise-free physics
  scanPlc(plant, prev PLC, noise draws)        interlocks on noise-free values, then noisy register write
  if poll tick: historian → encode FC03 req → serveFc03(registers) → decode resp → sample entries + wire-tap record
buildLedger(sim entries, notes) → EvidenceLedger { entries, byId, visibleAt, wireTapAt }
```

Ground truth comes from `case-1.md`, register layout and IDs from `register-map.md`.

## Module layout

```
src/sim/
├─ prng.ts                 mulberry32, pure state-passing API
├─ clock.ts                SCAN_MS=100, POLL_MS=1000, WINDOW_START_WALL_S=6600 (01:50:00); msToT, hhmmss, hhmm
├─ errors.ts               SimError (invariant violations; always a bug)
├─ index.ts                public API: runCase, buildLedger, ledgerFromEntries, types
├─ scenario/
│  ├─ types.ts             CaseScript, Keyframe, Bands
│  ├─ keyframes.ts         piecewise-linear evaluation over integer ms
│  ├─ registry.ts          caseId → CaseScript (imports src/data/cases/*)
│  └─ run-case.ts          tick loop orchestration
├─ plant/
│  ├─ drive.ts             stall detection, load-drag target, current slew and limit
│  ├─ thermal.ts           first-order winding model with transport delay
│  └─ plant.ts             PlantState, stepPlant
├─ plc/
│  ├─ status.ts            bit constants, status-word helpers
│  ├─ i2t.ts               integer I²t accumulator
│  ├─ registers.ts         scale, round, add noise, clamp → RegisterBlock
│  ├─ plc.ts               PlcState, scanPlc
│  ├─ worker-protocol.ts   message types
│  ├─ worker-handler.ts    pure message handler (testable without a Worker)
│  └─ plc.worker.ts        binds handler to the worker global; only file with WebWorker lib
├─ modbus/
│  ├─ frames.ts            frame types
│  ├─ codec.ts             encode/decode
│  ├─ errors.ts            ModbusDecodeError, ModbusEncodeError
│  └─ server.ts            serveFc03 (exception mapping)
└─ historian/
   ├─ evidence.ts          EvidenceEntry types (the one shared evidence module)
   ├─ ids.ts               ID builders and regexes
   ├─ summary.ts           deterministic engineering-unit summaries
   ├─ poller.ts            poll → frames → entries
   └─ ledger.ts            buildLedger, ledgerFromEntries, visibleAt, serializeLedger
src/data/cases/case-1/
├─ scenario.ts             CASE_1: CaseScript, CASE_1_BANDS, CASE_1_DEFAULT_SEED
└─ notes.ts                CASE_1_NOTES
docs/physics.md            parameter rationale (Req 7.7), including the load-drag phase (see Plant model)
```

`src/sim` imports nothing from `src/engine`, `src/ui`, `api`, or `planning/`. The main-thread `new Worker(...)` client belongs to `investigation-ui`; this spec publishes only the protocol types and the worker entry.

## Types

### Time

- Simulated time is an **integer `ms`** relative to 01:50:00. Tick `k` runs at `τ = −28 800 000 + 100·k`.
- Ledger `t = Math.floor(τ / 1000)` (integer seconds, negative before the window).
- Label: `hhmmss(t)` = `(6600 + t) mod 86400` formatted `HHMMSS`; `hhmm` likewise. Example: `t = −129000` → `140000`.

### Evidence (`historian/evidence.ts`)

```ts
type SignalCode = 'CUR' | 'TMP' | 'SPD' | 'STS' | 'VIB';
type RegisterAddress = 40001 | 40002 | 40003 | 40004 | 40005;
type Witness = 'drive' | 'stator' | 'belt' | 'logbook' | 'bearing' | 'day-shift' | 'night-watch';
type EvidenceId = string & { readonly __brand: 'EvidenceId' };

interface EntryBase { id: EvidenceId; t: number; witness: Witness; summary: string }

interface SampleEntry extends EntryBase       { kind: 'sample'; code: SignalCode; register: RegisterAddress; raw: number }
interface TrendEntry extends EntryBase        { kind: 'trend'; code: 'VIB' | 'TMP'; register: 40002 | 40005; raw: number }
interface StatusChangeEntry extends EntryBase { kind: 'status-change'; register: 40004; raw: number; // status word after the change
                                                bit: 0 | 1 | 2 | 3; value: 0 | 1; scanMs: number }
interface AlarmEntry extends EntryBase        { kind: 'alarm'; n: number; text: AlarmText; register: null; raw: null; scanMs: number }
interface NoteEntry extends EntryBase         { kind: 'note'; n: number; text: string; register: null; raw: null }

type EvidenceEntry = SampleEntry | TrendEntry | StatusChangeEntry | AlarmEntry | NoteEntry;
type AlarmText = 'TORQUE WARNING' | 'MOTOR OVERTEMP TRIP' | 'E-STOP';

interface WireTapRecord { t: number; transactionId: number; request: Uint8Array; response: Uint8Array }

interface EvidenceLedger {
  readonly entries: readonly EvidenceEntry[];        // sorted, frozen
  readonly wireTap: readonly WireTapRecord[];
  byId(id: string): EvidenceEntry | undefined;
  visibleAt(t: number): readonly EvidenceEntry[];
  wireTapAt(t: number): readonly WireTapRecord[];
}
```

`scanMs` on status-change and alarm entries exposes the exact scan time so Req 5.4/5.5 are testable. Witness mapping follows `product.md` (`CUR`→drive, `TMP`→stator, `SPD`→belt, `STS`/alarms→logbook, `VIB`→bearing).

### Frames (`modbus/frames.ts`)

```ts
interface Fc03Request  { kind: 'request';   transactionId: number; unitId: number; startAddress: number; quantity: number }
interface Fc03Response { kind: 'response';  transactionId: number; unitId: number; values: readonly number[] }
interface Fc03Exception{ kind: 'exception'; transactionId: number; unitId: number; functionCode: number /* request FC, 0-0x7F; sent OR 0x80 */; exceptionCode: 0x01 | 0x02 | 0x03 | 0x04 }
type RegisterBlock = readonly [cur: number, tmp: number, spd: number, sts: number, vib: number];
```

### Case script (`scenario/types.ts`)

```ts
interface Keyframe { ms: number; value: number }          // linear between, held after the last
interface CaseScript {
  caseId: 'case-1';
  defaultSeed: number;
  windowEndT: number;                                      // last poll t (inclusive)
  trend: { startT: number; periodS: number };
  nominal: { speedRpm: number; currentA: number; tempC: number; vibMmS: number };
  speedProfile: readonly Keyframe[];                       // belt kinematics (the jam)
  loadProfile: readonly Keyframe[];                        // normal-mode motor current target in A (load drag)
  vibProfile: readonly Keyframe[];                         // while running
  vibStoppedMmS: number;
  drive: { currentLimitA: number; slewAPerScan: number; stallSpeedRpm: number; stallConfirmMs: number };
  thermal: { ambientC: number; copperCoeffCPerA2: number; tauRunningS: number; tauStoppedS: number; deadTimeScans: number };
  plc: { torqueWarnA: number; torqueWarnDebounceMs: number; torqueWarnAck: 'never';
         i2tPickupA: number; i2tTripA2Scan: number };
  noise: { CUR: number; TMP: number; SPD: number; VIB: number };   // amplitude A in raw counts
  bands: Record<'CUR' | 'TMP' | 'SPD' | 'VIB', readonly [lo: number, hi: number]> & { STS: 1 };
}
```

## Seeded PRNG (`prng.ts`)

- Algorithm: mulberry32 (32-bit state, `Math.imul` and shifts only, so output is identical on every JS engine).
- Pure API: `nextUint32(state) → { value, state }` and `nextIntInRange(state, lo, hi)` using `value % (hi − lo + 1)`. The modulo bias is below 2⁻²⁸ for our ranges and is accepted.
- Valid seed: integer in `[0, 2³² − 1]`. `assertValidSeed` throws `RangeError` otherwise.
- **Fixed draw schedule:** every PLC scan draws exactly four values in order CUR, TMP, SPD, VIB, whatever the plant state. The stream position is therefore a function of the tick index only, and noise cannot shift any later draw.

## Plant model (`plant/`)

All state is noise-free, in engineering units. Only `+ − × /`, `Math.floor`, and `Math.round` are used (IEEE-754 exact and engine-independent; no `Math.exp`/`pow`). The step at tick `k` uses the PLC run bit and drive mode from tick `k−1` (explicit Euler).

Current is held as an **integer number of deci-amperes (dA, 0.1 A)**, the same scale as the CUR register, because the load-drag phase needs sub-ampere steps. The script keeps amperes (`currentLimitA`, `slewAPerScan`, `torqueWarnA`, `i2tPickupA`, `loadProfile`); each is converted once with `Math.round(x × 10)`, and the plant and PLC compare and accumulate only integer dA. The thermal step converts back with `iA = dA / 10`.

| Quantity | Model |
|---|---|
| Speed | `run ? keyframe(speedProfile, τ) : 0`. The jam is scripted as belt kinematics. |
| Drive mode | `normal` → `current-limit` (latched) once speed has stayed `< stallSpeedRpm` for `≥ stallConfirmMs`. This lumps the speed-loop integrator wind-up into one delay. |
| Current | `run ? slew(prev, target, ±slewAPerScan) : 0` in integer dA. Target = `currentLimitA` in current-limit mode, otherwise `Math.round(10 × keyframe(loadProfile, τ))` (load drag, below). Run off opens the contactor (instant 0). |
| Temperature | `T += (Tss[k−1−D] − T) · SCAN_MS / (τ[k−1−D] · 1000)`, with `Tss = run ? tempC + c·(iA² − I_nom²) : ambientC` and `τ = run ? tauRunningS : tauStoppedS`. `D = deadTimeScans` models heat reaching the slot RTD late (a delay line initialised to the steady state). |
| Vibration | `run ? keyframe(vibProfile, τ) : vibStoppedMmS` |

### Load-drag phase (t = 370.0–380.0)

Current must not stay flat while the belt slows from 1200 to 420 rpm. In normal mode the current target follows `loadProfile`: 12.0 A until 370.0, then a linear rise to **13.6 A at 380.0**. At 380.0 the drive enters current limit and slews from the drag value to 39 A as before.

- Slew never binds during drag (the target moves 0.016 A per scan against a 6 A limit), so the current equals the rounded target.
- The 13.6 A cap is 136 raw. It leaves 4 raw of margin below the CUR band edge (140), which exceeds the CUR noise amplitude (2). Every noise-free CUR raw value during drag is within 120–136, so no sample before t=381 can leave the band for any seed.
- `10 × keyframe` at a 100 ms tick equals 120 + 0.16 m (m = ticks after 370.0). That value never has a fractional part of exactly 0.5 (16 m ≡ 50 mod 100 has no solution), so `Math.round` has no ties and no floating-point sensitivity here.
- Only current changes. Speed, vibration, the stall timer, and the 380.0 mode switch are unchanged, so every fixed event time and the first-CUR>140 sample (t=381) stay where they were.

`docs/physics.md` must explain this phase as follows: the speed encoder sits on the belt, so it sees the jam first. While the belt decelerates, the drive pulley slips against it and load torque builds, so motor current climbs gradually (12.0 → 13.6 A) while still inside the steady-state band. The drive only saturates at its current limit once the stall is confirmed (speed < 600 rpm for 3.8 s, at 380.0), after which current slews to 39 A.

### Case 1 parameters (`src/data/cases/case-1/scenario.ts`)

| Parameter | Value |
|---|---|
| Nominal | 1200 rpm, 12 A, 65.0 °C, 2.10 mm/s |
| `speedProfile` (ms → rpm) | (−28 800 000, 1200) (370 000, 1200) (378 000, 420) (470 000, 420) (480 000, 0) |
| `vibProfile` (ms → mm/s) | (−28 800 000, 2.10) (370 000, 2.10) (370 500, 18.00) (372 000, 6.50) (470 000, 6.50) (480 000, 4.00); stopped 0.30 |
| `loadProfile` (ms → A) | (−28 800 000, 12.0) (370 000, 12.0) (380 000, 13.6), held at 13.6 after the last keyframe (unused once current-limit mode latches at 380.0) |
| Drive | limit 39 A, slew 6 A/scan, stall speed 600 rpm, confirm 3800 ms |
| Thermal | ambient 30 °C, c = 0.0395 K/A², τ 60 s running / 300 s stopped, dead time 200 scans (20 s) |
| Torque warning | 28 A, debounce 500 ms, never acknowledged |
| I²t | pickup 20 A (motor FLA), trip `i2tTripA2Scan` = 2 524 700 A²·scan (= 252 470 A²·s, about 18 s at 6 × FLA, between class 10 and 20). Internally the accumulator counts dA²·scan (0.01 A²·scan), so the trip compares against 252 470 000 |
| Noise amplitude A (raw) | CUR 2, TMP 1, SPD 3, VIB 6; STS none |
| Bands (raw) | CUR 100–140, TMP 630–670, SPD 1150–1250, VIB 180–240, STS 1 |
| Default seed | `0x20261031` |
| Window / trend | polls t = 0…900 at 1 Hz; trend t = −28 800…−60 every 60 s (480 per code) |

### Derived timeline (noise-free, hand-computed; pinned by the margin test)

| Tick (s) | Event | Mechanism |
|---|---|---|
| 370.0 | Jam onset, last speed = 1200, current 12.0 A; load drag begins | keyframes |
| 370.0 → 380.0 | Current rises 12.0 → 13.6 A (raw 120 → 136), 0.016 A per scan, inside the CUR band | `loadProfile` |
| 376.2 | Speed first < 600 (595.5; 605.25 at 376.1) | stall timer starts |
| 380.0 | Current 13.6 A (raw 136). Drive enters current limit | 380.0 − 376.2 = 3.8 s |
| 380.1 → 380.5 | Current 19.6, 25.6, 31.6, 37.6, 39 A | slew 6 A/scan from 13.6 |
| 380.3 | Current ≥ 28 A (31.6), debounce starts | |
| **380.8** | Bit 1 set, `EV-STS-015620-B1`, `EV-ALM-1` | debounce 500 ms; 0.8 s after 380, 0.2 s before 381 |
| ≈390.5 | Temperature model starts to respond to the drag current (rise of about 0.1 °C by 400, still in band) | 20 s dead time after the first dA step at 370.4 |
| 400.2 | Stall-current heating arrives, temperature rise steepens | 20 s dead time after 380.1 |
| 480.0 | Stall, speed 0, current held at 39 A | keyframe |
| **605.5** | I²t 252 523 868 ≥ 252 470 000 (605.4: 252 411 768). Bits 2, 3 set, bit 0 cleared, `EV-ALM-2`, `EV-ALM-3` | 186 768 + 2251 × 112 100 (dA²·scan); tick centred in [605, 606) |
| 605.6 | Current 0, vibration 0.30 mm/s | run off |
| ~625 | Temperature peaks ≈ 118.1 °C, then decays (τ 300 s) | delay line drains |

I²t accumulation detail (dA²·scan, pickup² = 40 000): scans while current is 120–136 dA add nothing (at most 136² = 18 496 < 40 000, so the accumulator stays at 0). At 380.1 the current is 196 dA (38 416 < 40 000), also adds nothing. Then 380.2: 256² − 40 000 = 25 536; 380.3: 316² − 40 000 = 59 856; 380.4: 376² − 40 000 = 101 376; every scan from 380.5: 390² − 40 000 = 112 100. The 2251 scans from 380.5 to 605.5 inclusive give 252 337 100, plus 186 768 from the ramp. The trip limit sits 58 232 above the 605.4 total and 53 868 below the 605.5 total, each about half of one scan's 112 100 increment, so the trip lands on 605.5 with the same slack on both sides.

Status word: 1 → 3 (380.8) → 14 (605.5).

### Band crossings and noise margin (Req 4, 7.6)

Margin is the distance between the noise-free raw value and the band edge. Every margin exceeds the noise amplitude, so for any seed the first out-of-band sample is the same one.

| Invariant | Last in-band sample (raw₀) | First out-of-band sample (raw₀) | Margins vs A |
|---|---|---|---|
| SPD < 1150 | t=370: 1200 | **t=371: 1103** | 50, 47 vs 3 |
| CUR > 140 | t=380: 136 (peak of the load drag) | **t=381: 390** (`EV-CUR-015621`) | 4, 250 vs 2 |
| TMP > 670 | t=402: ≈667 | **t=403: ≈675** | ≈3, ≈5 vs 1 |
| Trend VIB in 180–240 | all: 210 | — | 30 vs 6 |

Results: SPD→CUR gap 10 s (≥ 2 s required); CUR (381) before TMP (403); TMP never > 670 before 370; TMP at the trip ≈ 117.6 °C (raw ≈ 1176), close to the case's 118 °C. The CUR margin of 4 is the tightest relative to its noise (2) and is set by the 13.6 A cap on the drag ramp. The drag current heats the winding slightly before the stall current does (T at t=402 is about 1.4 raw counts higher than it would be with flat 12 A current, and the first TMP > 670 sample is still t=403). The TMP values are hand estimates with about ±1 raw error (the t=402 value is 666.5 before rounding), hence the deterministic margin test (P13). If it fails, the tuning knob is `deadTimeScans` (whole-second shifts) or `copperCoeffCPerA2`.

## PLC (`plc/`)

`scanPlc(prev: PlcState, plant: PlantState, nowMs, script, noise: [n0,n1,n2,n3]) → { next: PlcState; events: PlcEvent[] }`, pure.

```ts
interface PlcState { status: number; torqueAboveSinceMs: number | null; i2t: number; registers: RegisterBlock }
type PlcEvent = { type: 'bit'; bit: 0|1|2|3; value: 0|1; status: number; scanMs: number }
              | { type: 'alarm'; text: AlarmText; scanMs: number };
```

Scan order, all on noise-free `plant` values (current in integer dA; thresholds converted from the script's amperes once):
1. **Torque warning:** if the run bit is set and `i ≥ torqueWarnA` (280 dA), set `torqueAboveSinceMs` if null; otherwise reset it to null. When `now − since ≥ debounce` and bit 1 is clear: set bit 1, emit bit event, then the `TORQUE WARNING` alarm. Bit 1 is latched; Case 1 has no acknowledgement path.
2. **I²t:** `i2t = max(0, i2t + i² − pickup²)` in dA²·scan, with `pickup² = 200² = 40 000`. Integer arithmetic because `i` is an integer dA; the largest value (about 2.5 × 10⁸) is far below 2⁵³. Below pickup it cools toward 0. The trip limit is `i2tTripA2Scan × 100`. On the first scan with `i2t ≥ trip`, emit in order: set bit 2 + `MOTOR OVERTEMP TRIP`, set bit 3 + `E-STOP`, clear bit 0.
3. **Register write** (`registers.ts`): `raw₀ = Math.round(value × scale)` (for CUR this is the dA value itself); `raw = clamp(raw₀ + (raw₀ === 0 ? 0 : noise), 0, max)`. STS gets the status word without noise. The four draws are always consumed. A status word with any bit 4–15 set throws `SimError`.

Alarm numbering `n` is assigned in emission order when `runCase` converts PLC events to entries (`buildLedger` validates, it does not renumber).

## Modbus codec (`modbus/`)

```ts
encodeRequest(req: Fc03Request): Uint8Array            // 12 bytes
encodeResponse(res: Fc03Response): Uint8Array          // 9 + 2N bytes
encodeException(ex: Fc03Exception): Uint8Array         // 9 bytes
decodeRequest(bytes: Uint8Array): Result<Fc03Request, ModbusDecodeError>
decodeResponse(bytes: Uint8Array): Result<Fc03Response | Fc03Exception, ModbusDecodeError>
serveFc03(registers: RegisterBlock, request: Uint8Array): Uint8Array | null
toHex(bytes: Uint8Array): string                       // "00 01 00 00 00 06 01 03 00 00 00 05"

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
interface ModbusDecodeError { code: ModbusDecodeErrorCode; message: string; offset: number }
type ModbusDecodeErrorCode =
  | 'TOO_SHORT' | 'LENGTH_MISMATCH' | 'BAD_PROTOCOL_ID' | 'UNSUPPORTED_FUNCTION'
  | 'BAD_QUANTITY' | 'ADDRESS_OVERFLOW' | 'BAD_BYTE_COUNT' | 'BAD_EXCEPTION_CODE';
class ModbusEncodeError extends RangeError { code: 'NOT_UINT16' | 'NOT_UINT8' | 'BAD_QUANTITY' | 'ADDRESS_OVERFLOW' }
```

- Decoding untrusted bytes never throws; it returns a `Result` with the failing byte offset and a message such as `"MBAP length 6 but 4 bytes follow"`.
- Encoding takes internal objects, so invalid input is a programming error and throws `ModbusEncodeError`.
- The direction is explicit (request vs response), as on a real Modbus link.
- `serveFc03` maps errors to exceptions: wrong function → `0x01`; quantity outside 1–125 → `0x03`; `start + quantity − 1 > 4` → `0x02` (Req 2.3). It returns `null` (no reply) when the MBAP header itself is unreadable or the unit ID is not 1.

## Historian (`historian/poller.ts`)

- Poll ticks: `τ mod 1000 = 0` for `t ∈ [0, 900]` (901 polls), and `τ mod 60 000 = 0` for `t ∈ [−28 800, −60]` (480 trend polls).
- Each poll: `encodeRequest({ transactionId, unitId: 1, startAddress: 0, quantity: 5 })` → `serveFc03(plc.registers, req)` → `decodeResponse`. A failed decode or an exception is a `SimError`. Transaction IDs start at 1 and increment per poll (1381 polls in total, no wrap).
- Window polls emit 5 `SampleEntry`s in register order. Trend polls emit `TrendEntry`s for TMP and VIB only. Every poll appends a `WireTapRecord` with the exact request and response bytes.
- The historian never reads `PlantState` or `PlcState` directly (Req 3.2); its only input is the response bytes.

## Ledger (`historian/ledger.ts`)

- **IDs** (`ids.ts`): `EV-<CODE>-<hhmmss>`, `EV-STS-<hhmmss>-B<bit>`, `EV-ALM-<n>`, `EV-NOTE-<n>`, `EV-TRD-<CODE>-<hhmm>`. The STS sample `EV-STS-015620` and the change `EV-STS-015620-B1` are distinct IDs.
- **Notes** come from `notes.ts`: (1, −129000, day-shift), (2, 340, night-watch), (3, 660, night-watch) with the exact texts in Req 6. Summaries quote the text verbatim.
- **Order:** stable sort by `t`; ties keep emission order (sim entries in tick order, within a scan bit/alarm events then samples), then notes. `buildLedger` throws `SimError` on a duplicate ID, an unsorted input, or a raw value out of range.
- **Summaries** (`summary.ts`) use fixed formatting (`(raw/10).toFixed(1)`), never `Date` or locale APIs. Examples: `Speed 1103 rpm`, `Current 39.0 A`, `Status 0x0003: Run, Torque warning`, `Torque warning bit (1) set`.
- **`visibleAt(t)`** returns entries with `entry.t ≤ t` by binary search for the upper bound over the sorted array (a frozen slice). It accepts any finite `t` and throws `RangeError` on NaN. Scrub cursors are in `[0, 900]`, so every negative-`t` entry (trend, `EV-NOTE-1`) is visible at every cursor position (Req 3.11). `wireTapAt(t)` applies the same rule to wire-tap records.
- **`serializeLedger`** gives canonical JSON (fixed key order, bytes as hex). Determinism tests compare this string, and the scenario test snapshots its SHA-256 so any change that would invalidate cached testimony fails loudly.
- **Case 1 counts:** 4505 samples, 960 trend, 4 status changes, 3 alarms, 3 notes (5475 entries).
- `buildLedger(simEntries, notes, wireTap = [])` merges the notes and retains the wire-tap records. `AlarmText` is defined once in `historian/evidence.ts`; `plc.ts` imports it.
- `ledgerFromEntries(entries, wireTap)` rebuilds the indexed ledger on the main thread after a worker transfer, re-running the same validation.

## Web Worker wrapper (`plc/worker-*.ts`)

```ts
type WorkerRequest  = { type: 'load'; caseId: 'case-1'; seed: number }
                    | { type: 'fc03'; t: number; frame: Uint8Array };
type WorkerResponse = { type: 'loaded'; entries: EvidenceEntry[]; wireTap: WireTapRecord[] }
                    | { type: 'fc03'; t: number; frame: Uint8Array | null }
                    | { type: 'error'; message: string };
```

- `createWorkerHandler()` returns `(msg: WorkerRequest) => WorkerResponse`. It is pure apart from the loaded run it holds, and tests call it directly.
- `load` runs `runCase` and keeps the per-second register snapshots. `fc03` serves the request with `serveFc03` against the snapshot for `floor(t)`, which keeps the frame path free of future knowledge. A `t` outside `[0, windowEndT]` returns `error`.
- `plc.worker.ts` only wires `self.onmessage` to the handler (`/// <reference lib="webworker" />`).

## Lint rule and purity guard (Req 1.2, 10.6)

`eslint.config.js` (flat config) with a block for `src/sim/**` and `src/engine/**`:
- `no-restricted-properties`: `Math.random`, `Date.now`, `performance.now`, `crypto.getRandomValues`.
- `no-restricted-syntax`: `NewExpression[callee.name='Date']` and `CallExpression[callee.name='Date']`.
- `no-restricted-globals`: `window`, `document`, `fetch`, `XMLHttpRequest`, `WebSocket`, `localStorage`, `sessionStorage`, `navigator`.
- `no-restricted-imports`: `react`, `react-dom`, `react/*`, `**/ui/**`, `**/planning/**`.

`tsconfig.sim.json` covers `src/sim`, `src/engine`, `src/data` with `lib: ["ES2022"]` (no DOM), so DOM use also fails `typecheck`. `scripts/lint-rules.test.ts` runs ESLint programmatically on fixture snippets (`Math.random()`, `Date.now()`, `new Date()`, `import 'react'`) with a `src/sim/` file path and asserts that each one is reported.

## Scaffold and scripts (Req 10)

| Script | Command |
|---|---|
| `dev` / `build` | `vite` / `tsc -p tsconfig.app.json --noEmit && vite build` |
| `typecheck` | `tsc --noEmit -p tsconfig.app.json && tsc --noEmit -p tsconfig.sim.json` |
| `lint` | `eslint .` |
| `test` | `vitest run` |
| `test:scenario` | `vitest run .scenario.test` |
| `eval:grounding` | `tsx scripts/eval-grounding.ts` (the file is created by `investigation-engine`) |

Dependencies (all dev/build except React; the simulator itself has no runtime dependency): `react`, `react-dom` (UI framework per tech.md); `vite`, `@vitejs/plugin-react` (build); `typescript`; `vitest` (tests); `fast-check` (property tests); `@testing-library/react`, `jsdom` (UI tests in later specs); `eslint`, `typescript-eslint`, `prettier`, `eslint-config-prettier` (lint/format); `tsx` (runs TS scripts).

## Error handling

| Situation | Behavior |
|---|---|
| Malformed frame bytes | `Result` error with code and offset; server answers with an exception or `null` |
| Invalid seed | `RangeError` from `assertValidSeed` |
| Internal invariant broken (reserved bit, raw out of range, duplicate ID, historian decode failure) | `SimError`; the run aborts and no partial ledger is returned |
| Worker failure | `{ type: 'error', message }`; the UI decides how to show it |

## Correctness Properties

All property tests use fast-check. The simulation seed is a generated `fc.integer({ min: 0, max: 0xFFFFFFFF })`, so a failing counterexample prints the seed, and fast-check also prints its own replay seed and path (Req 10.5). Full-case properties use `numRuns: 25`, because one run is about 297 k ticks.

| # | Property | Requirements | Test file |
|---|---|---|---|
| P1 | Same PRNG seed gives the same sequence; `nextIntInRange` stays within `[lo, hi]` | 1.1 | `src/sim/prng.pbt.test.ts` |
| P2 | Two `runCase` calls with the same seed give identical `serializeLedger` output; IDs are identical | 1.3, 1.4, 1.5, 3.8 | `src/sim/scenario/run-case.pbt.test.ts` |
| P3 | Encode → decode returns the original request, response, or exception (txId, unitId, address, quantity, values) | 2.1, 2.2, 2.4, 2.5, 2.7 | `src/sim/modbus/codec.pbt.test.ts` |
| P4 | Mutated or truncated valid frames return `ok: false` with the expected code and never throw | 2.6 | `src/sim/modbus/codec.pbt.test.ts` |
| P5 | `serveFc03` returns exception `0x02` exactly when `start + qty − 1 > 4`; otherwise it returns the requested registers | 2.3 | `src/sim/modbus/server.pbt.test.ts` |
| P6 | Every sample's `raw` equals the value decoded from its poll's retained response bytes, and every poll has a wire-tap record | 3.1, 3.2, 3.3 | `src/sim/historian/poller.pbt.test.ts` |
| P7 | All IDs are unique and match the register-map regexes; status-change and alarm `t = floor(scanMs/1000)` | 3.4, 3.5, 3.6 | `src/sim/historian/ledger.pbt.test.ts` |
| P8 | For any finite `t`: `visibleAt(t)` has no entry with `e.t > t` and equals the linear filter; every `t < 0` entry is visible for all `t ∈ [0, 900]`; same for `wireTapAt` | 3.9, 3.10, 3.11 | `src/sim/historian/ledger.pbt.test.ts` |
| P9 | Ordering invariants hold: SPD < 1150 at least 2 s before CUR > 140; CUR > 140 before TMP > 670; ALM-1 before ALM-2; no TMP > 670 before 370; all trend VIB in 180–240 | 4.2–4.7 | `src/sim/scenario/case-1.pbt.test.ts` |
| P10 | Fixed event timing: B1 `scanMs ∈ [380 000, 381 000)`; B2, B3, B0 `scanMs ∈ [605 000, 606 000)`; speed-drop start = 370, for every seed | 5.1–5.5, 5.7 | `src/sim/scenario/case-1.pbt.test.ts` |
| P11 | Noise isolation: for any seed, the PLC event list and status words equal those of a zero-noise run, and each `raw − raw₀` is within `±A` | 5.6, 7.1, 7.5, 8.4, 8.5 | `src/sim/scenario/case-1.pbt.test.ts` |
| P12 | Ledger completeness: exactly the 3 alarms, 3 notes, and 4 status changes with the specified IDs and texts | 6.1–6.8 | `src/sim/scenario/case-1.pbt.test.ts` |
| P13 | Margin (deterministic): with zero noise, each crossing sample in the margin table has distance > A from its band edge. This includes the last in-band CUR sample (t=380, raw₀ 136, margin 4 > 2). Every noise-free CUR raw in t ∈ [370, 380] is within 120–136 and non-decreasing | 7.6, 4.2, 4.3 | `src/sim/scenario/case-1.scenario.test.ts` |
| P14 | For arbitrary integer-dA current traces: bit 1 is set at the first scan after `≥ debounce` continuous time at or above the threshold and never clears; bits 2 and 3 set on the first scan with `i2t ≥ trip`, with bit 0 cleared in the same scan; bits 4–15 are always 0 | 8.1, 8.2, 8.3, 8.6, 9.5 | `src/sim/plc/plc.pbt.test.ts` |
| P15 | For any plant values (including extremes and NaN-free floats) and noise, written registers are within their register-map ranges; every ledger entry with a register is in range | 9.1–9.4, 9.6 | `src/sim/plc/registers.pbt.test.ts` |
| P16 | Thermal step: the new T lies between the previous T and the delayed target; with constant current it converges monotonically; drive current never exceeds the limit; in normal mode the current is an integer dA equal to the rounded `loadProfile` target and never exceeds 136 | 7.2, 7.3 | `src/sim/plant/plant.pbt.test.ts` |

Example-based tests cover the rest: `scripts/lint-rules.test.ts` (1.2), the worker handler (`src/sim/plc/worker-handler.test.ts`), the jam spike shape (7.4), the load-drag ramp (current 12.0 A at 370.0, 13.6 A at 380.0, integer dA, no step above 1 dA per scan; 7.2), and `src/sim/scenario/case-1.scenario.test.ts` (10.3: default-seed golden counts, ledger digest snapshot, and P13). Req 4.1, 7.7, 8.7, 10.1, 10.2, and 10.6 are checked by structure, `typecheck`, and `lint`.

## Decisions and open points

1. **Resolved: `EV-SPD-015610` is in band, so `case-1.md` now cites `EV-SPD-015611`.** At jam onset (t=370) the sample still reads 1200 rpm, and the first below-band sample is `EV-SPD-015611` (raw₀ 1103). Making 370 itself below band would mean starting the drop before 370, which conflicts with Req 5.3. `.kiro/steering/case-1.md` was updated so the speed-fall evidence is `EV-SPD-015611` and the text states that the drop begins at t=370. Checker rule H3(a) is satisfied by 371 and needs no change. The investigation-engine spec should still reference band rules, not this specific ID.
2. **The thermal model adds a 20 s dead time.** A pure first-order lag would start rising at 380 and cross 670 at 383. The dead time places the stall-current rise near ~400 as `case-1.md` describes and gives a 22 s CUR→TMP gap. The load-drag current adds a small earlier rise (about 0.1 °C by t=400, in band). A first-order model cannot reproduce the case's "accelerates" wording; the rise decelerates toward the plateau. Ordering invariants are unaffected.
3. **The window is inclusive.** It runs 0…900, with 901 polls, so an `EV-*-020500` sample exists.
4. **`eval:grounding`** points at a file that `investigation-engine` owns, so the script fails until that spec creates it.
