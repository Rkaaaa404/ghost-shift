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
import { roomAskDecision } from '../room/room-ask';
import { createInitialState } from '../state/state';
import type { QuestionLabel, TestimonyBody, UiState } from '../state/state';
import { committedCache, defaultLedger } from './ledgers';

/** Pure TypeScript (no JSX): shared by the Node property tests and `tests/contract`. */

const caseDataByLedger = new WeakMap<EvidenceLedger, CaseData>();

/** CaseData for a ledger, with the committed testimony cache; the index is built once per ledger. */
/** The label of an observe question, as a room ask sends it. */
export const OBSERVE: QuestionLabel = { kind: 'intent', intent: 'observe' };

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
  const state: UiState = {
    ...createInitialState({ seanceOffline: false }),
    coldOpenDismissed: true,
    load: { status: 'ready', data },
    ...overrides,
  };
  // As `loadSucceeded` does: the earliest alarm at or before the Cursor is seen.
  const first = data.index.alarmsUpTo(state.cursor)[0];
  return { ...state, seenAlarmT: overrides.seenAlarmT ?? first?.t ?? null };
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
    }
  | {
      /** Fake time passing during playback: at most one playbackTick per 16 ms frame (D3). */
      kind: 'tick';
      ms: number;
    }
  | { kind: 'play' }
  | { kind: 'pause' }
  /** The deck's "Stop at alarms" switch (Should 30.1); only P1 draws it. */
  | { kind: 'stopAtAlarms' }
  | { kind: 'speed'; pick: number }
  | { kind: 'knownEnd' }
  | {
      kind: 'notebook';
      mode: 'open' | 'close' | 'page';
      pick: number;
    }
  | { kind: 'witnessHood' }
  | {
      /** A hint tier: 1 or 2 through hintTierOpened, 3 through the confirmed answer (R10). */
      kind: 'hintTier';
      tier: 1 | 2 | 3;
    }
  | { kind: 'guide'; mode: 'acknowledge' | 'skip' | 'replay' }
  | {
      /** The Room_Witness_Control or a Hotspot, through `roomAskDecision` as the handler does. */
      kind: 'roomWitness';
      pick: number;
      reply: 'fresh' | 'stale' | 'none';
      /** A second activation straight after the first (a double click, a repeat at the same Cursor). */
      again: boolean;
    }
  | {
      /** A Machine_Card "Ask": the same handler as `roomWitness` (D24). */
      kind: 'machineAsk';
      pick: number;
      reply: 'fresh' | 'stale' | 'none';
      again: boolean;
    }
  | {
      /** A free-text question from the Witnesses page. `text` is letters and spaces only. */
      kind: 'askText';
      pick: number;
      text: string;
      reply: 'fresh' | 'stale' | 'none';
    };

const NOTEBOOK_PAGES = ['clues', 'accuse'] as const;
const SPEEDS = [1, 4, 16] as const;

/** Free text of letters and spaces, at least two words of six or more letters. */
export const askTextArb: fc.Arbitrary<string> = fc
  .tuple(
    fc.array(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'), {
      minLength: 6,
      maxLength: 12,
    }),
    fc.array(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'), {
      minLength: 6,
      maxLength: 12,
    }),
  )
  .map(([a, b]) => `${a.join('')} ${b.join('')}`);

const replyArb = fc.constantFrom<'fresh' | 'stale' | 'none'>(
  'fresh',
  'fresh',
  'stale',
  'none',
);
/** Few witnesses, so repeats at the same Cursor are common (D24). */
const roomPickArb = fc.integer({ min: 0, max: 1 });
const againArb = fc.constantFrom(true, true, false);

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
  {
    weight: 3,
    arbitrary: fc
      .integer({ min: 0, max: 2000 })
      .map((ms): Step => ({ kind: 'tick', ms })),
  },
  { weight: 2, arbitrary: fc.constant<Step>({ kind: 'play' }) },
  { weight: 1, arbitrary: fc.constant<Step>({ kind: 'pause' }) },
  {
    weight: 1,
    arbitrary: pickArb.map((pick): Step => ({ kind: 'speed', pick })),
  },
  { weight: 1, arbitrary: fc.constant<Step>({ kind: 'knownEnd' }) },
  {
    weight: 2,
    arbitrary: fc
      .record({
        mode: fc.constantFrom<'open' | 'close' | 'page'>(
          'open',
          'close',
          'page',
        ),
        pick: pickArb,
      })
      .map((r): Step => ({ kind: 'notebook', ...r })),
  },
  { weight: 1, arbitrary: fc.constant<Step>({ kind: 'witnessHood' }) },
  {
    weight: 2,
    arbitrary: fc
      .constantFrom<1 | 2 | 3>(1, 2, 3)
      .map((tier): Step => ({ kind: 'hintTier', tier })),
  },
  {
    weight: 2,
    arbitrary: fc
      .constantFrom<'acknowledge' | 'skip' | 'replay'>(
        'acknowledge',
        'acknowledge',
        'skip',
        'replay',
      )
      .map((mode): Step => ({ kind: 'guide', mode })),
  },
  {
    weight: 8,
    arbitrary: fc
      .record({ pick: roomPickArb, reply: replyArb, again: againArb })
      .map((r): Step => ({ kind: 'roomWitness', ...r })),
  },
  {
    weight: 8,
    arbitrary: fc
      .record({ pick: roomPickArb, reply: replyArb, again: againArb })
      .map((r): Step => ({ kind: 'machineAsk', ...r })),
  },
  {
    weight: 2,
    arbitrary: fc
      .record({
        pick: pickArb,
        text: askTextArb,
        reply: replyArb,
      })
      .map((r): Step => ({ kind: 'askText', ...r })),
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
/**
 * Sequences that ask or pin late in the case and then scrub back before it, so
 * the room holds testimony or Hidden_Pins that belong to the future of the
 * final Cursor (P12). `via` picks the asking control.
 */
export const lateThenBackArb: fc.Arbitrary<Step[]> = fc
  .tuple(
    stepsArb(10),
    fc.integer({ min: 380, max: WINDOW_END_T }),
    fc.constantFrom<'ask' | 'pin' | 'room' | 'text'>(
      'ask',
      'pin',
      'room',
      'text',
    ),
    pickArb,
    fc.double({ min: 0, max: 0.95, noNaN: true }),
    askTextArb,
  )
  .map(([prefix, late, via, pick, back, text]): Step[] => {
    const act: Step =
      via === 'ask'
        ? { kind: 'ask', pick, reply: 'fresh', live: 'skipped' }
        : via === 'pin'
          ? { kind: 'pin', mode: 'visible', pick }
          : via === 'room'
            ? { kind: 'roomWitness', pick, reply: 'fresh', again: false }
            : { kind: 'askText', pick, text, reply: 'fresh' };
    return [
      ...prefix,
      { kind: 'cursor', t: late },
      act,
      { kind: 'cursor', t: Math.floor(late * back) },
    ];
  });

/**
 * Sequences that activate a room witness and a Machine_Card Ask twice each at
 * one Cursor (repeats are reuses, D24), then scrub back.
 */
export const repeatedRoomAskArb: fc.Arbitrary<Step[]> = fc
  .tuple(
    stepsArb(8),
    fc.integer({ min: 300, max: WINDOW_END_T }),
    pickArb,
    fc.double({ min: 0, max: 0.95, noNaN: true }),
  )
  .map(([prefix, at, pick, back]): Step[] => [
    ...prefix,
    { kind: 'cursor', t: at },
    { kind: 'roomWitness', pick, reply: 'fresh', again: true },
    { kind: 'machineAsk', pick, reply: 'fresh', again: true },
    { kind: 'cursor', t: Math.floor(at * back) },
  ]);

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
        {
          type: 'questionSent',
          seq,
          witness,
          cursor: state.cursor,
          question: OBSERVE,
        },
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
    case 'tick': {
      if (state.playback.status !== 'playing') return [];
      // One tick per frame, and never more than the elapsed seconds allow.
      const frames = Math.ceil(step.ms / 16);
      const due = Math.floor((step.ms * state.playback.speed) / 1000);
      return Array.from({ length: Math.min(frames, due) }, (): Action => ({
        type: 'playbackTick',
      }));
    }
    case 'play':
      return [{ type: 'playToggled' }];
    case 'pause':
      return [{ type: 'playbackPaused' }];
    case 'stopAtAlarms':
      return [{ type: 'stopAtAlarmsToggled' }];
    case 'speed': {
      const speed = SPEEDS[step.pick % SPEEDS.length];
      return speed === undefined ? [] : [{ type: 'speedSet', speed }];
    }
    case 'knownEnd':
      return [{ type: 'knownEndJump' }];
    case 'notebook': {
      if (step.mode === 'open') return [{ type: 'notebookOpened' }];
      if (step.mode === 'close') return [{ type: 'notebookClosed' }];
      const page = NOTEBOOK_PAGES[step.pick % NOTEBOOK_PAGES.length];
      return page === undefined ? [] : [{ type: 'pageSelected', page }];
    }
    case 'witnessHood':
      return [{ type: 'witnessHoodToggled' }];
    case 'hintTier':
      return step.tier === 3
        ? [{ type: 'hintAnswerConfirmed' }]
        : [{ type: 'hintTierOpened', tier: step.tier }];
    case 'guide':
      return [
        {
          type:
            step.mode === 'acknowledge'
              ? 'guideAcknowledged'
              : step.mode === 'skip'
                ? 'guideSkipped'
                : 'guideReplayed',
        },
      ];
    case 'roomWitness':
    case 'machineAsk': {
      const witness = WITNESSES[step.pick % WITNESSES.length];
      if (witness === undefined) return [];
      // The handler: decide from the state it sees, dispatch, then ask only for `send` (D24).
      const handle = (from: UiState): Action[] => {
        const reuse = roomAskDecision(from, witness);
        const actions: Action[] = [
          { type: 'roomWitnessActivated', witness, reuse },
        ];
        if (reuse !== 'send') return actions;
        const seq = nextAskSeq();
        actions.push({
          type: 'questionSent',
          seq,
          witness,
          cursor: from.cursor,
          question: OBSERVE,
        });
        if (step.reply !== 'none') {
          actions.push({
            type: 'narrationReceived',
            seq: step.reply === 'fresh' ? seq : seq - 1,
            body: bodyFor(ctx.pool, witness, step.pick),
            live: 'skipped',
          });
        }
        return actions;
      };
      const first = handle(state);
      if (!step.again) return first;
      return [...first, ...handle(applyActions(state, ...first))];
    }
    case 'askText': {
      const witness = WITNESSES[step.pick % WITNESSES.length];
      if (witness === undefined) return [];
      const seq = nextAskSeq();
      const actions: Action[] = [
        {
          type: 'questionSent',
          seq,
          witness,
          cursor: state.cursor,
          question: { kind: 'text', text: step.text },
        },
      ];
      if (step.reply !== 'none') {
        actions.push({
          type: 'narrationReceived',
          seq: step.reply === 'fresh' ? seq : seq - 1,
          body: bodyFor(ctx.pool, witness, step.pick),
          live: 'skipped',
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
