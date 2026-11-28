import { WITNESSES, effectiveVerdict } from '../../engine';
import type { CoronerReport, VerdictContext } from '../../engine';
import type { EvidenceId, Witness } from '../../sim';
import type { AlarmEntry } from '../../sim';
import type { LedgerIndex } from '../data/ledger-index';
import { WINDOW_END_T } from '../constants';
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

/**
 * The witnesses with at least one reply at or before the Cursor, in
 * WITNESSES order. A later reply does not count (Witness_Markers, D5).
 */
export function checkedWitnesses(state: UiState): readonly Witness[] {
  const replied = new Set<Witness>();
  for (const record of state.testimony) {
    if (record.cursor <= state.cursor) replied.add(record.witness);
  }
  return WITNESSES.filter((witness) => replied.has(witness));
}

/** True when questions must be answered locally. */
export function effectiveOffline(state: UiState): boolean {
  return state.seanceOffline || state.endpoint !== 'available';
}

/** Known_End: the latest time the player has reached (D6). */
export function knownEnd(state: UiState): number {
  return state.maxVisited;
}

/** False at the end of the tape, where Play is disabled (R5). */
export function canPlay(state: UiState): boolean {
  return state.cursor < WINDOW_END_T;
}

/** The alarm entries visible at `c`, grouped by `t`, in order (7.7). */
export function visibleAlarmTicks(
  index: LedgerIndex,
  c: number,
): readonly { t: number; entries: readonly AlarmEntry[] }[] {
  const groups: { t: number; entries: AlarmEntry[] }[] = [];
  for (const entry of index.alarmsUpTo(c)) {
    const last = groups[groups.length - 1];
    if (last !== undefined && last.t === entry.t) last.entries.push(entry);
    else groups.push({ t: entry.t, entries: [entry] });
  }
  return groups;
}

/** A Conversation_Log row: an exchange, or the single marker for later conversation (11.6). */
export type ShownExchange =
  { hidden: false; record: TestimonyRecord } | { hidden: true };

/**
 * The witness's records, oldest first. The first record with a cursor after
 * the Cursor becomes one marker that carries nothing from it; later hidden
 * ones are dropped (11.6).
 */
export function shownConversation(
  state: UiState,
  witness: Witness,
): readonly ShownExchange[] {
  const out: ShownExchange[] = [];
  let markerAdded = false;
  const oldestFirst = state.testimony
    .filter((r) => r.witness === witness)
    .reverse();
  for (const record of oldestFirst) {
    if (record.cursor > state.cursor) {
      if (!markerAdded) out.push({ hidden: true });
      markerAdded = true;
    } else {
      out.push({ hidden: false, record });
    }
  }
  return out;
}
