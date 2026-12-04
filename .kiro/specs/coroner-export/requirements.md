# Requirements: coroner-export

## Introduction

The coroner's report exists as data (`CoronerReport`, produced by `check()` on a supported verdict or by `reveal()`) and `CoronerView` renders it. The player cannot keep it. This spec adds a Markdown download and a print view of the same report, and nothing else.

This spec changes only: a new pure module `src/ui/report/`, `src/ui/panels/CoronerView.tsx`, the copy keys it needs in `src/ui/copy.ts`, a print block in `src/ui/theme/app.css`, and tests. It never changes `CoronerReport`, the checker, the reducer, `AccusePage`, `src/sim`, `src/engine`, `api`, `scripts` or `package.json`, and adds no dependency. The `case-modules` spec changes those other files on another branch, so this spec keeps the seam to them to one small function (`exportMeta` in `CoronerView.tsx`).

## Glossary

- **Report**: a `CoronerReport` the player may already see (`report.cursor <= state.cursor`).
- **Export**: the Markdown text built by `buildCoronerMarkdown`.
- **Meta**: `{ caseTitle: string; caseId: string; seed: number; ledgerDigest?: string; generatedFrom: 'supported' | 'reveal' }`.

## Requirements

1. WHEN `buildCoronerMarkdown(report, ledger, meta)` is called, THE function SHALL return a string with, in this order: a title, one line saying the incident is simulated training data, the case id and seed (and the ledger digest when `meta.ledgerDigest` is set), the verdict path (`meta.generatedFrom`), then every report step as its number and label followed by its evidence.
2. THE Export SHALL list each evidence entry with its id, wall clock (`wallClock`), witness name (`WITNESS_NAMES`) and summary. WHEN the entry has a register, THE line SHALL add the register address and the scaled value (`formatValue`, with the unit the engine already defines for the signal). WHEN the entry has a `scanMs`, THE line SHALL add the Modbus scan number (`scanMs / SCAN_MS`).
3. WHEN a step carries a flavor sentence, THE Export SHALL print it under that step. WHEN the report path is `supported`, THE Export SHALL end with the steps the player pinned and the ids pinned in each.
4. THE function SHALL be deterministic: the same inputs give the same bytes. THE Export SHALL contain no date, no time of generation and no random value.
5. THE Export SHALL never contain an entry with `t > report.cursor`. WHEN a step id resolves to no entry, or to a later one, THE function SHALL leave that id out and still print the step. EVERY evidence id in the Export SHALL resolve in the ledger to an entry with `t <= report.cursor`, and EVERY step of the report SHALL appear, in order.
6. THE Export SHALL carry no ground truth beyond the report. THE Export for a `reveal` report SHALL say it was revealed, so a copy of it is never read as the player's own proof.
7. WHILE `CoronerView` renders a report, THE view SHALL show two buttons under it: "Download report (.md)" and "Print". WHILE it renders the "recorded later" notice or nothing, THE view SHALL show neither button.
8. WHEN the player activates the download button, THE view SHALL build the Export, make a Blob (`text/markdown;charset=utf-8`), click a temporary `<a download="ghost-shift-<caseId>-report.md">` on its object URL, and revoke the URL. WHEN the player activates Print, THE view SHALL call `window.print()`.
9. BOTH buttons SHALL be reachable and operable by keyboard, use the existing button style, token colours and the hit size of the other controls, and take their text from `copy.ts` within the copy-length rules. Neither button SHALL change state or dispatch an action.
10. WHEN the page is printed, THE print stylesheet SHALL show only the coroner report on a white page with black text, with evidence ids in the mono font at a readable size, and SHALL hide the room, the replay deck, the top bar, overlays and the two buttons.
11. THE change SHALL keep these existing suites green: theme borders (limit 30 border lines), type-scale, contrast, room simplicity tab stops, copy-length, copy rules and removed-copy. The buttons live inside the Notebook, so the closed room gains no tab stop.
12. THE property test for requirement 5 SHALL run three times in a row before its task is done, and SHALL print the failing seed.
