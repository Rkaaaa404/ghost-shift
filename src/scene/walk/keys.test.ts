import { describe, expect, it } from 'vitest';
import { intentFromKeys, keyAction, type KeyDescriptor } from './keys';

function key(over: Partial<KeyDescriptor> = {}): KeyDescriptor {
  return { code: 'KeyW', repeat: false, modifier: false, target: 'body', inDialog: false, ...over };
}

describe('intentFromKeys (I2)', () => {
  it('maps W and up to forward, S and down to back, A and D to strafe, left and right to turn', () => {
    const held = (...codes: string[]) => intentFromKeys(new Set(codes));
    expect(held('KeyW')).toEqual({ forward: 1, strafe: 0, turn: 0 });
    expect(held('ArrowUp')).toEqual({ forward: 1, strafe: 0, turn: 0 });
    expect(held('KeyS')).toEqual({ forward: -1, strafe: 0, turn: 0 });
    expect(held('ArrowDown')).toEqual({ forward: -1, strafe: 0, turn: 0 });
    expect(held('KeyD')).toEqual({ forward: 0, strafe: 1, turn: 0 });
    expect(held('KeyA')).toEqual({ forward: 0, strafe: -1, turn: 0 });
    expect(held('ArrowLeft')).toEqual({ forward: 0, strafe: 0, turn: 1 });
    expect(held('ArrowRight')).toEqual({ forward: 0, strafe: 0, turn: -1 });
  });

  it('a diagonal is two held keys, and opposite keys cancel', () => {
    expect(intentFromKeys(new Set(['KeyW', 'KeyD']))).toEqual({ forward: 1, strafe: 1, turn: 0 });
    expect(intentFromKeys(new Set(['KeyW', 'KeyS']))).toEqual({ forward: 0, strafe: 0, turn: 0 });
    expect(intentFromKeys(new Set(['KeyQ']))).toEqual({ forward: 0, strafe: 0, turn: 0 });
  });
});

describe('keyAction (requirement 2.4)', () => {
  it('moves on every movement key from the body or the scene', () => {
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      expect(keyAction(key({ code })), code).toBe('move');
      expect(keyAction(key({ code, target: 'scene' })), code).toBe('move');
      expect(keyAction(key({ code, target: 'control' })), code).toBe('move');
    }
  });

  it('ignores every key in a form field, outside the scene, or in a dialog', () => {
    expect(keyAction(key({ target: 'field' }))).toBe('ignore');
    expect(keyAction(key({ target: 'outside' }))).toBe('ignore');
    expect(keyAction(key({ inDialog: true }))).toBe('ignore');
    expect(keyAction(key({ code: 'KeyE', target: 'field' }))).toBe('ignore');
    expect(keyAction(key({ code: 'Escape', inDialog: true }))).toBe('ignore');
  });

  it('ignores every key that has Ctrl, Alt or Meta held', () => {
    expect(keyAction(key({ modifier: true }))).toBe('ignore');
    expect(keyAction(key({ code: 'KeyE', modifier: true }))).toBe('ignore');
  });

  it('interacts on E (any target) once per press', () => {
    expect(keyAction(key({ code: 'KeyE' }))).toBe('interact');
    expect(keyAction(key({ code: 'KeyE', target: 'control' }))).toBe('interact');
    expect(keyAction(key({ code: 'KeyE', repeat: true }))).toBe('ignore');
  });

  it('interacts on Enter only when the target is not a control, and once per press', () => {
    expect(keyAction(key({ code: 'Enter' }))).toBe('interact');
    expect(keyAction(key({ code: 'Enter', target: 'scene' }))).toBe('interact');
    expect(keyAction(key({ code: 'Enter', target: 'control' }))).toBe('ignore');
    expect(keyAction(key({ code: 'Enter', repeat: true }))).toBe('ignore');
  });

  it('exits on Escape', () => {
    expect(keyAction(key({ code: 'Escape' }))).toBe('exit');
  });

  it('ignores any other key', () => {
    expect(keyAction(key({ code: 'KeyQ' }))).toBe('ignore');
    expect(keyAction(key({ code: 'Space' }))).toBe('ignore');
  });
});
