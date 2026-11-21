import type { EvidenceEntry, EvidenceId, EvidenceLedger } from '../../sim';
import { err, ok } from '../result';
import type { Result } from '../result';
import { compareEntries } from './case-1-rules';
import { ruleH1 } from './h1';
import { ruleH2 } from './h2';
import { ruleH3 } from './h3';
import { BAD_PINS_MESSAGE, HYPOTHESIS_IDS } from './types';
import type {
  Accusation,
  CheckerInputError,
  CheckerResult,
  HypothesisId,
} from './types';

const WINDOW_END_T = 900;

function inputError(
  code: CheckerInputError['code'],
  message: string,
  ids: readonly string[] = [],
): { ok: false; error: CheckerInputError } {
  return err({ kind: 'checker-input-error', code, message, ids });
}

/**
 * Rules on an accusation using only evidence visible at the cursor.
 * Pure: the result depends on (ledger, accusation) alone.
 */
export function check(
  ledger: EvidenceLedger,
  accusation: Accusation,
): Result<CheckerResult, CheckerInputError> {
  const { cursor } = accusation;
  if (!Number.isInteger(cursor) || cursor < 0 || cursor > WINDOW_END_T) {
    return inputError('BAD_CURSOR', 'Cursor must be an integer from 0 to 900.');
  }
  const hypothesis = HYPOTHESIS_IDS.find((h) => h === accusation.hypothesis);
  if (hypothesis === undefined) {
    return inputError('BAD_HYPOTHESIS', 'Unknown hypothesis.');
  }
  if (!Array.isArray(accusation.pins)) {
    return inputError('BAD_PINS', BAD_PINS_MESSAGE);
  }

  const pinIds = [...new Set(accusation.pins)];
  const resolved: EvidenceEntry[] = [];
  const offenders: string[] = [];
  for (const id of pinIds) {
    const entry = typeof id === 'string' ? ledger.byId(id) : undefined;
    if (entry === undefined || entry.t > cursor) offenders.push(String(id));
    else resolved.push(entry);
  }
  if (offenders.length > 0) {
    offenders.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return inputError('BAD_PINS', BAD_PINS_MESSAGE, offenders);
  }
  resolved.sort(compareEntries);

  const visible = ledger.visibleAt(cursor);
  return ok(evaluate(hypothesis, visible, resolved, cursor));
}

function evaluate(
  hypothesis: HypothesisId,
  visible: readonly EvidenceEntry[],
  pins: readonly EvidenceEntry[],
  cursor: number,
): CheckerResult {
  const base = {
    hypothesis,
    cursor,
    pins: pins.map((p) => p.id) as readonly EvidenceId[],
  };
  if (hypothesis === 'H1-motor-thermal') {
    const r = ruleH1(visible);
    return {
      ...base,
      verdict: r.verdict,
      contradictingIds: r.ids,
      missingEvidence: [],
    };
  }
  if (hypothesis === 'H2-bearing') {
    const r = ruleH2(visible);
    return {
      ...base,
      verdict: r.verdict,
      contradictingIds: r.ids,
      missingEvidence: [],
    };
  }
  const r = ruleH3(visible, pins);
  return {
    ...base,
    verdict: r.verdict,
    contradictingIds: [],
    missingEvidence: r.missing,
  };
}
