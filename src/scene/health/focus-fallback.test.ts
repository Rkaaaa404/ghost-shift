// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { moveFocusToWitnessPanel } from './focus-fallback';

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('moveFocusToWitnessPanel', () => {
  it('focuses the element carrying data-gs-witness for that witness', () => {
    document.body.innerHTML =
      '<input data-gs-witness="stator"><input data-gs-witness="belt">';
    moveFocusToWitnessPanel('belt');
    expect(document.activeElement?.getAttribute('data-gs-witness')).toBe(
      'belt',
    );
  });

  it('leaves focus alone when nothing matches', () => {
    document.body.innerHTML = '<button id="x">x</button>';
    const x = document.getElementById('x') as HTMLElement;
    x.focus();
    moveFocusToWitnessPanel('belt');
    expect(document.activeElement).toBe(x);
  });

  it('makes no query for a value that is not a witness', () => {
    const spy = vi.spyOn(document, 'querySelector');
    moveFocusToWitnessPanel('belt"] , body [x="');
    moveFocusToWitnessPanel(null);
    moveFocusToWitnessPanel(undefined);
    expect(spy).not.toHaveBeenCalled();
  });
});
