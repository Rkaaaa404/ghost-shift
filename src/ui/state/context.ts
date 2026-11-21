import { createContext, useContext } from 'react';
import type { Dispatch } from 'react';
import type { CaseData } from '../data/load-case';
import type { Action } from './actions';

/** The reducer's `dispatch`, stable for the life of the app. */
export const DispatchContext = createContext<Dispatch<Action> | null>(null);

/** The loaded case. Provided only while the investigation layer is shown. */
export const CaseDataContext = createContext<CaseData | null>(null);

/** What a Pin_Control needs to know about the board. */
export interface PinState {
  /** IDs in Visible_Pins. */
  pinned: ReadonlySet<string>;
  /** The Pin_Set holds 64 IDs, hidden ones included. */
  full: boolean;
}

export const PinStateContext = createContext<PinState>({
  pinned: new Set(),
  full: false,
});

export function useDispatch(): Dispatch<Action> {
  const dispatch = useContext(DispatchContext);
  if (dispatch === null) throw new Error('No DispatchContext provider.');
  return dispatch;
}

export function useCaseData(): CaseData {
  const data = useContext(CaseDataContext);
  if (data === null) throw new Error('No CaseDataContext provider.');
  return data;
}

export function usePinState(): PinState {
  return useContext(PinStateContext);
}
