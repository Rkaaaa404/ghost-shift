import type { H3Condition, HypothesisId } from '../../engine';
import { copy } from '../copy';
import type { HintSituation, HintTier } from '../state/state';

/** The answer to Case 1, named only by tier 3 after confirmation (R10). */
export const CASE_1_ANSWER: HypothesisId = 'H3-jam';

/** The story order of the jam conditions: the belt slows (a), what was normal before (c), what strained (b). */
export const STORY_ORDER: readonly H3Condition[] = ['H3-a', 'H3-c', 'H3-b'];

/** Which tiers exist in each situation. A solved case has only the nudge (18.1). */
export const SITUATION_TIERS: Readonly<
  Record<HintSituation, readonly HintTier[]>
> = {
  solved: [1],
  'not-visible': [1, 2, 3],
  'find-change': [1, 2, 3],
  'find-normal': [1, 2, 3],
  'find-strain': [1, 2, 3],
  ready: [1, 2, 3],
};

/** Situation reached when the first missing condition (in story order) has a visible candidate. */
export const SITUATION_FOR_CONDITION: Readonly<
  Record<H3Condition, HintSituation>
> = {
  'H3-a': 'find-change',
  'H3-c': 'find-normal',
  'H3-b': 'find-strain',
};

/** The static text of tier 1 or 2 for a situation, with `{known}` unreplaced. Tier 3 is built by `chooseHint`. */
export function staticTierText(
  situation: HintSituation,
  tier: 1 | 2 | 3,
): string | undefined {
  return copy.hints.tiers[situation][tier];
}

/** The label of the chip row for a condition. */
export function chipRowLabel(condition: H3Condition): string {
  switch (condition) {
    case 'H3-a':
      return copy.hints.chipRows.a;
    case 'H3-b':
      return copy.hints.chipRows.b;
    case 'H3-c':
      return copy.hints.chipRows.c;
  }
}
