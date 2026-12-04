/**
 * The DOM side of Walk_Mode (night-atmosphere, requirements 2.1 to 2.6 and 4.3). It listens
 * while `active`, writes `walkRef` and wakes one frame per input. The frame callback reads
 * `walkRef`; nothing here touches the camera.
 */
import { useEffect, useRef } from 'react';
import type { MutableRefObject, RefObject } from 'react';
import type { Witness } from '../model';
import { keyAction, type TargetKind } from './keys';
import type { LookDelta } from './player-motion';

/** Radians per pixel of mouse or drag movement. */
export const LOOK_SENSITIVITY = 0.0025;

export interface WalkInputState {
  active: boolean;
  /** `KeyboardEvent.code` of the movement keys held down. */
  held: Set<string>;
  /** Look accumulated since the last frame step. The frame callback resets it. */
  look: LookDelta;
}

export interface WalkInputOptions {
  rootRef: RefObject<HTMLElement | null>;
  walkRef: MutableRefObject<WalkInputState>;
  /** The witness nearest the player, written by the frame callback. */
  nearestRef: MutableRefObject<Witness | null>;
  active: boolean;
  /** The scene's `selectTarget` bound to the current params: null when nothing is selectable. */
  selectWitness(witness: Witness): Witness | null;
  onSelectWitness(witness: Witness): void;
  onWalkExit(): void;
  invalidate(): void;
}

const CONTROL_SELECTOR =
  'button, a[href], [role="button"], [role="checkbox"], [role="radio"], [role="tab"]';
const FIELD_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [contenteditable=""]';

/** Where a key event landed, for the filter of requirement 2.4. */
function targetKind(target: EventTarget | null, root: HTMLElement | null): TargetKind {
  if (!(target instanceof Element)) return 'outside';
  if (target === document.body) return 'body';
  if (root === null || !root.contains(target)) return 'outside';
  if (target.closest(FIELD_SELECTOR) !== null) return 'field';
  if (target.closest(CONTROL_SELECTOR) !== null) return 'control';
  return 'scene';
}

/** The `.gs-scene-canvas` a pointer event came from, if it is inside the root. */
function canvasOf(target: EventTarget | null, root: HTMLElement | null): HTMLElement | null {
  if (!(target instanceof Element) || root === null) return null;
  const canvas = target.closest<HTMLElement>('.gs-scene-canvas');
  return canvas !== null && root.contains(canvas) ? canvas : null;
}

/** Keyboard, pointer and focus input for Walk_Mode. Listeners exist only while `active`. */
export function useWalkInput(options: WalkInputOptions): void {
  const opts = useRef(options);
  opts.current = options;
  const { active, walkRef } = options;
  // Set once a pointer lock request fails; it stays for the session (requirement 2.6).
  const dragFallback = useRef(false);

  useEffect(() => {
    walkRef.current.active = active;
    if (!active) {
      walkRef.current.held.clear();
      walkRef.current.look = { yaw: 0, pitch: 0 };
      return undefined;
    }
    const root = (): HTMLElement | null => opts.current.rootRef.current;
    const wake = (): void => {
      opts.current.invalidate();
    };
    const clearHeld = (): void => {
      walkRef.current.held.clear();
      wake();
    };
    let locked = false;
    let dragging = false;

    const onKeyDown = (e: KeyboardEvent): void => {
      const target = e.target;
      const action = keyAction({
        code: e.code,
        repeat: e.repeat,
        modifier: e.ctrlKey || e.altKey || e.metaKey,
        target: targetKind(target, root()),
        inDialog:
          target instanceof Element &&
          target.closest('[role="dialog"]') !== null,
      });
      if (action === 'ignore') return;
      e.preventDefault();
      if (action === 'move') {
        walkRef.current.held.add(e.code);
        wake();
      } else if (action === 'exit') {
        opts.current.onWalkExit();
      } else {
        const nearest = opts.current.nearestRef.current;
        if (nearest === null) return;
        const target = opts.current.selectWitness(nearest);
        if (target !== null) opts.current.onSelectWitness(target);
      }
    };
    const onKeyUp = (e: KeyboardEvent): void => {
      walkRef.current.held.delete(e.code);
      wake();
    };
    const onVisibility = (): void => {
      if (document.hidden) clearHeld();
    };
    const onClick = (e: Event): void => {
      const canvas = canvasOf(e.target, root());
      if (canvas === null || dragFallback.current) return;
      if (typeof canvas.requestPointerLock !== 'function') return;
      canvas.requestPointerLock();
    };
    const onPointerDown = (e: Event): void => {
      if (canvasOf(e.target, root()) !== null) dragging = true;
    };
    const onPointerUp = (): void => {
      dragging = false;
    };
    const onMouseMove = (e: MouseEvent): void => {
      if (!locked && !dragging) return;
      walkRef.current.look.yaw -= (e.movementX || 0) * LOOK_SENSITIVITY;
      walkRef.current.look.pitch -= (e.movementY || 0) * LOOK_SENSITIVITY;
      wake();
    };
    const onLockChange = (): void => {
      if (document.pointerLockElement !== null) {
        locked = true;
        return;
      }
      if (locked) {
        locked = false;
        opts.current.onWalkExit();
      }
    };
    const onLockError = (): void => {
      dragFallback.current = true;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('click', onClick);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('mousemove', onMouseMove);
    document.addEventListener('pointerlockchange', onLockChange);
    document.addEventListener('pointerlockerror', onLockError);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('click', onClick);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('pointerlockerror', onLockError);
    };
  }, [active, walkRef]);
}
