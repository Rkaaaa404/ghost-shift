import type { EvidenceEntry, EvidenceId } from '../../sim';
import {
  curHigh,
  earliest,
  sortedIds,
  spdLow,
  tmpHigh,
  torqueLatch,
} from './case-1-rules';

export interface RuleOutcome {
  verdict: 'contradicted' | 'insufficient';
  ids: readonly EvidenceId[];
}

/**
 * H1 (motor thermal): contradicted when a speed drop, current rise or torque
 * warning is visible before the first visible high winding temperature.
 */
export function ruleH1(visible: readonly EvidenceEntry[]): RuleOutcome {
  const heat = earliest(visible.filter(tmpHigh));
  const tHeat = heat === undefined ? Infinity : heat.t;
  const before = (e: EvidenceEntry): boolean => e.t < tHeat;
  const found = [
    earliest(visible.filter((e) => spdLow(e) && before(e))),
    earliest(visible.filter((e) => curHigh(e) && before(e))),
    earliest(visible.filter((e) => torqueLatch(e) && before(e))),
  ].filter((e): e is EvidenceEntry => e !== undefined);
  if (found.length === 0) return { verdict: 'insufficient', ids: [] };
  return { verdict: 'contradicted', ids: sortedIds(found) };
}
