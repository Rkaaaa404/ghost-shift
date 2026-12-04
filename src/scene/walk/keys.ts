/**
 * Key mapping for Walk_Mode (night-atmosphere, requirements 2.1 and 2.4). Pure: it takes
 * plain descriptors, so the DOM hook builds them from a KeyboardEvent.
 */
import type { WalkIntent } from './player-motion';

export type KeyAction = 'move' | 'interact' | 'exit' | 'ignore';

/** Where the key event's target is: the body, the scene root, a control inside the scene, a form field, or outside. */
export type TargetKind = 'body' | 'scene' | 'control' | 'field' | 'outside';

export interface KeyDescriptor {
  /** `KeyboardEvent.code`. */
  code: string;
  repeat: boolean;
  /** Ctrl, Alt or Meta held. */
  modifier: boolean;
  target: TargetKind;
  inDialog: boolean;
}

const MOVE_CODES: ReadonlySet<string> = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/** W and up forward, S and down back, D and A strafe, left and right turn (I2). */
export function intentFromKeys(held: ReadonlySet<string>): WalkIntent {
  const any = (...codes: string[]): boolean => codes.some((c) => held.has(c));
  return {
    forward: (any('KeyW', 'ArrowUp') ? 1 : 0) - (any('KeyS', 'ArrowDown') ? 1 : 0),
    strafe: (any('KeyD') ? 1 : 0) - (any('KeyA') ? 1 : 0),
    turn: (any('ArrowLeft') ? 1 : 0) - (any('ArrowRight') ? 1 : 0),
  };
}

export function keyAction(d: KeyDescriptor): KeyAction {
  if (d.modifier || d.inDialog) return 'ignore';
  if (d.target === 'field' || d.target === 'outside') return 'ignore';
  if (MOVE_CODES.has(d.code)) return 'move';
  if (d.code === 'Escape') return 'exit';
  if (d.code === 'KeyE') return d.repeat ? 'ignore' : 'interact';
  if (d.code === 'Enter') return d.repeat || d.target === 'control' ? 'ignore' : 'interact';
  return 'ignore';
}
