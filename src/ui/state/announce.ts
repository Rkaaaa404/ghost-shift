import type { Announcement, UiState } from './state';

/** Replaces the polite live-region message. Shared by the reducer and the guide. */
export function withPolite(
  state: UiState,
  text: string,
  extra: Pick<Announcement, 'cursor'> &
    Partial<Pick<Announcement, 'playerTimes' | 'kind'>>,
): UiState {
  const seq = state.seq + 1;
  return {
    ...state,
    seq,
    announce: { ...state.announce, polite: { seq, text, ...extra } },
  };
}
