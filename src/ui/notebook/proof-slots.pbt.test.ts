import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import type { EvidenceEntry, SampleEntry } from '../../sim';
import { CASE_1_BANDS } from '../../data/cases/case-1/scenario';
import { buildLedgerIndex } from '../data/ledger-index';
import type { LedgerIndex } from '../data/ledger-index';
import { defaultLedger } from '../test-support/ledgers';
import { buildProofBoard } from './proof-slots';
import type { ProofBoard } from './proof-slots';

/**
 * P-G1: properties of buildProofBoard on the default seed. Each branch is
 * drawn from its own weighted arbitrary and counted; the run fails if a
 * branch is never reached (a vacuous pass).
 */

const BANDED = ['CUR', 'TMP', 'SPD', 'VIB'] as const;
const CHAIN = ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'];
const UNRESOLVED = ['EV-NOPE-1', 'EV-NOPE-2', 'EV-NOPE-3'];

type Kind =
  | 'none'
  | 'inBandOnly'
  | 'outOnly'
  | 'fullChain'
  | 'alarmsOnly'
  | 'alarmsNoSlot3'
  | 'statusOnly'
  | 'trendAndNotes'
  | 'duplicates'
  | 'unresolved';

interface Case {
  kind: Kind;
  ids: string[];
}

let ledger: ReturnType<typeof defaultLedger>;
let index: LedgerIndex;
let inBand: string[];
let outBand: string[];
let alarms: string[];
let statusOn: string[];
let trendAndNotes: string[];
let everything: string[];

beforeAll(() => {
  ledger = defaultLedger();
  index = buildLedgerIndex(ledger);
  inBand = [];
  outBand = [];
  alarms = [];
  statusOn = [];
  trendAndNotes = [];
  everything = [];
  for (const e of ledger.entries as readonly EvidenceEntry[]) {
    everything.push(e.id);
    if (e.kind === 'sample' && (BANDED as readonly string[]).includes(e.code)) {
      const s = e as SampleEntry;
      const [lo, hi] = CASE_1_BANDS[s.code as (typeof BANDED)[number]];
      if (e.t < 0) continue;
      if (s.raw < lo || s.raw > hi) outBand.push(e.id);
      else inBand.push(e.id);
    } else if (e.kind === 'alarm') alarms.push(e.id);
    else if (e.kind === 'status-change' && e.value === 1) statusOn.push(e.id);
    else if (e.kind === 'trend' || e.kind === 'note') trendAndNotes.push(e.id);
  }
  for (const id of CHAIN) {
    expect(everything, `${id} exists on the default seed`).toContain(id);
  }
});

const uniqueFrom = (pool: readonly string[], min: number, max: number) =>
  fc.uniqueArray(fc.constantFrom(...pool), { minLength: min, maxLength: max });

const branches = (): fc.WeightedArbitrary<Case>[] => [
  { weight: 1, arbitrary: fc.constant({ kind: 'none', ids: [] }) },
  {
    weight: 2,
    arbitrary: uniqueFrom(inBand, 1, 5).map((ids) => ({
      kind: 'inBandOnly' as const,
      ids,
    })),
  },
  {
    weight: 2,
    arbitrary: uniqueFrom(outBand, 1, 4).map((ids) => ({
      kind: 'outOnly' as const,
      ids,
    })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(fc.constant(CHAIN), uniqueFrom(everything, 0, 3))
      .map(([chain, extra]) => ({
        kind: 'fullChain' as const,
        ids: [...chain, ...extra],
      })),
  },
  {
    weight: 1,
    arbitrary: uniqueFrom(alarms, 1, 3).map((ids) => ({
      kind: 'alarmsOnly' as const,
      ids,
    })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(fc.constant(CHAIN.slice(0, 2)), uniqueFrom(alarms, 1, 2))
      .map(([chain, extra]) => ({
        kind: 'alarmsNoSlot3' as const,
        ids: [...chain, ...extra],
      })),
  },
  {
    weight: 1,
    arbitrary: uniqueFrom(statusOn, 1, 2).map((ids) => ({
      kind: 'statusOnly' as const,
      ids,
    })),
  },
  {
    weight: 1,
    arbitrary: uniqueFrom(trendAndNotes, 1, 4).map((ids) => ({
      kind: 'trendAndNotes' as const,
      ids,
    })),
  },
  {
    weight: 2,
    arbitrary: fc
      .array(fc.constantFrom(...everything), { minLength: 1, maxLength: 8 })
      .map((ids) => ({ kind: 'duplicates' as const, ids })),
  },
  {
    weight: 1,
    arbitrary: fc
      .tuple(uniqueFrom(inBand, 1, 3), uniqueFrom(UNRESOLVED, 1, 2))
      .map(([a, b]) => ({ kind: 'unresolved' as const, ids: [...a, ...b] })),
  },
];

const caseArb = (): fc.Arbitrary<Case> => fc.oneof(...branches());

const ORDER = (a: EvidenceEntry, b: EvidenceEntry): number =>
  a.t !== b.t ? a.t - b.t : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

const entryOf = (id: string | null): EvidenceEntry | undefined =>
  id === null ? undefined : ledger.byId(id);

function isOutSample(e: EvidenceEntry): boolean {
  if (e.kind !== 'sample' || !(BANDED as readonly string[]).includes(e.code))
    return false;
  const [lo, hi] = CASE_1_BANDS[e.code as (typeof BANDED)[number]];
  return e.raw < lo || e.raw > hi;
}

function isInSample(e: EvidenceEntry): boolean {
  return (
    e.kind === 'sample' &&
    (BANDED as readonly string[]).includes(e.code) &&
    !isOutSample(e)
  );
}

function codeOf(e: EvidenceEntry | undefined): string | undefined {
  return e?.kind === 'sample' ? e.code : undefined;
}

function checkInvariants(ids: readonly string[], board: ProofBoard): void {
  const distinct = [...new Set(ids)];
  const resolved = distinct
    .map((id) => ledger.byId(id))
    .filter((e): e is EvidenceEntry => e !== undefined);

  // 1. Every input ID appears exactly once, in a slot or the Supporting_List.
  const placed = [
    ...board.slots.filter((id): id is string => id !== null),
    ...board.supporting,
  ];
  expect([...placed].sort()).toEqual([...distinct].sort());

  // 2. Slots hold only banded samples or status changes; never alarms, notes, trends or status words.
  const [s1, s2, s3] = board.slots.map(entryOf);
  for (const e of [s1, s2, s3]) {
    if (e === undefined) continue;
    const ok =
      (e.kind === 'sample' && (BANDED as readonly string[]).includes(e.code)) ||
      (e.kind === 'status-change' && e.value === 1);
    expect(ok, `slot holds ${e.id}`).toBe(true);
  }

  // 3. First change is the earliest out-of-band sample.
  const outs = resolved.filter(isOutSample).sort(ORDER);
  expect(s2?.id ?? null).toBe(outs[0]?.id ?? null);

  // 4. Normal before: latest in-band sample not after slot 2; ties prefer slot 2's code, then the lower ID.
  const ins = resolved.filter(
    (e) => isInSample(e) && (s2 === undefined || e.t <= s2.t),
  );
  if (s1 === undefined) {
    expect(ins).toHaveLength(0);
  } else {
    expect(isInSample(s1)).toBe(true);
    for (const c of ins) {
      expect(c.t <= s1.t, `${c.id} is not later than ${s1.id}`).toBe(true);
      if (c.t === s1.t && c.id !== s1.id) {
        const preferC = codeOf(c) === codeOf(s2) && codeOf(s1) !== codeOf(s2);
        expect(preferC, `${c.id} should not beat ${s1.id}`).toBe(false);
        if (codeOf(c) === codeOf(s1)) expect(s1.id < c.id).toBe(true);
      }
    }
  }

  // 5. Resulting strain: the earliest eligible entry.
  const eligible = (e: EvidenceEntry): boolean =>
    (s2 !== undefined &&
      isOutSample(e) &&
      codeOf(e) !== codeOf(s2) &&
      e.t >= s2.t) ||
    (e.kind === 'status-change' && e.value === 1);
  if (s3 === undefined) {
    expect(resolved.some(eligible)).toBe(false);
  } else {
    expect(eligible(s3)).toBe(true);
    for (const e of resolved) {
      if (eligible(e))
        expect(ORDER(s3, e) <= 0, `${e.id} precedes slot 3`).toBe(true);
    }
  }

  // 6. The Supporting_List is ordered by time then ID (unresolved IDs last).
  const supportingResolved = board.supporting
    .map((id) => ledger.byId(id))
    .filter((e): e is EvidenceEntry => e !== undefined);
  expect(supportingResolved).toEqual([...supportingResolved].sort(ORDER));

  // 7. The Strain_Tip and complete flags.
  const hasAlarm = resolved.some((e) => e.kind === 'alarm');
  expect(board.needsStrainSignalTip).toBe(s3 === undefined && hasAlarm);
  expect(board.complete).toBe(
    s1 !== undefined && s2 !== undefined && s3 !== undefined,
  );
}

describe('P-G1: buildProofBoard', () => {
  it('holds every invariant for every branch, independent of input order', () => {
    const counts = new Map<Kind, number>();
    let complete = 0;
    let tipShown = 0;
    fc.assert(
      fc.property(caseArb(), ({ kind, ids }) => {
        counts.set(kind, (counts.get(kind) ?? 0) + 1);
        const board = buildProofBoard(ids, index);
        checkInvariants(ids, board);
        expect(buildProofBoard([...ids].reverse(), index)).toEqual(board);
        if (board.complete) complete += 1;
        if (board.needsStrainSignalTip) tipShown += 1;
      }),
      { numRuns: 200 },
    );
    const kinds: Kind[] = [
      'none',
      'inBandOnly',
      'outOnly',
      'fullChain',
      'alarmsOnly',
      'alarmsNoSlot3',
      'statusOnly',
      'trendAndNotes',
      'duplicates',
      'unresolved',
    ];
    for (const kind of kinds) {
      expect(
        counts.get(kind) ?? 0,
        `branch ${kind} was reached`,
      ).toBeGreaterThan(0);
    }
    expect(complete, 'a complete board was reached').toBeGreaterThan(0);
    expect(tipShown, 'the Strain_Tip was reached').toBeGreaterThan(0);
  });
});
