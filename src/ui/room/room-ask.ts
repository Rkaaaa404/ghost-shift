import type { Witness } from '../../sim';
import type { UiState } from '../state/state';

/** What a room ask does (D24): send a Question, or reuse an exchange or Question already there. */
export type RoomAskDecision = 'send' | 'reuse-exchange' | 'reuse-pending';

function isObserve(question: { kind: string; intent?: string }): boolean {
  return question.kind === 'intent' && question.intent === 'observe';
}

/**
 * Seq of the newest kept exchange of the witness that was an `observe`
 * Question asked at the current Cursor, or null. Reads only records whose
 * cursor equals the Cursor, so it never depends on a later entry.
 */
export function observeExchangeSeq(
  state: UiState,
  witness: Witness,
): number | null {
  // `testimony` is newest first.
  for (const r of state.testimony) {
    if (
      r.witness === witness &&
      r.cursor === state.cursor &&
      isObserve(r.question)
    ) {
      return r.seq;
    }
  }
  return null;
}

/**
 * Decides a room ask (Room_Witness_Control, Hotspot or Machine_Card "Ask"):
 * `reuse-pending` while the same `observe` Question is on its way,
 * `reuse-exchange` when the witness already answered it at this Cursor,
 * else `send` (D24, 2.2).
 */
export function roomAskDecision(
  state: UiState,
  witness: Witness,
): RoomAskDecision {
  const pending = state.pending;
  if (
    pending !== null &&
    pending.witness === witness &&
    pending.cursor === state.cursor &&
    isObserve(pending.question)
  ) {
    return 'reuse-pending';
  }
  return observeExchangeSeq(state, witness) === null
    ? 'send'
    : 'reuse-exchange';
}
