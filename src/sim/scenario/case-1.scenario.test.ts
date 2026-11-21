import { describe, expect, it } from 'vitest';
import { CASE_1, CASE_1_BANDS } from '../../data/cases/case-1/scenario';
import { runCase } from './run-case';
import type { PollSnapshot } from './run-case';

/** Zero-noise run: every register equals its noise-free raw0 value. */
const run = runCase('case-1', CASE_1.defaultSeed, { noise: 'off' });

const REG = { CUR: 0, TMP: 1, SPD: 2, VIB: 4 } as const;

function windowRaw(code: keyof typeof REG, t: number): number {
  const poll = run.polls.find((p) => p.kind === 'window' && p.t === t);
  if (poll === undefined) throw new Error(`no window poll at t=${t}`);
  return poll.registers[REG[code]];
}

/** Distance from `raw` to the nearest edge of the band (negative when outside). */
function marginTo(
  code: keyof typeof REG,
  raw: number,
  edge: 'lo' | 'hi',
): number {
  const [lo, hi] = CASE_1_BANDS[code];
  return edge === 'lo' ? raw - lo : hi - raw;
}

describe('P13 band margins (zero noise)', () => {
  it('SPD: t=370 is in band and t=371 is below it, both by more than the noise amplitude', () => {
    const a = CASE_1.noise.SPD;
    expect(windowRaw('SPD', 370)).toBe(1200);
    expect(windowRaw('SPD', 371)).toBe(1103);
    expect(marginTo('SPD', windowRaw('SPD', 370), 'lo')).toBeGreaterThan(a);
    expect(-marginTo('SPD', windowRaw('SPD', 371), 'lo')).toBeGreaterThan(a);
  });

  it('CUR: t=380 is in band (136) and t=381 is above it (390), both by more than the noise amplitude', () => {
    const a = CASE_1.noise.CUR;
    expect(windowRaw('CUR', 380)).toBe(136);
    expect(windowRaw('CUR', 381)).toBe(390);
    expect(marginTo('CUR', windowRaw('CUR', 380), 'hi')).toBeGreaterThan(a);
    expect(-marginTo('CUR', windowRaw('CUR', 381), 'hi')).toBeGreaterThan(a);
  });

  it('TMP: t=402 is in band and t=403 is above it, both by more than the noise amplitude', () => {
    const a = CASE_1.noise.TMP;
    const t402 = windowRaw('TMP', 402);
    const t403 = windowRaw('TMP', 403);
    expect(marginTo('TMP', t402, 'hi')).toBeGreaterThan(a);
    expect(-marginTo('TMP', t403, 'hi')).toBeGreaterThan(a);
  });

  it('TMP: nothing in the window before t=403 is within noise of the band edge, and the trip temperature is near 118 C', () => {
    const a = CASE_1.noise.TMP;
    const [, hi] = CASE_1_BANDS.TMP;
    for (const p of run.polls) {
      if (p.t >= 0 && p.t <= 402) {
        expect(p.registers[REG.TMP] + a).toBeLessThanOrEqual(hi);
      }
    }
    const trip = windowRaw('TMP', 606);
    expect(trip).toBeGreaterThan(1150);
    expect(trip).toBeLessThan(1200);
  });

  it('trend VIB: every sample is inside 180-240 with a margin above the noise amplitude', () => {
    const a = CASE_1.noise.VIB;
    const [lo, hi] = CASE_1_BANDS.VIB;
    const trend: PollSnapshot[] = run.polls.filter((p) => p.kind === 'trend');
    expect(trend).toHaveLength(480);
    for (const p of trend) {
      const raw = p.registers[REG.VIB];
      expect(raw - lo).toBeGreaterThan(a);
      expect(hi - raw).toBeGreaterThan(a);
    }
  });

  it('trend TMP: every sample is inside its band with a margin above the noise amplitude', () => {
    const a = CASE_1.noise.TMP;
    const [lo, hi] = CASE_1_BANDS.TMP;
    for (const p of run.polls.filter((q) => q.kind === 'trend')) {
      const raw = p.registers[REG.TMP];
      expect(raw - lo).toBeGreaterThan(a);
      expect(hi - raw).toBeGreaterThan(a);
    }
  });

  it('CUR: every noise-free raw in t = 370..380 is within 120-136 and non-decreasing', () => {
    let prev = 0;
    for (let t = 370; t <= 380; t++) {
      const raw = windowRaw('CUR', t);
      expect(raw).toBeGreaterThanOrEqual(120);
      expect(raw).toBeLessThanOrEqual(136);
      expect(raw).toBeGreaterThanOrEqual(prev);
      prev = raw;
    }
  });
});
