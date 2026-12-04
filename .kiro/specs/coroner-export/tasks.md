# Implementation Plan: coroner-export

## Design

**Module.** `src/ui/report/coroner-markdown.ts` exports `buildCoronerMarkdown(report, ledger, meta): string` and the `ExportMeta` type. It is pure: no React, no DOM, no clock. It imports `wallClock`, `formatValue`, `WITNESS_NAMES` and the `CoronerReport` type from `../../engine`, `SCAN_MS` from `../../sim/clock` (or its barrel, whichever `src/ui` already imports from), `EvidenceLedger` and entry types from `../../sim`, and its fixed labels from `../copy` (key group `copy.coronerExport`).

**Entry line.** `- <id> · <wallClock(t)> · <witness name> · <summary>`, then, when the entry has a register, ` · register <address> = <formatValue(code, raw)> <unit>`, and when it has `scanMs`, ` · scan <scanMs / SCAN_MS>`. The signal code for the register comes from the existing `REGISTER_BY_CODE` or the entry's own `code`; the status word of a status change uses `STS`. Read `src/engine/format.ts` and `.kiro/steering/register-map.md` first, and reuse their unit helper if there is one. If there is none, print the number only and say so in the task note.

**No future knowledge.** The builder resolves each id with `ledger.byId` and keeps it only when `entry !== undefined && entry.t <= report.cursor`. The checker already guarantees this; the filter makes the export safe on its own, and the property test pins it.

**Layout.** `# <caseTitle>: coroner's report`, the simulated-training-data line, `Case: <caseId> · Seed: <seed>` (plus `Ledger digest: <digest>` when given), `Path: supported | revealed`, then `## Step <n>: <label>` per step with its entry lines and flavor, and for `supported` a final `## Your pins` list (`Step <n>: <ids>`; steps without pins are omitted). Use `\n` line endings and one trailing newline.

**View.** `CoronerView` keeps `Report` as it is and adds a `ReportActions` row after the `<ol>`, inside a wrapper `<div className="gs-coroner-print">` that also holds the report. `exportMeta(report)` in the same file returns `{ caseTitle: copy.coronerExport.caseTitle, caseId: 'case-1', seed: CASE_1_DEFAULT_SEED, generatedFrom: report.path }`. The `case-modules` branch will replace its body. The download handler lives in the same file and takes `createObjectURL`/`revokeObjectURL` from `URL` at call time, so tests can inject fakes. No state, no action.

**Print.** In `app.css` one `@media print` block: `body *` gets `visibility: hidden`; `.gs-coroner-print` and its descendants get `visibility: visible`; `.gs-coroner-print` is `position: absolute; inset: 0` with white background and black text; `.gs-evidence-list .gs-mono` (and the evidence id element) use the mono token at the body size; `.gs-coroner-actions` is `display: none`. The block uses no `border` line, so `BORDER_BASELINE` does not move. If the theme tests reject the white and black values as literals, stop and report: the fix needs `src/ui/theme/tokens.ts`, which this spec does not own.

**Why no dependency.** Blob, object URLs and `window.print()` are browser built-ins.

## Conventions for every task

Stay inside the files named in `requirements.md`. React 19 + TypeScript `strict`, named exports only, player-facing strings from `src/ui/copy.ts`, colours from the theme tokens. `*.test.ts` runs in Node, `*.test.tsx` in jsdom. No test calls Gemini or the network. Each group ends with `npm run typecheck`, `npm run lint` and the group's test command, all passing. Review any edited `.tsx` for cursor leaks, as the `no-future-knowledge-review` hook asks. Never commit. Never touch `.env` files. Manual results are never invented.

## Tasks

- [x] 1. The pure export module
  - [x] 1.1 Write the tests first
    - `src/ui/report/coroner-markdown.test.ts` (Node): on the default-seed ledger (`defaultLedger()` from `src/ui/test-support/ledgers.ts`), run `check()` with the three pins that support H3 for a `supported` report and `reveal()` for a `reveal` report, then assert: the title, simulated-data line, case id, seed and path lines appear in order; a known sample line shows id, wall clock, witness name, register address and scaled value; a status-change and an alarm line show their scan number; the ledger digest line appears only when given; `supported` ends with the pins section and `reveal` has none; calling twice gives identical strings; the output matches no date pattern (`\d{4}-\d{2}-\d{2}`) and no `Date`-derived text.
    - `src/ui/report/coroner-markdown.pbt.test.ts` (fast-check): build supported and reveal reports at arbitrary cursors with the existing helpers in `src/ui/test-support/arbitraries.ts` and `ledgers.ts` (use `truncated(ledger, c)` where a cursor-limited ledger is needed). Properties: every `EV-…` id in the output resolves via `ledger.byId` to an entry with `t <= report.cursor`; every `report.steps[i]` appears once, in order; a second call returns the same bytes; a report whose step ids are all later than a shortened cursor still prints all its step headings and no later id. Count the supported and reveal branches with a vacuity guard fed by its own weighted arbitrary. Print the failing seed.
    - _Requirements: 1, 2, 3, 4, 5, 6, 12_
  - [x] 1.2 Implement
    - Add the `copy.coronerExport` group to `src/ui/copy.ts` (title suffix, simulated-training-data line, case and seed labels, path words, "Your pins", "Revealed", `caseTitle`), obeying the copy rules: sentences of at most 20 words, no `EV-`, no `HH:MM`, no hypothesis label, no safety word. Check `copy-rules` and `removed-copy` for the phrase "Simulated incident" and word the line "This is simulated training data, not a real incident." unless a test forbids it.
    - Add `src/ui/report/coroner-markdown.ts` as designed. Add the new labels to the lists in `copy-length.test.ts`.
    - Acceptance: `npx vitest run src/ui/report src/ui/copy-length.test.ts src/ui/copy-rules.test.ts src/ui/removed-copy.test.ts`; run `npx vitest run src/ui/report/coroner-markdown.pbt.test.ts` three times in a row and note all three results.
    - _Requirements: 1 to 6, 11, 12_

- [x] 2. The buttons in `CoronerView`
  - [x] 2.1 Write the tests first
    - Extend `src/ui/panels/CoronerView.test.tsx` (or add `CoronerView.export.test.tsx` beside it). With RTL and the existing render helpers: after a supported verdict and after Reveal, both buttons are present and are tab stops inside the notebook; they are absent when no report exists and when `report.cursor > state.cursor`. Inject fakes: `URL.createObjectURL = vi.fn(() => 'blob:fake')`, `URL.revokeObjectURL = vi.fn()`, `window.print = vi.fn()`, and spy on `HTMLAnchorElement.prototype.click`. Download: the Blob passed to `createObjectURL` has type `text/markdown;charset=utf-8`; its text equals `buildCoronerMarkdown(...)` for the same report; the clicked anchor has `download="ghost-shift-case-1-report.md"`; `revokeObjectURL('blob:fake')` is called; no action is dispatched and the UI state is unchanged. Print: `window.print` is called once. Space and Enter work on both buttons.
    - Run the room simplicity and tab-stop tests unchanged and expect green.
    - _Requirements: 7, 8, 9, 11_
  - [x] 2.2 Implement
    - `copy.ts`: add `coroner.download` ("Download report (.md)") and `coroner.print` ("Print").
    - `CoronerView.tsx`: wrap the report in `<div className="gs-coroner-print">`, add the `ReportActions` row (`className="gs-coroner-actions"`) with the two buttons in the existing button class, and `exportMeta`, as designed. Add `.gs-coroner-actions` layout to `app.css` with token spacing, no border, and the same minimum hit size the other controls use.
    - Acceptance: `npx vitest run src/ui/panels src/ui/report src/ui/room src/ui/theme src/ui/copy-length.test.ts src/ui/copy-rules.test.ts src/ui/removed-copy.test.ts`, then `npm run typecheck` and `npm run lint`.
    - _Requirements: 7, 8, 9, 11_

- [ ] 3. Print stylesheet and the full gate
  - [x] 3.1 Print block
    - Add the `@media print` block to `src/ui/theme/app.css` as designed. Add one jsdom-free test in `src/ui/theme/` (read the CSS text, as the other theme tests do) that the block exists, names `.gs-coroner-print` and `.gs-coroner-actions`, hides `body *`, and adds no `border` line (the border count stays at or below 30).
    - Acceptance: `npx vitest run src/ui/theme src/ui/panels src/ui/report`, then `npm run typecheck` and `npm run lint`.
    - _Requirements: 10, 11_
  - [ ] 3.2 Full gate, log and manual check
    - Run, in order: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, `npm run build` (delete `dist/` afterwards). Write each exit code and the test counts in the task note.
    - Append one row to `docs/kiro-log.md` in its existing format (date · task · Kiro action · artifact · effect), with the date from `Get-Date -Format yyyy-MM-dd`.
    - Manual browser check, left unchecked for the advisor and never invented:
      1. `npm run dev`, solve Case 1 (or press Reveal after a wrong accusation), open the Accuse page and the coroner's report.
      2. Press "Download report (.md)". A file `ghost-shift-case-1-report.md` is saved. Open it: title, simulated-data line, case and seed, six steps with ids, times, witnesses, register values and scan numbers; no ids later than the report time; no date.
      3. Press "Print" and open the print preview (or save as PDF). Only the report shows, on white, with readable mono ids. The room, deck, top bar and both buttons are absent.
      4. Repeat 2 and 3 with the keyboard only (Tab to each button, Enter or Space).
      5. Scrub the cursor before the report time: the report and both buttons are gone.
    - _Requirements: 10, 11, 12_
