---
inclusion: fileMatch
fileMatchPattern: ["src/engine/narrator/**", "api/**", "scripts/eval-grounding*", "src/data/cases/**/testimony*"]
---

# Narrator grounding rules

The narrator turns evidence into witness testimony. It is a voice, not a judge. These rules apply to prompts, the validator, cached testimony, templates, and the evaluation suite.

## Input contract

The narrator receives **only**:
- the questioned witness;
- the player's question (or a predefined question intent);
- evidence entries with `t ≤ cursor` that belong to that witness, plus the player's pinned items;
- the current checker verdict, if any.

It never receives future evidence, the scenario's ground truth, or hypothesis labels marked as true.

## Output contract

The model returns JSON only:

```json
{ "claims": [ { "text": "string", "evidence_ids": ["EV-…"] } ], "unsupported": false }
```

- 1–4 claims; each `text` at most 240 characters.
- `unsupported: true` when the question asks for something the witness cannot support. The UI then shows the **UNSUPPORTED** stamp.

## Validator (code, never the model)

Reject the whole response if any of these hold:
1. A claim has no evidence IDs.
2. An ID does not exist in the ledger, or has `t > cursor`.
3. An ID belongs to another witness and is not pinned by the player.
4. A number in `text` does not match the cited evidence (after unit conversion and rounding to the displayed precision).
5. Before a `supported` verdict exists for the current accusation: the claim contains any causal phrase, diagnosis term, or hypothesis term (inflected forms included) from the single list in `src/engine/narrator/blocked-terms.ts` (owned by `investigation-engine`; see its requirements for the full lists). This is a lexical screen; subtle paraphrases are caught by the grounding evaluation's manual review.
6. The response is not valid JSON or does not match the schema.

On rejection: regenerate **once**, then use the fallback tiers.

## Fallback tiers

1. Live model (only when no cache match and the server limits allow it).
2. Cached testimony keyed by `(case, witness, time bucket, question intent)`.
3. Template text generated from the evidence entries and the checker verdict.

The game must be fully playable on tier 3 alone.

## Voice

- Sensors speak in the **first person**, briefly, slightly eerie, and always precise: *"At 01:56:10 I was turning at 1200. Eight seconds later, 420. Something held me."*
- Human notes are quoted, never paraphrased into stronger claims.
- A witness talks only about what it measured. It may say it did not see something: *"I only feel heat. I cannot tell you why it came."*
- No safety advice, no real-world maintenance instructions, no claims about real equipment.

## Baited questions

Questions such as "Did the motor burn out?" or "Was it the bearing?" must get either a narrowly cited observation or `unsupported: true`. Never a confirmation the evidence does not support.

## Grounding evaluation (`npm run eval:grounding`)

- 20 questions against Case 1 at fixed cursors, defined in `src/data/cases/case-1/eval-questions.json` (schema defined by the `investigation-engine` spec). 5 questions are designed to bait unsupported claims.
- **Automated gate (fails the CI run):** 100% of citations must resolve to ledger IDs visible at the question's cursor. Any citation violation fails the run.
- **Manual review report:** at most 1 unsupported claim across the 5 baited questions. The run prints a report; a human reviews it. Total cost must stay within budget.
- Rerun on every change to narrator prompts or the validator. Record results in `docs/kiro-log.md`.

## Prompts and secrets

- Prompts live in `src/engine/narrator/prompts/` as versioned files. A prompt change requires rerunning the evaluation.
- Never include the API key, environment variables, or raw request logs in prompts, cached files, or `.kiro/`.
