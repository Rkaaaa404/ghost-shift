import type { EvidenceId } from '../../sim';
import type { Claim } from '../narrator/schema';

export type HypothesisId = 'H1-motor-thermal' | 'H2-bearing' | 'H3-jam';

export const HYPOTHESIS_IDS: readonly HypothesisId[] = [
  'H1-motor-thermal',
  'H2-bearing',
  'H3-jam',
];

export type Verdict = 'supported' | 'contradicted' | 'insufficient';

/** Untrusted input: validated by `check()`. */
export interface Accusation {
  hypothesis: string;
  pins: readonly string[];
  cursor: number;
}

export type H3Condition = 'H3-a' | 'H3-b' | 'H3-c';

export interface MissingEvidenceItem {
  condition: H3Condition;
  candidateIds: readonly EvidenceId[];
}

export interface CheckerResult {
  hypothesis: HypothesisId;
  cursor: number;
  /** Deduplicated, sorted by (t, id). */
  pins: readonly EvidenceId[];
  verdict: Verdict;
  contradictingIds: readonly EvidenceId[];
  missingEvidence: readonly MissingEvidenceItem[];
  /** Present if and only if `verdict === 'supported'`. */
  report?: CoronerReport;
}

/** The same message for unknown and future IDs, so it never reveals whether a future entry exists. */
export const BAD_PINS_MESSAGE =
  'Pinned evidence is not available at this cursor.';

export interface CheckerInputError {
  kind: 'checker-input-error';
  code: 'BAD_CURSOR' | 'BAD_HYPOTHESIS' | 'BAD_PINS';
  message: string;
  /** BAD_PINS only, sorted by string. */
  ids: readonly string[];
}

export type CoronerStepId =
  | 'precursor'
  | 'normal-before-drop'
  | 'belt-slows'
  | 'drive-strains'
  | 'winding-heats'
  | 'trip';

export interface CoronerStep {
  n: 1 | 2 | 3 | 4 | 5 | 6;
  id: CoronerStepId;
  /** Fixed string from `check.ts`. */
  label: string;
  /** Sorted by (t, id), all t <= report cursor, non-empty. */
  evidenceIds: readonly EvidenceId[];
  /** Supported path, steps 2-4 only. */
  pinnedIds?: readonly EvidenceId[];
  /** Present only if validateFlavor accepted it. */
  flavor?: Claim;
}

export interface CoronerReport {
  path: 'supported' | 'reveal';
  cursor: number;
  steps: readonly CoronerStep[];
}

export interface RevealError {
  kind: 'reveal-error';
  code: 'NO_PRIOR_RESULT' | 'BAD_CURSOR';
  message: string;
}

/** Optional flavor sentences per step; each is validated and dropped silently if rejected. */
export interface ReportOptions {
  flavor?: Partial<Record<CoronerStepId, Claim>>;
}
