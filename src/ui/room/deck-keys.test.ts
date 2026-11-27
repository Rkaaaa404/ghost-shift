import { describe, expect, it } from 'vitest';
import { WINDOW_END_T } from '../constants';
import { deckKeyAction, type DeckKeyEvent } from './deck-keys';

function key(k: string, extra: Partial<DeckKeyEvent> = {}): DeckKeyEvent {
  return {
    key: k,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    target: 'button',
    ...extra,
  };
}

describe('deckKeyAction (6.2 table)', () => {
  it('arrows step one second', () => {
    expect(deckKeyAction(key('ArrowLeft'))).toEqual({
      type: 'cursorStepped',
      delta: -1,
    });
    expect(deckKeyAction(key('ArrowRight'))).toEqual({
      type: 'cursorStepped',
      delta: 1,
    });
  });

  it('Shift with an arrow steps ten seconds', () => {
    expect(deckKeyAction(key('ArrowLeft', { shiftKey: true }))).toEqual({
      type: 'cursorStepped',
      delta: -10,
    });
    expect(deckKeyAction(key('ArrowRight', { shiftKey: true }))).toEqual({
      type: 'cursorStepped',
      delta: 10,
    });
  });

  it('Page Up goes forward a minute and Page Down back a minute', () => {
    expect(deckKeyAction(key('PageUp'))).toEqual({
      type: 'cursorStepped',
      delta: 60,
    });
    expect(deckKeyAction(key('PageDown'))).toEqual({
      type: 'cursorStepped',
      delta: -60,
    });
  });

  it('Home and End go to the start and the end of the tape', () => {
    expect(deckKeyAction(key('Home'))).toEqual({ type: 'cursorSet', t: 0 });
    expect(deckKeyAction(key('End'))).toEqual({
      type: 'cursorSet',
      t: WINDOW_END_T,
    });
  });

  it('[ goes to the previous event', () => {
    expect(deckKeyAction(key('['))).toEqual({ type: 'previousEvent' });
  });

  it('J jumps to the Known_End, in either case', () => {
    expect(deckKeyAction(key('j'))).toEqual({ type: 'knownEndJump' });
    expect(deckKeyAction(key('J', { shiftKey: true }))).toEqual({
      type: 'knownEndJump',
    });
  });

  it('A toggles stop at alarms, in either case', () => {
    expect(deckKeyAction(key('a'))).toEqual({ type: 'stopAtAlarmsToggled' });
    expect(deckKeyAction(key('A', { shiftKey: true }))).toEqual({
      type: 'stopAtAlarmsToggled',
    });
  });

  it('K plays or pauses from any deck control', () => {
    expect(deckKeyAction(key('k'))).toEqual({ type: 'playToggled' });
    expect(deckKeyAction(key('K', { target: 'slider' }))).toEqual({
      type: 'playToggled',
    });
  });

  it('Space plays or pauses on the Track, and is left to a button otherwise', () => {
    expect(deckKeyAction(key(' ', { target: 'slider' }))).toEqual({
      type: 'playToggled',
    });
    expect(deckKeyAction(key(' ', { target: 'button' }))).toBeNull();
  });
});

describe('deckKeyAction returns null', () => {
  it('for modified keys', () => {
    expect(deckKeyAction(key('ArrowLeft', { ctrlKey: true }))).toBeNull();
    expect(deckKeyAction(key('k', { metaKey: true }))).toBeNull();
    expect(deckKeyAction(key('j', { altKey: true }))).toBeNull();
  });

  it('for any key typed in a text field', () => {
    for (const k of ['ArrowLeft', 'k', 'j', 'a', ' ', 'Home', '[']) {
      expect(deckKeyAction(key(k, { target: 'text' }))).toBeNull();
    }
  });

  it('for Enter, and for Space on a button', () => {
    expect(deckKeyAction(key('Enter'))).toBeNull();
    expect(deckKeyAction(key(' ', { target: 'button' }))).toBeNull();
  });

  it('for keys that are not in the table', () => {
    expect(deckKeyAction(key('x'))).toBeNull();
    expect(deckKeyAction(key('ArrowUp'))).toBeNull();
  });
});
