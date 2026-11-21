# Requirements Document

## Introduction

The Incident Simulator generates a fully deterministic evidence ledger from industrial equipment operation through a scripted fault scenario. The simulator runs a PLC controlling a conveyor motor, publishes state as Modbus TCP holding registers, and captures all sensor readings, status changes, and alarms as timestamped evidence entries suitable for root-cause investigation training.

## Glossary

- **Simulator**: The complete incident simulation system described in this document
- **PRNG**: Pseudo-Random Number Generator, seeded for deterministic output
- **Evidence_Ledger**: Time-ordered collection of all evidence entries with unique IDs
- **PLC_Controller**: Programmable Logic Controller scan cycle implementing conveyor interlocks
- **Plant_Model**: Physics simulation of motor current, temperature, speed, and vibration
- **Historian**: Component that polls Modbus registers and records evidence entries
- **Modbus_Codec**: Encoder/decoder for Modbus TCP frames per the register map specification
- **Simulated_Clock**: Monotonic time source independent of wall-clock time
- **Case_Script**: Scenario parameters defining timing, thresholds, and event sequence
- **Context_Trend**: Historical sensor data from the 8 hours preceding the incident window
- **Incident_Window**: The 15-minute period (01:50:00–02:05:00) containing the fault sequence
- **Evidence_Entry**: A single ledger record with ID, timestamp, witness, raw value, and summary
- **Status_Bit_Change**: A ledger event recording when a PLC status bit transitions
- **FC03_Frame**: Modbus function code 03 (Read Holding Registers) request or response
- **Timestamp_t**: Integer seconds relative to 01:50:00, where negative values indicate times before the Incident_Window. For Status_Bit_Change and alarm entries, computed as floor(scan time in seconds)
- **Thermal_Model**: First-order plant physics model that computes winding temperature based on current and cooling
- **I²t_Accumulator**: PLC protection model that integrates current-squared-time and trips when the limit is exceeded

## Requirements

### Requirement 1: Deterministic Evidence Generation

**User Story:** As a training system operator, I want identical seeds to produce identical evidence ledgers, so that cached testimony and test fixtures remain valid across runs.

#### Acceptance Criteria

1. WHEN the Simulator initializes with a seed value, THE PRNG SHALL generate all random values from that seed exclusively
2. THE project SHALL include a lint rule that fails when src/sim/ or src/engine/ code uses Math.random or Date.now
3. WHEN the Simulator runs the same seed and Case_Script twice, THE Evidence_Ledger SHALL contain byte-identical entries in identical order
4. THE Simulator SHALL use the Simulated_Clock exclusively for all timestamps in Evidence_Entry records
5. FOR ALL valid seeds, running the simulation twice SHALL produce Evidence_Ledgers where every Evidence_Entry has identical id, t, witness, raw, register, and summary fields (determinism round-trip property)

### Requirement 2: Modbus Protocol Compliance

**User Story:** As a controls engineer, I want accurate Modbus TCP frame encoding, decoding, parsing, and formatting, so that the wire-tap display shows realistic industrial protocol traffic and all frame operations are validated.

#### Acceptance Criteria

1. THE Modbus_Codec SHALL encode FC03_Frame requests with MBAP header, function code 0x03, starting address, and quantity
2. THE Modbus_Codec SHALL encode FC03_Frame responses with MBAP header, function code 0x03, byte count, and register values in big-endian format
3. WHEN a read request targets an address outside offsets 0–4, THE Modbus_Codec SHALL return exception code 0x02 (Illegal Data Address)
4. THE Modbus_Codec SHALL structure frames with transaction ID (2 bytes), protocol ID 0x0000 (2 bytes), length (2 bytes), unit ID (1 byte), then PDU
5. WHEN a valid FC03_Frame byte array is provided, THE Modbus_Codec SHALL parse it into a structured request or response object
6. WHEN an invalid FC03_Frame byte array is provided, THE Modbus_Codec SHALL return a descriptive error indicating the violation
7. FOR ALL valid FC03_Frame objects, encoding then decoding SHALL return the original transaction ID, register addresses, and values (round-trip property)

### Requirement 3: Evidence Ledger Construction

**User Story:** As an investigation engine developer, I want a complete evidence ledger with unique stable IDs, so that I can reference specific evidence entries in witness testimony and verdicts.

#### Acceptance Criteria

1. WHEN the Historian polls at 1 Hz during the Incident_Window, THE Evidence_Ledger SHALL record one signal sample per register per poll
2. THE Historian SHALL obtain register values only by sending encoded FC03_Frame requests to the PLC_Controller and decoding the responses
3. THE Historian SHALL retain each poll's request and response bytes for the wire-tap display
4. WHEN a PLC status bit transitions, THE Evidence_Ledger SHALL record a Status_Bit_Change event with format EV-STS-HHMMSS-B{bit} where the timestamp is computed as floor(scan time in seconds)
5. WHEN the PLC_Controller generates an alarm, THE Evidence_Ledger SHALL record the alarm entry with timestamp computed as floor(scan time in seconds)
6. THE Evidence_Ledger SHALL assign unique identifiers following the formats in register-map.md (EV-{CODE}-{HHMMSS}, EV-ALM-{n}, EV-NOTE-{n}, EV-TRD-{CODE}-{HHMM})
7. THE Evidence_Ledger SHALL include Context_Trend entries (one sample per minute for VIB and TMP over 8 hours before the Incident_Window)
8. WHEN the Simulator runs with the same seed, THE Evidence_Ledger SHALL assign identical Evidence_Entry IDs to corresponding events (ID stability property)
9. THE Evidence_Ledger SHALL provide a visibleAt method that returns only entries with timestamp less than or equal to the given time
10. FOR ALL time values t, calling visibleAt(t) SHALL return zero entries with timestamp greater than t (no-future-knowledge property)
11. THE Evidence_Ledger SHALL use Timestamp_t values where negative values are always visible regardless of scrub cursor position

### Requirement 4: Case 1 Scenario Execution

**User Story:** As a simulation designer, I want the Case 1 scenario to follow the documented ground-truth timeline, so that the investigation has a known-correct solution for validation.

#### Acceptance Criteria

1. THE Simulator SHALL load Case_Script parameters (timing constants, thresholds, signal parameters) from src/data/cases/case-1/ exclusively
2. WHEN the Simulator executes Case 1, THE first SPD sample below 1150 rpm SHALL occur before the first CUR sample above 140 by at least 2 seconds
3. WHEN the Simulator executes Case 1, THE first CUR sample above 140 SHALL occur before the first TMP sample above 670 (current-then-temperature ordering)
4. WHEN the Simulator executes Case 1, THE alarm EV-ALM-1 (TORQUE WARNING) SHALL occur before EV-ALM-2 (MOTOR OVERTEMP TRIP)
5. WHEN the Simulator executes Case 1, THE first TMP sample above 670 SHALL occur at or after t=370 seconds
6. FOR ALL Context_Trend entries with negative timestamps, the VIB raw value SHALL fall within 180–240 (flat-trend property)
7. FOR ALL valid seeds in Case 1, these five ordering invariants SHALL hold (scenario correctness property)

### Requirement 5: Case 1 Event Timing Determinism

**User Story:** As a cache validation engineer, I want key Case 1 events to occur at fixed timestamps regardless of seed, so that cached testimony and test fixtures reference stable event times.

#### Acceptance Criteria

1. WHEN the Simulator executes Case 1, THE torque warning Status_Bit_Change (EV-STS-015620-B1) SHALL occur at t=380 for all valid seeds
2. WHEN the Simulator executes Case 1, THE thermal trip Status_Bit_Change events (EV-STS-020005-B2, EV-STS-020005-B3, EV-STS-020005-B0) SHALL occur at t=605 for all valid seeds
3. WHEN the Simulator executes Case 1, THE speed drop SHALL begin at t=370 for all valid seeds
4. THE PLC_Controller scan time for the torque warning transition SHALL fall within the interval [380, 381) seconds for all valid seeds
5. THE PLC_Controller scan time for the thermal trip transitions SHALL fall within the interval [605, 606) seconds for all valid seeds
6. THE PRNG-generated noise SHALL affect register output values only and SHALL NOT shift plant state updates, PLC interlock decisions, or threshold crossing times
7. FOR ALL valid seeds in Case 1, the timestamps of EV-STS-015620-B1, EV-STS-020005-B2, EV-STS-020005-B3, EV-STS-020005-B0, and the start of the speed drop SHALL be identical (fixed-event-timing property)

### Requirement 6: Case 1 Evidence Ledger Completeness

**User Story:** As a test fixture author, I want the Case 1 ledger to contain exactly the specified entries, so that I can validate the complete evidence set programmatically.

#### Acceptance Criteria

1. WHEN the Simulator executes Case 1, THE Evidence_Ledger SHALL contain alarm entries EV-ALM-1 with text "TORQUE WARNING", EV-ALM-2 with text "MOTOR OVERTEMP TRIP", and EV-ALM-3 with text "E-STOP"
2. WHEN the Simulator executes Case 1, THE Evidence_Ledger SHALL contain note entry EV-NOTE-1 at t=−129000 with text "Motor running warm, replaced fan cover — monitor."
3. WHEN the Simulator executes Case 1, THE Evidence_Ledger SHALL contain note entry EV-NOTE-2 at t=340 with text "rattle near line 3 guide rail."
4. WHEN the Simulator executes Case 1, THE Evidence_Ledger SHALL contain note entry EV-NOTE-3 at t=660 with text "Line 3 down. Overtemp trip. Motor again?"
5. WHEN the Simulator executes Case 1, THE Evidence_Ledger SHALL contain Status_Bit_Change entries EV-STS-015620-B1 (torque warning bit set), EV-STS-020005-B0 (run bit cleared), EV-STS-020005-B2 (thermal trip bit set), and EV-STS-020005-B3 (E-stop bit set)
6. WHEN the Simulator executes Case 1, THE Evidence_Ledger SHALL contain no alarm entries other than EV-ALM-1, EV-ALM-2, and EV-ALM-3
7. WHEN the Simulator executes Case 1, THE Evidence_Ledger SHALL contain no note entries other than EV-NOTE-1, EV-NOTE-2, and EV-NOTE-3
8. WHEN the Simulator executes Case 1, THE Evidence_Ledger SHALL contain no Status_Bit_Change entries other than the four specified in criterion 5

### Requirement 7: Plant Physics Simulation

**User Story:** As a training facilitator, I want realistic physical behavior in the simulation, so that learners encounter plausible industrial fault signatures.

#### Acceptance Criteria

1. WHEN the PLC_Controller runs at 100 ms scan period, THE Plant_Model SHALL update motor speed, current, winding temperature, and vibration state using noise-free values each scan
2. WHEN conveyor speed drops below a threshold, THE Plant_Model SHALL increase motor current toward the drive current limit
3. THE Plant_Model SHALL compute winding temperature using a first-order Thermal_Model based on motor current and cooling
4. WHEN a jam event occurs in the Case_Script, THE Plant_Model SHALL generate a vibration impact spike followed by elevated vibration
5. THE Plant_Model SHALL apply seeded noise from the PRNG only when writing register output values, not to internal plant state or dynamics
6. THE noise amplitude SHALL be small enough that 1 Hz historian samples cross steady-state band thresholds at the same t for all valid seeds
7. THE Simulator SHALL document in docs/physics.md the rationale for current limits, temperature rise rates, thermal lag constants, and vibration spike magnitudes

### Requirement 8: PLC Interlock Logic

**User Story:** As a PLC programmer, I want the controller to enforce interlocks per the register map, so that the simulation behaves like real protection logic.

#### Acceptance Criteria

1. WHEN motor current exceeds the torque-warning threshold for the debounce time, THE PLC_Controller SHALL set status bit 1 (Torque Warning) using noise-free current values
2. WHEN the I²t_Accumulator exceeds the trip limit, THE PLC_Controller SHALL set status bit 2 (Thermal Trip) and bit 3 (E-stop) using noise-free current values
3. WHEN status bit 3 (E-stop) transitions to 1, THE PLC_Controller SHALL clear status bit 0 (Run)
4. THE PLC_Controller SHALL apply seeded noise from the PRNG only when writing register output values to holding registers 40001–40005 (offsets 0–4), not when evaluating interlock conditions
5. THE PLC_Controller SHALL evaluate all interlock thresholds and debounce timers using noise-free plant state values
6. WHERE the Case_Script specifies that the Torque Warning is unacknowledged, THE PLC_Controller SHALL latch status bit 1 for the entire Incident_Window
7. THE PLC_Controller SHALL be implemented as pure TypeScript functions testable without a Web Worker

### Requirement 9: Register Value Ranges

**User Story:** As a data validator, I want all register values to stay within defined ranges, so that the evidence ledger contains only valid industrial data.

#### Acceptance Criteria

1. THE Plant_Model SHALL output motor current raw values within 0–600 (0.0–60.0 A)
2. THE Plant_Model SHALL output winding temperature raw values within 0–2000 (0.0–200.0 °C)
3. THE Plant_Model SHALL output conveyor speed raw values within 0–1500 rpm
4. THE Plant_Model SHALL output vibration raw values within 0–5000 (0.00–50.00 mm/s RMS)
5. THE PLC_Controller SHALL output status bits where bits 4–15 are always 0
6. FOR ALL Evidence_Entry records with a register field, the raw value SHALL fall within the range defined for that register (value-range property)

### Requirement 10: Project Scaffold and Test Infrastructure

**User Story:** As a developer, I want a complete TypeScript project with testing infrastructure, so that I can verify determinism and protocol correctness through automated tests.

#### Acceptance Criteria

1. THE Simulator project SHALL use Vite, React, TypeScript with strict mode enabled, Vitest, and fast-check
2. THE Simulator project SHALL include npm scripts named: dev, build, typecheck, lint, test, test:scenario, eval:grounding
3. WHEN test:scenario runs, THE Simulator SHALL replay each case and verify the ledger and ordering invariants
4. THE Simulator SHALL include property-based tests in files named *.pbt.test.ts that test round-trip properties, determinism, value ranges, and ordering invariants
5. WHEN a property-based test fails, THE test output SHALL print the failing seed for replay
6. THE Simulator source in src/sim/ and src/engine/ SHALL contain no React imports, no DOM APIs, and no network calls
