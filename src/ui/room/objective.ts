import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';
import { effectiveResult, visiblePins } from '../state/selectors';
import type { GuideState, HintTier, UiState } from '../state/state';

/** What the Objective_Tracker is built from (14.5): the guide, counts and the Effective_Verdict only. */
export interface ObjectiveInput {
  guide: GuideState;
  visiblePinCount: number;
  accusationCount: number;
  /** True when the Effective_Verdict is supported. */
  solved: boolean;
  /** The Hint_Record of the accusation that solved the case. */
  hintRecord: readonly HintTier[];
}

export function objectiveInput(
  state: UiState,
  index: LedgerIndex,
): ObjectiveInput {
  const effective = effectiveResult(state);
  return {
    guide: state.guide,
    visiblePinCount: visiblePins(state, index).length,
    accusationCount: state.accusationCount,
    solved: effective?.result.verdict === 'supported',
    hintRecord: effective?.hintRecord ?? [],
  };
}

const SEPARATOR = ' · ';

/**
 * The tracker's one line (14.2 to 14.4). A supported Effective_Verdict wins
 * over a guide that is running again after a Replay, so "Case solved" shows
 * exactly when the checker says so (P10). It holds no ID, value or time.
 */
export function objectiveText(input: ObjectiveInput): string {
  if (input.solved) {
    return [copy.objective.solved, copy.hintsUsed(input.hintRecord)].join(
      SEPARATOR,
    );
  }
  if (input.guide.status === 'running') {
    const n = input.guide.step;
    const title = (copy.foreman.steps[n - 1] as { title: string }).title;
    return copy.objective.guide(n, title);
  }
  return [
    copy.objective.find,
    copy.objective.progress(input.visiblePinCount, input.accusationCount),
  ].join(SEPARATOR);
}
