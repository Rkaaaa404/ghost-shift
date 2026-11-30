import type { EvidenceEntry, EvidenceLedger, SignalCode } from '../../sim';
import type { Bands } from '../case-config';

/** True when a sample or trend entry is inside its steady-state band (STS: the healthy word 1). */
export function inBand(e: EvidenceEntry, bands: Bands): boolean {
  if (e.kind !== 'sample' && e.kind !== 'trend') return false;
  if (e.code === 'STS') return e.raw === bands.STS;
  const [lo, hi] = bands[e.code];
  return e.raw >= lo && e.raw <= hi;
}

const SIGNALS: readonly SignalCode[] = ['CUR', 'TMP', 'SPD', 'STS', 'VIB'];

/**
 * Times in [0, 900] where a witness's visible evidence changes: every note,
 * alarm and status change, and per signal the first out-of-band sample, the
 * last in-band sample before it, and the first in-band sample after it.
 * Sorted ascending, unique.
 */
export function deriveBoundaryTimes(
  ledger: EvidenceLedger,
  bands: Bands,
): number[] {
  const times = new Set<number>();
  const inWindow = (t: number): boolean => t >= 0 && t <= 900;
  for (const e of ledger.entries) {
    if (
      (e.kind === 'note' || e.kind === 'alarm' || e.kind === 'status-change') &&
      inWindow(e.t)
    ) {
      times.add(e.t);
    }
  }
  for (const code of SIGNALS) {
    const samples = ledger.entries.filter(
      (e) => e.kind === 'sample' && e.code === code && inWindow(e.t),
    );
    const firstOut = samples.findIndex((e) => !inBand(e, bands));
    if (firstOut < 0) continue;
    times.add((samples[firstOut] as EvidenceEntry).t);
    for (let i = firstOut - 1; i >= 0; i--) {
      if (inBand(samples[i] as EvidenceEntry, bands)) {
        times.add((samples[i] as EvidenceEntry).t);
        break;
      }
    }
    const back = samples.slice(firstOut + 1).find((e) => inBand(e, bands));
    if (back) times.add(back.t);
  }
  return [...times].sort((a, b) => a - b);
}

/** The bucket start for a cursor: the largest start that is <= cursor. */
export function bucketFor(starts: readonly number[], cursor: number): number {
  let best = starts[0] as number;
  for (const s of starts) {
    if (s <= cursor) best = s;
  }
  return best;
}

/**
 * Bucket starts for Case 1 (13 buckets; the last is [885, 901)).
 * Derived from the default-seed ledger: 0, 480 (belt reaches 0 rpm) and 606
 * (first samples after the trip) plus `deriveBoundaryTimes`. The last start,
 * 885, is the first sample with winding temperature back in band (raw 670),
 * computed once with `deriveBoundaryTimes` on the default-seed ledger.
 * `buckets.test.ts` fails if the ledger and this literal disagree.
 */
export const CASE_1_BUCKET_STARTS: readonly number[] = [
  0, 340, 370, 371, 380, 381, 402, 403, 480, 605, 606, 660, 885,
];
