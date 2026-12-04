// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import type { MutableRefObject } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Witness } from '../model';
import {
  LOOK_SENSITIVITY,
  useWalkInput,
  type WalkInputOptions,
  type WalkInputState,
} from './use-walk-input';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  Reflect.deleteProperty(document, 'pointerLockElement');
  vi.restoreAllMocks();
});

/** A scene-shaped root: a canvas, one button and one text field. */
function setup(over: Partial<WalkInputOptions> = {}) {
  const root = document.createElement('div');
  const canvas = document.createElement('div');
  canvas.className = 'gs-scene-canvas';
  const button = document.createElement('button');
  const field = document.createElement('input');
  root.append(canvas, button, field);
  document.body.append(root);
  const walkRef = {
    current: {
      active: false,
      held: new Set<string>(),
      look: { yaw: 0, pitch: 0 },
    } satisfies WalkInputState,
  } as MutableRefObject<WalkInputState>;
  const nearestRef = { current: null as Witness | null };
  const opts: WalkInputOptions = {
    rootRef: { current: root },
    walkRef,
    nearestRef,
    active: true,
    selectWitness: (w) => w,
    onSelectWitness: vi.fn(),
    onWalkExit: vi.fn(),
    invalidate: vi.fn(),
    ...over,
  };
  const view = renderHook((p: WalkInputOptions) => useWalkInput(p), {
    initialProps: opts,
  });
  return { root, canvas, button, field, walkRef, nearestRef, opts, view };
}

function key(
  type: 'keydown' | 'keyup',
  code: string,
  target: EventTarget = document.body,
  init: KeyboardEventInit = {},
): KeyboardEvent {
  const e = new KeyboardEvent(type, {
    code,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(e);
  return e;
}

describe('use-walk-input keys', () => {
  it('sets a held movement key on keydown and clears it on keyup', () => {
    const { walkRef, opts } = setup();
    key('keydown', 'KeyW');
    expect(walkRef.current.held.has('KeyW')).toBe(true);
    expect(opts.invalidate).toHaveBeenCalled();
    key('keyup', 'KeyW');
    expect(walkRef.current.held.has('KeyW')).toBe(false);
  });

  it('calls onWalkExit once on Escape and prevents the default', () => {
    const { opts } = setup();
    const e = key('keydown', 'Escape');
    expect(opts.onWalkExit).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented).toBe(true);
  });

  it('calls onSelectWitness once for E with a witness in reach', () => {
    const { nearestRef, opts } = setup();
    nearestRef.current = 'belt';
    key('keydown', 'KeyE');
    expect(opts.onSelectWitness).toHaveBeenCalledTimes(1);
    expect(opts.onSelectWitness).toHaveBeenCalledWith('belt');
  });

  it('does nothing for E with no witness in reach, and ignores repeats', () => {
    const { nearestRef, opts } = setup();
    key('keydown', 'KeyE');
    expect(opts.onSelectWitness).not.toHaveBeenCalled();
    nearestRef.current = 'drive';
    key('keydown', 'KeyE', document.body, { repeat: true });
    expect(opts.onSelectWitness).not.toHaveBeenCalled();
  });

  it('passes the witness through selectWitness and skips it when that returns null', () => {
    const { nearestRef, opts } = setup({ selectWitness: () => null });
    nearestRef.current = 'bearing';
    key('keydown', 'KeyE');
    expect(opts.onSelectWitness).not.toHaveBeenCalled();
  });

  it('ignores keys whose target is a text field', () => {
    const { walkRef, field, opts } = setup();
    const e = key('keydown', 'KeyW', field);
    expect(walkRef.current.held.size).toBe(0);
    expect(e.defaultPrevented).toBe(false);
    key('keydown', 'Escape', field);
    expect(opts.onWalkExit).not.toHaveBeenCalled();
  });

  it('ignores Enter on a button but acts on Enter in the body', () => {
    const { button, nearestRef, opts } = setup();
    nearestRef.current = 'stator';
    key('keydown', 'Enter', button);
    expect(opts.onSelectWitness).not.toHaveBeenCalled();
    key('keydown', 'Enter');
    expect(opts.onSelectWitness).toHaveBeenCalledWith('stator');
  });

  it('ignores keys with Ctrl, Alt or Meta held', () => {
    const { walkRef } = setup();
    key('keydown', 'KeyW', document.body, { ctrlKey: true });
    key('keydown', 'KeyA', document.body, { altKey: true });
    key('keydown', 'KeyS', document.body, { metaKey: true });
    expect(walkRef.current.held.size).toBe(0);
  });

  it('clears held keys on blur', () => {
    const { walkRef } = setup();
    key('keydown', 'KeyD');
    window.dispatchEvent(new Event('blur'));
    expect(walkRef.current.held.size).toBe(0);
  });

  it('clears held keys and look when active becomes false, and then ignores keys', () => {
    const { walkRef, opts, view } = setup();
    key('keydown', 'KeyW');
    view.rerender({ ...opts, active: false });
    expect(walkRef.current.active).toBe(false);
    expect(walkRef.current.held.size).toBe(0);
    key('keydown', 'Escape');
    expect(opts.onWalkExit).not.toHaveBeenCalled();
  });
});

describe('use-walk-input pointer', () => {
  it('requests pointer lock on a click of the canvas when the API exists', () => {
    const { canvas } = setup();
    const request = vi.fn();
    Object.assign(canvas, { requestPointerLock: request });
    canvas.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('calls onWalkExit when a held pointer lock ends', () => {
    const { canvas, opts } = setup();
    const request = vi.fn();
    Object.assign(canvas, { requestPointerLock: request });
    canvas.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    let lockedTo: Element | null = canvas;
    Object.defineProperty(document, 'pointerLockElement', {
      configurable: true,
      get: () => lockedTo,
    });
    document.dispatchEvent(new Event('pointerlockchange'));
    expect(opts.onWalkExit).not.toHaveBeenCalled();
    lockedTo = null;
    document.dispatchEvent(new Event('pointerlockchange'));
    expect(opts.onWalkExit).toHaveBeenCalledTimes(1);
  });

  it('turns the view by dragging when there is no pointer lock API', () => {
    const { canvas, walkRef, opts } = setup();
    canvas.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const move = new MouseEvent('mousemove', { bubbles: true });
    Object.defineProperty(move, 'movementX', { value: 10 });
    Object.defineProperty(move, 'movementY', { value: -4 });
    document.body.dispatchEvent(move);
    expect(walkRef.current.look.yaw).toBeCloseTo(-10 * LOOK_SENSITIVITY);
    expect(walkRef.current.look.pitch).toBeCloseTo(4 * LOOK_SENSITIVITY);
    expect(opts.invalidate).toHaveBeenCalled();
    document.body.dispatchEvent(new Event('pointerup', { bubbles: true }));
    const after = new MouseEvent('mousemove', { bubbles: true });
    Object.defineProperty(after, 'movementX', { value: 50 });
    document.body.dispatchEvent(after);
    expect(walkRef.current.look.yaw).toBeCloseTo(-10 * LOOK_SENSITIVITY);
  });

  it('falls back to drag after pointerlockerror', () => {
    const { canvas, walkRef } = setup();
    const request = vi.fn();
    Object.assign(canvas, { requestPointerLock: request });
    document.dispatchEvent(new Event('pointerlockerror'));
    canvas.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(request).not.toHaveBeenCalled();
    canvas.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const move = new MouseEvent('mousemove', { bubbles: true });
    Object.defineProperty(move, 'movementX', { value: 8 });
    document.body.dispatchEvent(move);
    expect(walkRef.current.look.yaw).toBeCloseTo(-8 * LOOK_SENSITIVITY);
  });
});
