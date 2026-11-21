import { describe, expect, it } from 'vitest';
import { countFlashes } from './test-support/flash-count';
import {
  CHANNEL_RAMP_MS,
  busy,
  displayLevel,
  initChannel,
  stepChannel,
  updateChannel,
  wakeAt,
  type ChannelState,
} from './transitions';

const lights = (cursor = 604): ChannelState =>
  initChannel(1, cursor, CHANNEL_RAMP_MS.lights);

describe('lights channel: scrubbing across 605', () => {
  it('604 to 605 reaches 0 within 300 ms', () => {
    let s = updateChannel(lights(), 0, 605, 5000, false);
    expect(s.value).toBe(1);
    expect(displayLevel(s, 5150)).toBeCloseTo(0.5, 9);
    s = stepChannel(s, 5300);
    expect(s.value).toBe(0);
    expect(displayLevel(s, 5300)).toBe(0);
    expect(busy(s)).toBe(false);
  });

  it('605 to 604 cuts to on at once (a backward move is never delayed)', () => {
    let s = updateChannel(lights(), 0, 605, 5000, false);
    s = stepChannel(s, 5400);
    s = updateChannel(s, 1, 604, 5410, false);
    expect(displayLevel(s, 5410)).toBe(1);
    expect(s.value).toBe(1);
    expect(busy(s)).toBe(false);
    expect(s.srcMax).toBe(604);
  });

  it('alternating 604/605 every 100 ms for 3 s gives at most two transitions per rolling second', () => {
    let s = lights();
    const changes: number[] = [];
    const series: number[] = [];
    let last = s.lastChangeAt;
    for (let t = 0; t <= 3000; t += 100) {
      s = updateChannel(
        s,
        t % 200 === 0 ? 0 : 1,
        t % 200 === 0 ? 605 : 604,
        t,
        false,
      );
      if (s.lastChangeAt !== last) {
        changes.push(s.lastChangeAt);
        last = s.lastChangeAt;
      }
      for (let u = t; u < t + 100; u += 10) {
        s = stepChannel(s, u);
        series.push(displayLevel(s, u));
      }
    }
    for (const c of changes) {
      expect(
        changes.filter((o) => o >= c && o < c + 1000).length,
      ).toBeLessThanOrEqual(2);
    }
    expect(countFlashes(series, 100)).toBeLessThanOrEqual(1);
  });

  it('holds a reversal inside the gate, then opens it after 1000 ms', () => {
    let s = updateChannel(lights(), 0, 605, 0, false);
    s = updateChannel(stepChannel(s, 400), 1, 604, 400, false);
    expect(s.value).toBe(1);
    s = updateChannel(s, 0, 605, 500, false);
    expect(s.value).toBe(1);
    expect(wakeAt(s)).toBe(1400);
    s = stepChannel(s, 1399);
    expect(s.value).toBe(1);
    s = stepChannel(s, 1400);
    expect(wakeAt(s)).toBeNull();
    expect(busy(s)).toBe(true);
    expect(stepChannel(s, 1700).value).toBe(0);
  });
});

describe('Reduced_Motion', () => {
  it('cuts instead of ramping and gives one wake time when a change is gated', () => {
    let s = updateChannel(lights(), 0, 605, 0, true);
    expect(s.value).toBe(0);
    expect(busy(s)).toBe(false);
    s = updateChannel(s, 1, 604, 100, true);
    expect(s.value).toBe(1);
    s = updateChannel(s, 0, 605, 200, true);
    expect(s.value).toBe(1);
    expect(wakeAt(s)).toBe(1100);
    s = stepChannel(s, 1100);
    expect(s.value).toBe(0);
    expect(busy(s)).toBe(false);
    expect(wakeAt(s)).toBeNull();
  });
});

describe('a stable target', () => {
  it('never changes the value', () => {
    let s = lights();
    for (let t = 0; t < 5000; t += 37) {
      s = stepChannel(updateChannel(s, 1, 600 + (t % 4), t, false), t);
      expect(s.value).toBe(1);
      expect(busy(s)).toBe(false);
    }
  });

  it('ramps the glow at 500 ms per full scale and in proportion', () => {
    const glow = initChannel(0, 100, CHANNEL_RAMP_MS.glow);
    const s = updateChannel(glow, 0.5, 200, 1000, false);
    expect(stepChannel(s, 1249).value).toBeLessThan(0.5);
    expect(stepChannel(s, 1250).value).toBe(0.5);
  });
});
