import { effectiveVerdict } from '../../engine';
import type { CoronerReport, VerdictContext } from '../../engine';
import type { EvidenceId, Witness } from '../../sim';
import type { LedgerIndex } from '../data/ledger-index';
import type { TestimonyRecord, UiState } from './state';

/** Orders IDs by (t, ID), the order of Visible_Pins. */
function compareByTime(
  index: LedgerIndex,
): (a: EvidenceId, b: EvidenceId) => number {
  return (a, b) => {
    const ta = index.tOf(a) ?? 0;
    const tb = index.tOf(b) ?? 0;
    if (ta !== tb) return ta - tb;
    return a < b ? -1 : a > b ? 1 : 0;
  };
}

/** Pins whose entry exists and has t <= cursor, sorted by (t, ID). */
export function visiblePinsAt(
  pinSet: readonly EvidenceId[],
  cursor: number,
  index: LedgerIndex,
): readonly EvidenceId[] {
  return pinSet
    .filter((id) => index.isVisible(id, cursor))
    .sort(compareByTime(index));
}

/** Visible_Pins: recomputed in the same render as any cursor change (13.6, 13.8). */
export function visiblePins(
  state: UiState,
  index: LedgerIndex,
): readonly EvidenceId[] {
  return visiblePinsAt(state.pinSet, state.cursor, index);
}

export function hiddenPinCountAt(
  pinSet: readonly EvidenceId[],
  cursor: number,
  index: LedgerIndex,
): number {
  let n = 0;
  for (const id of pinSet) if (!index.isVisible(id, cursor)) n += 1;
  return n;
}

export function hiddenPinCount(state: UiState, index: LedgerIndex): number {
  return hiddenPinCountAt(state.pinSet, state.cursor, index);
}

/** The Current_Result once the cursor has reached its Accusation_Cursor (Effective_Verdict). */
export function effectiveResult(state: UiState): UiState['current'] {
  return state.current !== null && state.current.result.cursor <= state.cursor
    ? state.current
    : null;
}

/** The verdict that counts at the cursor, as the narrator sees it. */
export function verdictContext(state: UiState): VerdictContext | null {
  const current = state.current;
  return effectiveVerdict({
    verdict:
      current === null
        ? null
        : {
            hypothesis: current.result.hypothesis,
            verdict: current.result.verdict,
            accusationCursor: current.result.cursor,
          },
    cursor: state.cursor,
  });
}

/**
 * The report that belongs to the Current_Result, whatever the cursor:
 * the revealed one when Reveal followed it, else the supported one.
 */
export function currentReport(state: UiState): CoronerReport | null {
  const current = state.current;
  if (current === null) return null;
  if (state.revealed !== null && state.revealed.forSeq === current.seq) {
    return state.revealed.report;
  }
  if (current.result.verdict === 'supported') {
    return current.result.report ?? null;
  }
  return null;
}

/** The report to render now: null while hidden by the cursor (15.5, 15.7). */
export function shownReport(state: UiState): CoronerReport | null {
  const report = currentReport(state);
  return report !== null && report.cursor <= state.cursor ? report : null;
}

/** A testimony record to render, or a placeholder that carries nothing from the record. */
export type ShownTestimony =
  { hidden: false; record: TestimonyRecord } | { hidden: true; seq: number };

/** The witness's records, newest first; later-cursor ones become the hidden placeholder (9.10). */
export function shownTestimony(
  state: UiState,
  witness: Witness,
): readonly ShownTestimony[] {
  return state.testimony
    .filter((r) => r.witness === witness)
    .map((record): ShownTestimony =>
      record.cursor > state.cursor
        ? { hidden: true, seq: record.seq }
        : { hidden: false, record },
    );
}

/** True when questions must be answered locally. */
export function effectiveOffline(state: UiState): boolean {
  return state.seanceOffline || state.endpoint !== 'available';
}
