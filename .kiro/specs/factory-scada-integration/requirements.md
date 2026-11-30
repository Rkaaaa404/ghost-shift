# Requirements: Factory Line 3 & Ghost Shift SCADA Bridge

## 1. Physical Factory Integration
- **R1.1**: The Breakroom west wall SHALL open into a connected Line 3 Factory Shed (`x = -23.2..-11.8`) containing an animated conveyor belt, jammed wooden crate, glowing stator motor, SCADA desk, floodlight override panel, and Rear Loading Gate.

## 2. Deterministic Modbus & Causal Checker
- **R2.1**: `src/sim/scadaBridge.ts` SHALL expose deterministic `runCase`, `decodeResponse` (FC03 registers `40001-40005`), and `check()` causal verdicts (`H1-motor-thermal`, `H2-bearing`, `H3-jam`).
- **R2.2**: `askScadaWitness()` SHALL invoke Ghost Shift's `narrate()` validator in offline Séance mode (`cache` + `template`) with zero future knowledge beyond cursor `t`.
- **R2.3**: Flipping Factory Floodlight Override (`hero_breaker`) SHALL remain locked until `frontDoorLocked && scadaSolved`.
