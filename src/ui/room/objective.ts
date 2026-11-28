import { copy } from '../copy';
import { effectiveResult } from '../state/selectors';
import type { GuideStep, HintTier, UiState } from '../state/state';
import { openLead } from '../onboarding/leads';

/** What the Objective_Tracker is built from (8.6): the Leads, the Effective_Verdict and the Hint_Record. */
export interface ObjectiveInput {
  leadsDone: readonly GuideStep[];
  /** True when the Effective_Verdict is supported. */
  solved: boolean;
  /** The Hint_Record of the accusation that solved the case. */
  hintRecord: readonly HintTier[];
}

export function objectiveInput(state: UiState): ObjectiveInput {
  const effective = effectiveResult(state);
  return {
    leadsDone: state.leadsDone,
    solved: effective?.result.verdict === 'supported',
    hintRecord: effective?.hintRecord ?? [],
  };
}

const SEPARATOR = ' · ';

/**
 * The tracker's one line (8.6). A supported Effective_Verdict wins, so "Case
 * solved" shows exactly when the checker says so (P10). Otherwise it names the
 * open Lead, or says the report is filed. It holds no ID, value or time.
 */
export function objectiveText(input: ObjectiveInput): string {
  if (input.solved) {
    return [copy.objective.solved, copy.hintsUsed(input.hintRecord)].join(
      SEPARATOR,
    );
  }
  const lead = openLead(input.leadsDone);
  if (lead !== null) {
    const title = (copy.foreman.leads[lead - 1] as { title: string }).title;
    return copy.objective.lead(lead, title);
  }
  return copy.objective.filed;
}
