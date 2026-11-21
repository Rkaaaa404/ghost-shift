# Kiro evidence log

Format: date · task · Kiro action · artifact · effect

---

| Date | Task | Kiro action | Artifact | Effect |
|---|---|---|---|---|
| 2026-11-21 | Pre-spec steering review | Identified 14 findings (C1–C3, H1–H5, M1–M6); applied 13 approved fixes | `case-1.md`, `register-map.md`, `product.md`, `grounding.md`, `structure.md` | Resolved timestamp ambiguity (`t` = seconds from 01:50:00), added alarm log entries (`EV-ALM-1–3`), status-bit IDs (`EV-STS-020005-B0/B2/B3`), steady-state bands for all five signals, witness names (The Day Shift / The Night Watch), coroner's report definition, reserved-bit note, split grounding eval into automated + manual tiers, replaced unimplementable validator check #5 with keyword-pattern rule, added `src/data/cases/case-1/` file-ownership table |
| 2026-11-21 | Steering review corrections (round 2) | Review of round-1 edits outside Kiro found 7 issues (incl. a wrong timestamp offset and a coroner's report that would spoil the case); Kiro applied the fixes | `case-1.md`, `register-map.md`, `product.md`, `grounding.md` | Fixed `EV-NOTE-1` offset (−176400 → −129000 s, 35 h 50 min before 01:50:00); coroner's report gated to supported verdict or explicit Reveal only (contradicted/insufficient show only contradicting/missing IDs); H2 contradiction requires all visible trend samples in-band, not any; H3 condition (b) threshold changed to `t=370`; ordering invariants rewritten with numeric definitions and minimum 2 s gap between first SPD < 1150 and first CUR > 140; bit-1 cleared-when text updated to "latched; cleared only by acknowledgement or case reset, never in Case 1"; validator check #5 "close paraphrases" replaced by reference to `src/engine/narrator/blocked-terms.ts` |
