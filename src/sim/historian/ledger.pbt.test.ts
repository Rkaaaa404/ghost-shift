import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SimError } from '../errors';
import type {
  EvidenceEntry,
  EvidenceId,
  NoteEntry,
  SampleEntry,
  WireTapRecord,
} from './evidence';
import {
  ALARM_ID_RE,
  NOTE_ID_RE,
  SAMPLE_ID_RE,
  STATUS_CHANGE_ID_RE,
  TREND_ID_RE,
} from './ids';
import { buildLedger, ledgerFromEntries } from './ledger';
import { runCase } from '../scenario/run-case';

function sample(i: number, t: number, raw = 100): SampleEntry {
  return {
    kind: 'sample',
    id: `EV-CUR-${String(i).padStart(6, '0')}` as EvidenceId,
    t,
    witness: 'drive',
    code: 'CUR',
    register: 40001,
    raw,
    summary: `Current ${(raw / 10).toFixed(1)} A`,
  };
}

function note(n: number, t: number): NoteEntry {
  return {
    kind: 'note',
    id: `EV-NOTE-${n}` as EvidenceId,
    t,
    witness: 'night-watch',
    n,
    text: 'x',
    register: null,
    raw: null,
    summary: 'Note',
  };
}

function tap(i: number, t: number): WireTapRecord {
  return {
    t,
    transactionId: i + 1,
    request: new Uint8Array([i & 0xff]),
    response: new Uint8Array([(i + 1) & 0xff]),
  };
}

/** Sorted times, with some negative ones, as the ledger would see them. */
const timesArb = fc
  .array(fc.integer({ min: -30_000, max: 1_000 }), { maxLength: 60 })
  .map((ts) => ts.sort((a, b) => a - b));

const anyFiniteT = fc.oneof(
  fc.integer({ min: -40_000, max: 1_200 }),
  fc.double({ noNaN: true, noDefaultInfinity: true, min: -40_000, max: 1_200 }),
);

describe('P8 visibleAt and wireTapAt never reveal the future', () => {
  it('equals the linear filter and never returns an entry with e.t > t', () => {
    fc.assert(
      fc.property(timesArb, anyFiniteT, (times, t) => {
        const entries: EvidenceEntry[] = times.map((tt, i) =>
          i % 3 === 0 ? note(i + 1, tt) : sample(i, tt),
        );
        const taps = times.map((tt, i) => tap(i, tt));
        const ledger = ledgerFromEntries(entries, taps);

        const visible = ledger.visibleAt(t);
        expect(visible.every((e) => e.t <= t)).toBe(true);
        expect(visible.map((e) => e.id)).toEqual(
          ledger.entries.filter((e) => e.t <= t).map((e) => e.id),
        );
        const visibleTap = ledger.wireTapAt(t);
        expect(visibleTap.every((r) => r.t <= t)).toBe(true);
        expect(visibleTap.map((r) => r.transactionId)).toEqual(
          ledger.wireTap.filter((r) => r.t <= t).map((r) => r.transactionId),
        );
      }),
    );
  });

  it('keeps every t < 0 entry and record visible at every cursor in [0, 900]', () => {
    fc.assert(
      fc.property(
        timesArb,
        fc.integer({ min: 0, max: 900 }),
        (times, cursor) => {
          const entries = times.map((tt, i) => sample(i, tt));
          const ledger = ledgerFromEntries(
            entries,
            times.map((tt, i) => tap(i, tt)),
          );
          const visible = new Set(ledger.visibleAt(cursor).map((e) => e.id));
          for (const e of ledger.entries) {
            if (e.t < 0) expect(visible.has(e.id)).toBe(true);
          }
          const visibleTap = new Set(
            ledger.wireTapAt(cursor).map((r) => r.transactionId),
          );
          for (const r of ledger.wireTap) {
            if (r.t < 0) expect(visibleTap.has(r.transactionId)).toBe(true);
          }
        },
      ),
    );
  });
});

describe('ledger validation and ordering', () => {
  it('handles infinities and rejects NaN with RangeError', () => {
    const ledger = ledgerFromEntries([sample(1, -5), sample(2, 7)], []);
    expect(ledger.visibleAt(Infinity)).toHaveLength(2);
    expect(ledger.visibleAt(-Infinity)).toHaveLength(0);
    expect(() => ledger.visibleAt(NaN)).toThrow(RangeError);
    expect(() => ledger.wireTapAt(NaN)).toThrow(RangeError);
  });

  it('returns frozen slices and looks entries up by ID', () => {
    const ledger = ledgerFromEntries([sample(1, 0), sample(2, 1)], []);
    expect(Object.isFrozen(ledger.entries)).toBe(true);
    expect(Object.isFrozen(ledger.visibleAt(0))).toBe(true);
    expect(ledger.byId('EV-CUR-000002')?.t).toBe(1);
    expect(ledger.byId('EV-CUR-999999')).toBeUndefined();
  });

  it('throws SimError on a duplicate ID, unsorted input, or a raw value out of range', () => {
    expect(() => ledgerFromEntries([sample(1, 0), sample(1, 1)], [])).toThrow(
      SimError,
    );
    expect(() => ledgerFromEntries([sample(1, 5), sample(2, 4)], [])).toThrow(
      SimError,
    );
    expect(() => buildLedger([sample(1, 5), sample(2, 4)], [])).toThrow(
      SimError,
    );
    expect(() => ledgerFromEntries([sample(1, 0, 601)], [])).toThrow(SimError);
    expect(() => ledgerFromEntries([sample(1, 0, -1)], [])).toThrow(SimError);
    expect(() => ledgerFromEntries([sample(1, 0, 1.5)], [])).toThrow(SimError);
    expect(() => ledgerFromEntries([], [tap(1, 5), tap(2, 4)])).toThrow(
      SimError,
    );
  });

  it('puts notes after simulator entries with the same t and keeps negative notes first', () => {
    const ledger = buildLedger(
      [sample(1, 0), sample(2, 10), sample(3, 10)],
      [
        { n: 1, t: -50, witness: 'day-shift', text: 'a' },
        { n: 2, t: 10, witness: 'night-watch', text: 'b' },
      ],
    );
    expect(ledger.entries.map((e) => e.id)).toEqual([
      'EV-NOTE-1',
      'EV-CUR-000001',
      'EV-CUR-000002',
      'EV-CUR-000003',
      'EV-NOTE-2',
    ]);
  });
});

const seedArb = fc.integer({ min: 0, max: 0xffffffff });
/** Each full-case run steps ~297 k ticks, so 25 runs exceed Vitest's 5 s default. */
const TEST_TIMEOUT_MS = 120_000;

const ID_RE_BY_KIND = {
  sample: SAMPLE_ID_RE,
  trend: TREND_ID_RE,
  'status-change': STATUS_CHANGE_ID_RE,
  alarm: ALARM_ID_RE,
  note: NOTE_ID_RE,
} as const;

describe('P7 ledger IDs and event timestamps (full case)', () => {
  it(
    'has unique register-map IDs and floor(scanMs / 1000) timestamps for every seed',
    () => {
      fc.assert(
        fc.property(seedArb, (seed) => {
          const { ledger } = runCase('case-1', seed);
          const ids = new Set<string>();
          for (const e of ledger.entries) {
            expect(ids.has(e.id)).toBe(false);
            ids.add(e.id);
            if (!ID_RE_BY_KIND[e.kind].test(e.id)) {
              throw new Error(
                `Entry ${e.id} does not match ${e.kind} ID format`,
              );
            }
            if (e.kind === 'status-change' || e.kind === 'alarm') {
              expect(e.t).toBe(Math.floor(e.scanMs / 1000));
            }
          }
          expect(ids.size).toBe(ledger.entries.length);
        }),
        { numRuns: 25 },
      );
    },
    TEST_TIMEOUT_MS,
  );
});
