import type { EvidenceEntry, EvidenceId } from '../../sim';
import {
  H2_DROP_RAW,
  H2_WINDOW_S,
  compareEntries,
  sortedIds,
  vibInBand,
} from './case-1-rules';
import type { RuleOutcome } from './h1';

/** Earliest entry with the extreme raw value; `sign` 1 picks the highest, -1 the lowest. */
function extreme(
  entries: readonly EvidenceEntry[],
  sign: 1 | -1,
): EvidenceEntry | undefined {
  let best: EvidenceEntry | undefined;
  for (const e of entries) {
    if (e.raw === null) continue;
    if (best === undefined || best.raw === null) {
      best = e;
      continue;
    }
    const diff = (e.raw - best.raw) * sign;
    if (diff > 0 || (diff === 0 && compareEntries(e, best) < 0)) best = e;
  }
  return best;
}

/**
 * H2 (bearing): contradicted by a flat 8-hour vibration trend, or by an SPD
 * drop of more than 400 raw counts within 10 seconds.
 */
export function ruleH2(visible: readonly EvidenceEntry[]): RuleOutcome {
  const ids: EvidenceId[] = [];

  const trend = visible.filter(
    (e) => e.kind === 'trend' && e.code === 'VIB' && e.t < 0,
  );
  if (trend.length > 0 && trend.every((e) => vibInBand(e.raw as number))) {
    const lo = extreme(trend, -1);
    const hi = extreme(trend, 1);
    if (lo) ids.push(lo.id);
    if (hi) ids.push(hi.id);
  }

  const spd = visible
    .filter((e) => e.kind === 'sample' && e.code === 'SPD')
    .sort(compareEntries);
  for (let i = 0; i < spd.length; i++) {
    const b = spd[i] as EvidenceEntry;
    const window: EvidenceEntry[] = [];
    for (let j = i - 1; j >= 0; j--) {
      const a = spd[j] as EvidenceEntry;
      if (a.t < b.t - H2_WINDOW_S) break;
      if (a.t < b.t) window.push(a);
    }
    const a = extreme(window, 1);
    if (
      a !== undefined &&
      (a.raw as number) - (b.raw as number) > H2_DROP_RAW
    ) {
      ids.push(a.id, b.id);
      break;
    }
  }

  if (ids.length === 0) return { verdict: 'insufficient', ids: [] };
  const byId = new Map(visible.map((e) => [e.id as string, e]));
  const entries = ids.map((id) => byId.get(id) as EvidenceEntry);
  return { verdict: 'contradicted', ids: sortedIds(entries) };
}
