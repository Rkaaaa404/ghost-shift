import { describe, expect, it, vi } from 'vitest';
import { defaultLedger } from './test-support/ledgers';
import { DISPLAY_PRECISION, formatValue, wallClock } from './format';
import { SIGNALS_BY_WITNESS, WITNESSES, WITNESS_NAMES } from './witnesses';

vi.setConfig({ testTimeout: 300_000 });

const samples = defaultLedger().entries.filter((e) => e.kind === 'sample');

describe('format against the default ledger', () => {
  it('wallClock equals the HHMMSS part of every sample ID', () => {
    expect(samples.length).toBeGreaterThan(4000);
    for (const e of samples) {
      const hhmmss = e.id.split('-')[2] as string;
      expect(wallClock(e.t).replace(/:/g, ''), e.id).toBe(hhmmss);
    }
  });

  it('every sample matches SIGNALS_BY_WITNESS', () => {
    for (const e of samples) {
      if (e.kind !== 'sample') continue;
      expect(SIGNALS_BY_WITNESS[e.witness], e.id).toContain(e.code);
    }
  });

  it('formatValue output appears in each sample summary', () => {
    for (const e of samples) {
      if (e.kind !== 'sample' || e.code === 'STS') continue;
      expect(e.summary, e.id).toContain(formatValue(e.code, e.raw));
    }
  });
});

describe('format examples', () => {
  it('formats with the display precision', () => {
    expect(formatValue('CUR', 390)).toBe('39.0');
    expect(formatValue('TMP', 650)).toBe('65.0');
    expect(formatValue('SPD', 1103)).toBe('1103');
    expect(formatValue('VIB', 210)).toBe('2.10');
    expect(formatValue('VIB', 5)).toBe('0.05');
    expect(formatValue('CUR', 0)).toBe('0.0');
    expect(DISPLAY_PRECISION.VIB).toBe(2);
  });

  it('wallClock handles the window and the day wrap', () => {
    expect(wallClock(0)).toBe('01:50:00');
    expect(wallClock(370)).toBe('01:56:10');
    expect(wallClock(-1)).toBe('01:49:59');
    expect(wallClock(-8 * 3600)).toBe('17:50:00');
    expect(wallClock(900)).toBe('02:05:00');
  });

  it('names every witness once', () => {
    expect(new Set(WITNESSES).size).toBe(7);
    for (const w of WITNESSES) expect(WITNESS_NAMES[w]).toMatch(/^The /);
  });
});
