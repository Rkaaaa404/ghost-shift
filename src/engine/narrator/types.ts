import type { CaseId } from '../../sim/scenario/case-id';
import type {
  EvidenceEntry,
  EvidenceId,
  EvidenceLedger,
  Witness,
} from '../../sim';
import type { CaseConfig } from '../case-config';
import type { HypothesisId, Verdict } from '../checker/types';
import type { TestimonyCache } from './cache';
import type { QuestionIntent } from './intents';
import type { NarratorProvider } from './providers/provider';
import type { Claim } from './schema';
import type { ValidationCheck, ValidationFailure } from './validation-types';

export type { QuestionIntent } from './intents';

export type Question = { intent: QuestionIntent } | { text: string };

export interface VerdictContext {
  hypothesis: HypothesisId;
  verdict: Verdict;
  accusationCursor: number;
}

export interface NarrateRequest {
  caseId: CaseId;
  witness: Witness;
  cursor: number;
  pins: readonly string[];
  question: Question;
  /** Treated as null when `accusationCursor > cursor`. */
  verdict: VerdictContext | null;
}

/** What the model sees per entry: no raw value and no t. */
export interface NarratorEvidence {
  id: EvidenceId;
  time: string;
  beforeWindow: boolean;
  witness: Witness;
  kind: EvidenceEntry['kind'];
  summary: string;
}

export interface NarratorInput {
  promptVersion: string;
  witness: Witness;
  witnessName: string;
  voice: 'sensor' | 'human';
  /** 'HH:MM:SS' of the cursor. */
  cursorTime: string;
  intent: QuestionIntent;
  questionText: string | null;
  /** Own selection sorted by (t, id), at most 12. */
  evidence: readonly NarratorEvidence[];
  /** Pins not already in `evidence`, sorted. */
  pinned: readonly NarratorEvidence[];
  verdict: { hypothesis: HypothesisId; verdict: Verdict } | null;
  /** Regeneration only. */
  previousRejection?: readonly ValidationCheck[];
}

export type NarrationSource = 'live' | 'cache' | 'template';

export type Narration =
  | {
      kind: 'testimony';
      witness: Witness;
      cursor: number;
      claims: readonly Claim[];
      unsupported: boolean;
      source: NarrationSource;
    }
  | { kind: 'silent'; witness: Witness; cursor: number };

export interface NarrateInputError {
  kind: 'narrate-input-error';
  code: 'BAD_CURSOR' | 'BAD_PINS' | 'BAD_QUESTION' | 'BAD_WITNESS' | 'BAD_CASE';
  message: string;
}

export interface AttemptRecord {
  attempt: 1 | 2;
  outcome: 'accepted' | 'rejected' | 'error' | 'timeout';
  failures: readonly ValidationFailure[];
  /** Only for the eval observer. */
  raw: string | null;
}

/**
 * The verdict that counts at the request cursor: an accusation made after the
 * cursor is no verdict. The single place Supported_State is derived from.
 */
export function effectiveVerdict(
  req: Pick<NarrateRequest, 'verdict' | 'cursor'>,
): VerdictContext | null {
  return req.verdict && req.verdict.accusationCursor <= req.cursor
    ? req.verdict
    : null;
}

export interface NarrateDeps {
  ledger: EvidenceLedger;
  config: CaseConfig;
  cache: TestimonyCache | null;
  provider?: NarratorProvider;
  /** Called before each provider attempt. Default `() => false`. */
  acquireLiveCall?: () => boolean;
  /** Per-attempt timeout in ms. Default 4000. */
  attemptTimeoutMs?: number;
  observer?: (rec: AttemptRecord) => void;
}
