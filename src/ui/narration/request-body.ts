import type { HypothesisId, NarrateRequest, Question } from '../../engine';
import type { Witness } from '../../sim';
import type { CaseData } from '../data/load-case';
import {
  effectiveResult,
  verdictContext,
  visiblePins,
} from '../state/selectors';
import type { UiState } from '../state/state';

/** The JSON body of `POST /api/narrate` (11.2). Exactly these keys, no history (9.12). */
export interface NarrateBody {
  caseId: 'case-1';
  witness: Witness;
  cursor: number;
  /** Visible_Pins, sorted by (t, ID). */
  pins: string[];
  question: Question;
  /** Present only when an Effective_Verdict exists. */
  accusation?: {
    hypothesis: HypothesisId;
    pins: string[];
    cursor: number;
  };
}

/**
 * Builds the request body from the state at send time. `witness` overrides
 * the selected witness, for a question asked from the scene.
 */
export function buildNarrateBody(
  state: UiState,
  caseData: Pick<CaseData, 'index'>,
  question: Question,
  witness: Witness = state.selectedWitness,
): NarrateBody {
  const body: NarrateBody = {
    caseId: 'case-1',
    witness,
    cursor: state.cursor,
    pins: [...visiblePins(state, caseData.index)],
    question,
  };
  const current = effectiveResult(state);
  if (current !== null) {
    body.accusation = {
      hypothesis: current.result.hypothesis,
      pins: [...current.result.pins],
      cursor: current.result.cursor,
    };
  }
  return body;
}

/**
 * The Local_Narrate input for the same question: the same witness, cursor and
 * Visible_Pins as the body, and the verdict context at send time (11.12).
 */
export function buildNarrateRequest(
  state: UiState,
  caseData: Pick<CaseData, 'index'>,
  question: Question,
  witness: Witness = state.selectedWitness,
): NarrateRequest {
  return {
    caseId: 'case-1',
    witness,
    cursor: state.cursor,
    pins: [...visiblePins(state, caseData.index)],
    question,
    verdict: verdictContext(state),
  };
}
