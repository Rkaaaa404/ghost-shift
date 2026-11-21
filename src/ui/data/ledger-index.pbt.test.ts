import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Witness } from '../../sim';
import { CHART_CODES } from '../panels/charts/axes';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { buildLedgerIndex } from './ledger-index';
import type { LedgerIndex } from './ledger-index';

const SIGNALS = ['CUR', 'TMP', 'SPD', 'STS', 'VIB'] as const;
const WITNESSES: readonly Witness[] = [
  'drive',
  'stator',
  'belt',
  'logbook',
  'bearing',
  'day-shift',
  'night-watch',
];

let full: LedgerIndex;
let ids: readonly string[];

beforeAll(() => {
  const ledger = defaultLedger();
  full = buildLedgerIndex(ledger);
  ids = ledger.entries.map((e) => e.id);
});

const cursorArb = fc.oneof(
  fc.integer({ min: 0, max: WINDOW_END_T }),
  fc.constantFrom(...BOUNDARY_CURSORS),
);

describe('P20: the ledger index is cursor-bounded', () => {
  it('gives the same answers from the full ledger and the truncated ledger', () => {
    fc.assert(
      fc.property(cursorArb, (c) => {
        const cut = buildLedgerIndex(truncated(defaultLedger(), c));
        for (const code of SIGNALS) {
          expect(full.sampleAt(code, c)).toEqual(cut.sampleAt(code, c));
        }
        expect(full.eventsUpTo(c)).toEqual(cut.eventsUpTo(c));
        expect(full.previousEventT(c)).toEqual(cut.previousEventT(c));
        expect(full.logRowsUpTo(c)).toEqual(cut.logRowsUpTo(c));
        expect(full.alarmsUpTo(c)).toEqual(cut.alarmsUpTo(c));
        expect(full.notesUpTo(c)).toEqual(cut.notesUpTo(c));
        expect(full.pollAt(c)).toEqual(cut.pollAt(c));
        for (const code of CHART_CODES) {
          expect(full.linePoints(code, c)).toBe(cut.linePoints(code, c));
          expect(full.markers(code, 'above', c)).toBe(
            cut.markers(code, 'above', c),
          );
          expect(full.markers(code, 'below', c)).toBe(
            cut.markers(code, 'below', c),
          );
        }
        for (const w of WITNESSES) {
          expect(full.isSilent(w, c)).toBe(cut.isSilent(w, c));
        }
        for (const id of ids) {
          expect(full.isVisible(id, c)).toBe(cut.isVisible(id, c));
        }
      }),
      {
        numRuns: 200,
        examples: BOUNDARY_CURSORS.map((c) => [c] as [number]),
      },
    );
  }, 60_000);

  it('never returns data later than the cursor', () => {
    fc.assert(
      fc.property(cursorArb, (c) => {
        for (const e of full.eventsUpTo(c)) expect(e.t).toBeLessThanOrEqual(c);
        for (const e of full.logRowsUpTo(c)) expect(e.t).toBeLessThanOrEqual(c);
        for (const e of full.alarmsUpTo(c)) expect(e.t).toBeLessThanOrEqual(c);
        for (const e of full.notesUpTo(c)) expect(e.t).toBeLessThanOrEqual(c);
        expect(full.pollAt(c)?.t).toBe(c);
        const prev = full.previousEventT(c);
        if (prev !== null) expect(prev).toBeLessThan(c);
      }),
      { numRuns: 200 },
    );
  }, 60_000);
});
