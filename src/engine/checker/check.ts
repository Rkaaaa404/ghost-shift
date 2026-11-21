import type { EvidenceEntry, EvidenceId, EvidenceLedger } from '../../sim';
import type { Claim } from '../narrator/schema';
import { validateFlavor } from '../narrator/validator';
import { err, ok } from '../result';
import type { Result } from '../result';
import {
  H3_ORDER_T,
  compareEntries,
  curHigh,
  earliest,
  latest,
  sortedIds,
  tmpHigh,
  torqueLatch,
} from './case-1-rules';
import { ruleH1 } from './h1';
import { ruleH2 } from './h2';
import { isH3A, isH3C, ruleH3 } from './h3';
import { BAD_PINS_MESSAGE, HYPOTHESIS_IDS } from './types';
import type {
  Accusation,
  CheckerInputError,
  CheckerResult,
  CoronerReport,
  CoronerStep,
  HypothesisId,
  ReportOptions,
  RevealError,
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
  options?: ReportOptions,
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
  return ok(evaluate(ledger, hypothesis, visible, resolved, cursor, options));
}

function evaluate(
  ledger: EvidenceLedger,
  hypothesis: HypothesisId,
  visible: readonly EvidenceEntry[],
  pins: readonly EvidenceEntry[],
  cursor: number,
  options?: ReportOptions,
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
      ledger,
      cursor,
      'supported',
      r.satisfying,
      options,
    ),
  };
}

function validCursor(cursor: number): boolean {
  return Number.isInteger(cursor) && cursor >= 0 && cursor <= WINDOW_END_T;
}

/**
 * Builds the coroner's report for a Reveal. Allowed after any prior verdict.
 * The report holds only evidence visible at the cursor.
 */
export function reveal(
  ledger: EvidenceLedger,
  prior: CheckerResult | null,
  cursor: number,
  options?: ReportOptions,
): Result<CoronerReport, RevealError> {
  if (prior === null) {
    return err({
      kind: 'reveal-error',
      code: 'NO_PRIOR_RESULT',
      message: 'Reveal needs a prior verdict.',
    });
  }
  if (!validCursor(cursor)) {
    return err({
      kind: 'reveal-error',
      code: 'BAD_CURSOR',
      message: 'Cursor must be an integer from 0 to 900.',
    });
  }
  return ok(buildCoronerReport(ledger, cursor, 'reveal', undefined, options));
}

type Satisfying = Readonly<
  Record<'H3-a' | 'H3-b' | 'H3-c', readonly EvidenceEntry[]>
>;

/** Private: only `check()` (supported path) and `reveal()` call this. */
function buildCoronerReport(
  ledger: EvidenceLedger,
  cursor: number,
  path: 'supported' | 'reveal',
  pinned?: Satisfying,
  options?: ReportOptions,
): CoronerReport {
  const visible = ledger.visibleAt(cursor);
  const pick = (...entries: (EvidenceEntry | undefined)[]): EvidenceEntry[] =>
    entries.filter((e): e is EvidenceEntry => e !== undefined);
  const firstAlarm = (text: string): EvidenceEntry | undefined =>
    earliest(visible.filter((e) => e.kind === 'alarm' && e.text === text));

  const tripT = earliest(
    visible.filter((e) => e.kind === 'status-change' && e.bit === 2),
  )?.t;
  const tripChanges =
    tripT === undefined
      ? []
      : visible.filter(
          (e) =>
            e.kind === 'status-change' &&
            e.t === tripT &&
            (e.bit === 2 || e.bit === 3 || e.bit === 0),
        );

  const rows: {
    n: CoronerStep['n'];
    id: CoronerStep['id'];
    label: string;
    entries: EvidenceEntry[];
    pinned?: readonly EvidenceEntry[];
  }[] = [
    {
      n: 1,
      id: 'precursor',
      label: 'Precursor: a rattle near the guide rail',
      entries: pick(
        latest(
          visible.filter(
            (e) => e.kind === 'note' && e.t >= 0 && e.t <= H3_ORDER_T,
          ),
        ),
      ),
    },
    {
      n: 2,
      id: 'normal-before-drop',
      label: 'The belt still runs at normal speed',
      entries: pick(latest(visible.filter(isH3C))),
      pinned: pinned?.['H3-c'],
    },
    {
      n: 3,
      id: 'belt-slows',
      label: 'The belt slows: the jam begins',
      entries: pick(earliest(visible.filter(isH3A))),
      pinned: pinned?.['H3-a'],
    },
    {
      n: 4,
      id: 'drive-strains',
      label:
        'The drive strains; the torque warning latches and is never acknowledged',
      entries: pick(
        earliest(visible.filter(torqueLatch)),
        firstAlarm('TORQUE WARNING'),
        earliest(visible.filter((e) => curHigh(e) && e.t >= H3_ORDER_T)),
      ),
      pinned: pinned?.['H3-b'],
    },
    {
      n: 5,
      id: 'winding-heats',
      label: 'The winding heats under stall current',
      entries: pick(earliest(visible.filter(tmpHigh))),
    },
    {
      n: 6,
      id: 'trip',
      label: 'Thermal trip and E-stop stop the line',
      entries: [
        ...tripChanges,
        ...pick(firstAlarm('MOTOR OVERTEMP TRIP'), firstAlarm('E-STOP')),
      ],
    },
  ];

  const steps: CoronerStep[] = [];
  for (const row of rows) {
    const evidenceIds = sortedIds(row.entries);
    if (evidenceIds.length === 0) continue;
    let step: CoronerStep = {
      n: row.n,
      id: row.id,
      label: row.label,
      evidenceIds,
    };
    if (path === 'supported' && row.pinned !== undefined) {
      step = { ...step, pinnedIds: sortedIds(row.pinned) };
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
