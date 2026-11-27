import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { WITNESSES } from '../../engine';
import type { Witness } from '../../sim';
import { roomAskDecision } from '../room/room-ask';
import { OBSERVE, caseDataFor, readyState } from '../test-support/arbitraries';
import type { Action } from './actions';
import { reducer } from './reducer';
import type { UiState } from './state';

/**
 * P-S1: the Notebook and the Witness_Sheet are never open together, and a
 * shown exchange belongs to the selected witness at the Cursor (7.6, D3, I1
 * and I2 of the design). Each run goes through the real reducer.
 */

const data = caseDataFor();
const NUM_RUNS = 200;

type Step =
  | { kind: 'cursor'; t: number }
  | { kind: 'room'; pick: number; reply: 'now' | 'later' }
  | { kind: 'sheetClose' }
  | { kind: 'notebook'; open: boolean }
  | { kind: 'deliver' };

interface Counts {
  sheetThenNotebook: number;
  notebookThenRoom: number;
  repeatAtCursor: number;
}

const cursorArb = fc.constantFrom(500, 600, 660, 661);
const pickArb = fc.integer({ min: 0, max: 1 });
const replyArb = fc.constantFrom<'now' | 'later'>('now', 'later');

const anyStep: fc.Arbitrary<Step> = fc.oneof(
  {
    weight: 3,
    arbitrary: fc
      .record({ pick: pickArb, reply: replyArb })
      .map((r): Step => ({ kind: 'room', ...r })),
  },
  { weight: 2, arbitrary: cursorArb.map((t): Step => ({ kind: 'cursor', t })) },
  { weight: 1, arbitrary: fc.constant<Step>({ kind: 'sheetClose' }) },
  {
    weight: 2,
    arbitrary: fc.boolean().map((open): Step => ({ kind: 'notebook', open })),
  },
  { weight: 1, arbitrary: fc.constant<Step>({ kind: 'deliver' }) },
);
const suffixArb = fc.array(anyStep, { maxLength: 8 });

/** Branch of a generated run; each is drawn from its own arbitrary (vacuity guard). */
const runArb = fc.oneof(
  {
    weight: 2,
    arbitrary: fc.tuple(suffixArb).map(([suffix]) => ({
      branch: 'generic',
      steps: suffix,
    })),
  },
  {
    // The sheet is open, then the Notebook opens.
    weight: 3,
    arbitrary: fc
      .tuple(cursorArb, pickArb, replyArb, suffixArb)
      .map(([t, pick, reply, suffix]) => ({
        branch: 'sheetThenNotebook',
        steps: [
          { kind: 'cursor', t },
          { kind: 'room', pick, reply },
          { kind: 'notebook', open: true },
          ...suffix,
        ] as Step[],
      })),
  },
  {
    // The Notebook is open, then a room click opens the sheet.
    weight: 3,
    arbitrary: fc
      .tuple(cursorArb, pickArb, replyArb, suffixArb)
      .map(([t, pick, reply, suffix]) => ({
        branch: 'notebookThenRoom',
        steps: [
          { kind: 'cursor', t },
          { kind: 'notebook', open: true },
          { kind: 'room', pick, reply },
          ...suffix,
        ] as Step[],
      })),
  },
  {
    // The same witness is asked again at one Cursor: the exchange is reused.
    weight: 3,
    arbitrary: fc
      .tuple(cursorArb, pickArb, suffixArb)
      .map(([t, pick, suffix]) => ({
        branch: 'repeatAtCursor',
        steps: [
          { kind: 'cursor', t },
          { kind: 'room', pick, reply: 'now' },
          { kind: 'room', pick, reply: 'now' },
          ...suffix,
        ] as Step[],
      })),
  },
);

/** The two rules of the design, checked after every action. */
function check(state: UiState): void {
  expect(
    state.notebook.open && state.witnessPanel.open,
    'the Notebook and the Witness_Sheet are never both open',
  ).toBe(false);
  const reveal = state.witnessPanel.revealSeq;
  if (reveal !== null) {
    const record = state.testimony.find((r) => r.seq === reveal);
    expect(record, 'revealSeq names a kept record').toBeDefined();
    expect(record?.witness).toBe(state.selectedWitness);
    expect(record?.cursor).toBe(state.cursor);
  }
}

/** Runs one sequence through the real reducer, counting the branches it reaches. */
function run(steps: readonly Step[], counts: Counts): void {
  let state = readyState(data);
  let seq = 0;
  const apply = (action: Action): void => {
    state = reducer(state, action);
  };
  for (const step of steps) {
    if (step.kind === 'cursor') {
      apply({ type: 'cursorSet', t: step.t });
    } else if (step.kind === 'sheetClose') {
      apply({ type: 'witnessPanelClosed' });
    } else if (step.kind === 'notebook') {
      if (step.open) {
        if (state.witnessPanel.open) counts.sheetThenNotebook += 1;
        apply({ type: 'notebookOpened' });
      } else {
        apply({ type: 'notebookClosed' });
      }
    } else if (step.kind === 'deliver') {
      const pending = state.pending;
      if (pending !== null) {
        apply({
          type: 'narrationReceived',
          seq: pending.seq,
          body: {
            kind: 'silent',
            witness: pending.witness,
            cursor: pending.cursor,
          },
          live: 'skipped',
        });
      }
    } else {
      const witness = WITNESSES[step.pick % WITNESSES.length] as Witness;
      if (state.notebook.open) counts.notebookThenRoom += 1;
      const decision = roomAskDecision(state, witness);
      if (decision === 'reuse-exchange') counts.repeatAtCursor += 1;
      apply({ type: 'roomWitnessActivated', witness, reuse: decision });
      check(state);
      if (decision === 'send') {
        seq += 1;
        apply({
          type: 'questionSent',
          seq,
          witness,
          cursor: state.cursor,
          question: OBSERVE,
        });
        if (step.reply === 'now') {
          apply({
            type: 'narrationReceived',
            seq,
            body: { kind: 'silent', witness, cursor: state.cursor },
            live: 'skipped',
          });
        }
      }
    }
    check(state);
  }
}

describe('P-S1: the Notebook and the Witness_Sheet are never open together (7.6, D3)', () => {
  it('holds after every action, and each branch is reached by its own arbitrary', () => {
    const counts: Counts = {
      sheetThenNotebook: 0,
      notebookThenRoom: 0,
      repeatAtCursor: 0,
    };
    const generated: Record<string, number> = {};
    fc.assert(
      fc.property(runArb, ({ branch, steps }) => {
        generated[branch] = (generated[branch] ?? 0) + 1;
        run(steps, counts);
      }),
      { numRuns: NUM_RUNS },
    );
    // Vacuity guard: each branch reached the action it exists to test.
    expect(counts.sheetThenNotebook).toBeGreaterThan(0);
    expect(counts.notebookThenRoom).toBeGreaterThan(0);
    expect(counts.repeatAtCursor).toBeGreaterThan(0);
    expect(Object.keys(generated)).toHaveLength(4);
  });
});
