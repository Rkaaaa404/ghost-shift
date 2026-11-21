import { beforeAll, describe, expect, it } from 'vitest';
import { WINDOW_END_T } from '../constants';
import {
  CHART_CODES,
  SIGNAL_AXES,
  TREND_AXES,
  TREND_CODES,
} from '../panels/charts/axes';
import { defaultLedger } from '../test-support/ledgers';
import { buildLedgerIndex } from './ledger-index';
import type { LedgerIndex } from './ledger-index';

let index: LedgerIndex;

beforeAll(() => {
  index = buildLedgerIndex(defaultLedger());
});

describe('LedgerIndex on the default seed', () => {
  it('serves samples per second (5.11)', () => {
    const at370 = index.sampleAt('SPD', 370);
    expect(at370?.id).toBe('EV-SPD-015610');
    expect(at370?.raw).toBe(1197);
    expect(index.sampleAt('SPD', 371)?.id).toBe('EV-SPD-015611');
    for (const code of ['CUR', 'TMP', 'SPD', 'STS', 'VIB'] as const) {
      for (let c = 0; c <= WINDOW_END_T; c++) {
        expect(index.sampleAt(code, c)?.t).toBe(c);
      }
    }
  });

  it('finds the previous event strictly before the cursor', () => {
    expect(index.previousEventT(380)).toBe(340);
    expect(index.previousEventT(340)).toBeNull();
    expect(index.previousEventT(0)).toBeNull();
    expect(index.previousEventT(381)).toBe(380);
  });

  it('lists the events visible at 605 with the stop events last', () => {
    const events = index.eventsUpTo(605);
    const last = events.slice(-5);
    expect(last.every((e) => e.t === 605)).toBe(true);
    expect(last.map((e) => e.id).sort()).toEqual(
      [
        'EV-ALM-2',
        'EV-ALM-3',
        'EV-STS-020005-B0',
        'EV-STS-020005-B2',
        'EV-STS-020005-B3',
      ].sort(),
    );
    expect(events.every((e) => e.t <= 605)).toBe(true);
    expect(index.eventsUpTo(604).some((e) => e.t === 605)).toBe(false);
  });

  it('lists log rows and alarms only up to the cursor', () => {
    expect(index.alarmsUpTo(379)).toHaveLength(0);
    expect(index.alarmsUpTo(380).map((a) => a.id)).toEqual(['EV-ALM-1']);
    expect(index.logRowsUpTo(380).map((r) => r.id)).toContain(
      'EV-STS-015620-B1',
    );
    expect(index.logRowsUpTo(379).some((r) => r.t > 379)).toBe(false);
  });

  it('reports a witness silent until their first own entry', () => {
    expect(index.isSilent('night-watch', 339)).toBe(true);
    expect(index.isSilent('night-watch', 340)).toBe(false);
    expect(index.isSilent('day-shift', 0)).toBe(false);
  });

  it('returns the poll for exactly the cursor second', () => {
    for (let c = 0; c <= WINDOW_END_T; c++) {
      expect(index.pollAt(c)?.t).toBe(c);
    }
  });

  it('includes pre-window notes at cursor 0', () => {
    expect(index.notesUpTo(0).map((n) => n.id)).toEqual(['EV-NOTE-1']);
    expect(index.notesUpTo(339).map((n) => n.id)).toEqual(['EV-NOTE-1']);
  });

  it('resolves ids to times and visibility', () => {
    expect(index.tOf('EV-SPD-015610')).toBe(370);
    expect(index.tOf('EV-NOPE-1')).toBeUndefined();
    expect(index.isVisible('EV-SPD-015610', 370)).toBe(true);
    expect(index.isVisible('EV-SPD-015610', 369)).toBe(false);
    expect(index.isVisible('EV-NOPE-1', 900)).toBe(false);
  });

  it('keeps the trend series, lowest and highest, always available', () => {
    expect(index.trend.VIB.entries.length).toBe(480);
    expect(index.trend.TMP.entries.length).toBe(480);
    const { lowest, highest } = index.trend.VIB;
    expect(lowest).toBeDefined();
    expect(highest).toBeDefined();
    for (const e of index.trend.VIB.entries) {
      expect(e.raw).toBeGreaterThanOrEqual(lowest?.raw ?? Infinity);
      expect(e.raw).toBeLessThanOrEqual(highest?.raw ?? -Infinity);
    }
  });

  it('freezes what it returns', () => {
    expect(Object.isFrozen(index.eventsUpTo(660))).toBe(true);
    expect(Object.isFrozen(index.events)).toBe(true);
    expect(Object.isFrozen(index.samples.CUR)).toBe(true);
  });
});

describe('fixed chart axes (5.3)', () => {
  it('fit every default-seed sample and trend value', () => {
    for (const code of CHART_CODES) {
      const { lo, hi } = SIGNAL_AXES[code];
      for (let c = 0; c <= WINDOW_END_T; c++) {
        const raw = index.sampleAt(code, c)?.raw;
        expect(raw).toBeDefined();
        expect(raw).toBeGreaterThanOrEqual(lo);
        expect(raw).toBeLessThanOrEqual(hi);
      }
    }
    for (const code of TREND_CODES) {
      const { lo, hi } = TREND_AXES[code];
      for (const e of index.trend[code].entries) {
        expect(e.raw).toBeGreaterThanOrEqual(lo);
        expect(e.raw).toBeLessThanOrEqual(hi);
      }
    }
  });

  it('records the A2 value ranges the axes were chosen from', () => {
    const range = (code: 'CUR' | 'TMP' | 'SPD' | 'VIB'): [number, number] => {
      const raws = Array.from(
        { length: WINDOW_END_T + 1 },
        (_, c) => index.sampleAt(code, c)?.raw ?? NaN,
      );
      return [Math.min(...raws), Math.max(...raws)];
    };
    expect(range('CUR')).toEqual([0, 392]);
    expect(range('TMP')).toEqual([649, 1181]);
    expect(range('SPD')).toEqual([0, 1203]);
    expect(range('VIB')).toEqual([24, 1419]);
    expect([index.trend.VIB.lowest?.raw, index.trend.VIB.highest?.raw]).toEqual(
      [204, 216],
    );
    expect([index.trend.TMP.lowest?.raw, index.trend.TMP.highest?.raw]).toEqual(
      [649, 651],
    );
  });

  it('keeps the band inside every axis', () => {
    for (const code of CHART_CODES) {
      const { lo, hi, band } = SIGNAL_AXES[code];
      expect(band[0]).toBeGreaterThan(lo);
      expect(band[1]).toBeLessThan(hi);
    }
  });
});

describe('chart geometry (6.2)', () => {
  it('uses x = 10 + t and a y that grows downward as the value falls', () => {
    const pts = index.linePoints('SPD', 3).split(' ');
    expect(pts).toHaveLength(4);
    expect(pts.map((p) => Number(p.split(',')[0]))).toEqual([10, 11, 12, 13]);
    const y = (c: number): number =>
      Number(index.linePoints('SPD', c).split(' ')[c]?.split(',')[1]);
    // 1197 rpm at t=370 sits above (smaller y) the 0 rpm floor at t=900.
    expect(y(370)).toBeLessThan(y(900));
  });

  it('joins only points up to the cursor', () => {
    for (const c of [0, 339, 380, 900]) {
      expect(index.linePoints('CUR', c).split(' ')).toHaveLength(c + 1);
    }
  });

  it('draws no marker for an in-band stretch and some once a signal leaves its band', () => {
    expect(index.markers('SPD', 'below', 369)).toBe('');
    expect(index.markers('SPD', 'below', 371)).not.toBe('');
    expect(index.markers('SPD', 'above', 900)).toBe('');
    expect(index.markers('CUR', 'above', 0)).toBe('');
    expect(index.markers('CUR', 'above', 660)).not.toBe('');
  });

  it('keeps trend points inside the plot', () => {
    for (const code of TREND_CODES) {
      const pts = index.trend[code].points.split(' ');
      expect(pts).toHaveLength(480);
      for (const p of pts) {
        const [x, y] = p.split(',').map(Number) as [number, number];
        expect(x).toBeGreaterThanOrEqual(10);
        expect(x).toBeLessThanOrEqual(910);
        expect(y).toBeGreaterThanOrEqual(10);
        expect(y).toBeLessThanOrEqual(150);
      }
    }
  });
});
