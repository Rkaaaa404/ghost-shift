import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Narration } from '../../engine';
import type { EvidenceLedger } from '../../sim';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import { buildLedgerIndex } from '../data/ledger-index';
import type { LedgerIndex } from '../data/ledger-index';
import type { Action } from '../state/actions';
import type { GuideState, GuideStep } from '../state/state';
import {
  caseDataFor,
  narrationPool,
  runSteps,
  stepsArb,
} from '../test-support/arbitraries';
import type {
  Step,
  StepContext,
  TraceEntry,
} from '../test-support/arbitraries';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { foremanNoteFor } from './guide';
import type { NoteKey } from './guide';

const data = caseDataFor();
const NUM_RUNS = 200;
let ctx: StepContext;

beforeAll(async () => {
  const pool: readonly Narration[] = await narrationPool(data);
  ctx = { data, pool };
});

const STEPS: readonly GuideStep[] = [1, 2, 3, 4, 5, 6, 7];
const KEYS: readonly NoteKey[] = [
  ...STEPS,
  'supported',
  'contradicted',
  'insufficient',
];

/** The index of the ledger as known at `c`, built once per cursor. */
const truncatedIndexes = new Map<number, LedgerIndex>();
function truncatedIndex(c: number): LedgerIndex {
  let index = truncatedIndexes.get(c);
  if (index === undefined) {
    const ledger: EvidenceLedger = truncated(defaultLedger(), c);
    index = buildLedgerIndex(ledger);
    truncatedIndexes.set(c, index);
  }
  return index;
}

const ID_PATTERN = /EV-[A-Z]+/;
const TIME_PATTERN = /\d{1,2}:\d{2}/;
// A number that stands alone, as a reading would. "16x" is a speed name, not a value.
const VALUE_PATTERN = /(?<![\w.])\d+(?:\.\d+)?(?![\w])/;

const cursorArb = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 0, max: WINDOW_END_T }) },
  { weight: 2, arbitrary: fc.constantFrom(...BOUNDARY_CURSORS) },
);

describe('P7: guide no-future (15.3, 15.4, 20.6)', () => {
  it('gives the same note from the Ledger and from truncated(c), with no ID, value or time', () => {
    let alarmVariants = 0;
    let plainVariants = 0;
    fc.assert(
      fc.property(fc.constantFrom(...KEYS), cursorArb, (key, c) => {
        const full = foremanNoteFor(key, { cursor: c }, data.index);
        const cut = foremanNoteFor(key, { cursor: c }, truncatedIndex(c));
        expect(cut).toEqual(full);
        for (const text of [full.title, full.text]) {
          expect(text).not.toMatch(ID_PATTERN);
          expect(text).not.toMatch(TIME_PATTERN);
          // Line 3 is the line's name, not a reading.
          expect(text.replaceAll('Line 3', 'the line')).not.toMatch(
            VALUE_PATTERN,
          );
        }
        expect(full.cursorRef).toBeLessThanOrEqual(c);
        if (key === 4) {
          const alarms = data.index.alarmsUpTo(c);
          const variant = full.text.startsWith('The last alarm');
          // The alarm variant appears only when an alarm with t <= c exists.
          expect(variant).toBe(alarms.length > 0);
          if (variant) {
            alarmVariants += 1;
            expect(full.cursorRef).toBe(alarms[0]?.t);
          } else {
            plainVariants += 1;
            expect(full.cursorRef).toBe(0);
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
    // Each step 4 variant was reached (a note for step 4 is drawn in about a tenth of runs).
    expect(alarmVariants).toBeGreaterThan(0);
    expect(plainVariants).toBeGreaterThan(0);
  }, 60_000);

  it('gives step 4 both variants from dedicated cursors', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          { weight: 1, arbitrary: fc.integer({ min: 0, max: 379 }) },
          { weight: 1, arbitrary: fc.integer({ min: 380, max: 900 }) },
        ),
        (c) => {
          const full = foremanNoteFor(4, { cursor: c }, data.index);
          const cut = foremanNoteFor(4, { cursor: c }, truncatedIndex(c));
          expect(cut).toEqual(full);
          expect(full.text.startsWith('The last alarm')).toBe(c >= 380);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);
});

// ---- P8 ----

const MANUAL = new Set<Action['type']>([
  'cursorSet',
  'cursorStepped',
  'previousEvent',
  'eventJump',
  'knownEndJump',
]);

const replay: Step = { kind: 'guide', mode: 'replay' };
const acknowledge: Step = { kind: 'guide', mode: 'acknowledge' };
const play: Step = { kind: 'play' };
const openNotebook: Step = { kind: 'notebook', mode: 'open', pick: 0 };

/** Replay, "Got it", Play, open the Notebook: step 4 begins at the Cursor the prefix leaves. */
const toStep4 = (cursor: number | null): Step[] => [
  replay,
  ...(cursor === null ? [] : [{ kind: 'cursor', t: cursor } as Step]),
  acknowledge,
  play,
  openNotebook,
];

const genericArb: fc.Arbitrary<Step[]> = stepsArb(30).map((steps) => [
  replay,
  ...steps,
]);
const suffixArb = stepsArb(15);

interface Branch {
  name: 'generic' | 'step4-alarm' | 'step4-none' | 'skip' | 'replay';
  steps: Step[];
}

const branchArb: fc.Arbitrary<Branch> = fc.oneof(
  {
    weight: 4,
    arbitrary: genericArb.map((steps): Branch => ({ name: 'generic', steps })),
  },
  {
    // Step 4 begins at 660, with the alarms at 380 and 605 visible.
    weight: 3,
    arbitrary: suffixArb.map((s): Branch => ({
      name: 'step4-alarm',
      steps: [...toStep4(null), ...s],
    })),
  },
  {
    // Step 4 begins at a cursor before the first alarm: no baseline.
    weight: 3,
    arbitrary: fc
      .tuple(fc.integer({ min: 0, max: 379 }), suffixArb)
      .map(([c, s]): Branch => ({
        name: 'step4-none',
        steps: [...toStep4(c), ...s],
      })),
  },
  {
    // Skip after step 1.
    weight: 2,
    arbitrary: suffixArb.map((s): Branch => ({
      name: 'skip',
      steps: [replay, acknowledge, { kind: 'guide', mode: 'skip' }, ...s],
    })),
  },
  {
    // Replay while step 3 is active.
    weight: 2,
    arbitrary: suffixArb.map((s): Branch => ({
      name: 'replay',
      steps: [replay, acknowledge, play, replay, ...s],
    })),
  },
);

const stepNo = (g: GuideState): number | null =>
  g.status === 'running' ? g.step : null;

/** The spec predicate of 15.1, written from the table and not from the implementation. */
function expectedCompletion(
  step: GuideStep,
  e: TraceEntry,
  baseline: number | null,
): boolean {
  const { before, after, action } = e;
  switch (step) {
    case 1:
      return action.type === 'guideAcknowledged';
    case 2:
      return (
        action.type === 'playToggled' &&
        before.playback.status === 'paused' &&
        after.playback.status === 'playing'
      );
    case 3:
      return (
        (action.type === 'notebookOpened' ||
          action.type === 'roomWitnessActivated') &&
        !before.notebook.open &&
        after.notebook.open
      );
    case 4:
      return (
        MANUAL.has(action.type) &&
        after.cursor !== before.cursor &&
        (baseline === null || after.cursor < baseline)
      );
    case 5:
      return (
        (action.type === 'narrationReceived' &&
          after.testimony !== before.testimony) ||
        (action.type === 'roomWitnessActivated' &&
          action.reuse === 'reuse-exchange')
      );
    case 6:
      return after.pinSet.some((id) => !before.pinSet.includes(id));
    case 7:
      return (
        after.current !== null && after.current.seq !== before.current?.seq
      );
  }
}

interface Seen {
  step4Alarm: number;
  step4None: number;
  skipMid: number;
  replayMid: number;
}

function check(trace: readonly TraceEntry[]): Seen {
  const seen: Seen = { step4Alarm: 0, step4None: 0, skipMid: 0, replayMid: 0 };
  // The earliest alarm visible when step 4 began, tracked here and not read from the guide.
  let baseline: number | null = null;
  for (const e of trace) {
    const { before, after, action } = e;
    const was = before.guide;
    const now = after.guide;
    if (now.status === 'running' && now.step === 4 && was !== now) {
      baseline = data.index.alarmsUpTo(after.cursor)[0]?.t ?? null;
      expect(now.baselineT).toBe(baseline);
      if (action.type !== 'guideReplayed' && stepNo(was) === 3) {
        if (baseline === null) seen.step4None += 1;
        else seen.step4Alarm += 1;
      }
    }
    if (was.status === 'running') {
      const n = was.step;
      if (action.type === 'guideSkipped') {
        expect(now).toEqual({ status: 'off' });
        if (n >= 2) seen.skipMid += 1;
      } else if (action.type === 'guideReplayed') {
        expect(now).toMatchObject({ status: 'running', step: 1 });
        if (n >= 2) seen.replayMid += 1;
      } else if (now.status === 'running' && now.step === n) {
        // No change: the predicate did not hold.
        expect(
          expectedCompletion(n, e, baseline),
          `step ${n} should complete`,
        ).toBe(false);
      } else {
        // A change: the predicate of the active step held, and it is the next step or the closing note.
        expect(expectedCompletion(n, e, baseline), `step ${n} completed`).toBe(
          true,
        );
        if (n < 7)
          expect(now).toMatchObject({ status: 'running', step: n + 1 });
        else expect(now.status).toBe('closing');
      }
      // Ticks, speed changes, hints and detail never complete a step.
      if (
        action.type === 'playbackTick' ||
        action.type === 'speedSet' ||
        action.type === 'hintTierOpened' ||
        action.type === 'detailOpened'
      ) {
        expect(now).toBe(was);
      }
    }
    if (action.type === 'guideSkipped' || action.type === 'guideReplayed') {
      expect(after.pinSet).toBe(before.pinSet);
      expect(after.testimony).toBe(before.testimony);
      expect(after.current).toBe(before.current);
      expect(after.cursor).toBe(before.cursor);
    }
  }
  return seen;
}

describe('P8: a guide step completes only by its own action (15.1, 15.5, 16.3, 16.7, R7)', () => {
  it('changes the step only when the active step predicate holds', () => {
    const ran = {
      generic: 0,
      'step4-alarm': 0,
      'step4-none': 0,
      skip: 0,
      replay: 0,
    };
    const reached = { step4Alarm: 0, step4None: 0, skipMid: 0, replayMid: 0 };
    fc.assert(
      fc.property(branchArb, ({ name, steps }) => {
        ran[name] += 1;
        const seen = check(runSteps(steps, ctx));
        // Each dedicated branch reaches its situation every time.
        if (name === 'step4-alarm') expect(seen.step4Alarm).toBeGreaterThan(0);
        if (name === 'step4-none') expect(seen.step4None).toBeGreaterThan(0);
        if (name === 'skip') expect(seen.skipMid).toBeGreaterThan(0);
        if (name === 'replay') expect(seen.replayMid).toBeGreaterThan(0);
        reached.step4Alarm += seen.step4Alarm;
        reached.step4None += seen.step4None;
        reached.skipMid += seen.skipMid;
        reached.replayMid += seen.replayMid;
      }),
      { numRuns: NUM_RUNS },
    );
    // Vacuity guards: every branch has a fixed share of the runs and its counter moved.
    for (const name of Object.keys(ran) as (keyof typeof ran)[]) {
      expect(ran[name], `${name} runs`).toBeGreaterThan(10);
    }
    expect(reached.step4Alarm).toBeGreaterThan(10);
    expect(reached.step4None).toBeGreaterThan(10);
    expect(reached.skipMid).toBeGreaterThan(10);
    expect(reached.replayMid).toBeGreaterThan(10);
  }, 60_000);
});
