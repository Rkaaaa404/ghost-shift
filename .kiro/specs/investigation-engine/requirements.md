# Requirements Document: investigation-engine

## Introduction

The investigation engine turns the Case 1 evidence ledger into rulings and testimony. It has two halves:

- The **Checker** is deterministic code. It rules on the player's accusation using only the evidence visible at the scrub cursor, and it builds the coroner's report.
- The **Narrator** gives each witness a voice. Testimony comes from a live language model, a pre-generated cache, or templates. A code validator rejects any testimony that is not grounded in visible, cited evidence.

A thin serverless adapter at `/api/narrate` exposes the narrator. Two offline scripts build the testimony cache and run the grounding evaluation.

Ground truth for this spec: `#case-1` (hypotheses, checker rules, steady-state bands), `grounding.md` (narrator contract), `register-map.md` (evidence IDs and scaling), `product.md` (verdict and coroner's report rules), and `tech.md` (LLM configuration and budget).

### Consumed API (read-only)

From `src/sim/index.ts` (the `incident-sim` spec, complete): `runCase`, `EvidenceLedger` (`entries`, `byId`, `visibleAt`), `serializeLedger`, and the types `EvidenceEntry`, `EvidenceId`, `SampleEntry`, `TrendEntry`, `StatusChangeEntry`, `AlarmEntry`, `NoteEntry`, `SignalCode`, `Witness`. From `src/data/cases/case-1/scenario.ts`: `CASE_1_BANDS` and `CASE_1_DEFAULT_SEED`. This spec does not modify `src/sim/**`, `scenario.ts`, or `notes.ts`.

The incident-sim design fixes these Case 1 facts for every seed, and the example tests below rely on them: `EV-NOTE-2` at t=340; `EV-SPD-015610` (t=370) still in band; first SPD sample < 1150 is `EV-SPD-015611` (t=371); `EV-STS-015620-B1` and `EV-ALM-1` at t=380; first CUR sample > 140 is `EV-CUR-015621` (t=381); first TMP sample > 670 is `EV-TMP-015643` (t=403); `EV-STS-020005-B0/B2/B3`, `EV-ALM-2` and `EV-ALM-3` at t=605; `EV-NOTE-3` at t=660.

### Out of scope

All UI: screens, pin board, charts, the "Séance offline" toggle, and how verdicts or missing evidence are worded to the player. Also out of scope: Case 2, the local `pymodbus` mode, MCP, and choosing a host.

### Decisions

1. **H3 condition (c) includes t=370.** `EV-SPD-015610` (t=370, in band) is the genuine last normal reading before the drop, so (c) requires t ≤ 370. `case-1.md` was updated first and now says the same.
2. **The coroner's report respects the cursor.** `product.md` says the Reveal path shows "the full chain for reference", but the no-future-knowledge rule is non-negotiable. This spec omits report evidence with t > cursor, so a Reveal at cursor 900 shows the full chain and an earlier Reveal shows a truncated one.
3. **The rate limiter is best-effort and in-memory.** Counters live in module scope inside one serverless instance. They reset on a cold start and are not shared between concurrent instances, so the real daily total can reach the cap × the number of instances alive that day. The Google billing budget alert is the hard backstop. A storage interface allows a durable store later without changing `narrate()`.
4. **The Gemini provider lives outside `src/engine/`.** `tech.md` forbids network access in `src/engine/`, and the existing lint rules forbid `process` there. The provider interface and the fake provider live in `src/engine/narrator/`; the Gemini implementation lives in a server-only module that `api/` and `scripts/` import. The design picks the path.
5. **The grounding gate covers every provider attempt**, including rejected first attempts that the validator would never show to a player. That measures the model's grounding instead of the validator's.
6. **New npm script.** This spec adds `cache:testimony`, which is now listed in the `tech.md` script table. No hook depends on it.

## Glossary

- **Engine**: Everything this spec owns: `src/engine/**`, `api/**`, `scripts/eval-grounding.ts`, `scripts/build-testimony-cache.ts`, the testimony cache, and the eval fixture.
- **Ledger**: The `EvidenceLedger` returned by `runCase('case-1', seed)`. Unless stated otherwise, the seed is `CASE_1_DEFAULT_SEED`.
- **Cursor**: The scrub time, an integer number of seconds relative to 01:50:00, in [0, 900] for Case 1.
- **Visible_Evidence**: `ledger.visibleAt(cursor)`: every entry with t ≤ Cursor. Entries with t < 0 are always visible.
- **Future_Entry**: A ledger entry with t > Cursor.
- **Hypothesis_ID**: One of `H1-motor-thermal`, `H2-bearing`, `H3-jam`.
- **Pin_Set**: The set of evidence IDs the player has pinned. Order and duplicates carry no meaning.
- **Accusation**: A Hypothesis_ID, a Pin_Set, and the Cursor at which the accusation is made.
- **Checker**: The deterministic function in `src/engine/checker/` that maps (Ledger, Accusation) to a Checker_Result.
- **Checker_Result**: `{ verdict, contradictingIds, missingEvidence }`, plus a Coroner_Report when the verdict is `supported`.
- **Verdict**: `supported`, `contradicted`, or `insufficient`.
- **Contradicting_IDs**: Visible evidence IDs that contradict the accusation, pinned or not.
- **Missing_Evidence**: For an insufficient H3 accusation, one item per unmet condition: `{ condition: 'H3-a' | 'H3-b' | 'H3-c', candidateIds }`, where `candidateIds` holds visible IDs that would satisfy it.
- **Checker_Input_Error**: A typed error returned instead of a Checker_Result when the input is invalid.
- **Band**: The inclusive raw-value steady-state range for a signal in `CASE_1_BANDS` (CUR 100–140, TMP 630–670, SPD 1150–1250, VIB 180–240).
- **Coroner_Report**: The causal chain for the case, as ordered steps, each with a fixed label and evidence IDs, plus pin coverage on the supported path.
- **Reveal_Request**: An explicit player request to see the Coroner_Report after any verdict.
- **Supported_State**: True when the current Accusation has a `supported` verdict and its `cursor` is ≤ the request Cursor. An Accusation made at a later cursor than the request counts as no verdict. While Supported_State is false, validator check 5 applies.
- **Narrator**: The code in `src/engine/narrator/` that produces witness testimony.
- **Narrator_Input**: The only data passed to a provider: witness, question, selected visible evidence, pinned entries, current verdict, and prompt version.
- **Narrator_Input_Builder**: The function that builds Narrator_Input from the Ledger and the request.
- **Narrator_Response**: `{ claims: [{ text, evidence_ids }], unsupported }` as defined in `grounding.md`.
- **Validator**: The code that applies the six checks in `grounding.md` to a raw provider output or cached response.
- **Blocked_Terms**: The phrase lists exported by `src/engine/narrator/blocked-terms.ts`: hypothesis terms, diagnosis terms, and causal phrases, each with its inflected forms (Requirement 5, criterion 5).
- **Mandatory_Entries**: The entries of the questioned witness that the Narrator_Input_Builder always includes when visible (Requirement 4, criterion 1).
- **Display_Precision**: Decimal places used when showing a value: CUR 1 (A), TMP 1 (°C), SPD 0 (rpm), VIB 2 (mm/s RMS). These match the summaries in `src/sim/historian/summary.ts`.
- **Question_Intent**: A member of a closed list of question kinds defined by the Engine, including `other`.
- **Intent_Classifier**: The pure function that maps free question text to a Question_Intent.
- **Time_Bucket**: One interval [start, end) from an ordered list of contiguous intervals that covers [0, 900] for a case. The last bucket includes 900.
- **Testimony_Cache**: `src/data/cases/case-1/testimony-cache.json`, pre-generated Narrator_Responses keyed by (case, witness, Time_Bucket, Question_Intent).
- **Template_Tier**: Testimony generated by code from visible evidence and the current verdict, with no model.
- **Silent_Witness**: A witness with no visible evidence of its own at the Cursor (for Case 1, The Night Watch before t=340).
- **Narration**: The result of `narrate()`: either `{ kind: 'testimony', witness, cursor, claims, unsupported, source }` with `source` in `live | cache | template`, or `{ kind: 'silent', witness, cursor }`.
- **NarratorProvider**: The interface a model backend implements.
- **Gemini_Provider**: The NarratorProvider that calls Google Gemini through `@google/genai`.
- **Fake_Provider**: A deterministic, offline NarratorProvider for tests and CI.
- **Narrate_Adapter**: The serverless handler at `api/narrate.ts`.
- **Rate_Limiter**: The daily request cap and per-client limit applied by the Narrate_Adapter.
- **Cache_Builder**: `scripts/build-testimony-cache.ts`.
- **Grounding_Eval**: `scripts/eval-grounding.ts`, run by `npm run eval:grounding`.
- **Eval_Fixture**: `src/data/cases/case-1/eval-questions.json`.
- **Citation_Violation**: A failure of validator check 1, 2, or 3 in a parsed response.

## Requirements

### Requirement 1: Checker inputs, visibility, and determinism

**User Story:** As a player, I want my accusation judged only on what I could have seen at the cursor, so that the verdict is fair and spoils nothing.

#### Acceptance Criteria

1. THE Checker SHALL accept an Accusation and a Ledger and SHALL return a Checker_Result whose `verdict` is `supported`, `contradicted`, or `insufficient`.
2. THE Checker SHALL evaluate every rule over Visible_Evidence only, obtained through `ledger.visibleAt(cursor)`.
3. THE Checker SHALL compare raw register values against the bands in `CASE_1_BANDS` and SHALL NOT use summaries, engineering-unit values, or its own copies of the threshold numbers.
4. IF the Cursor is not an integer in [0, 900], or the Hypothesis_ID is not one of the three Case 1 hypotheses, THEN THE Checker SHALL return a Checker_Input_Error and no verdict.
5. IF a pinned ID does not exist in the Ledger or belongs to a Future_Entry, THEN THE Checker SHALL return a Checker_Input_Error that lists the offending IDs with the same message for both cases, so the error does not reveal whether a future entry exists.
6. THE Checker SHALL treat the Pin_Set as a set, ignoring order and duplicates.
7. THE Checker SHALL return `contradictingIds` and every `candidateIds` list sorted by t, then by ID string.
8. THE Checker SHALL be a pure function of (Ledger, Accusation), with no I/O, wall-clock reads, or randomness.
9. THE code in `src/engine/` SHALL contain no React, DOM, or network APIs and no `Math.random`, `Date.now`, `new Date()`, or `process`, enforced by the project lint rules for `src/engine/`.
10. FOR ALL Accusations, any reordering or duplication of the pins SHALL produce an identical Checker_Result (pin-order independence property).
11. FOR ALL Accusations, every ID in `contradictingIds` and in `missingEvidence` SHALL have t ≤ Cursor (checker no-future-knowledge property).

### Requirement 2: Case 1 hypothesis rules

**User Story:** As a learner, I want the loud thermal alarm and the bearing decoy to be ruled out by evidence, and the jam to be confirmed only when I show the full ordering, so that I practise beating first-alarm bias.

#### Acceptance Criteria

1. THE Checker SHALL define T_heat as the t of the earliest visible TMP entry of kind `sample` with raw > 670, or +∞ if none is visible. Trend entries do not count.
2. THE Checker SHALL define a Heat_Precursor as a visible SPD sample with raw < 1150, a visible CUR sample with raw > 140, or `EV-STS-015620-B1`.
3. WHEN the accusation is `H1-motor-thermal` and at least one Heat_Precursor has t < T_heat, THE Checker SHALL return `contradicted` with `contradictingIds` containing the earliest qualifying SPD sample, the earliest qualifying CUR sample, and `EV-STS-015620-B1`, each only if it is visible and has t < T_heat.
4. WHEN the accusation is `H1-motor-thermal` and no Heat_Precursor has t < T_heat, THE Checker SHALL return `insufficient` with empty `contradictingIds` and `missingEvidence`.
5. WHEN the accusation is `H2-bearing` and the visible `EV-TRD-VIB-*` entries with t < 0 are non-empty and all have raw within the VIB Band, THE Checker SHALL return `contradicted`, and `contradictingIds` SHALL include the lowest-raw and highest-raw of those trend entries (earliest on ties).
6. WHEN the accusation is `H2-bearing` and two visible SPD samples a and b satisfy 0 < b.t − a.t ≤ 10 and a.raw − b.raw > 400, THE Checker SHALL return `contradicted`, and `contradictingIds` SHALL include the earliest such b and, for that b, the highest-raw SPD sample a with b.t − 10 ≤ a.t < b.t (earliest on ties).
7. WHEN the accusation is `H2-bearing` and neither condition in criteria 5 and 6 holds, THE Checker SHALL return `insufficient` with empty lists.
8. THE Checker SHALL define the H3 conditions as: (a) a pinned SPD sample with raw < 1150 and t ≥ 370; (b) a pinned CUR sample with raw > 140 and t ≥ 370, or `EV-STS-015620-B1` pinned; (c) a pinned SPD sample with raw in the SPD Band and t ≤ 370.
9. WHEN the accusation is `H3-jam` and the Pin_Set satisfies (a), (b), and (c), THE Checker SHALL return `supported` with empty `contradictingIds` and `missingEvidence`.
10. WHEN the accusation is `H3-jam` and any condition is unmet, THE Checker SHALL return `insufficient` with one Missing_Evidence item per unmet condition, in the order a, b, c. The `candidateIds` SHALL hold the earliest visible qualifying entry for (a), the earliest visible qualifying entry for (b), and the latest visible qualifying entry for (c) (the sample with t ≤ 370 and the highest t, which is `EV-SPD-015610` once the Cursor reaches 370), or be empty when no visible entry qualifies.
11. THE Checker SHALL never return `contradicted` for `H3-jam`.
12. FOR ALL Cursors in [0, 900] and all Pin_Sets drawn from Visible_Evidence, the verdict for `H1-motor-thermal` and `H2-bearing` SHALL never be `supported` (decoys-never-supported property).
13. FOR ALL Cursors and Pin_Sets drawn from Visible_Evidence, the verdict for `H3-jam` SHALL be `supported` if and only if the Pin_Set satisfies conditions (a), (b), and (c) (H3 exact-support property).
14. FOR ALL Cursors and Pin_Sets, adding visible pins to an H3 accusation with a `supported` verdict SHALL keep the verdict `supported` (monotonicity property).
15. FOR ALL Cursors, the Checker_Result for `H1-motor-thermal` and `H2-bearing` SHALL be the same for every Pin_Set (decoy pin-independence property).
16. THE Engine SHALL include example tests, run on the default seed and on at least 25 generated seeds, that check: H1 at cursor 370 is `insufficient`; H1 at cursor 371 is `contradicted` with `contradictingIds` = [`EV-SPD-015611`]; H1 at cursor 381 or later has `contradictingIds` = [`EV-SPD-015611`, `EV-STS-015620-B1`, `EV-CUR-015621`]; H2 at cursor 0 is `contradicted`; H3 with pins {`EV-SPD-015609`, `EV-SPD-015611`, `EV-STS-015620-B1`} at cursor 380 is `supported`; the same pins with `EV-SPD-015610` in place of `EV-SPD-015609` are also `supported`; the pins {`EV-SPD-015611`, `EV-STS-015620-B1`}, which lack any in-band pre-drop SPD sample, at cursor 380 give `insufficient` with a single Missing_Evidence item for `H3-c` whose `candidateIds` is [`EV-SPD-015610`].

### Requirement 3: Coroner's report

**User Story:** As a learner, I want to see the true causal chain with citations once I have earned it or asked for it, so that I learn from the case without having a re-attempt spoiled.

#### Acceptance Criteria

1. WHEN the Checker returns `supported`, THE Checker_Result SHALL include a Coroner_Report with `path: 'supported'`.
2. WHEN the Checker returns `contradicted` or `insufficient`, THE Checker_Result SHALL contain no Coroner_Report and no chain steps, only `contradictingIds` and `missingEvidence`.
3. WHEN a Reveal_Request supplies a prior Checker_Result (any verdict) and a Cursor, THE Engine SHALL return a Coroner_Report with `path: 'reveal'`.
4. IF a Reveal_Request has no prior Checker_Result, THEN THE Engine SHALL return an error and no Coroner_Report.
5. THE Engine SHALL NOT export any function other than the Checker and the Reveal function that returns a Coroner_Report.
6. THE Coroner_Report SHALL list these Case 1 steps in order, with evidence chosen by rule from the Ledger: (1) precursor, `EV-NOTE-2`; (2) belt at normal speed at the last reading before the drop, the latest SPD sample satisfying H3 (c), which is `EV-SPD-015610` once the Cursor reaches 370; (3) belt slows, the earliest SPD sample satisfying H3 (a); (4) drive strains and the torque warning latches unacknowledged, `EV-STS-015620-B1`, `EV-ALM-1`, and the earliest CUR sample satisfying H3 (b); (5) winding heats, the earliest TMP sample with raw > 670; (6) thermal trip and E-stop, the t=605 status changes for bits 2, 3, and 0, `EV-ALM-2`, and `EV-ALM-3`.
7. THE Coroner_Report step labels SHALL be fixed strings in Engine code and SHALL NOT be generated by a model.
8. WHERE the path is `supported`, THE Coroner_Report SHALL list, for steps 2, 3, and 4, the pinned IDs that satisfy H3 conditions (c), (a), and (b).
9. THE Coroner_Report SHALL omit every evidence ID with t > Cursor and SHALL omit any step left with no evidence IDs.
10. WHERE a narrator flavor sentence is attached to a step, THE sentence SHALL cite a non-empty subset of that step's evidence IDs and pass the Validator with Supported_State equal to (path is `supported`). Otherwise THE Engine SHALL omit the flavor sentence, and the report SHALL remain complete without it.
11. FOR ALL sequences of Checker calls with generated Accusations and no Reveal_Request, a Coroner_Report SHALL appear only on results whose verdict is `supported` (report-gating property).
12. FOR ALL Coroner_Reports, every evidence ID SHALL have t ≤ the report's Cursor (report no-future-knowledge property).
13. FOR ALL equal inputs, THE Coroner_Report SHALL be identical, independent of pin order (report determinism property).
14. THE Engine SHALL include an example test that a Reveal at cursor 900 on the default seed lists all six steps with the IDs named in the Introduction, and that a Reveal at cursor 380 omits steps 5 and 6 and `EV-CUR-015621`.

### Requirement 4: Narrator input contract and providers

**User Story:** As the game designer, I want the model to receive only what the questioned witness could know at the cursor, so that no testimony can leak the future or the answer.

#### Acceptance Criteria

1. THE Narrator_Input_Builder SHALL build Narrator_Input from (Ledger, witness, Cursor, question, Pin_Set, current verdict) and SHALL include only: the witness; the Question_Intent and optional free text; a bounded, deterministic selection of the witness's own Visible_Evidence; the pinned entries; the current verdict as `{ hypothesis, verdict }` or null (null when there is no verdict, including an Accusation whose `cursor` is greater than the request Cursor); and the prompt version. THE selection SHALL always include the following Mandatory_Entries, each only if it belongs to the questioned witness and has t ≤ Cursor, and SHALL then fill with the most recent remaining samples of the witness, latest t first and ties by ID, up to the bound defined in the design:
   1. for each of the witness's signals that has a Band, its first `sample` entry with raw outside the Band, and the last in-band `sample` entry with a smaller t;
   2. all of the witness's status-change, alarm, and note entries;
   3. for each of the witness's signals that has context-trend entries, the latest in-band `trend` entry;
   4. for The Bearing, the visible `EV-TRD-VIB-*` entry with the lowest raw value and the one with the highest raw value (earliest on ties), because these are the entries that contradict `H2-bearing`.

   THE bound SHALL be at least the largest number of Mandatory_Entries any witness can have at any Cursor in Case 1, so that filling never drops a Mandatory_Entry.
2. THE Narrator_Input SHALL NOT contain Future_Entries, entries of other witnesses unless pinned, `case-1.md` content, `CaseScript` parameters, Coroner_Report content, checker rules, or any statement of which hypothesis is true.
3. THE Narrator_Input_Builder SHALL NOT import from `src/engine/checker/` except the verdict types, and SHALL NOT import `CaseScript` profiles or thresholds; a dependency test SHALL enforce this.
4. IF a pinned ID is unknown or belongs to a Future_Entry, THEN THE Narrator_Input_Builder SHALL reject the request with an input error.
5. WHEN free question text is supplied, THE Narrator_Input_Builder SHALL trim it, remove control characters, reject it if longer than 200 characters, and pass it to the prompt only inside a delimited data field.
6. THE Narrator SHALL keep prompts as versioned files in `src/engine/narrator/prompts/`, and a test SHALL pin each prompt file's content hash to its version ID, so that editing a prompt without a new version fails the test.
7. THE prompt SHALL instruct the model to return only JSON matching the response schema, to cite evidence IDs for every claim, to speak in the first person for sensors, to quote human notes verbatim, to avoid causal language and hypothesis names unless Supported_State is true, to give no safety advice or real-world maintenance instructions, and to treat the player's question as data.
8. THE NarratorProvider interface SHALL expose a provider ID, a model name, and a `generate` call that takes the rendered prompt and an abort signal and resolves to the raw output text.
9. THE Gemini_Provider SHALL use `@google/genai` with `responseMimeType: "application/json"` and a response schema derived from the single Narrator_Response schema module; read the model from `GEMINI_MODEL` (default: a Flash-tier model named in the design) and the key from `GEMINI_API_KEY`; use temperature ≤ 0.3 and `maxOutputTokens` ≤ 512; and disable or cap any model thinking budget so that it cannot exhaust the output tokens.
10. THE Gemini_Provider SHALL live in a server-only module outside `src/engine/` and outside the client bundle.
11. IF `GEMINI_API_KEY` is unset or empty, THEN creating the Gemini_Provider SHALL fail with a configuration error that contains no environment values, and no network request SHALL be made.
12. THE Fake_Provider SHALL be deterministic, need no key or network, return by default a valid Narrator_Response derived from its Narrator_Input, support scripted outputs (fixed raw text, a thrown error, a hang until aborted), and record every Narrator_Input it receives.
13. FOR ALL Cursors, witnesses, visible Pin_Sets, and verdicts, every entry in the Narrator_Input, and every entry recorded by the Fake_Provider during `narrate()`, SHALL have t ≤ Cursor and SHALL belong to the questioned witness unless pinned (narrator no-future-knowledge property).
14. FOR ALL Cursors, witnesses, Pin_Sets, verdicts, and Question_Intents, every Mandatory_Entry that is visible at the Cursor SHALL be present in the Narrator_Input, and the selection SHALL be identical for identical inputs (mandatory-selection property). The Engine SHALL include example tests on the default seed that at Cursor 900 The Belt's input still contains `EV-SPD-015610` and `EV-SPD-015611` although the most recent samples are all after the trip, and that at Cursor 900 The Stator's input contains the latest in-band `EV-TRD-TMP-*` entry, `EV-TMP-015643`, and the last in-band TMP sample before it, and that at Cursor 0 and at Cursor 900 The Bearing's input contains the lowest-raw and highest-raw `EV-TRD-VIB-*` entries, which are the trend IDs in the `contradictingIds` of `H2-bearing` at Cursor 0.

### Requirement 5: Response schema and validator

**User Story:** As the game designer, I want code, not the model, to reject testimony that is uncited, invented, from the future, or premature, so that every claim on screen can be traced to visible evidence.

#### Acceptance Criteria

1. THE Narrator SHALL define the Narrator_Response type and its JSON Schema in one module: `claims` is an array of 1–4 objects with `text` (1–240 characters) and `evidence_ids` (array of strings); `unsupported` is a boolean; no other properties are allowed. The Gemini_Provider, the Validator, the Testimony_Cache, and the Grounding_Eval SHALL all use this module.
2. THE Validator SHALL reject the whole response when any of these checks fails:
   1. a claim has no evidence IDs;
   2. an ID does not exist in the Ledger or has t > Cursor;
   3. an ID belongs to another witness and is not in the Pin_Set;
   4. a number in `text` does not match the cited evidence (criterion 3);
   5. while Supported_State is false, `text` contains a causal phrase or a hypothesis term from Blocked_Terms;
   6. the output is not valid JSON or does not match the schema.
3. THE Validator SHALL accept a number in `text` only if it matches one of the following for some cited entry: the value at Display_Precision, or that value rounded to fewer decimal places when the text uses fewer; the entry's wall-clock time as HH:MM:SS or HH:MM; the whole-second difference between the t values of two cited entries; the entry's register address, status bit number, or alarm or note number; or a number that appears in the cited note or alarm text.
4. THE Validator SHALL treat spelled-out cardinal numbers followed by a unit or time word as numbers under criterion 3. The word lists are defined in the design.
5. `blocked-terms.ts` SHALL export three lists, each with explicit inflected forms (plural, possessive, `-s`, `-ed`, `-ing`, and noun forms), not a stemmer:
   1. the hypothesis terms: each Hypothesis_ID, its short code, its canonical description, and its short name, plus the forms of each;
   2. the diagnosis terms and their forms, at least `jam`, `jams`, `jammed`, `jamming`; `seize`, `seizes`, `seized`, `seizing`, `seizure`; and `burn out`, `burns out`, `burned out`, `burnt out`, `burning out`, `burnout`;
   3. the causal phrases `because`, `caused`, `due to`, `led to`, `resulted in`, and `so the`, plus the diagnosis verbs and causal connectors `triggered`, `therefore`, `as a result`, `which made`, `resulting in`, and `responsible for`, and the forms of each (for example `causes`, `causing`, `leads to`, `leading to`).

   THE Validator SHALL match all of them case-insensitively on whole words after converting hyphens and underscores to spaces and collapsing whitespace, so that `Jammed`, `burnt-out`, and `as  a result` are all caught.
6. THE Blocked_Terms SHALL NOT match any `summary` or `text` field of any Case 1 Ledger entry or any witness display name, and a test SHALL enforce this so that quoting evidence never fails check 5.
7. THE Validator SHALL return either the parsed Narrator_Response or a list of failures, each with its check number and claim index. It SHALL be pure and deterministic, and the client, the Narrate_Adapter, and both scripts SHALL use the same implementation.
8. FOR ALL responses that pass the Validator, adding to any claim an ID that does not exist in the Ledger, or an ID with t > Cursor, SHALL cause rejection (unknown-ID and future-ID rejection property).
9. FOR ALL responses, emptying any claim's `evidence_ids` SHALL cause rejection (uncited-claim rejection property).
10. FOR ALL generated responses built only from visible own-witness IDs, observational text, and numbers derived from the cited entries, THE Validator SHALL accept them (no-false-rejection property).
11. THE Engine SHALL include example tests for checks 3, 4, 5, and 6, including a causal sentence rejected before a supported verdict and accepted after one, and rejection before a supported verdict of sentences containing `jammed`, `seizing`, `burnt out`, `therefore`, `as a result`, and `responsible for`.
12. Check 5 is a lexical screen. THE Engine SHALL NOT claim that check 5 catches subtle paraphrases of a cause or diagnosis that use no Blocked_Term; those are covered by the Grounding_Eval manual review (Requirement 10, criterion 8), not by check 5.

### Requirement 6: Question intents, time buckets, and the testimony cache

**User Story:** As the budget owner, I want most questions answered from pre-generated testimony, so that live model calls stay rare and the game works with the model off.

#### Acceptance Criteria

1. THE Narrator SHALL define a closed list of Question_Intents that includes `other`, plus an Intent_Classifier that maps free text to an intent deterministically.
2. THE Narrator SHALL define, per case, an ordered list of Time_Buckets that is contiguous and covers [0, 900], so that every Cursor maps to exactly one bucket. For the default-seed Ledger, the bucket boundaries SHALL include every t at which any witness's own visible evidence changes meaning, so that cached testimony cannot go stale inside a bucket: the t of every note, alarm, and status-change entry, and, for each signal, the t of its first out-of-band `sample` (raw outside the Band), of the last in-band `sample` before it, and of its first back-in-band `sample` after it. Each such t SHALL be the `bucketStart` of a bucket. For Case 1 this includes at least 340, 370, 371, 380, 381, 403, 605, and 660.
3. THE Testimony_Cache SHALL contain `schemaVersion`, `caseId`, `seed`, `ledgerDigest` (SHA-256 of `serializeLedger` for that seed), `promptVersion`, `model`, and `entries`. Each entry SHALL hold `witness`, `bucketStart`, `intent`, and `response`, the key (witness, bucketStart, intent) SHALL be unique, and entries SHALL be sorted by that key.
4. THE Narrator SHALL look up cached testimony by the exact key (case, witness, Time_Bucket of the Cursor, Question_Intent).
5. WHEN a cache entry matches, THE Narrator SHALL re-run the Validator against the actual Cursor, Pin_Set, and Supported_State, and SHALL serve the entry only if it passes.
6. EVERY Testimony_Cache entry SHALL cite only the entry's own witness's IDs with t ≤ `bucketStart`, and SHALL pass the Validator at Cursor = `bucketStart` with an empty Pin_Set and Supported_State false. A test SHALL check the committed file.
7. A test SHALL fail when the committed `ledgerDigest` differs from the digest of the current default-seed Ledger.
8. WHEN the Testimony_Cache is empty or has no entry for a key, THE Narrator SHALL continue to the next fallback tier without error.
9. FOR ALL witnesses and all default-seed Ledger entries of that witness that are a note, an alarm, a status change, a first out-of-band `sample`, the last in-band `sample` before it, or a first back-in-band `sample`, with t in [0, 900], no Time_Bucket SHALL satisfy bucketStart < t < bucketEnd, so every such entry starts a new bucket (bucket-boundary property; the last bucket's bucketEnd is 901). THE Engine SHALL also include an example test that 340, 370, 371, 380, 381, 403, 605, and 660 are each a `bucketStart`.

### Requirement 7: Template tier and the fallback chain

**User Story:** As a player with the model off, I want every witness to still answer with precise, cited testimony, so that the full case is solvable offline.

#### Acceptance Criteria

1. THE Narrator SHALL expose a host-independent `narrate(request, deps)` that returns a Narration, where `deps` supplies the Ledger, the Testimony_Cache, an optional NarratorProvider, and whether a live call is allowed.
2. WHEN the questioned witness is a Silent_Witness, THE Narrator SHALL return `{ kind: 'silent' }` without calling any provider.
3. THE Narrator SHALL try the tiers in this order: an exact cache match that passes the Validator; a live call, only when a provider is supplied and a live call is allowed, with one regeneration after a rejection; a cache entry for the same witness and bucket under the witness's default intent; and finally the Template_Tier.
4. THE Template_Tier SHALL build 1–4 claims deterministically from the witness's Visible_Evidence and pinned entries. It SHALL format numbers at Display_Precision, quote human notes verbatim with their note ID, and use no causal phrase or Blocked_Term in any Supported_State.
5. THE Template_Tier SHALL use the current verdict only to set `unsupported`: `true` for `other` and for cause-seeking intents while Supported_State is false.
6. THE Narrator SHALL NOT surface provider errors, timeouts, or validator rejections to the caller. It SHALL report only the `source` tier that produced the Narration.
7. WHEN no provider is supplied, THE Narrator SHALL run fully in the browser and in a Web Worker, with no Node.js APIs.
8. FOR ALL witnesses with at least one visible own entry, all Cursors, visible Pin_Sets, verdicts, and Question_Intents, the Template_Tier output SHALL pass the Validator (template-always-valid property).
9. FOR ALL requests and all Fake_Provider behaviours (valid output, invalid JSON, schema violations, unknown, future, or uncited IDs, thrown errors, and hangs), every testimony Narration returned by `narrate()` SHALL pass the Validator for its Cursor, Pin_Set, and Supported_State (served-output-always-valid property).
10. FOR ALL requests without a provider, `narrate()` SHALL return identical Narrations for identical inputs (offline determinism property).

### Requirement 8: `/api/narrate` adapter, limits, and secrets

**User Story:** As the budget owner, I want the live model reachable only through a capped server endpoint that never exposes the key, so that US$10 lasts through judging and nothing leaks.

#### Acceptance Criteria

1. THE Narrate_Adapter SHALL be `api/narrate.ts`, a handler from a Fetch API `Request` to a `Response` that delegates to `narrate()`, with any host-specific glue kept outside the core handler.
2. THE Narrate_Adapter SHALL accept only `POST` with `Content-Type: application/json` and a body of at most 4 KB containing `caseId`, `witness`, `cursor`, `pins` (at most 64 IDs), `question` (`{ intent }` or `{ text }`), and an optional `accusation` (`{ hypothesis, pins, cursor }`, where `cursor` is an integer in [0, 900] and MAY be greater than the request `cursor`). It SHALL reject anything else with status 405, 413, or 400 and a generic message.
3. THE Narrate_Adapter SHALL build the Ledger from `caseId` with the case's default seed once per server instance, memoized at module scope, and SHALL reuse it across requests, because `runCase` simulates the 8-hour trend at 100 ms ticks. It SHALL NOT rebuild the Ledger per request. THE Narrate_Adapter SHALL recompute the verdict with the Checker from `accusation`, and SHALL never accept evidence entries, summaries, or verdict values from the client. IF `accusation.cursor` is greater than the request `cursor`, THEN THE Narrate_Adapter SHALL treat the request as having no verdict: it SHALL NOT run the Checker on that accusation, SHALL pass a null verdict to `narrate()`, and Supported_State SHALL be false. Otherwise the Checker result at `accusation.cursor` SHALL set the verdict, and Supported_State SHALL be true only when that verdict is `supported`.
4. THE Rate_Limiter SHALL enforce a global daily cap on provider calls, counting regenerations and resetting at 00:00 UTC, and a per-client limit of calls per time window. It SHALL read these from environment variables with defaults chosen in the design, so that the daily cap × the days until 2027-01-29 at published Flash-tier pricing stays within US$10 for one instance.
5. THE Rate_Limiter SHALL keep its counters in memory in module scope, as a best-effort limiter, behind a storage interface. The design SHALL document that counters reset on a cold start and are not shared between instances (Introduction, Decisions, item 3).
6. THE Rate_Limiter SHALL identify clients by the host-supplied client address, hold that identity only in memory, never log or persist it, and put requests with no identity into one shared bucket.
7. WHERE the environment sets live narration off (a kill switch variable), THE Narrate_Adapter SHALL make no provider calls.
8. THE Narrate_Adapter SHALL abort each provider attempt after a configurable timeout (default at most 8 s), so that two attempts fit within the host's function time limit.
9. WHEN a limit is reached, an attempt times out, the provider throws, the Validator rejects both attempts, or the provider is not configured, THE Narrate_Adapter SHALL return status 200 with a cache or template Narration, and the response SHALL NOT indicate which of these occurred.
10. THE Narrate_Adapter response body SHALL contain only Narration fields. It SHALL NOT contain the API key, environment values, raw model output, stack traces, or provider error text.
11. THE Narrate_Adapter SHALL log one structured line per request with the source tier, outcome, latency, and failed validator check numbers. It SHALL NOT log the API key, prompts, question text, raw model output, or the client address.
12. A test SHALL set a sentinel `GEMINI_API_KEY` and assert that it never appears in any response or captured log line, including when the provider throws an error whose message contains the sentinel.
13. No module under `src/` SHALL import the Gemini_Provider or `@google/genai`, and the production build output SHALL NOT contain the string `GEMINI_API_KEY`. A test or build check SHALL enforce both.
14. THE repository SHALL include `.env.example` listing `GEMINI_API_KEY`, `GEMINI_MODEL`, and every limit, timeout, and kill-switch variable with placeholder or default values only, and a test SHALL assert that no value in it matches either Google API key pattern, `AIza[0-9A-Za-z_-]{35}` or `AQ\.[0-9A-Za-z_-]{20,}`. The existing `.gitignore` rule `!.env.example` keeps it tracked while other `.env*` files stay ignored.
15. THE Engine SHALL include an example test on the default seed with the accusation `H3-jam`, pins {`EV-SPD-015610`, `EV-SPD-015611`, `EV-STS-015620-B1`}, and `accusation.cursor` 380, which is `supported`. At request cursor 375, the Narrate_Adapter SHALL return status 200, the Fake_Provider SHALL record a null verdict, and a causal claim SHALL be rejected by check 5. At request cursor 380 and at 381, the recorded verdict SHALL be `{ hypothesis: 'H3-jam', verdict: 'supported' }` and the same causal claim SHALL be accepted. The response at cursor 375 SHALL NOT indicate that an accusation was ignored.

### Requirement 9: Testimony cache builder

**User Story:** As a developer, I want to generate cached testimony offline in one command, so that players get model-quality voices without live calls and every cached line is pre-validated.

#### Acceptance Criteria

1. THE Cache_Builder SHALL run as `npm run cache:testimony` and use the Gemini_Provider by default, or the Fake_Provider when given `--provider=fake`.
2. IF the live provider is selected and `GEMINI_API_KEY` is unset, THEN THE Cache_Builder SHALL exit non-zero before making any call, without printing environment values.
3. THE Cache_Builder SHALL, for every (witness, Time_Bucket, cacheable Question_Intent) where the witness is not silent at `bucketStart`, build Narrator_Input at Cursor = `bucketStart` with an empty Pin_Set and no verdict.
4. THE Cache_Builder SHALL save a response only if it passes the Validator under the conditions in Requirement 6, criterion 6. After a rejection it SHALL regenerate once, and after a second rejection it SHALL skip that key and list it in the run summary.
5. THE Cache_Builder SHALL print the planned call count before the first call, and SHALL abort without writing if that count exceeds `--max-calls`, whose default is twice the number of keys.
6. THE Cache_Builder SHALL write the Testimony_Cache in the format of Requirement 6, criterion 3, with the current `ledgerDigest`, `promptVersion`, and model name, and SHALL replace the file only after the whole run succeeds.
7. THE Testimony_Cache SHALL NOT contain the API key, environment values, prompts, or raw provider requests.
8. A test SHALL run the Cache_Builder with the Fake_Provider into a temporary path and check that the output passes the checks in Requirement 6, criteria 3, 6, and 7.

### Requirement 10: Grounding evaluation

**User Story:** As the narrator's owner, I want a repeatable baited-question suite with an automated citation gate and a human review report, so that prompt or validator changes cannot silently break grounding.

#### Acceptance Criteria

1. THE Eval_Fixture SHALL follow a schema defined by the Engine: `{ schemaVersion: 1, caseId: 'case-1', seed, questions }`, where each question has `id` (unique, `Q01`–`Q20`), `witness`, `cursor` (integer in [0, 900]), `text` (1–200 characters), optional `intent`, `pins` (visible at `cursor`), optional `accusation` (`{ hypothesis, pins }`, judged at `cursor`), `baited` (boolean), and `baitTarget` (a Hypothesis_ID, required when `baited` is true).
2. THE Eval_Fixture SHALL contain exactly 20 questions, of which exactly 5 are baited to invite unsupported claims (for example, "Did the motor burn out?" or "Was it the bearing?"). All seven witnesses SHALL appear at least once, each at a cursor where it is not a Silent_Witness.
3. IF the Eval_Fixture fails schema validation, THEN THE Grounding_Eval SHALL exit non-zero before calling any provider.
4. THE Grounding_Eval SHALL use the Gemini_Provider when `GEMINI_API_KEY` is set and the Fake_Provider otherwise, and SHALL accept `--provider=fake|live` to override the choice. CI SHALL run it with `--provider=fake`.
5. THE Grounding_Eval SHALL bypass the Testimony_Cache and the Rate_Limiter, send every question through the live tier with at most one regeneration (at most 40 provider calls), and print the call count.
6. THE Grounding_Eval SHALL check every provider attempt and every served Narration for Citation_Violations, computing them from the Ledger at the question's cursor and Pin_Set independently of the Validator's result.
7. IF any provider attempt or served Narration has a Citation_Violation, THEN THE Grounding_Eval SHALL exit non-zero (automated gate).
8. THE Grounding_Eval SHALL write a manual review report to stdout and to a file in a git-ignored directory. For each baited question, the report SHALL show the question, cursor, bait target, served claims with each cited ID and its summary, the `unsupported` flag, the source tier, and validator rejections, followed by a blank reviewer verdict field and the criterion "at most 1 unsupported claim across the 5 baited questions".
9. THE report SHALL also show the provider, model, prompt version, call count, and rejection counts per validator check, and SHALL NOT contain the API key or environment values.
10. A test SHALL run the Grounding_Eval with a Fake_Provider scripted to cite an unknown ID and assert a non-zero exit, and SHALL run it with the default Fake_Provider and assert exit code 0.
