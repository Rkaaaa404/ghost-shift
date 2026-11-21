import { beforeAll, describe, expect, it } from 'vitest';
import { WINDOW_END_T } from '../constants';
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
