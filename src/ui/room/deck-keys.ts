import { WINDOW_END_T } from '../constants';
import type { Action } from '../state/actions';

/** What kind of element a key was pressed on, as the deck sees it (D7). */
export type DeckKeyTarget = 'button' | 'slider' | 'text' | 'other';

export interface DeckKeyEvent {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: DeckKeyTarget;
}

/**
 * The Deck_Shortcut for a key pressed inside the Replay_Deck (6.2). Returns the
 * action that the removed control used to dispatch, or null when the key is
 * not a deck shortcut: a modified key, a key typed in a text field, or Space
 * and Enter on a button, which keep activating that button.
 */
export function deckKeyAction(event: DeckKeyEvent): Action | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.target === 'text') return null;
  switch (event.key) {
    case 'ArrowLeft':
      return { type: 'cursorStepped', delta: event.shiftKey ? -10 : -1 };
    case 'ArrowRight':
      return { type: 'cursorStepped', delta: event.shiftKey ? 10 : 1 };
    case 'PageUp':
      return { type: 'cursorStepped', delta: 60 };
    case 'PageDown':
      return { type: 'cursorStepped', delta: -60 };
    case 'Home':
      return { type: 'cursorSet', t: 0 };
    case 'End':
      return { type: 'cursorSet', t: WINDOW_END_T };
    case '[':
      return { type: 'previousEvent' };
    case 'j':
    case 'J':
      return { type: 'knownEndJump' };
    case 'a':
    case 'A':
      return { type: 'stopAtAlarmsToggled' };
    case 'k':
    case 'K':
      return { type: 'playToggled' };
    case ' ':
      // Space on the Track toggles play (5.9). On a button it activates the button.
      return event.target === 'slider' ? { type: 'playToggled' } : null;
    default:
      return null;
  }
}
