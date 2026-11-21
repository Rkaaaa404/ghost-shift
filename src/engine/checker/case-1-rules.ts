import type { EvidenceEntry, EvidenceId } from '../../sim';
import { CASE_1_BANDS } from '../../data/cases/case-1/scenario';

const B = CASE_1_BANDS;

/** The `case-1.md` ordering time for H3: a time, not a threshold. */
export const H3_ORDER_T = 370;

/** Orders entries by t, then by ID string. */
export function compareEntries(a: EvidenceEntry, b: EvidenceEntry): number {
  if (a.t !== b.t) return a.t - b.t;
  if (a.id < b.id) return -1;
  return a.id > b.id ? 1 : 0;
}

/** Sorted, deduplicated IDs of the given entries. */
export function sortedIds(entries: readonly EvidenceEntry[]): EvidenceId[] {
  const unique = new Map<string, EvidenceEntry>();
  for (const e of entries) unique.set(e.id, e);
  return [...unique.values()].sort(compareEntries).map((e) => e.id);
}

/** Earliest entry by (t, id), or undefined. */
export function earliest(
  entries: readonly EvidenceEntry[],
): EvidenceEntry | undefined {
  let best: EvidenceEntry | undefined;
  for (const e of entries) {
    if (best === undefined || compareEntries(e, best) < 0) best = e;
  }
  return best;
}

/** Latest entry by (t, id), or undefined. */
export function latest(
  entries: readonly EvidenceEntry[],
): EvidenceEntry | undefined {
  let best: EvidenceEntry | undefined;
  for (const e of entries) {
    if (best === undefined || compareEntries(e, best) > 0) best = e;
  }
  return best;
}

/** SPD sample below the band. */
export function spdLow(e: EvidenceEntry): boolean {
  return e.kind === 'sample' && e.code === 'SPD' && e.raw < B.SPD[0];
}

/** SPD sample inside the band. */
export function spdInBand(e: EvidenceEntry): boolean {
  return (
    e.kind === 'sample' &&
    e.code === 'SPD' &&
    e.raw >= B.SPD[0] &&
    e.raw <= B.SPD[1]
  );
}

/** CUR sample above the band. */
export function curHigh(e: EvidenceEntry): boolean {
  return e.kind === 'sample' && e.code === 'CUR' && e.raw > B.CUR[1];
}

/** TMP sample above the band. Trend entries are excluded. */
export function tmpHigh(e: EvidenceEntry): boolean {
  return e.kind === 'sample' && e.code === 'TMP' && e.raw > B.TMP[1];
}

/** The torque-warning bit (1) being set. */
export function torqueLatch(e: EvidenceEntry): boolean {
  return e.kind === 'status-change' && e.bit === 1 && e.value === 1;
}

/** VIB raw value inside the band. */
export function vibInBand(raw: number): boolean {
  return raw >= B.VIB[0] && raw <= B.VIB[1];
}

/** SPD drop larger than this many raw counts within 10 s contradicts a bearing seizure. */
export const H2_DROP_RAW = 400;
export const H2_WINDOW_S = 10;
