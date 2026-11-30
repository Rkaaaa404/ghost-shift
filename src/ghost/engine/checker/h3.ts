import type { EvidenceEntry } from '../../sim';
import {
  H3_ORDER_T,
  curHigh,
  earliest,
  latest,
  spdInBand,
  spdLow,
  torqueLatch,
} from './case-1-rules';
import type { H3Condition, MissingEvidenceItem } from './types';

export interface H3Outcome {
  /** `supported` when (a), (b) and (c) are all met; otherwise `insufficient`. */
  verdict: 'supported' | 'insufficient';
  /** One item per unmet condition, in the order a, b, c. */
  missing: readonly MissingEvidenceItem[];
  /** Pins satisfying each condition, as entries. */
  satisfying: Readonly<Record<H3Condition, readonly EvidenceEntry[]>>;
}

export const isH3A = (e: EvidenceEntry): boolean =>
  spdLow(e) && e.t >= H3_ORDER_T;
export const isH3B = (e: EvidenceEntry): boolean =>
  (curHigh(e) && e.t >= H3_ORDER_T) || torqueLatch(e);
export const isH3C = (e: EvidenceEntry): boolean =>
  spdInBand(e) && e.t <= H3_ORDER_T;

/** H3 (jam): supported only when the pins show the speed drop, the current rise, and the normal reading before the drop. */
export function ruleH3(
  visible: readonly EvidenceEntry[],
  pins: readonly EvidenceEntry[],
): H3Outcome {
  const satisfying = {
    'H3-a': pins.filter(isH3A),
    'H3-b': pins.filter(isH3B),
    'H3-c': pins.filter(isH3C),
  };
  const candidates: Record<H3Condition, EvidenceEntry | undefined> = {
    'H3-a': earliest(visible.filter(isH3A)),
    'H3-b': earliest(visible.filter(isH3B)),
    'H3-c': latest(visible.filter(isH3C)),
  };
  const missing: MissingEvidenceItem[] = [];
  for (const condition of ['H3-a', 'H3-b', 'H3-c'] as const) {
    if (satisfying[condition].length === 0) {
      const candidate = candidates[condition];
      missing.push({
        condition,
        candidateIds: candidate === undefined ? [] : [candidate.id],
      });
    }
  }
  return {
    verdict: missing.length === 0 ? 'supported' : 'insufficient',
    missing,
    satisfying,
  };
}
