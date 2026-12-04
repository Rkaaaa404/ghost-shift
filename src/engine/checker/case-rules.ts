import type { EvidenceEntry } from '../../sim';
import type { RuleOutcome } from './h1';
import type { H3Outcome } from './h3';
import type {
  CoronerStep,
  CoronerStepId,
  H3Condition,
  HypothesisId,
} from './types';

/** Rules out one hypothesis from the evidence visible at the cursor. */
export type RefutationRule = (visible: readonly EvidenceEntry[]) => RuleOutcome;

/** Rules on the case's true cause from the visible evidence and the player's pins. */
export type AnswerRule = (
  visible: readonly EvidenceEntry[],
  pins: readonly EvidenceEntry[],
) => H3Outcome;

/** One step of the coroner's report, as data. */
export interface CoronerRow {
  n: CoronerStep['n'];
  id: CoronerStepId;
  label: string;
  /** Picks this step's evidence from what is visible at the report cursor. */
  select: (visible: readonly EvidenceEntry[]) => readonly EvidenceEntry[];
  /** On the supported path, the answer rule's pins for this condition are listed on the step. */
  pinnedKey?: H3Condition;
}

/** Everything `check` needs to rule on a case, beyond the window and the bands. */
export interface CaseRules {
  answer: { id: HypothesisId; rule: AnswerRule };
  refutations: Partial<Record<HypothesisId, RefutationRule>>;
  coroner: readonly CoronerRow[];
}
