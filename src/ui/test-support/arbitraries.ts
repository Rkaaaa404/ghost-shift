import fc from 'fast-check';
import {
  CASE_1_ENGINE,
  HYPOTHESIS_IDS,
  WITNESSES,
  narrate,
} from '../../engine';
import type { H3Condition, Narration, NarrateRequest } from '../../engine';
import type { EvidenceLedger, Witness } from '../../sim';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import { buildLedgerIndex } from '../data/ledger-index';
import type { CaseData } from '../data/load-case';
import type { Action, LiveOutcome } from '../state/actions';
import { reducer } from '../state/reducer';
import { createInitialState } from '../state/state';
import type { TestimonyBody, UiState } from '../state/state';
import { committedCache, defaultLedger } from './ledgers';

/** Pure TypeScript (no JSX): shared by the Node property tests and `tests/contract`. */

const caseDataByLedger = new WeakMap<EvidenceLedger, CaseData>();

/** CaseData for a ledger, with the committed testimony cache; the index is built once per ledger. */
export function caseDataFor(
  ledger: EvidenceLedger = defaultLedger(),
): CaseData {
  let data = caseDataByLedger.get(ledger);
  if (data === undefined) {
    data = { ledger, index: buildLedgerIndex(ledger), cache: committedCache() };
    caseDataByLedger.set(ledger, data);
  }
  return data;
}

/** A state past the cold open with the case loaded. */
export function readyState(
  data: CaseData = caseDataFor(),
  overrides: Partial<UiState> = {},
): UiState {
  return {
    ...createInitialState({ seanceOffline: false }),
    coldOpenDismissed: true,
    load: { status: 'ready', data },
    ...overrides,
  };
}

/** Folds actions through the real reducer. */
export function applyActions(
  state: UiState,
  ...actions: readonly Action[]
): UiState {
  return actions.reduce(reducer, state);
}

const POOL_CURSORS: readonly number[] = [300, 340, 380, 660];

/**
 * Testimony bodies built by Local_Narrate (the engine with no provider), a few
 * per witness. Async because `narrate` is; build it once in `beforeAll`.
 */
export async function narrationPool(
  data: CaseData = caseDataFor(),
): Promise<readonly Narration[]> {
  const pool: Narration[] = [];
  for (const witness of WITNESSES) {
    for (const cursor of POOL_CURSORS) {
      const req: NarrateRequest = {
        caseId: 'case-1',
        witness,
        cursor,
        pins: [],
        question: { intent: 'observe' },
        verdict: null,
      };
      const result = await narrate(req, {
        ledger: data.ledger,
        config: CASE_1_ENGINE,
        cache: data.cache,
      });
      if (result.ok) pool.push(result.value);
    }
  }
  return pool;
}

/** One generated step. It becomes one or two actions once the current state is known. */
export type Step =
  | { kind: 'cursor'; t: number }
  | { kind: 'step'; delta: number }
  | { kind: 'previousEvent' }
  | { kind: 'eventJump'; mode: 'event' | 'any'; pick: number; t: number }
  | { kind: 'pin'; mode: 'visible' | 'future' | 'unknown'; pick: number }
  | { kind: 'unpin'; mode: 'pinned' | 'unknown'; pick: number }
  | { kind: 'clearPins' }
  | { kind: 'hypothesis'; pick: number }
  | { kind: 'accuse'; pick: number }
  | { kind: 'reveal' }
  | { kind: 'hint'; pick: number }
  | { kind: 'witness'; pick: number }
  | {
      kind: 'ask';
      pick: number;
      reply: 'fresh' | 'stale' | 'none';
      live: LiveOutcome;
    };

/** Cursors biased to the case boundaries, plus out-of-range and fractional values. */
export const cursorArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 0, max: WINDOW_END_T }) },
  { weight: 4, arbitrary: fc.constantFrom(...BOUNDARY_CURSORS) },
  { weight: 1, arbitrary: fc.double({ min: -50, max: 950, noNaN: true }) },
);

const pickArb = fc.nat(1_000_000);

export const stepArb: fc.Arbitrary<Step> = fc.oneof(
  { weight: 5, arbitrary: cursorArb.map((t): Step => ({ kind: 'cursor', t })) },
  {
    weight: 3,
    arbitrary: fc
      .oneof(
        fc.constantFrom(-60, -10, -1, 1, 10, 60),
        fc.integer({ min: -1000, max: 1000 }),
      )
      .map((delta): Step => ({ kind: 'step', delta })),
  },
  { weight: 2, arbitrary: fc.constant<Step>({ kind: 'previousEvent' }) },
  {
    weight: 2,
    arbitrary: fc
      .record({
        mode: fc.constantFrom<'event' | 'any'>('event', 'any'),
        pick: pickArb,
        t: cursorArb,
      })
      .map((r): Step => ({ kind: 'eventJump', ...r })),
  },
  {
    weight: 6,
    arbitrary: fc
      .record({
        mode: fc.constantFrom<'visible' | 'future' | 'unknown'>(
          'visible',
          'visible',
          'visible',
          'future',
          'unknown',
        ),
        pick: pickArb,
      })
      .map((r): Step => ({ kind: 'pin', ...r })),
  },
  {
    weight: 2,
    arbitrary: fc
      .record({
        mode: fc.constantFrom<'pinned' | 'unknown'>(
          'pinned',
          'pinned',
          'unknown',
        ),
        pick: pickArb,
      })
      .map((r): Step => ({ kind: 'unpin', ...r })),
  },
  { weight: 1, arbitrary: fc.constant<Step>({ kind: 'clearPins' }) },
  {
    weight: 2,
    arbitrary: pickArb.map((pick): Step => ({ kind: 'hypothesis', pick })),
  },
  {
    weight: 3,
    arbitrary: pickArb.map((pick): Step => ({ kind: 'accuse', pick })),
  },
  { weight: 2, arbitrary: fc.constant<Step>({ kind: 'reveal' }) },
  {
    weight: 1,
    arbitrary: pickArb.map((pick): Step => ({ kind: 'hint', pick })),
  },
  {
    weight: 1,
    arbitrary: pickArb.map((pick): Step => ({ kind: 'witness', pick })),
  },
  {
    weight: 2,
    arbitrary: fc
      .record({
        pick: pickArb,
        reply: fc.constantFrom<'fresh' | 'stale' | 'none'>(
          'fresh',
          'fresh',
          'stale',
          'none',
        ),
        live: fc.constantFrom<LiveOutcome>(
          'skipped',
          'ok',
          'failed',
          'aborted',
        ),
      })
      .map((r): Step => ({ kind: 'ask', ...r })),
  },
);

export const stepsArb = (maxLength = 30): fc.Arbitrary<Step[]> =>
  fc.array(stepArb, { minLength: 1, maxLength });

/**
 * Step sequences for properties that must see a result or report both at and
 * before its cursor. Each branch has its own arbitrary, so neither depends on
 * random sequences happening to accuse and then scrub back. Both end with an
 * accusation at 02:01:00 (660); `reveal` adds a Reveal, so a report exists even
 * after a contradicted verdict; `earlier` then moves the cursor before it.
 */
const gatedArb = (options: {
  reveal: boolean;
  earlier: boolean;
}): fc.Arbitrary<Step[]> =>
  fc
    .tuple(stepsArb(20), pickArb, fc.integer({ min: 0, max: 659 }))
    .map(([prefix, pick, before]): Step[] => [
      ...prefix,
      { kind: 'cursor', t: 660 },
      { kind: 'accuse', pick },
      ...(options.reveal ? [{ kind: 'reveal' } as Step] : []),
      ...(options.earlier ? [{ kind: 'cursor', t: before } as Step] : []),
    ]);

/** Weighted mix: generic sequences, ones that end with the result shown, and ones that end with it hidden. */
export const resultBranchesArb = (options: {
  reveal: boolean;
}): fc.Arbitrary<Step[]> =>
  fc.oneof(
    { weight: 6, arbitrary: stepsArb(30) },
    {
      weight: 2,
      arbitrary: gatedArb({ reveal: options.reveal, earlier: false }),
    },
    {
      weight: 2,
      arbitrary: gatedArb({ reveal: options.reveal, earlier: true }),
    },
  );
export interface StepContext {
  data: CaseData;
  pool: readonly Narration[];
}

export interface TraceEntry {
  step: Step;
  action: Action;
  before: UiState;
  after: UiState;
}

const CONDITIONS: readonly H3Condition[] = ['H3-a', 'H3-b', 'H3-c'];

function bodyFor(
  pool: readonly Narration[],
  witness: Witness,
  pick: number,
): TestimonyBody {
  const own = pool.filter((n) => n.witness === witness);
  const found = own[pick % Math.max(own.length, 1)];
  return found ?? { kind: 'no-answer' };
}

/** Resolves a step against the current state into concrete actions. */
export function stepActions(
  step: Step,
  state: UiState,
  ctx: StepContext,
  nextAskSeq: () => number,
): Action[] {
  const { ledger, index } = ctx.data;
  switch (step.kind) {
    case 'cursor':
      return [{ type: 'cursorSet', t: step.t }];
    case 'step':
      return [{ type: 'cursorStepped', delta: step.delta }];
    case 'previousEvent':
      return [{ type: 'previousEvent' }];
    case 'eventJump': {
      if (step.mode === 'event') {
        const events = index.eventsUpTo(state.cursor);
        const e = events[step.pick % Math.max(events.length, 1)];
        if (e !== undefined) return [{ type: 'eventJump', t: e.t }];
      }
      return [{ type: 'eventJump', t: step.t }];
    }
    case 'pin': {
      if (step.mode === 'visible') {
        const visible = ledger.visibleAt(state.cursor);
        const e = visible[step.pick % Math.max(visible.length, 1)];
        if (e !== undefined) return [{ type: 'pin', id: e.id }];
      } else if (step.mode === 'future') {
        const future = ledger.entries.filter((e) => e.t > state.cursor);
        const e = future[step.pick % Math.max(future.length, 1)];
        if (e !== undefined) return [{ type: 'pin', id: e.id }];
      }
      return [{ type: 'pin', id: `EV-NOPE-${step.pick}` }];
    }
    case 'unpin': {
      if (step.mode === 'pinned' && state.pinSet.length > 0) {
        const id = state.pinSet[step.pick % state.pinSet.length];
        if (id !== undefined) return [{ type: 'unpin', id }];
      }
      return [{ type: 'unpin', id: `EV-NOPE-${step.pick}` }];
    }
    case 'clearPins':
      return [{ type: 'pinsCleared' }];
    case 'hypothesis': {
      const h = HYPOTHESIS_IDS[step.pick % HYPOTHESIS_IDS.length];
      return h === undefined
        ? []
        : [{ type: 'hypothesisSelected', hypothesis: h }];
    }
    case 'accuse': {
      const h = HYPOTHESIS_IDS[step.pick % HYPOTHESIS_IDS.length];
      return h === undefined
        ? []
        : [{ type: 'hypothesisSelected', hypothesis: h }, { type: 'accused' }];
    }
    case 'reveal':
      return [{ type: 'revealRequested' }];
    case 'hint': {
      const condition = CONDITIONS[step.pick % CONDITIONS.length];
      return condition === undefined ? [] : [{ type: 'hintShown', condition }];
    }
    case 'witness': {
      const witness = WITNESSES[step.pick % WITNESSES.length];
      return witness === undefined
        ? []
        : [{ type: 'witnessSelected', witness }];
    }
    case 'ask': {
      const witness = WITNESSES[step.pick % WITNESSES.length];
      if (witness === undefined) return [];
      const seq = nextAskSeq();
      const actions: Action[] = [
        { type: 'questionSent', seq, witness, cursor: state.cursor },
      ];
      if (step.reply !== 'none') {
        actions.push({
          type: 'narrationReceived',
          seq: step.reply === 'fresh' ? seq : seq - 1,
          body: bodyFor(ctx.pool, witness, step.pick),
          live: step.live,
        });
      }
      return actions;
    }
  }
}

/** Folds generated steps through the real reducer, recording every action. */
export function runSteps(
  steps: readonly Step[],
  ctx: StepContext,
  start: UiState = readyState(ctx.data),
): TraceEntry[] {
  let askSeq = 0;
  const nextAskSeq = (): number => (askSeq += 1);
  const trace: TraceEntry[] = [];
  let state = start;
  for (const step of steps) {
    for (const action of stepActions(step, state, ctx, nextAskSeq)) {
      const before = state;
      state = reducer(before, action);
      trace.push({ step, action, before, after: state });
    }
  }
  return trace;
}
