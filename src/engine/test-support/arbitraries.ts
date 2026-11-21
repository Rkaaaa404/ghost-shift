import * as fc from 'fast-check';
import type { EvidenceEntry, EvidenceLedger } from '../../sim';
import { PBT_SEEDS, ledgerForSeed } from './ledgers';

export interface PinCase {
  /** The ledger seed; part of every counterexample so failures can be replayed. */
  seed: number;
  cursor: number;
  /** Visible entries to pin (may contain duplicates, in arbitrary order). */
  pins: readonly string[];
}

/** Cursors biased toward the case's interesting moments, plus the full range. */
export const cursorArb: fc.Arbitrary<number> = fc.oneof(
  fc.integer({ min: 0, max: 900 }),
  fc.constantFrom(
    0,
    339,
    340,
    369,
    370,
    371,
    379,
    380,
    381,
    402,
    403,
    604,
    605,
    606,
    660,
    900,
  ),
);

export const seedArb: fc.Arbitrary<number> = fc.constantFrom(...PBT_SEEDS);

function isCandidateSample(e: EvidenceEntry, cursor: number): boolean {
  if (e.kind !== 'sample') return false;
  if (e.code !== 'SPD' && e.code !== 'CUR' && e.code !== 'TMP') return false;
  return (e.t >= 360 && e.t <= 410) || (e.t >= cursor - 20 && e.t <= cursor);
}

/** The pin pool: visible non-sample entries plus SPD/CUR/TMP samples near the incident and the cursor. */
export function pinPool(
  ledger: EvidenceLedger,
  cursor: number,
): readonly EvidenceEntry[] {
  return ledger
    .visibleAt(cursor)
    .filter((e) => e.kind !== 'sample' || isCandidateSample(e, cursor));
}

/** A pin set drawn from visible evidence, with a few random visible samples added. */
export function pinsArb(
  ledger: EvidenceLedger,
  cursor: number,
): fc.Arbitrary<string[]> {
  const visible = ledger.visibleAt(cursor);
  const pool = pinPool(ledger, cursor);
  return fc
    .tuple(
      fc.subarray([...pool], { maxLength: 12 }),
      fc.array(fc.nat({ max: Math.max(0, visible.length - 1) }), {
        maxLength: 3,
      }),
    )
    .map(([chosen, randomIdx]) => [
      ...chosen.map((e) => e.id as string),
      ...randomIdx.map((i) => (visible[i] as EvidenceEntry).id as string),
    ]);
}

export const pinCaseArb: fc.Arbitrary<PinCase> = fc
  .tuple(seedArb, cursorArb)
  .chain(([seed, cursor]) =>
    pinsArb(ledgerForSeed(seed), cursor).map((pins) => ({
      seed,
      cursor,
      pins,
    })),
  );

/** Pins that often satisfy H3: random candidates for conditions (a), (c) and (b), each kept with probability 3/4. */
export const structuredPinCaseArb: fc.Arbitrary<PinCase> = fc
  .tuple(seedArb, fc.integer({ min: 365, max: 900 }))
  .chain(([seed, cursor]) => {
    const ledger = ledgerForSeed(seed);
    const visible = ledger.visibleAt(cursor);
    const spd = visible.filter(
      (e) =>
        e.kind === 'sample' && e.code === 'SPD' && e.t >= 360 && e.t <= 400,
    );
    const cur = visible.filter(
      (e) =>
        (e.kind === 'sample' && e.code === 'CUR' && e.t >= 375 && e.t <= 420) ||
        (e.kind === 'status-change' && e.bit === 1),
    );
    const pick = (list: readonly EvidenceEntry[]): fc.Arbitrary<string[]> =>
      list.length === 0
        ? fc.constant([])
        : fc
            .tuple(
              fc.constantFrom(true, true, true, false),
              fc.constantFrom(...list),
            )
            .map(([keep, e]) => (keep ? [e.id as string] : []));
    return fc
      .tuple(pick(spd), pick(spd), pick(cur), pinsArb(ledger, cursor))
      .map(([a, c, b, extra]) => ({
        seed,
        cursor,
        pins: [...a, ...c, ...b, ...extra],
      }));
  });
