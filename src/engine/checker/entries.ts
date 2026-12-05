import type { EvidenceEntry, EvidenceId } from '../../sim';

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
