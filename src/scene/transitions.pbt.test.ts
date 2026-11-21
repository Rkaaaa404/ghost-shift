import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { GATE_MS } from './constants';
import { toVisualParams } from './mapping';
import {
  arbModelSequence,
  type ModelSequence,
} from './test-support/arbitraries';
import { countFlashes } from './test-support/flash-count';
import {
  TICK_MS,
  simulate,
  stepTimes,
  type Channels,
} from './test-support/governor-sim';
import {
  CHANNEL_RAMP_MS,
  displayLevel,
  initChannel,
  stepChannel,
  updateChannel,
} from './transitions';

const TIMEOUT = 60_000;
const CHANNELS = ['lights', 'beacon', 'glow'] as const;
const EPS = 1e-9;

function describeSeq(seq: ModelSequence): string {
  return JSON.stringify({
    bLights: seq.bLights,
    bBeacon: seq.bBeacon,
    steps: seq.steps.map((s, i) => [
      stepTimes(seq)[i],
      s.model.cursor,
      s.model.reducedMotion,
    ]),
  });
}

describe('P8 governor no-future', () => {
  it(
    'never shows state from a later cursor than the current one',
    () => {
      fc.assert(
        fc.property(arbModelSequence(), (seq) => {
          const seen: {
            cursor: number;
            lights: number;
            beacon: number;
            glow: number;
          }[] = [];
          let cursor = -1;
          const check = (ch: Channels, now: number, where: string): void => {
            for (const name of CHANNELS) {
              const s = ch[name];
              const msg = `${where} ${name} t=${now} cursor=${cursor} ${describeSeq(seq)}`;
              expect(s.srcMax, msg).toBeLessThanOrEqual(cursor);
              const pool = seen
                .filter((o) => o.cursor <= cursor)
                .map((o) => o[name]);
              const lo = Math.min(...pool) - EPS;
              const hi = Math.max(...pool) + EPS;
              for (const v of [s.value, displayLevel(s, now)]) {
                expect(v, msg).toBeGreaterThanOrEqual(lo);
                expect(v, msg).toBeLessThanOrEqual(hi);
              }
            }
          };
          const times = stepTimes(seq);
          simulate(seq, 1500, {
            onUpdate(now, model, ch) {
              const p = toVisualParams(model);
              cursor = model.cursor;
              seen.push({
                cursor,
                lights: p.lightsOn ? 1 : 0,
                beacon: p.beaconLit ? 1 : 0,
                glow: p.glow,
              });
              check(ch, now, `update#${times.indexOf(now)}`);
            },
            onTick(now, _p, ch) {
              check(ch, now, 'tick');
            },
          });
        }),
        { numRuns: 200 },
      );
    },
    TIMEOUT,
  );
});

describe('P9 governor flash safety', () => {
  it(
    'gives at most 1 flash per channel and 3 summed in any one-second window',
    () => {
      fc.assert(
        fc.property(arbModelSequence(), (seq) => {
          const overhead: number[] = [];
          const lamp: number[] = [];
          simulate(seq, 2000, {
            onTick(_now, _p, _ch, levels) {
              overhead.push(levels.overhead);
              lamp.push(levels.lamp);
            },
          });
          const a = countFlashes(overhead, 60);
          const b = countFlashes(lamp, 60);
          const msg = `${describeSeq(seq)} overhead=${a} lamp=${b}`;
          expect(a, msg).toBeLessThanOrEqual(1);
          expect(b, msg).toBeLessThanOrEqual(1);
          expect(a + b, msg).toBeLessThanOrEqual(3);
        }),
        { numRuns: 300 },
      );
    },
    TIMEOUT,
  );
});

/** Sequences that end after a long quiet gap with a step across the lights boundary. */
const arbUngated: fc.Arbitrary<ModelSequence> = fc
  .tuple(
    arbModelSequence(),
    fc.integer({ min: 2500, max: 6000 }),
    fc.integer({ min: 0, max: 300 }),
  )
  .map(([seq, gap, extra]) => {
    const last = seq.steps[
      seq.steps.length - 1
    ] as ModelSequence['steps'][number];
    const cursor = Math.min(900, seq.bLights + extra);
    const lightsOn = cursor < seq.bLights;
    const beaconOn = cursor >= seq.bBeacon;
    return {
      ...seq,
      steps: [
        ...seq.steps,
        {
          dtMs: gap,
          model: {
            ...last.model,
            cursor,
            lightsOn,
            beaconOn,
            status: {
              ...last.model.status,
              torqueWarning: beaconOn,
              thermalTrip: !lightsOn,
            },
          },
        },
      ],
    };
  });

describe('P10 governor latency', () => {
  it(
    'equals the target within GATE_MS plus the ramp after the Model stops changing',
    () => {
      fc.assert(
        fc.property(arbModelSequence(), (seq) => {
          const times = stepTimes(seq);
          const end = times[times.length - 1] as number;
          const ch = simulate(seq, 0);
          const last = toVisualParams(
            (seq.steps[seq.steps.length - 1] as ModelSequence['steps'][number])
              .model,
          );
          const target = {
            lights: last.lightsOn ? 1 : 0,
            beacon: last.beaconLit ? 1 : 0,
            glow: last.glow,
          };
          for (const name of CHANNELS) {
            const at = end + GATE_MS + CHANNEL_RAMP_MS[name];
            const s = stepChannel(ch[name], at);
            expect(s.value, `${name} ${describeSeq(seq)}`).toBeCloseTo(
              target[name],
              9,
            );
          }
        }),
        { numRuns: 200 },
      );
    },
    TIMEOUT,
  );

  it(
    'turns the lights off within 300 ms when the previous change was at least GATE_MS earlier',
    () => {
      const seen = { ungated: 0, other: 0 };
      fc.assert(
        fc.property(
          fc.oneof(
            {
              weight: 1,
              arbitrary: arbUngated.map((s) => ['ungated', s] as const),
            },
            {
              weight: 1,
              arbitrary: arbModelSequence().map((s) => ['other', s] as const),
            },
          ),
          ([branch, seq]) => {
            const times = stepTimes(seq);
            const n = seq.steps.length;
            const lastStep = seq.steps[n - 1] as ModelSequence['steps'][number];
            const now = times[n - 1] as number;
            // Replay all but the last step, then step to `now` to read the gate state.
            const head: ModelSequence = {
              ...seq,
              steps: seq.steps.slice(0, n - 1),
            };
            if (head.steps.length === 0) return;
            const before = simulate(head, 0);
            const stepped = stepChannel(before.lights, now);
            const p = toVisualParams(lastStep.model);
            const after = updateChannel(
              stepped,
              p.lightsOn ? 1 : 0,
              lastStep.model.cursor,
              now,
              p.reducedMotion,
            );
            const eligible =
              !p.lightsOn &&
              stepped.value > 0 &&
              now - stepped.lastChangeAt >= GATE_MS;
            if (eligible) {
              if (branch === 'ungated') seen.ungated += 1;
              else seen.other += 1;
              const level = displayLevel(
                stepChannel(after, now + 300),
                now + 300,
              );
              expect(level, describeSeq(seq)).toBeCloseTo(0, 9);
            }
          },
        ),
        { numRuns: 300 },
      );
      expect(seen.ungated).toBeGreaterThan(0);
      expect(seen.other).toBeGreaterThan(0);
    },
    TIMEOUT,
  );
});

describe('initChannel', () => {
  it('starts settled', () => {
    const s = initChannel(1, 604, CHANNEL_RAMP_MS.lights);
    expect(displayLevel(s, 0)).toBe(1);
    expect(TICK_MS).toBeCloseTo(16.667, 2);
  });
});
