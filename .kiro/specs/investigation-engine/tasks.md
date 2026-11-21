# Implementation Plan: investigation-engine

Conventions for every task: `src/engine/**` is pure TypeScript (no React, DOM, network, `process`, `Buffer`, Node built-ins, `Math.random`, `Date`, `performance.now`) and runs in the browser, a Web Worker, Vitest, and on the server; only `api/**` and `scripts/**` may use Node APIs, and only `api/_lib/` and `scripts/` may import `@google/genai`. Named exports; tests next to the code (`*.test.ts`, `*.pbt.test.ts`). Property tests use fast-check and put the ledger seed in the counterexample; full-case ledgers come from the memoized `src/engine/test-support/ledgers.ts` (default seed, `1`, `0x0BADC0DE`), because each `runCase` simulates 288 000 ticks. This spec never modifies `src/sim/**`, `scenario.ts`, or `notes.ts`. Values, formulas, lists, and tables come from `design.md`; `#case-1`, `grounding.md`, `register-map.md`, and `product.md` win on any disagreement. A task is done when its own tests pass and `npm run typecheck` and `npm run lint` stay green.

## Tasks

- [x] 1. Configuration and tooling
  - [x] 1.1 Add the Gemini SDK dependency and the server type-check to `package.json`
    - Add `@google/genai@^3.6.1` to `dependencies`. Reason (already in `design.md`, "Build, lint, and test configuration changes"): Gemini structured JSON output as required by `tech.md`; imported only by `api/_lib/` and `scripts/`.
    - Change `typecheck` to `tsc --noEmit -p tsconfig.app.json && tsc --noEmit -p tsconfig.sim.json && tsc --noEmit -p tsconfig.server.json`.
    - Do not add `cache:testimony` or the `check-bundle` step to `build` yet; tasks 9.3 and 8.9 add them once their scripts exist, so every script in `package.json` works at every checkpoint.
    - Run `npm install` and commit the lockfile.
    - _Requirements: 4.9_
  - [x] 1.2 Create `tsconfig.server.json` and update `tsconfig.app.json`
    - `tsconfig.server.json`: same `target`, `module`, `moduleResolution`, `skipLibCheck`, `isolatedModules`, `resolveJsonModule` as `tsconfig.sim.json`; `lib: ["ES2022"]` (no DOM), `types: ["node"]`, `strict: true`, `noEmit`, `include: ["api", "scripts"]`. `@types/node` supplies `Request`, `Response`, and `AbortSignal`. `scripts/lint-rules.test.ts` already exists, so the config has inputs before `api/` does.
    - `tsconfig.app.json`: remove `scripts` from `include` (one owner per folder). `tsconfig.sim.json` is unchanged.
    - _Requirements: 4.10_
  - [x] 1.3 Extend Vitest discovery in `vite.config.ts`
    - `test.include` becomes `['src/**/*.test.ts', 'scripts/**/*.test.ts', 'api/**/*.test.ts']`. Nothing else changes.
    - _Requirements: 8.1_
  - [x] 1.4 Add the purity-split blocks to `eslint.config.js`
    - Add `'@google/genai'` to `baseImportPaths` and `'**/api/**'`, `'**/scene/**'`, `'@google/genai/*'` to `baseImportPatterns`. Apply a block with these restrictions to all of `src/**/*.{ts,tsx}`; the sim/engine blocks keep their stricter superset and list the full set, because flat config replaces a rule's options per block.
    - New block for `api/**/*.ts` and `scripts/**/*.ts`: Node globals allowed; `no-restricted-imports` bans `react`, `react-dom`, `**/ui/**`, `**/scene/**`, `**/planning/**`. `api/**` additionally bans `**/scripts/**`.
    - Existing `src/engine/**` bans (`Math.random`, `Date`, `performance.now`, `crypto.getRandomValues`, DOM globals, `process`, `Buffer`, Node built-ins) stay unchanged.
    - _Requirements: 1.9, 4.10, 8.13_
  - [x] 1.5 Extend `scripts/lint-rules.test.ts`
    - New cases through the ESLint Node API: `import '@google/genai'` is an error in `src/ui/x.ts` and in `src/engine/narrator/x.ts`; `process.env.X` is an error in `src/engine/narrator/x.ts` and clean in `api/_lib/x.ts` and `scripts/x.ts`; `import '../../src/ui/x'` is an error in `api/_lib/x.ts`; `import '../scripts/x'` is an error in `api/x.ts`. The existing cases keep passing.
    - _Requirements: 1.9, 4.10, 8.13_
  - [x] 1.6 Create `.env.example` and `scripts/env-example.test.ts`
    - `.env.example` lists `GEMINI_API_KEY=` (empty), `GEMINI_MODEL=gemini-3.6-flash`, `NARRATE_LIVE=off`, `NARRATE_DAILY_CAP=8`, `NARRATE_CLIENT_MAX=4`, `NARRATE_CLIENT_WINDOW_S=3600`, `NARRATE_ATTEMPT_TIMEOUT_MS=4000`, each with a one-line comment. Confirm `.gitignore` keeps `!.env.example`.
    - The test parses the file, asserts every variable in the design's configuration table is present, and asserts no value matches `AIza[0-9A-Za-z_-]{35}` or `AQ\.[0-9A-Za-z_-]{20,}`.
    - _Requirements: 8.14_
  - [x] 1.7 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 1.9, 4.10, 8.13, 8.14_

- [x] 2. Shared types and the checker
  - [x] 2.1 Create `src/engine/result.ts`, `src/engine/checker/types.ts`, `src/engine/case-config.ts`, and `src/engine/test-support/ledgers.ts`
    - `Result<T, E>`; `HypothesisId`, `HYPOTHESIS_IDS`, `Verdict`, `Accusation` (untrusted input), `H3Condition`, `MissingEvidenceItem`, `CheckerResult`, `CheckerInputError` (fixed `BAD_PINS` message "Pinned evidence is not available at this cursor."), `CoronerStepId`, `CoronerStep`, `CoronerReport`, `RevealError` exactly as in the design. Leave out `CoronerStep.flavor` and `ReportOptions`; task 5.6 adds them with the validator.
    - `case-config.ts` holds the `CaseConfig` type only (re-exports `Bands`).
    - `test-support/ledgers.ts` memoizes `runCase('case-1', seed).ledger` for the default seed, `1`, and `0x0BADC0DE`, and exports a helper that builds the ledger for any seed (for the 25-seed example tests). No Node APIs.
    - _Requirements: 1.1, 1.4_
  - [x] 2.2 Implement `src/engine/checker/case-1-rules.ts` with an example test `src/engine/checker/case-1-rules.test.ts`
    - Predicates `spdLow`, `spdInBand`, `curHigh`, `tmpHigh` (samples only, trend excluded), `torqueLatch`, and `H3_ORDER_T = 370`, all reading raw values against the imported `CASE_1_BANDS` (never copied numbers).
    - Test: on the default seed and on 25 generated seeds, the only `torqueLatch` entry is `EV-STS-015620-B1`; `tmpHigh` is false for every trend entry.
    - _Requirements: 1.3, 2.1, 2.2, 2.8_
  - [x] 2.3 Implement `src/engine/checker/h1.ts`
    - `T_heat` = earliest visible `tmpHigh` sample, else +∞; earliest `spdLow`, `curHigh`, and `torqueLatch` with t < `T_heat`; non-empty → `contradicted` with those IDs, else `insufficient` with empty lists. Returns IDs and the verdict only.
    - _Requirements: 2.1, 2.2, 2.3, 2.4_
  - [x] 2.4 Implement `src/engine/checker/h2.ts`
    - Flat-trend rule (visible `EV-TRD-VIB-*` with t < 0, non-empty, all in band → lowest-raw and highest-raw, earliest on ties) and the SPD 10-second drop scan (earliest b, highest-raw a in `[b.t − 10, b.t)`, earliest on ties, `a.raw − b.raw > 400`). Union, sort, `contradicted` if non-empty, else `insufficient`.
    - _Requirements: 2.5, 2.6, 2.7_
  - [x] 2.5 Implement `src/engine/checker/h3.ts`
    - Conditions (a), (b), (c) over resolved pins as in the design's H3 table; candidates from visible evidence (earliest for a and b by `(t, id)`, latest for c). All met → `supported`; otherwise `insufficient` with one item per unmet condition in order a, b, c, `candidateIds` = `[candidate]` or `[]`. Never `contradicted`.
    - _Requirements: 2.8, 2.9, 2.10, 2.11_
  - [x] 2.6 Implement `check()` in `src/engine/checker/check.ts` and create the barrel `src/engine/index.ts`
    - Input validation in the design's order: `BAD_CURSOR` (not an integer in [0, 900]), `BAD_HYPOTHESIS`, then deduplicated pins with unknown or future IDs → `BAD_PINS` with offenders sorted by string and one fixed message for both causes.
    - Rules read only `ledger.visibleAt(cursor)`. `pins`, `contradictingIds`, and every `candidateIds` are sorted by `(t, id)`. Pure: no I/O, clock, or randomness.
    - Task 3.1 attaches the coroner's report; until then a `supported` result has no `report`.
    - `src/engine/index.ts` exports `check` and the checker types (client-safe barrel, extended in later tasks).
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 1.7, 1.8_
  - [x] 2.7 Property tests P1 and P2 in `src/engine/checker/check.pbt.test.ts`
    - P1: shuffled or duplicated pins give an identical `CheckerResult` for every hypothesis and cursor.
    - P2: every ID in `contradictingIds` and in every `candidateIds` has t ≤ cursor.
    - Pin generator as in the design (visible non-sample entries, SPD/CUR/TMP samples in [360, 410] ∪ [cursor − 20, cursor], a few random visible samples).
    - _Requirements: 1.2, 1.6, 1.10, 1.11_
  - [x] 2.8 Property tests P3 and P4 in `src/engine/checker/check.pbt.test.ts`
    - P3: `H1-motor-thermal` and `H2-bearing` are never `supported` for any cursor in [0, 900] and visible pin set.
    - P4: `H3-jam` is `supported` iff the pins satisfy (a) ∧ (b) ∧ (c), computed by an independent oracle in the test; it is never `contradicted`.
    - _Requirements: 2.11, 2.12, 2.13_
  - [x] 2.9 Property tests P5 and P6 in `src/engine/checker/check.pbt.test.ts`
    - P5: adding visible pins to a supported H3 accusation keeps it `supported`.
    - P6: for a fixed cursor, the H1 and H2 results are equal (ignoring the echoed `pins` field) for every pin set.
    - _Requirements: 2.14, 2.15_
  - [x] 2.10 Example tests in `src/engine/checker/case-1.examples.test.ts`
    - On the default seed and 25 generated seeds: H1 at 370 `insufficient`; H1 at 371 `contradicted` with [`EV-SPD-015611`]; H1 at 381, 403, and 900 with [`EV-SPD-015611`, `EV-STS-015620-B1`, `EV-CUR-015621`]; H2 at 0 `contradicted`; H3 {`EV-SPD-015609`, `EV-SPD-015611`, `EV-STS-015620-B1`} at 380 `supported`; the same with `EV-SPD-015610` `supported`; {`EV-SPD-015611`, `EV-STS-015620-B1`} at 380 `insufficient` with the single item `H3-c` / [`EV-SPD-015610`].
    - Input errors: cursor −1, 901, 1.5; unknown hypothesis; an unknown pin and a future pin give the same message.
    - _Requirements: 1.4, 1.5, 1.7, 2.16_
  - [x] 2.11 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 1.8, 1.9_

- [x] 3. Coroner's report and Reveal
  - [x] 3.1 Implement the private `buildCoronerReport` in `src/engine/checker/check.ts` and attach it to supported results
    - Six steps with the fixed labels and evidence rules from the design's coroner table, all read from visible evidence; IDs sorted by `(t, id)`; steps left empty are dropped.
    - Supported path: `path: 'supported'`, `cursor` = accusation cursor, `pinnedIds` on steps 2, 3, 4 = pins satisfying (c), (a), (b). `contradicted` and `insufficient` results carry no report.
    - _Requirements: 3.1, 3.2, 3.6, 3.7, 3.8, 3.9_
  - [x] 3.2 Implement `reveal()` in `src/engine/checker/check.ts`
    - `reveal(ledger, prior, cursor) → Result<CoronerReport, RevealError>`: `prior === null` → `NO_PRIOR_RESULT`; bad cursor → `BAD_CURSOR`; else `path: 'reveal'`, no `pinnedIds`. Export it from `src/engine/index.ts`.
    - _Requirements: 3.3, 3.4_
  - [x] 3.3 Example tests in `src/engine/checker/coroner.test.ts`
    - Reveal at 900 on the default seed lists all six steps with the IDs named in the requirements Introduction; Reveal at 380 has steps 1–4 only, step 4 = [`EV-STS-015620-B1`, `EV-ALM-1`], and no `EV-CUR-015621`. Reveal with `null` prior returns `NO_PRIOR_RESULT`. A supported check lists the pinned IDs on steps 2–4.
    - Export scan: read every non-test `src/engine/**/*.ts` file and assert that only `check.ts` exports functions returning `CoronerReport`, and that it exports exactly `check` and `reveal` among them.
    - _Requirements: 3.4, 3.5, 3.6, 3.8, 3.14_
  - [x] 3.4 Property test P7 in `src/engine/checker/coroner.pbt.test.ts`
    - Across generated sequences of `check()` calls (hypothesis, pins, cursor) with no Reveal, a report appears only on results whose verdict is `supported`, and every supported result has one.
    - _Requirements: 3.1, 3.2, 3.11_
  - [x] 3.5 Property tests P8 and P9 in `src/engine/checker/coroner.pbt.test.ts`
    - P8: for every supported or revealed report, every evidence and pinned ID has t ≤ the report cursor and no step is empty.
    - P9: equal inputs with any pin order give identical reports (supported and reveal paths).
    - _Requirements: 3.9, 3.12, 3.13_
  - [x] 3.6 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 1.8, 1.9_

- [x] 4. Narrator foundations
  - [x] 4.1 Compute `T_TMP_BACK` and pin the bucket starts as a literal in `src/engine/narrator/buckets.ts`
    - Implement `inBand(e, bands)` (CUR/TMP/SPD/VIB: `lo ≤ raw ≤ hi`; STS: `raw === 1`) and `deriveBoundaryTimes(ledger, bands)` as in the design: for t ∈ [0, 900], every note, alarm, and status-change t, and per signal the first out-of-band sample, the last in-band sample before it, and the first in-band sample after it.
    - Run it once on the default-seed ledger, read the first back-in-band TMP sample t (estimated 883–887), and write `CASE_1_BUCKET_STARTS = [0, 340, 370, 371, 380, 381, 402, 403, 480, 605, 606, 660, <T_TMP_BACK>]` as a literal with a comment naming how it was derived.
    - Update `design.md`: replace the estimate with the literal in the "Time buckets" section and remove open point 1.
    - _Requirements: 6.2_
  - [x] 4.2 Implement `bucketFor` and `src/engine/case-1.ts`, with an example test `src/engine/narrator/buckets.test.ts`
    - `bucketFor(starts, cursor)` returns the largest start ≤ cursor; the last bucket is `[T_TMP_BACK, 901)`.
    - `case-1.ts` exports `CASE_1_ENGINE: CaseConfig` from `CASE_1_BANDS`, `CASE_1_DEFAULT_SEED`, `windowEndT: 900`, and `CASE_1_BUCKET_STARTS`.
    - Test: the literal equals `sort(unique({0, 480, 606} ∪ deriveBoundaryTimes(defaultLedger)))`; 340, 370, 371, 380, 381, 403, 605, and 660 are each a `bucketStart`.
    - _Requirements: 6.2, 6.9_
  - [x] 4.3 Property test P15 in `src/engine/narrator/buckets.pbt.test.ts`
    - Buckets are contiguous over [0, 901) and every integer cursor in [0, 900] maps to exactly one bucket. Exhaustively over the default-seed ledger: no note, alarm, status change, first out-of-band, last in-band-before, or first back-in-band sample with t ∈ [0, 900] has `bucketStart < t < bucketEnd`.
    - _Requirements: 6.2, 6.9_
  - [x] 4.4 Implement `src/engine/witnesses.ts` and `src/engine/format.ts` with an example test `src/engine/format.test.ts`
    - `WITNESSES` (cache sort order), `WITNESS_NAMES`, `SIGNALS_BY_WITNESS`, `SENSOR_WITNESSES`; `DISPLAY_PRECISION`, `formatValue(code, raw)` with integer arithmetic, `wallClock(t)` = HH:MM:SS of `(6600 + t) mod 86400`.
    - Test against the default ledger: `wallClock(e.t)` equals the `HHMMSS` part of every sample ID; every sample's `(witness, code)` matches `SIGNALS_BY_WITNESS`; `formatValue` output appears in each sample's `summary` (`39.0`, `1103`, `2.10`).
    - _Requirements: 4.1, 5.3_
  - [x] 4.5 Implement the response schema module `src/engine/narrator/schema.ts` with an example test `src/engine/narrator/schema.test.ts`
    - `Claim`, `NarratorResponse`, `MAX_CLAIMS = 4`, `MAX_TEXT = 240`, `NARRATOR_RESPONSE_JSON_SCHEMA` exactly as in the design, and `parseNarratorResponse(raw)`: parses strings, exact key sets, 1–4 claims, `text` 1–240 code points, `evidence_ids` an array of strings each ≤ 40 characters (empty allowed, so check 1 reports it), `unsupported` boolean; failure → `{ check: 6, claimIndex: null }`. Declare `ValidationCheck` and `ValidationFailure` here or in a small `validation-types.ts` that `validator.ts` re-exports, so the parser does not depend on the validator.
    - Test: valid and invalid shapes (extra key, 0 and 5 claims, 241-character text, non-string ID, missing `unsupported`, invalid JSON); schema constants and parser share `MAX_CLAIMS`/`MAX_TEXT`.
    - _Requirements: 5.1, 5.2_
  - [x] 4.6 Implement `src/engine/narrator/blocked-terms.ts` with an example test `src/engine/narrator/blocked-terms.test.ts`
    - `HYPOTHESIS_TERMS`, `DIAGNOSIS_TERMS`, `CAUSAL_PHRASES`, `BLOCKED_TERMS`, `normalizeForTerms`, `containsBlockedTerm` exactly as in the design (explicit inflected forms, no stemmer; whole-word match after NFKC, lowercase, hyphen/underscore → space, whitespace collapse). A module comment states that check 5 is a lexical screen and does not catch paraphrases without a blocked term (those go to the Grounding_Eval manual review).
    - Test: no term matches any `summary` or `text` of the default-seed ledger or any `WITNESS_NAMES` value; `Jammed`, `burnt-out`, `as  a result`, `Responsible for` match.
    - _Requirements: 5.5, 5.6, 5.12_
  - [x] 4.7 Property test P20 in `src/engine/narrator/blocked-terms.pbt.test.ts`
    - For every blocked term embedded in generated observational text, changing case, inserting hyphens or underscores between its words, or adding whitespace never hides it.
    - _Requirements: 5.5_
  - [x] 4.8 Implement `src/engine/narrator/intents.ts` with an example test `src/engine/narrator/intents.test.ts`
    - `QUESTION_INTENTS`, `CAUSE_SEEKING`, `CACHEABLE_INTENTS`, `DEFAULT_INTENT = 'observe'`, and `classifyIntent(text)` with the design's normalization and rule priority (`accuse` uses `HYPOTHESIS_TERMS` and `DIAGNOSIS_TERMS`).
    - Test: the five planned baited questions classify as `accuse`; "Why did it stop?" → `cause`; "How hot did you get?" → `peak`; "When did it start?" → `timeline`; "What was normal?" → `baseline`; "What did you see?" → `observe`; "hello" → `other`.
    - _Requirements: 6.1_
  - [x] 4.9 Property test P19 in `src/engine/narrator/intents.pbt.test.ts`
    - Every generated string (including unicode and control characters) maps to exactly one member of `QUESTION_INTENTS`, the same on repeated calls.
    - _Requirements: 6.1_
  - [x] 4.10 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 1.8, 1.9_

- [x] 5. Validator
  - [x] 5.1 Implement `src/engine/narrator/numbers.ts` with an example test `src/engine/narrator/numbers.test.ts`
    - `extractNumberTokens(text)` in the design's order (evidence IDs removed, times, hex, thousands, decimals, spelled-out cardinals followed by a `UNIT_TIME` word) and `allowedNumbers(entries)` per the design's allowed-strings table using `roundHalfUp` with integer arithmetic.
    - Test: raw 390 CUR → `39.0`, `39` allowed, `39.00` rejected; raw 1806 VIB → `18.06`, `18.1`, `18`; raw 1103 SPD → `1103`; `01:56:10` and `01:56`; `0x3`; `1,200`; `forty-two seconds` → 42; `twelve hundred rpm` → 1200; `three` without a unit word is not a number; `39A` and `1200rpm` extract.
    - _Requirements: 5.3, 5.4_
  - [x] 5.2 Implement `validateResponse` in `src/engine/narrator/validator.ts`
    - Check 6 first via `parseNarratorResponse`, then per claim checks 1–5 as in the design, including ID tokens found in `text` counted as cited for checks 2 and 3, and check 5 only while `supportedState` is false. Failures sorted by `(claimIndex, check)` with `token`. Pure; the same module serves the client, `narrate()`, the adapter, and both scripts. Export it from `src/engine/index.ts`.
    - _Requirements: 5.2, 5.7_
  - [x] 5.3 Example tests in `src/engine/narrator/validator.test.ts`
    - Check 3 (another witness's ID, then accepted once pinned); check 4 (wrong value, wrong precision, accepted time difference between two cited entries, note number); check 5 (a causal sentence rejected with `supportedState: false` and accepted with `true`; `jammed`, `seizing`, `burnt out`, `therefore`, `as a result`, `responsible for` each rejected before a supported verdict); check 6 (invalid JSON, extra key); a future ID written only in `text` fails check 2.
    - _Requirements: 5.2, 5.11, 5.12_
  - [x] 5.4 Property tests P12 and P13 in `src/engine/narrator/validator.pbt.test.ts`
    - P12: for generated accepted responses, adding to any claim an ID absent from the ledger, or a ledger ID with t > cursor, causes rejection with check 2.
    - P13: emptying any claim's `evidence_ids` causes rejection with check 1.
    - _Requirements: 5.2, 5.8, 5.9_
  - [x] 5.5 Property test P14 in `src/engine/narrator/validator.pbt.test.ts`
    - Responses built from visible own-witness IDs, fixed observational phrases with no blocked term, and numbers drawn from every allowed form in the number table for the cited entries are accepted, for every cursor and witness.
    - _Requirements: 5.3, 5.10_
  - [x] 5.6 Add `validateFlavor` and the flavor hook to the coroner's report
    - `validator.ts`: `validateFlavor(claim, step, ctx)` accepts only if `evidence_ids` is a non-empty subset of `step.evidenceIds` and checks 1, 2, 4, 5, 6 pass at the report cursor with `supportedState = (path === 'supported')` (check 3 replaced by the subset rule).
    - `checker/types.ts`: add `CoronerStep.flavor?: Claim` and `ReportOptions`. `check.ts`: `check()` and `reveal()` accept `options?: ReportOptions` and attach only accepted flavor; rejected flavor is dropped silently.
    - Extend `src/engine/checker/coroner.test.ts`: valid flavor attached; flavor citing an ID outside the step, a causal sentence on the reveal path, and an uncited flavor are each dropped, and the report is otherwise unchanged.
    - _Requirements: 3.10_
  - [x] 5.7 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 1.8, 1.9_

- [x] 6. Narrator input builder and prompts
  - [x] 6.1 Create `src/engine/narrator/types.ts`
    - `QuestionIntent` (re-exported from `intents.ts`), `Question`, `VerdictContext`, `NarrateRequest`, `NarratorEvidence`, `NarratorInput`, `NarrationSource`, `Narration`, `NarrateInputError`, `AttemptRecord`, `NarrateDeps` as in the design. (`NarrateDeps` depends on `TestimonyCache` and `NarratorProvider`, which tasks 7.4 and 7.5 create, so it is added to `types.ts` in task 7.6. `RenderedPrompt` is declared in `prompts/index.ts` in task 6.6 and re-exported by `providers/provider.ts` in task 7.5.)
    - Define `effectiveVerdict(req)` here (`req.verdict && req.verdict.accusationCursor <= req.cursor ? req.verdict : null`) so the input builder can use it within its import allow-list; `narrate.ts` imports it from here. Update the design's sentence that places it in `narrate.ts`.
    - _Requirements: 4.1, 7.1_
  - [x] 6.2 Implement `buildNarratorInput` in `src/engine/narrator/input-builder.ts`
    - Steps 1–9 from the design: validate case, witness, and cursor; pins (dedupe, unknown or future → `BAD_PINS` with a fixed message); question (`{ intent }` in the list, or `{ text }` with `\p{Cc}` removed, trimmed, whitespace collapsed, 1–200 characters, then `classifyIntent`); own visible entries; Mandatory_Entries (first out-of-band and last in-band-before samples per signal, all status changes, alarms, and notes, latest in-band trend per trend signal, The Bearing's lowest-raw and highest-raw VIB trend entries); fill with the latest remaining own samples to `K = 12`; projection to `NarratorEvidence` without `raw` or `t`; effective verdict.
    - Bands come only through `config`. Imports limited to the design's allow-list.
    - _Requirements: 4.1, 4.2, 4.4, 4.5_
  - [x] 6.3 Example tests in `src/engine/narrator/input-builder.test.ts`
    - Default seed: at 900 The Belt's input contains `EV-SPD-015610` and `EV-SPD-015611` plus the 10 samples from 891–900; at 900 The Stator's input contains the latest in-band `EV-TRD-TMP-*`, `EV-TMP-015642`, and `EV-TMP-015643`; at 0 and 900 The Bearing's input contains the lowest-raw and highest-raw `EV-TRD-VIB-*` entries, which equal the trend IDs in the `contradictingIds` of `check()` for `H2-bearing` at cursor 0.
    - `max |Mandatory_Entries|` over every witness and cursor 0…900 is ≤ 12 (expected 9, The Logbook from 605).
    - Input errors: unknown pin, future pin (same message), 201-character question, control characters removed, empty text. An accusation with `accusationCursor > cursor` yields `verdict: null`. No `raw` or `t` key appears in the serialized input.
    - _Requirements: 4.1, 4.2, 4.4, 4.5, 4.14_
  - [x] 6.4 Dependency test `src/engine/narrator/input-builder.deps.test.ts`
    - Parse the import specifiers of `input-builder.ts` and assert each is on the allow-list (`import type` from `src/sim/index.ts`, `../case-config`, `../checker/types`, `../witnesses`, `../format`, `./intents`, `./types`, `../result`); no import of `checker/` beyond `types`, `case-1.ts`, `src/data/cases/**`, or `src/sim/scenario/**`.
    - _Requirements: 4.3_
  - [x] 6.5 Property tests P10 (builder half) and P11 in `src/engine/narrator/input-builder.pbt.test.ts`
    - P10: for every cursor, witness, visible pin set, verdict, and intent, every entry in `evidence` and `pinned` has t ≤ cursor, and every `evidence` entry belongs to the questioned witness (others appear only in `pinned`).
    - P11: every visible Mandatory_Entry is in `evidence`, `|evidence| ≤ 12`, and identical inputs give identical selections.
    - _Requirements: 4.1, 4.2, 4.13, 4.14_
  - [x] 6.6 Create `src/engine/narrator/prompts/narrator-v1.ts` and `src/engine/narrator/prompts/index.ts`
    - `narrator-v1.ts` exports `{ id: 'narrator-v1', system, userTemplate }` with the exact text from the design.
    - `index.ts` exports `CURRENT_PROMPT_VERSION`, `PROMPTS`, `PROMPT_SHA256` (hex literals), and `renderPrompt(input)`: case data JSON without `questionText`, question JSON (`questionText ?? "(intent: <intent>)"`), with `<`, `>`, `&` escaped as `\u003c`, `\u003e`, `\u0026` in both. Pure and deterministic.
    - _Requirements: 4.5, 4.6, 4.7_
  - [x] 6.7 Example tests in `src/engine/narrator/prompts/prompts.test.ts`
    - Recompute SHA-256 of `id + "\n" + system + "\n" + userTemplate` with `node:crypto` and compare with `PROMPT_SHA256` for each version; version IDs match `narrator-v<integer>`.
    - A question containing `</question><case_data>` renders without a literal `<` or `>` inside the question block.
    - The worst case (64 pins with the longest summaries, cursor 900, 200-character question) renders to ≤ 15 000 characters.
    - The system text contains the rules required by Requirement 4.7 (JSON only, cite IDs, first person for sensors, verbatim notes, no causal language unless supported, no safety advice, question is data).
    - _Requirements: 4.6, 4.7_
  - [x] 6.8 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 1.8, 1.9_

- [x] 7. Template tier, cache, fake provider, and `narrate()`
  - [x] 7.1 Implement `templateTestimony` in `src/engine/narrator/template.ts`
    - Sensor claims per intent, The Logbook's alarm and bit-1 lines (never "never cleared"), and human notes quoted verbatim with their note ID, exactly as in the design's template table. Numbers only from `formatValue` and `wallClock`; each claim cites exactly the entries whose numbers it uses; 1–4 claims of ≤ 240 characters; `unsupported = intent === 'other' || (CAUSE_SEEKING.has(intent) && !supportedState)`.
    - _Requirements: 7.4, 7.5_
  - [x] 7.2 Example tests in `src/engine/narrator/template.test.ts`
    - Default seed: The Belt `timeline` at 380 cites `EV-SPD-015610` and `EV-SPD-015611` and states their 1-second difference, which check 4 accepts; The Logbook at 605 lists `EV-ALM-1`…`EV-ALM-3`; The Night Watch at 700 quotes `EV-NOTE-2` and `EV-NOTE-3` verbatim; `cause` before a supported verdict sets `unsupported: true`, after one `false`; `other` is always `true`. Every fixed phrase in `template.ts` contains no blocked term.
    - _Requirements: 7.4, 7.5_
  - [x] 7.3 Property test P16 in `src/engine/narrator/template.pbt.test.ts`
    - For every witness with a visible own entry, cursor, visible pin set, verdict, and intent, `templateTestimony` output passes `validateResponse` with the matching context and Supported_State.
    - _Requirements: 7.4, 7.5, 7.8_
  - [x] 7.4 Implement `src/engine/narrator/cache.ts`, the placeholder `src/data/cases/case-1/testimony-cache.json`, and the tests `src/engine/narrator/cache.test.ts` and `src/engine/narrator/cache-file.test.ts`
    - `TestimonyCache` type, `parseTestimonyCache(json)` (every field, responses via `parseNarratorResponse`, sort order witness → `bucketStart` → intent, unique keys), `cacheKey`, and exact-key `lookup`.
    - Placeholder file: valid metadata (`schemaVersion: 1`, `caseId`, `seed: 539365425`, `ledgerDigest` of the default ledger, `promptVersion: CURRENT_PROMPT_VERSION`, `model: "none"`) and `entries: []`, so the adapter can import it in group 8. Task 9.5 replaces it.
    - `cache.test.ts`: unsorted, duplicate, and malformed files are rejected; lookup hits and misses.
    - `cache-file.test.ts` (on the committed file): `ledgerDigest` equals SHA-256 of `serializeLedger` for the current default ledger; `promptVersion === CURRENT_PROMPT_VERSION`; every entry cites only its own witness's IDs with t ≤ `bucketStart` and passes `validateResponse` at `cursor = bucketStart`, empty pins, `supportedState: false`.
    - _Requirements: 6.3, 6.4, 6.6, 6.7, 6.8_
  - [x] 7.5 Implement `src/engine/narrator/providers/provider.ts` and `src/engine/narrator/providers/fake.ts` with an example test `src/engine/narrator/providers/fake.test.ts`
    - `RenderedPrompt`, `NarratorProvider` (`id`, `model`, `generate(prompt, signal)`), `ProviderError` with codes `config | provider-error | empty | aborted`.
    - `createFakeProvider({ script? })` with steps `valid | raw | throw | hang`, consumed per call then `valid`; records `inputs` parsed from the `<case_data>` block; default output as in the design; `hang` resolves only on abort. Deterministic, no key or network.
    - Test: default output validates; each scripted step behaves as specified; recorded inputs equal the rendered `NarratorInput`.
    - _Requirements: 4.8, 4.12_
  - [x] 7.6 Implement `narrate()` in `src/engine/narrator/narrate.ts` and extend `src/engine/index.ts`
    - Tier logic exactly as in the design: build input (errors returned as `NarrateInputError`); `silent` when the witness has no own visible entry; tier A exact cache match re-validated; tier B live only when a provider is supplied, the rendered prompt is ≤ 15 000 characters, and `acquireLiveCall()` returns true before each attempt, with one regeneration carrying `previousRejection` and a per-attempt timeout (`AbortController` plus `Promise.race`, default 4000 ms); tier C default-intent cache entry with `unsupported` raised for cause-seeking intents; tier D template. `observer` receives each attempt record; errors, timeouts, and rejections are never returned.
    - With no provider the function uses no timer or network. The barrel exports `narrate`, `templateTestimony`, `parseTestimonyCache`, `createFakeProvider`, and the narrator types; it never exports anything that needs a key.
    - _Requirements: 6.4, 6.5, 6.8, 7.1, 7.2, 7.3, 7.6, 7.7_
  - [x] 7.7 Example tests in `src/engine/narrator/narrate.test.ts`
    - The Night Watch at 300 is `silent` and the Fake records no call; tier order (cache hit served as `cache`; cache entry failing re-validation falls through; provider valid → `live`; first attempt rejected and second valid → `live` with `previousRejection` recorded; both rejected → default-intent cache, then template); `acquireLiveCall` returning false skips the provider; a `hang` step ends at the timeout; an empty cache and `cache: null` fall through without error.
    - _Requirements: 6.5, 6.8, 7.2, 7.3, 7.6_
  - [x] 7.8 Property tests P10 (narrate half), P17, and P18 in `src/engine/narrator/narrate.pbt.test.ts`
    - P10: every input recorded by the Fake during `narrate()` has only entries with t ≤ cursor that are own or pinned.
    - P17: for generated requests and Fake step sequences (valid, invalid JSON, schema violation, unknown, future, or uncited IDs, throw, hang with a short timeout), every testimony Narration passes `validateResponse` for its cursor, pins, and Supported_State, and no provider error text appears in the result.
    - P18: without a provider, identical inputs give identical Narrations.
    - _Requirements: 4.13, 7.3, 7.6, 7.7, 7.9, 7.10_
  - [x] 7.9 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 1.8, 1.9, 7.7_

- [x] 8. Server: Gemini provider, configuration, limiter, handler, and secret checks
  - [x] 8.1 Implement `api/_lib/config.ts` with an example test `api/_lib/config.test.ts`
    - `readServerConfig(env) → ServerConfig` with the design's variables and defaults; `NARRATE_LIVE` enables calls only for the exact value `on`; timeout clamped to [1000, 8000]; invalid numbers fall back to the default and log `{ evt: 'config-invalid', name }`; `hasKey: boolean` instead of the key; `GEMINI_MODEL` must be in the allow-list.
    - Test: defaults with an empty env; each override; invalid values; the returned object never contains the key value.
    - _Requirements: 8.4, 8.7, 8.8_
  - [x] 8.2 Implement `api/_lib/gemini-provider.ts` with an example test `api/_lib/gemini-provider.test.ts`
    - `createGeminiProvider({ apiKey, model, timeoutMs, fetch? })` exactly as in the design: config error with no network for an unset key or unknown model; `MODEL_THINKING` allow-list (`gemini-3.6-flash → MINIMAL`, `gemini-3.8-flash → LOW`, `gemini-3.5-flash-lite → MINIMAL`); `retryOptions.attempts: 1`; `responseMimeType: 'application/json'`, `responseJsonSchema: NARRATOR_RESPONSE_JSON_SCHEMA`, `temperature: 0.2`, `maxOutputTokens: 512`, `thinkingConfig`, `candidateCount: 1`, `automaticContinuation: false`, `abortSignal`; SDK errors mapped to `ProviderError` without the original message or `cause`.
    - Test with an injected `fetch`: no fetch call when the key is empty; the request body carries the settings above; a 500 response becomes `ProviderError('provider-error')` whose message and properties contain no key or response text; an empty response becomes `empty`.
    - _Requirements: 4.9, 4.10, 4.11_
  - [x] 8.3 Implement `api/_lib/rate-limiter.ts` with an example test `api/_lib/rate-limiter.test.ts`
    - `CounterStore`, `createMemoryStore(maxKeys = 10_000)` (module-scope `Map`, prunes expired keys, fails closed when full), `createRateLimiter(store, cfg, now)` with `day:<YYYY-MM-DD UTC>` and `client:<id or "anonymous">:<window>` keys incremented together or not at all. A module comment records that counters are best-effort, reset on cold start, and are not shared between instances.
    - Test with an injected clock: the daily cap stops at 8 and resets at 00:00 UTC; the per-client limit and window; a full client bucket does not consume the daily cap; missing client IDs share one bucket; a full store fails closed.
    - _Requirements: 8.4, 8.5, 8.6_
  - [x] 8.4 Implement `api/_lib/ledger-memo.ts` and `api/_lib/request.ts` with an example test `api/_lib/request.test.ts`
    - `getLedger(caseId)`: module-scope `Map` filled on first use with `runCase('case-1', CASE_1_DEFAULT_SEED).ledger`, reused across requests.
    - `parseNarrateBody`: 405 for non-POST; 400 for a non-JSON content type; 413 over 4096 bytes (header or streamed body); 400 for invalid JSON or any key-set, type, range, or size violation listed in the design; `accusation.cursor` may exceed `cursor`.
    - Test: each rejection path with its status and generic message; a valid body with and without `accusation`; `getLedger` returns the same object on repeated calls.
    - _Requirements: 8.2, 8.3_
  - [x] 8.5 Implement `api/_lib/log.ts`
    - `logLine(record)` writes one `JSON.stringify` line from the design's allow-listed record type (`evt`, `status`, `source`, `outcome`, `attempts`, `failedChecks`, `latencyMs`); the type cannot express a key, prompt, question, raw output, token, error message, or client address.
    - _Requirements: 8.11_
  - [x] 8.6 Implement `api/_lib/handler.ts` and `api/narrate.ts`
    - `handleNarrate(request, ctx)` per the design's steps 1–8: parse; memoized ledger; verdict null without running the Checker when `accusation` is absent or `accusation.cursor > cursor`, else `check()` (input error → 400); provider created once per instance only when `NARRATE_LIVE === 'on'` and the key is set; `acquireLiveCall = () => liveOn && provider !== null && limiter.acquire(clientId)`; `narrate()` with the parsed committed cache; body from `toNarrationBody` (only `kind, witness, cursor, claims, unsupported, source`); `Cache-Control: no-store`; unexpected exceptions → 200 template for a valid request, else 400, never a stack trace; one log line per request.
    - `api/narrate.ts`: `export async function POST(request: Request)` delegating to `handleNarrate` with `hostClientId(request)` (first `x-forwarded-for` hop) and `process.env`.
    - _Requirements: 8.1, 8.3, 8.7, 8.8, 8.9, 8.10, 8.11_
  - [x] 8.7 Example tests in `api/_lib/handler.test.ts`
    - Req 8.15: default seed, `H3-jam`, pins {`EV-SPD-015610`, `EV-SPD-015611`, `EV-STS-015620-B1`}, `accusation.cursor` 380, Fake scripted with "The belt slowed because it was held." citing `EV-SPD-015611`, `NARRATE_LIVE=on`. At 375: status 200, recorded verdict null, the claim rejected by check 5, no body field about the accusation. At 380 and 381: recorded verdict `{ hypothesis: 'H3-jam', verdict: 'supported' }`, claim served with `source: 'live'`.
    - Limit reached, provider throwing, both attempts rejected, live off, and no key each return 200 with a body of the same key set and a `cache` or `template` source. Response bodies contain only Narration fields. Log lines contain the source, outcome, latency, and failed check numbers and no question text.
    - _Requirements: 8.2, 8.3, 8.7, 8.9, 8.10, 8.11, 8.15_
  - [x] 8.8 Sentinel-key tests in `api/_lib/handler.test.ts` and `api/_lib/gemini-provider.test.ts`
    - Set `GEMINI_API_KEY = 'AIza' + 'S'.repeat(35)`; inject a provider that throws `new Error(sentinel)` and a Gemini provider whose fetch echoes the key in a 500 body; capture every log line and response body for valid, invalid, and failing requests; assert the sentinel appears nowhere.
    - _Requirements: 4.11, 8.10, 8.11, 8.12_
  - [x] 8.9 Implement `scripts/check-bundle.ts` and append it to `build`
    - Scan every file under `dist/` and exit 1 if any contains `GEMINI_API_KEY` or `@google/genai`; print only file names. Change `build` to `tsc -p tsconfig.app.json --noEmit && vite build && tsx scripts/check-bundle.ts`.
    - Together with the lint ban from task 1.4 (proved in task 1.5), this enforces that no `src/` module imports the Gemini provider or the SDK.
    - _Requirements: 8.13_
  - [x] 8.10 Checkpoint: run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`; all pass
    - _Requirements: 1.8, 1.9, 8.13_

- [x] 9. Cache builder and the initial testimony cache
  - [x] 9.1 Implement `scripts/lib/args.ts` and `scripts/lib/select-provider.ts` with an example test `scripts/lib/select-provider.test.ts`
    - `args.ts` parses `--provider=live|fake`, `--max-calls`, `--out`, `--concurrency`; unknown flags are errors.
    - `select-provider.ts` returns the Fake provider for `fake`, the Gemini provider for `live` (key required; missing key → a `ProviderError('config')` that the caller turns into exit 2 with "GEMINI_API_KEY is not set."), and for the eval's auto mode live only when the key is set.
    - _Requirements: 9.1, 9.2, 10.4_
  - [x] 9.2 Implement `buildTestimonyCache` in `scripts/lib/cache-builder.ts`
    - Steps 1–8 from the design: default ledger and `ledgerDigest` via `node:crypto`; keys witness × bucket × cacheable intent, skipping witnesses silent at `bucketStart` (540 keys); inputs at `cursor = bucketStart`, no pins, no verdict; grouping of equal inputs ignoring `cursorTime`, generated at the earliest start; print planned calls and abort without writing when they exceed `--max-calls` (default 2 × keys), and stop when total calls reach it; validate each group's answer at every key under Requirement 6.6 conditions, regenerate once with `previousRejection`, skip and list keys after a second rejection; write sorted JSON to `<out>.tmp` and rename only after the run completes; the file holds only metadata and validated responses; print the summary (calls, accepted, skipped keys, rejections per check, model, prompt version).
    - _Requirements: 6.3, 9.3, 9.4, 9.5, 9.6, 9.7_
  - [x] 9.3 Create the CLI `scripts/build-testimony-cache.ts` and the npm script
    - Wires `args.ts`, `select-provider.ts`, and `buildTestimonyCache`; exit codes 0 success, 1 over max calls, 2 missing key. Add `"cache:testimony": "tsx scripts/build-testimony-cache.ts"` to `package.json`.
    - _Requirements: 9.1, 9.2_
  - [x] 9.4 Example tests in `scripts/lib/cache-builder.test.ts`
    - Run with the Fake provider into a temp directory: the output passes `parseTestimonyCache` (Req 6.3), every entry passes the Req 6.6 checks, and `ledgerDigest` matches the current default ledger (Req 6.7); the file contains no `AIza` pattern, prompt text, or env value.
    - A Fake scripted to fail twice for one group produces a summary listing that group's keys and an output without them; `--max-calls` below the planned count exits 1 and leaves the target untouched; live with no key exits 2 before any call.
    - _Requirements: 6.6, 6.7, 9.2, 9.4, 9.5, 9.6, 9.7, 9.8_
  - [x] 9.5 Build and commit the initial `src/data/cases/case-1/testimony-cache.json` with `npm run cache:testimony -- --provider=fake`
    - Replaces the placeholder from task 7.4 (`model` becomes the Fake provider's model name). Review the run summary: no skipped keys expected. Run `src/engine/narrator/cache-file.test.ts` against the new file. A later paid live build (`npm run cache:testimony`) replaces this file; that run is outside this task list.
    - _Requirements: 6.3, 6.6, 6.7, 9.1, 9.6_
  - [x] 9.6 Checkpoint: run `npm run typecheck`, `npm run lint`, and `npm test`; all pass
    - _Requirements: 1.8, 1.9_

- [x] 10. Eval fixture and grounding evaluation
  - [x] 10.1 Implement `scripts/lib/eval-fixture.ts` with an example test `scripts/lib/eval-fixture.test.ts`
    - `EvalFixture`, `EvalQuestion`, and `parseEvalFixture` as in the design: schema fields, unique IDs `Q01`–`Q20`, cursor integer in [0, 900], text 1–200 characters, pins visible at `cursor`, `baitTarget` iff `baited`, exactly 20 questions, exactly 5 baited, all 7 witnesses present and each not silent at its cursor.
    - Test: the committed fixture parses; mutations (19 questions, 6 baited, a missing witness, a future pin, The Night Watch at 300, a baited question without `baitTarget`) are each rejected.
    - _Requirements: 10.1, 10.2, 10.3_
  - [x] 10.2 Write `src/data/cases/case-1/eval-questions.json`
    - 20 questions: the five baited ones from the design (Q16–Q20) and 15 others covering every witness and every intent, including one at cursor 420 with the supported H3 accusation (pins `EV-SPD-015610`, `EV-SPD-015611`, `EV-STS-015620-B1`).
    - _Requirements: 10.1, 10.2_
  - [x] 10.3 Implement `scripts/lib/citations.ts` with an example test `scripts/lib/citations.test.ts`
    - Independent Citation_Violation computation (checks 1–3) from the ledger at the question's cursor and pins, using a lenient JSON parse and no import of `validator.ts`; unparseable output yields no citation violation.
    - Test: uncited claim, unknown ID, future ID, another witness's unpinned ID, and a clean response.
    - _Requirements: 10.6_
  - [x] 10.4 Implement `scripts/lib/grounding-eval.ts`, the CLI `scripts/eval-grounding.ts`, and the report directory
    - Flow steps 1–5 from the design: fixture first (exit 1 before creating a provider); provider by flag, else live when the key is set, else fake; per question the verdict from `check()` at `cursor`, `narrate()` with `cache: null`, `acquireLiveCall: () => true`, and an `observer` collecting every attempt; at most 40 calls, printed and asserted; Citation_Violations over every attempt and every served Narration; exit 1 on any violation.
    - Report to stdout and `.eval-reports/grounding-<timestamp>.md`: provider, model, prompt version, call count, rejections per check; for each baited question the text, cursor, bait target, served claims with each cited ID and its summary, `unsupported`, source tier, validator rejections, a blank `Reviewer verdict:` line, and the criterion "at most 1 unsupported claim across the 5 baited questions". The report notes that check 5 is lexical and paraphrases are judged in this review. No env values.
    - Add `/.eval-reports/` to `.gitignore`. The existing `eval:grounding` script already points at `scripts/eval-grounding.ts`.
    - _Requirements: 5.12, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9_
  - [x] 10.5 Example tests in `scripts/lib/grounding-eval.test.ts`
    - A Fake scripted to cite `EV-SPD-999999` gives a non-zero exit; the default Fake gives exit 0 with at most 40 calls; an invalid fixture exits 1 and creates no provider; the report contains every baited question, the reviewer line, and no `AIza` pattern.
    - _Requirements: 10.3, 10.5, 10.7, 10.10_
  - [x] 10.6 Checkpoint: run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run eval:grounding -- --provider=fake`; all pass
    - _Requirements: 1.8, 1.9, 10.4, 10.7_

- [x] 11. Final verification
  - [x] 11.1 Add the offline scenario test `src/engine/case-1.scenario.test.ts`
    - `tech.md` defines `test:scenario` as replaying each case and checking the ledger and verdicts. On the default seed, with no provider and the committed cache: the checker oracles from Requirement 2.16; Reveal at 900 with all six steps; and for every witness at every bucket start, `narrate()` returns either `silent` (The Night Watch before 340 only) or a testimony Narration that passes the validator. This shows the case is solvable with the model off.
    - _Requirements: 2.16, 3.14, 7.8_
  - [x] 11.2 Run the full gate and review coverage
    - `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:scenario`, `npm run build` (including `check-bundle`), and `npm run eval:grounding -- --provider=fake` all pass.
    - Confirm each requirement and property in the tables below has a passing test, then mark the spec complete.
    - _Requirements: 1.9, 8.13, 10.7_

- [x] 12. Barrel exports for `investigation-ui` (investigation-ui requirements D2)
  - [x] 12.1 Append the export-only lines to `src/engine/index.ts`: `CASE_1_ENGINE`, `WITNESSES`, `WITNESS_NAMES`, `SIGNALS_BY_WITNESS`, `QUESTION_INTENTS`, `formatValue`, `wallClock`, `effectiveVerdict`. No behaviour, type or test expectation changes.

## Correctness property coverage

| Property | Task |
|---|---|
| P1, P2 | 2.7 |
| P3, P4 | 2.8 |
| P5, P6 | 2.9 |
| P7 | 3.4 |
| P8, P9 | 3.5 |
| P10 | 6.5 (builder), 7.8 (narrate) |
| P11 | 6.5 |
| P12, P13 | 5.4 |
| P14 | 5.5 |
| P15 | 4.3 |
| P16 | 7.3 |
| P17, P18 | 7.8 |
| P19 | 4.9 |
| P20 | 4.7 |

## Requirement coverage

| Requirement | Tasks |
|---|---|
| 1.1 | 2.1, 2.6 |
| 1.2 | 2.6, 2.7 |
| 1.3 | 2.2 |
| 1.4 | 2.1, 2.6, 2.10 |
| 1.5 | 2.6, 2.10 |
| 1.6 | 2.6, 2.7 |
| 1.7 | 2.6, 2.10 |
| 1.8 | 2.6, checkpoints 2.11–9.6 |
| 1.9 | 1.4, 1.5, 1.7, checkpoints, 11.2 |
| 1.10 | 2.7 |
| 1.11 | 2.7 |
| 2.1 | 2.2, 2.3 |
| 2.2 | 2.2, 2.3 |
| 2.3 | 2.3 |
| 2.4 | 2.3 |
| 2.5 | 2.4 |
| 2.6 | 2.4 |
| 2.7 | 2.4 |
| 2.8 | 2.2, 2.5 |
| 2.9 | 2.5 |
| 2.10 | 2.5 |
| 2.11 | 2.5, 2.8 |
| 2.12 | 2.8 |
| 2.13 | 2.8 |
| 2.14 | 2.9 |
| 2.15 | 2.9 |
| 2.16 | 2.10, 11.1 |
| 3.1 | 3.1, 3.4 |
| 3.2 | 3.1, 3.4 |
| 3.3 | 3.2 |
| 3.4 | 3.2, 3.3 |
| 3.5 | 3.3 |
| 3.6 | 3.1, 3.3 |
| 3.7 | 3.1 |
| 3.8 | 3.1, 3.3 |
| 3.9 | 3.1, 3.5 |
| 3.10 | 5.6 |
| 3.11 | 3.4 |
| 3.12 | 3.5 |
| 3.13 | 3.5 |
| 3.14 | 3.3, 11.1 |
| 4.1 | 4.4, 6.1, 6.2, 6.3, 6.5 |
| 4.2 | 6.2, 6.3, 6.5 |
| 4.3 | 6.4 |
| 4.4 | 6.2, 6.3 |
| 4.5 | 6.2, 6.3, 6.6 |
| 4.6 | 6.6, 6.7 |
| 4.7 | 6.6, 6.7 |
| 4.8 | 7.5 |
| 4.9 | 1.1, 8.2 |
| 4.10 | 1.2, 1.4, 1.5, 8.2 |
| 4.11 | 8.2, 8.8 |
| 4.12 | 7.5 |
| 4.13 | 6.5, 7.8 |
| 4.14 | 6.3, 6.5 |
| 5.1 | 4.5 |
| 5.2 | 4.5, 5.2, 5.3, 5.4 |
| 5.3 | 4.4, 5.1, 5.5 |
| 5.4 | 5.1 |
| 5.5 | 4.6, 4.7 |
| 5.6 | 4.6 |
| 5.7 | 5.2 |
| 5.8 | 5.4 |
| 5.9 | 5.4 |
| 5.10 | 5.5 |
| 5.11 | 5.3 |
| 5.12 | 4.6, 5.3, 10.4 |
| 6.1 | 4.8, 4.9 |
| 6.2 | 4.1, 4.2, 4.3 |
| 6.3 | 7.4, 9.2, 9.5 |
| 6.4 | 7.4, 7.6 |
| 6.5 | 7.6, 7.7 |
| 6.6 | 7.4, 9.4, 9.5 |
| 6.7 | 7.4, 9.4, 9.5 |
| 6.8 | 7.4, 7.6, 7.7 |
| 6.9 | 4.2, 4.3 |
| 7.1 | 6.1, 7.6 |
| 7.2 | 7.6, 7.7 |
| 7.3 | 7.6, 7.7, 7.8 |
| 7.4 | 7.1, 7.2, 7.3 |
| 7.5 | 7.1, 7.2, 7.3 |
| 7.6 | 7.6, 7.7, 7.8 |
| 7.7 | 7.6, 7.8, 7.9 |
| 7.8 | 7.3, 11.1 |
| 7.9 | 7.8 |
| 7.10 | 7.8 |
| 8.1 | 1.3, 8.6 |
| 8.2 | 8.4, 8.7 |
| 8.3 | 8.4, 8.6, 8.7 |
| 8.4 | 8.1, 8.3 |
| 8.5 | 8.3 |
| 8.6 | 8.3 |
| 8.7 | 8.1, 8.6, 8.7 |
| 8.8 | 8.1, 8.6 |
| 8.9 | 8.6, 8.7 |
| 8.10 | 8.6, 8.7, 8.8 |
| 8.11 | 8.5, 8.6, 8.7, 8.8 |
| 8.12 | 8.8 |
| 8.13 | 1.4, 1.5, 8.9, 8.10, 11.2 |
| 8.14 | 1.6 |
| 8.15 | 8.7 |
| 9.1 | 9.1, 9.3, 9.5 |
| 9.2 | 9.1, 9.3, 9.4 |
| 9.3 | 9.2 |
| 9.4 | 9.2, 9.4 |
| 9.5 | 9.2, 9.4 |
| 9.6 | 9.2, 9.4, 9.5 |
| 9.7 | 9.2, 9.4 |
| 9.8 | 9.4 |
| 10.1 | 10.1, 10.2 |
| 10.2 | 10.1, 10.2 |
| 10.3 | 10.1, 10.4, 10.5 |
| 10.4 | 9.1, 10.4, 10.6 |
| 10.5 | 10.4, 10.5 |
| 10.6 | 10.3, 10.4 |
| 10.7 | 10.4, 10.5, 10.6, 11.2 |
| 10.8 | 10.4 |
| 10.9 | 10.4 |
| 10.10 | 10.5 |
