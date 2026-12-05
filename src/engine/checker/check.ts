import type { EvidenceEntry, EvidenceId, EvidenceLedger } from '../../sim';
import { DEFAULT_CASE_ID } from '../../sim/scenario/case-id';
import type { CaseId } from '../../sim/scenario/case-id';
import { getEngineCase } from '../case-registry';
import type { Claim } from '../narrator/schema';
import { validateFlavor } from '../narrator/validator';
import { err, ok } from '../result';
import type { Result } from '../result';
import type { CoronerRow } from './case-rules';
import { compareEntries, sortedIds } from './entries';
import { BAD_PINS_MESSAGE } from './types';
import type {
  Accusation,
  CheckerInputError,
  CheckerResult,
  CoronerReport,
  CoronerStep,
  H3Condition,
  HypothesisId,
  ReportOptions,
  RevealError,
} from './types';

function inputError(
  code: CheckerInputError['code'],
  message: string,
  ids: readonly string[] = [],
): { ok: false; error: CheckerInputError } {
  return err({ kind: 'checker-input-error', code, message, ids });
}

function validCursor(cursor: number, windowEndT: number): boolean {
  return Number.isInteger(cursor) && cursor >= 0 && cursor <= windowEndT;
}

function cursorMessage(windowEndT: number): string {
  return `Cursor must be an integer from 0 to ${windowEndT}.`;
}

type CheckArgs = [CaseId, EvidenceLedger, Accusation, ReportOptions?];
type OldCheckArgs = [EvidenceLedger, Accusation, ReportOptions?];

/**
 * Rules on an accusation using only evidence visible at the cursor.
 * Pure: the result depends on (caseId, ledger, accusation) alone.
 */
export function check(
  caseId: CaseId,
  ledger: EvidenceLedger,
  accusation: Accusation,
  options?: ReportOptions,
): Result<CheckerResult, CheckerInputError>;
/** Transitional_Overload: means `DEFAULT_CASE_ID`; removed in task 7.1 of case-modules. */
export function check(
  ledger: EvidenceLedger,
  accusation: Accusation,
  options?: ReportOptions,
): Result<CheckerResult, CheckerInputError>;
export function check(
  ...args: CheckArgs | OldCheckArgs
): Result<CheckerResult, CheckerInputError> {
  const [caseId, ledger, accusation, options]: CheckArgs =
    typeof args[0] === 'string'
      ? (args as CheckArgs)
      : [DEFAULT_CASE_ID, ...(args as OldCheckArgs)];
  const engine = getEngineCase(caseId);
  const { windowEndT } = engine.config;
  const { cursor } = accusation;
  if (!validCursor(cursor, windowEndT)) {
    return inputError('BAD_CURSOR', cursorMessage(windowEndT));
  }
  const hypothesis = engine.hypotheses.find((h) => h === accusation.hypothesis);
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
  return ok(
    evaluate(caseId, ledger, hypothesis, visible, resolved, cursor, options),
  );
}

function evaluate(
  caseId: CaseId,
  ledger: EvidenceLedger,
  hypothesis: HypothesisId,
  visible: readonly EvidenceEntry[],
  pins: readonly EvidenceEntry[],
  cursor: number,
  options?: ReportOptions,
): CheckerResult {
  const { rules } = getEngineCase(caseId);
  const base = {
    hypothesis,
    cursor,
    pins: pins.map((p) => p.id) as readonly EvidenceId[],
  };
  if (hypothesis !== rules.answer.id) {
    const refute = rules.refutations[hypothesis];
    if (refute === undefined) {
      throw new Error(`Case ${caseId} has no rule for ${hypothesis}.`);
    }
    const r = refute(visible);
    return {
      ...base,
      verdict: r.verdict,
      contradictingIds: r.ids,
      missingEvidence: [],
    };
  }
  const r = rules.answer.rule(visible, pins);
  const result: CheckerResult = {
    ...base,
    verdict: r.verdict,
    contradictingIds: [],
    missingEvidence: r.missing,
  };
  if (r.verdict !== 'supported') return result;
  return {
    ...result,
    report: buildCoronerReport(
      rules.coroner,
      ledger,
      cursor,
      'supported',
      r.satisfying,
      options,
    ),
  };
}

type RevealArgs = [
  CaseId,
  EvidenceLedger,
  CheckerResult | null,
  number,
  ReportOptions?,
];
type OldRevealArgs = [
  EvidenceLedger,
  CheckerResult | null,
  number,
  ReportOptions?,
];

/**
 * Builds the coroner's report for a Reveal. Allowed after any prior verdict.
 * The report holds only evidence visible at the cursor.
 */
export function reveal(
  caseId: CaseId,
  ledger: EvidenceLedger,
  prior: CheckerResult | null,
  cursor: number,
  options?: ReportOptions,
): Result<CoronerReport, RevealError>;
/** Transitional_Overload: means `DEFAULT_CASE_ID`; removed in task 7.1 of case-modules. */
export function reveal(
  ledger: EvidenceLedger,
  prior: CheckerResult | null,
  cursor: number,
  options?: ReportOptions,
): Result<CoronerReport, RevealError>;
export function reveal(
  ...args: RevealArgs | OldRevealArgs
): Result<CoronerReport, RevealError> {
  const [caseId, ledger, prior, cursor, options]: RevealArgs =
    typeof args[0] === 'string'
      ? (args as RevealArgs)
      : [DEFAULT_CASE_ID, ...(args as OldRevealArgs)];
  const { config, rules } = getEngineCase(caseId);
  if (prior === null) {
    return err({
      kind: 'reveal-error',
      code: 'NO_PRIOR_RESULT',
      message: 'Reveal needs a prior verdict.',
    });
  }
  if (!validCursor(cursor, config.windowEndT)) {
    return err({
      kind: 'reveal-error',
      code: 'BAD_CURSOR',
      message: cursorMessage(config.windowEndT),
    });
  }
  return ok(
    buildCoronerReport(
      rules.coroner,
      ledger,
      cursor,
      'reveal',
      undefined,
      options,
    ),
  );
}

type Satisfying = Readonly<Record<H3Condition, readonly EvidenceEntry[]>>;

/** Private: only `check()` (supported path) and `reveal()` call this. */
function buildCoronerReport(
  rows: readonly CoronerRow[],
  ledger: EvidenceLedger,
  cursor: number,
  path: 'supported' | 'reveal',
  pinned?: Satisfying,
  options?: ReportOptions,
): CoronerReport {
  const visible = ledger.visibleAt(cursor);
  const steps: CoronerStep[] = [];
  for (const row of rows) {
    const evidenceIds = sortedIds(row.select(visible));
    if (evidenceIds.length === 0) continue;
    let step: CoronerStep = {
      n: row.n,
      id: row.id,
      label: row.label,
      evidenceIds,
    };
    const rowPins =
      row.pinnedKey === undefined ? undefined : pinned?.[row.pinnedKey];
    if (path === 'supported' && rowPins !== undefined) {
      step = { ...step, pinnedIds: sortedIds(rowPins) };
    }
    const candidate = options?.flavor?.[row.id];
    if (candidate !== undefined) {
      const v = validateFlavor(candidate, step, {
        ledger,
        cursor,
        supportedState: path === 'supported',
      });
      if (v.ok) step = { ...step, flavor: v.response.claims[0] as Claim };
    }
    steps.push(step);
  }
  return { path, cursor, steps };
}
