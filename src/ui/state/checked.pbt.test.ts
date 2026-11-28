import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { WITNESSES } from '../../engine';
import type { Witness } from '../../sim';
import { WINDOW_END_T } from '../constants';
import { deriveSceneViewModel } from '../scene-model';
import { OBSERVE, caseDataFor, readyState } from '../test-support/arbitraries';
import { reducer } from './reducer';
import { checkedWitnesses } from './selectors';
import type { TestimonyRecord } from './state';

/** P-G3: a witness is checked at the Cursor exactly when it has a reply at or before it. */

const SEED = 20261128;
const NUM_RUNS = 200;
const data = caseDataFor();

type Branch = 'none' | 'earlier' | 'later' | 'mixed' | 'all-seven';
const BRANCHES: readonly Branch[] = [
  'none',
  'earlier',
  'later',
  'mixed',
  'all-seven',
];
const counts: Record<Branch, number> = {
  none: 0,
  earlier: 0,
  later: 0,
  mixed: 0,
  'all-seven': 0,
};

interface Scenario {
  branch: Branch;
  cursor: number;
  replies: readonly (readonly [Witness, number])[];
}

const witnessArb = fc.constantFrom(...WITNESSES);
const cursorArb = fc.integer({ min: 0, max: WINDOW_END_T });

const noneArb: fc.Arbitrary<Scenario> = cursorArb.map((cursor) => ({
  branch: 'none',
  cursor,
  replies: [],
}));

// Every reply is strictly before the Cursor.
const earlierArb: fc.Arbitrary<Scenario> = fc
  .integer({ min: 1, max: WINDOW_END_T })
  .chain((cursor) =>
    fc
      .array(
        fc.tuple(witnessArb, fc.integer({ min: 0, max: cursor - 1 })),
        { minLength: 1, maxLength: 20 },
      )
      .map((replies): Scenario => ({ branch: 'earlier', cursor, replies })),
  );

// Every reply is strictly after the Cursor.
const laterArb: fc.Arbitrary<Scenario> = fc
  .integer({ min: 0, max: WINDOW_END_T - 1 })
  .chain((cursor) =>
    fc
      .array(
        fc.tuple(
          witnessArb,
          fc.integer({ min: cursor + 1, max: WINDOW_END_T }),
        ),
        { minLength: 1, maxLength: 20 },
      )
      .map((replies): Scenario => ({ branch: 'later', cursor, replies })),
  );

// At least one reply at or before the Cursor and one after it.
const mixedArb: fc.Arbitrary<Scenario> = fc
  .integer({ min: 0, max: WINDOW_END_T - 1 })
  .chain((cursor) =>
    fc
      .tuple(
        fc.array(
          fc.tuple(witnessArb, fc.integer({ min: 0, max: cursor })),
          { minLength: 1, maxLength: 10 },
        ),
        fc.array(
          fc.tuple(
            witnessArb,
            fc.integer({ min: cursor + 1, max: WINDOW_END_T }),
          ),
          { minLength: 1, maxLength: 10 },
        ),
      )
      .map(([early, late]): Scenario => ({
        branch: 'mixed',
        cursor,
        replies: [...early, ...late],
      })),
  );

// One reply from each of the seven witnesses, at any cursors.
const allSevenArb: fc.Arbitrary<Scenario> = cursorArb.chain((cursor) =>
  fc
    .array(cursorArb, { minLength: 7, maxLength: 7 })
    .map((times): Scenario => ({
      branch: 'all-seven',
      cursor,
      replies: WITNESSES.map((w, i) => [w, times[i] ?? 0] as const),
    })),
);

const scenarioArb: fc.Arbitrary<Scenario> = fc.oneof(
  { weight: 1, arbitrary: noneArb },
  { weight: 2, arbitrary: earlierArb },
  { weight: 2, arbitrary: laterArb },
  { weight: 2, arbitrary: mixedArb },
  { weight: 1, arbitrary: allSevenArb },
);

function recordsOf(replies: Scenario['replies']): TestimonyRecord[] {
  return replies.map(([witness, cursor], i) => ({
    seq: i + 1,
    witness,
    cursor,
    question: OBSERVE,
    body: { kind: 'no-answer' },
  }));
}

describe('checkedWitnesses (P-G3)', () => {
  it('equals the definition for every testimony list and cursor', () => {
    fc.assert(
      fc.property(scenarioArb, (scenario) => {
        counts[scenario.branch] += 1;
        const testimony = recordsOf(scenario.replies);
        const state = readyState(data, {
          cursor: scenario.cursor,
          testimony,
        });
        const expected = WITNESSES.filter((w) =>
          testimony.some((r) => r.witness === w && r.cursor <= scenario.cursor),
        );
        expect(checkedWitnesses(state)).toEqual(expected);
      }),
      { numRuns: NUM_RUNS, seed: SEED },
    );
  });

  it('unchecks a witness when the Cursor scrubs back before its only reply', () => {
    const scrubArb = fc
      .integer({ min: 1, max: WINDOW_END_T })
      .chain((replyAt) =>
        fc.record({
          witness: witnessArb,
          replyAt: fc.constant(replyAt),
          scrubTo: fc.integer({ min: 0, max: replyAt - 1 }),
        }),
      );
    fc.assert(
      fc.property(scrubArb, ({ witness, replyAt, scrubTo }) => {
        const testimony = recordsOf([[witness, replyAt]]);
        const atReply = readyState(data, {
          cursor: replyAt,
          testimony,
        });
        expect(checkedWitnesses(atReply)).toEqual([witness]);
        const scrubbed = reducer(atReply, { type: 'cursorSet', t: scrubTo });
        expect(checkedWitnesses(scrubbed)).toEqual([]);
      }),
      { numRuns: NUM_RUNS, seed: SEED },
    );
  });

  it('gives the scene model the same checked flags as the selector', () => {
    fc.assert(
      fc.property(scenarioArb, (scenario) => {
        const state = readyState(data, {
          cursor: scenario.cursor,
          testimony: recordsOf(scenario.replies),
        });
        const checked = checkedWitnesses(state);
        const model = deriveSceneViewModel(data.ledger, state.cursor, {
          phase: 'investigation',
          reducedMotion: false,
          selectedWitness: null,
          checkedWitnesses: checked,
        });
        expect(model.witnesses.map((w) => w.checked)).toEqual(
          WITNESSES.map((w) => checked.includes(w)),
        );
      }),
      { numRuns: NUM_RUNS, seed: SEED },
    );
  });

  it('reaches every branch of the generator', () => {
    for (const branch of BRANCHES) {
      expect(counts[branch], `branch ${branch}`).toBeGreaterThan(0);
    }
  });
});
