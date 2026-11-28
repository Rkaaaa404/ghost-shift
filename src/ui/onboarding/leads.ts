import { buildProofBoard } from '../notebook/proof-slots';
import type { LedgerIndex } from '../data/ledger-index';
import { effectiveResult, visiblePins } from '../state/selectors';
import type { GuideStep, UiState } from '../state/state';

/** The four live Leads, in order (requirement 8.1). */
export const LEADS: readonly GuideStep[] = [1, 2, 3, 4];

/**
 * Brings `seenAlarmT` up to date at the Cursor. The first alarm at or before
 * the Cursor is the earliest alarm of the case, so the minimum keeps the value
 * the earliest alarm the player has reached. Only the Cursor is queried, so a
 * ledger truncated at the Cursor gives the same value (requirement 11.1).
 */
export function noteSeenAlarm(
  state: UiState,
  index: LedgerIndex | null,
): UiState {
  if (index === null) return state;
  const first = index.alarmsUpTo(state.cursor)[0];
  if (first === undefined) return state;
  const seenAlarmT =
    state.seenAlarmT === null ? first.t : Math.min(state.seenAlarmT, first.t);
  return seenAlarmT === state.seenAlarmT ? state : { ...state, seenAlarmT };
}

/**
 * Is a Lead satisfied by this state (requirement 8.2)? A pure function of the
 * state and the index. Lead 2 reads only the Cursor and `seenAlarmT`.
 */
export function leadSatisfied(
  lead: GuideStep,
  state: UiState,
  index: LedgerIndex,
): boolean {
  switch (lead) {
    case 1:
      return effectiveResult(state)?.result.hypothesis === 'H1-motor-thermal';
    case 2:
      return state.seenAlarmT !== null && state.cursor < state.seenAlarmT;
    case 3: {
      // A complete board needs at least three visible pins, so most states skip the build.
      const pins = visiblePins(state, index);
      return pins.length >= 3 && buildProofBoard(pins, index).complete;
    }
    case 4: {
      const result = effectiveResult(state);
      return (
        result !== null && result.result.hypothesis !== 'H1-motor-thermal'
      );
    }
  }
}

/** The lowest Lead not in `done`, or null when all four are done. */
export function openLead(done: readonly GuideStep[]): GuideStep | null {
  return LEADS.find((lead) => !done.includes(lead)) ?? null;
}

/**
 * Latches every satisfied Lead into `leadsDone` and updates `seenAlarmT`. It
 * returns `state` itself when nothing changes. It does nothing without an index.
 */
export function latchLeads(
  state: UiState,
  index: LedgerIndex | null,
): UiState {
  if (index === null) return state;
  const seen = noteSeenAlarm(state, index);
  const fresh = LEADS.filter(
    (lead) =>
      !seen.leadsDone.includes(lead) && leadSatisfied(lead, seen, index),
  );
  if (fresh.length === 0) return seen;
  return {
    ...seen,
    leadsDone: [...seen.leadsDone, ...fresh].sort((a, b) => a - b),
  };
}
