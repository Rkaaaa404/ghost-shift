import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Narration } from '../../engine';
import { BOUNDARY_CURSORS, MAX_PINS, WINDOW_END_T } from '../constants';
import {
  applyActions,
  caseDataFor,
  cursorArb,
  narrationPool,
  readyState,
  runSteps,
  stepsArb,
} from '../test-support/arbitraries';
import type { StepContext } from '../test-support/arbitraries';
import { reducer } from './reducer';
import { currentReport, shownReport, visiblePins } from './selectors';
import type { UiState } from './state';

const data = caseDataFor();
const { index, ledger } = data;
let ctx: StepContext;

beforeAll(async () => {
  const pool: readonly Narration[] = await narrationPool(data);
  ctx = { data, pool };
});

const NUM_RUNS = 200;
const CURSOR_ACTIONS = new Set([
  'cursorSet',
  'cursorStepped',
  'previousEvent',
  'eventJump',
]);

function states(trace: ReturnType<typeof runSteps>): UiState[] {
  const first = trace[0];
  return first === undefined
    ? []
    : [first.before, ...trace.map((entry) => entry.after)];
}

describe('P1: the cursor stays an integer in [0, 900]', () => {
  it('holds after every action of any sequence', () => {
    fc.assert(
      fc.property(stepsArb(), (steps) => {
        for (const s of states(runSteps(steps, ctx))) {
          expect(Number.isInteger(s.cursor)).toBe(true);
          expect(s.cursor).toBeGreaterThanOrEqual(0);
          expect(s.cursor).toBeLessThanOrEqual(WINDOW_END_T);
          expect(s.maxVisited).toBeGreaterThanOrEqual(s.cursor);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);

  it('holds for any requested cursor value, including boundaries', () => {
    fc.assert(
      fc.property(
        fc.oneof(cursorArb, fc.double()),
        fc.constantFrom(...BOUNDARY_CURSORS),
        (t, start) => {
          const s = reducer(readyState(data, { cursor: start }), {
            type: 'cursorSet',
            t,
          });
          expect(Number.isInteger(s.cursor)).toBe(true);
          expect(s.cursor).toBeGreaterThanOrEqual(0);
          expect(s.cursor).toBeLessThanOrEqual(WINDOW_END_T);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);
});

describe('P2: previous event and event jump never move forward', () => {
  it('leaves a cursor no greater than before', () => {
    fc.assert(
      fc.property(stepsArb(), (steps) => {
        for (const e of runSteps(steps, ctx)) {
          if (
            e.action.type === 'previousEvent' ||
            e.action.type === 'eventJump'
          ) {
            expect(e.after.cursor).toBeLessThanOrEqual(e.before.cursor);
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);

  it('never moves forward from any starting cursor', () => {
    fc.assert(
      fc.property(cursorArb, cursorArb, (start, t) => {
        const s0 = reducer(readyState(data), { type: 'cursorSet', t: start });
        const prev = reducer(s0, { type: 'previousEvent' });
        const jump = reducer(s0, { type: 'eventJump', t });
        expect(prev.cursor).toBeLessThanOrEqual(s0.cursor);
        expect(jump.cursor).toBeLessThanOrEqual(s0.cursor);
      }),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);
});

describe('P3: pin visibility', () => {
  it('keeps Visible_Pins a duplicate-free subset of entries with t <= cursor', () => {
    fc.assert(
      fc.property(stepsArb(), (steps) => {
        for (const s of states(runSteps(steps, ctx))) {
          const visible = visiblePins(s, index);
          expect(new Set(visible).size).toBe(visible.length);
          for (const id of visible) {
            const t = index.tOf(id);
            expect(t).toBeDefined();
            expect(t as number).toBeLessThanOrEqual(s.cursor);
            expect(s.pinSet).toContain(id);
          }
          expect(new Set(s.pinSet).size).toBe(s.pinSet.length);
          expect(s.pinSet.length).toBeLessThanOrEqual(MAX_PINS);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);

  it('leaves the Pin_Set alone on cursor actions and on a pin of an unknown or future ID', () => {
    fc.assert(
      fc.property(stepsArb(), (steps) => {
        for (const e of runSteps(steps, ctx)) {
          if (CURSOR_ACTIONS.has(e.action.type)) {
            expect(e.after.pinSet).toEqual(e.before.pinSet);
          }
          if (e.action.type === 'pin') {
            const t = index.tOf(e.action.id);
            if (t === undefined || t > e.before.cursor) {
              expect(e.after.pinSet).toEqual(e.before.pinSet);
            }
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);

  it('never holds more than 64 pins', () => {
    const ids = ledger.visibleAt(WINDOW_END_T).map((e) => e.id);
    expect(ids.length).toBeGreaterThan(MAX_PINS);
    const s = applyActions(
      readyState(data, { cursor: WINDOW_END_T }),
      ...ids.map((id) => ({ type: 'pin' as const, id })),
    );
    expect(s.pinSet).toHaveLength(MAX_PINS);
  });
});

describe('P4: hide and restore', () => {
  it('restores the same Visible_Pins after moving earlier and back', () => {
    fc.assert(
      fc.property(stepsArb(), cursorArb, (steps, away) => {
        const trace = runSteps(steps, ctx);
        const last = trace[trace.length - 1]?.after ?? readyState(data);
        const there = reducer(last, { type: 'cursorSet', t: away });
        const back = reducer(there, { type: 'cursorSet', t: last.cursor });
        expect(visiblePins(back, index)).toEqual(visiblePins(last, index));
        expect(back.pinSet).toEqual(last.pinSet);
      }),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);
});

describe('P5: report gating', () => {
  it('shows a report only for a supported result or after Reveal, at or after its cursor', () => {
    fc.assert(
      fc.property(stepsArb(), (steps) => {
        for (const s of states(runSteps(steps, ctx))) {
          const shown = shownReport(s);
          const current = s.current;
          if (shown !== null) {
            expect(current).not.toBeNull();
            const afterReveal =
              s.revealed !== null && s.revealed.forSeq === current?.seq;
            expect(current?.result.verdict === 'supported' || afterReveal).toBe(
              true,
            );
            expect(s.cursor).toBeGreaterThanOrEqual(shown.cursor);
          }
          if (current !== null && current.result.verdict !== 'supported') {
            if (s.revealed === null || s.revealed.forSeq !== current.seq) {
              expect(currentReport(s)).toBeNull();
              expect(shown).toBeNull();
            }
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);

  it('clears a revealed report when a new accusation replaces the result', () => {
    fc.assert(
      fc.property(stepsArb(), (steps) => {
        for (const e of runSteps(steps, ctx)) {
          if (
            e.action.type === 'accused' &&
            e.after.current !== e.before.current
          ) {
            expect(e.after.revealed).toBeNull();
            expect(e.after.hintsShown).toEqual([]);
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);

  it('reveals only after a result, and never below its Accusation_Cursor', () => {
    fc.assert(
      fc.property(stepsArb(), (steps) => {
        for (const e of runSteps(steps, ctx)) {
          if (
            e.action.type === 'revealRequested' &&
            e.after.revealed !== e.before.revealed
          ) {
            expect(e.before.current).not.toBeNull();
            expect(e.before.cursor).toBeGreaterThanOrEqual(
              e.before.current?.result.cursor ?? Number.POSITIVE_INFINITY,
            );
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);
});
