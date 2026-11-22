import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { WINDOW_END_T } from '../constants';
import { reducer } from '../state/reducer';
import type { Action } from '../state/actions';
import type { PlaybackSpeed, UiState } from '../state/state';
import {
  caseDataFor,
  readyState,
  runSteps,
  stepsArb,
} from '../test-support/arbitraries';
import type { Step } from '../test-support/arbitraries';
import { dueCursor } from './use-playback';

/**
 * P1: playback (5.13, 6.1 to 6.4, 6.8, 6.11). Ticks are `playbackTick`
 * actions, one per 16 ms frame at most, as `usePlayback` dispatches them.
 */

const data = caseDataFor();
const ctx = { data, pool: [] };
const NUM_RUNS = 200;

const MANUAL: ReadonlySet<Action['type']> = new Set([
  'cursorSet',
  'cursorStepped',
  'previousEvent',
  'eventJump',
  'knownEndJump',
]);

type Branch =
  | 'generic'
  | 'uninterrupted'
  | 'interrupted'
  | 'reaches-end'
  | 'stop-at-alarms';

const tick = (ms: number): Step => ({ kind: 'tick', ms });
const play: Step = { kind: 'play' };
const speedStep = (pick: number): Step => ({ kind: 'speed', pick });
const stopStep: Step = { kind: 'stopAtAlarms' };

const manualArb: fc.Arbitrary<Step> = fc.oneof(
  fc
    .integer({ min: 0, max: WINDOW_END_T })
    .map((t): Step => ({ kind: 'cursor', t })),
  fc
    .constantFrom(-10, -1, 1, 10)
    .map((delta): Step => ({ kind: 'step', delta })),
  fc.constant<Step>({ kind: 'previousEvent' }),
  fc.constant<Step>({ kind: 'knownEnd' }),
  fc
    .integer({ min: 0, max: WINDOW_END_T })
    .map((t): Step => ({ kind: 'eventJump', mode: 'any', pick: 0, t })),
);

const runArb: fc.Arbitrary<{ branch: Branch; steps: Step[] }> = fc.oneof(
  {
    weight: 4,
    arbitrary: stepsArb(30).map((steps) => ({
      branch: 'generic' as const,
      steps,
    })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(
        fc.integer({ min: 0, max: 800 }),
        fc.nat(2),
        fc.array(fc.integer({ min: 50, max: 2000 }), {
          minLength: 1,
          maxLength: 6,
        }),
      )
      .map(([c, sp, ms]) => ({
        branch: 'uninterrupted' as const,
        steps: [
          { kind: 'cursor', t: c } as Step,
          speedStep(sp),
          play,
          ...ms.map(tick),
        ],
      })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(
        fc.integer({ min: 100, max: 700 }),
        fc.nat(2),
        manualArb,
        fc.integer({ min: 200, max: 2000 }),
      )
      .map(([c, sp, manual, ms]) => ({
        branch: 'interrupted' as const,
        steps: [
          { kind: 'cursor', t: c } as Step,
          speedStep(sp),
          play,
          tick(ms),
          manual,
          tick(ms),
        ],
      })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(
        fc.integer({ min: 850, max: 899 }),
        fc.array(fc.integer({ min: 500, max: 2000 }), {
          minLength: 2,
          maxLength: 4,
        }),
      )
      .map(([c, ms]) => ({
        branch: 'reaches-end' as const,
        steps: [
          { kind: 'cursor', t: c } as Step,
          speedStep(2),
          play,
          ...ms.map(tick),
        ],
      })),
  },
);

// "Stop at alarms" on (Should 30.1): a start a few seconds before the alarm at
// 380 or at 605, at any speed, with enough fake time to reach it, then Play
// again and more time, so the deck both stops and plays on.
const stopRunArb: fc.Arbitrary<{ branch: Branch; steps: Step[] }> = fc
  .tuple(
    fc.oneof(
      fc.integer({ min: 376, max: 379 }),
      fc.integer({ min: 601, max: 604 }),
    ),
    fc.nat(2),
    fc.array(fc.integer({ min: 1000, max: 2000 }), {
      minLength: 4,
      maxLength: 8,
    }),
    fc.array(fc.integer({ min: 200, max: 2000 }), {
      minLength: 1,
      maxLength: 3,
    }),
  )
  .map(([c, sp, before, after]) => ({
    branch: 'stop-at-alarms' as const,
    steps: [
      { kind: 'cursor', t: c } as Step,
      speedStep(sp),
      stopStep,
      play,
      ...before.map(tick),
      play,
      ...after.map(tick),
    ],
  }));

// The generic mix keeps its own weights; the Stop at alarms branch has its own on top.
const allRunsArb: fc.Arbitrary<{ branch: Branch; steps: Step[] }> = fc.oneof(
  { weight: 10, arbitrary: runArb },
  { weight: 3, arbitrary: stopRunArb },
);

describe('P1: playback', () => {
  it('keeps the cursor in range, ticks +1, pauses on manual actions, stops at 900', () => {
    const counts: Record<Branch, number> = {
      generic: 0,
      uninterrupted: 0,
      interrupted: 0,
      'reaches-end': 0,
      'stop-at-alarms': 0,
    };
    let ticksSeen = 0;
    let pausedByManual = 0;
    let reachedEnd = 0;
    let stoppedAtAlarm = 0;
    fc.assert(
      fc.property(allRunsArb, ({ branch, steps }) => {
        counts[branch] += 1;
        const trace = runSteps(steps, ctx);
        for (const { action, before, after } of trace) {
          expect(Number.isInteger(after.cursor)).toBe(true);
          expect(after.cursor).toBeGreaterThanOrEqual(0);
          expect(after.cursor).toBeLessThanOrEqual(WINDOW_END_T);
          if (
            action.type === 'playbackTick' &&
            before.playback.status === 'playing'
          ) {
            expect(after.cursor - before.cursor).toBe(1);
            ticksSeen += 1;
            // Stop at alarms: paused exactly on an alarm second, and only then (Should 30.1).
            if (after.cursor < WINDOW_END_T) {
              const onAlarm = data.index
                .alarmsUpTo(after.cursor)
                .some((a) => a.t === after.cursor);
              if (before.playback.stopAtAlarms && onAlarm) {
                expect(after.playback.status).toBe('paused');
                stoppedAtAlarm += 1;
              } else {
                expect(after.playback.status).toBe('playing');
              }
            }
          }
          if (MANUAL.has(action.type)) {
            expect(after.playback.status).toBe('paused');
            if (before.playback.status === 'playing') pausedByManual += 1;
          }
          if (after.cursor === WINDOW_END_T) {
            expect(after.playback.status).toBe('paused');
            if (before.playback.status === 'playing') reachedEnd += 1;
          }
          if (action.type !== 'playbackTick' && !MANUAL.has(action.type)) {
            // Nothing else moves the cursor of a playing deck on its own.
            if (
              action.type === 'playToggled' ||
              action.type === 'speedSet' ||
              action.type === 'playbackPaused'
            ) {
              expect(after.cursor).toBe(before.cursor);
            }
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
    // Vacuity guards: every branch ran, and each did what it is for.
    expect(counts.uninterrupted).toBeGreaterThan(10);
    expect(counts.interrupted).toBeGreaterThan(10);
    expect(counts['reaches-end']).toBeGreaterThan(10);
    expect(ticksSeen).toBeGreaterThan(10);
    expect(pausedByManual).toBeGreaterThan(10);
    expect(reachedEnd).toBeGreaterThan(10);
    expect(counts['stop-at-alarms']).toBeGreaterThan(10);
    expect(stoppedAtAlarm).toBeGreaterThan(10);
  });

  it('after n ms of uninterrupted play the cursor is min(900, c0 + floor(n s / 1000)) ± 1', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 899 }),
        fc.constantFrom<PlaybackSpeed>(1, 4, 16),
        fc.integer({ min: 0, max: 60_000 }),
        (c0, speed, n) => {
          let state: UiState = reducer(
            readyState(data, { cursor: c0, maxVisited: 660 }),
            { type: 'speedSet', speed },
          );
          state = reducer(state, { type: 'playToggled' });
          const origin = { ms: 0, cursor: c0 };
          for (let now = 16; now <= n; now += 16) {
            if (dueCursor(origin, now, speed) > state.cursor) {
              state = reducer(state, { type: 'playbackTick' });
            }
          }
          const expected = Math.min(
            WINDOW_END_T,
            c0 + Math.floor((n * speed) / 1000),
          );
          expect(Math.abs(state.cursor - expected)).toBeLessThanOrEqual(1);
          expect(state.cursor).toBeLessThanOrEqual(WINDOW_END_T);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
