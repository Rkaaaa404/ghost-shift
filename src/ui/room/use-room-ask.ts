import { useCallback, useLayoutEffect, useRef } from 'react';
import type { Witness } from '../../sim';
import type { Ask } from '../narration/use-questions';
import { useDispatch } from '../state/context';
import type { UiState } from '../state/state';
import { roomAskDecision } from './room-ask';

/**
 * The room ask of D24, shared by the Room_Witness_Control, the Hotspots and
 * the Machine_Card "Ask": decide from the newest state, dispatch
 * `roomWitnessActivated`, and send an `observe` Question only for `'send'`.
 * The returned handler is stable, and it moves no focus.
 */
export function useRoomAsk(
  state: UiState,
  ask: Ask,
  onActivated?: () => void,
): (witness: Witness) => void {
  const dispatch = useDispatch();
  const stateRef = useRef(state);
  const askRef = useRef(ask);
  const activatedRef = useRef(onActivated);
  useLayoutEffect(() => {
    stateRef.current = state;
    askRef.current = ask;
    activatedRef.current = onActivated;
  });
  return useCallback(
    (witness: Witness) => {
      activatedRef.current?.();
      const reuse = roomAskDecision(stateRef.current, witness);
      dispatch({ type: 'roomWitnessActivated', witness, reuse });
      if (reuse === 'send') askRef.current({ intent: 'observe' }, witness);
    },
    [dispatch],
  );
}
