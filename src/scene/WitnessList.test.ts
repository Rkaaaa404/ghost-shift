// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Witness } from './model';
import { markerPercent } from './projection';
import { makeModel } from './test-support/models';
import { WitnessList, type WitnessListProps } from './WitnessList';
import { PART_ORDER, WITNESS_PARTS } from './witness-parts';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function mount(over: Partial<WitnessListProps> = {}) {
  const onSelectWitness = vi.fn<(w: Witness) => void>();
  const onFocusChange = vi.fn<(w: Witness | null) => void>();
  const props: WitnessListProps = {
    model: makeModel(),
    hovered: null,
    onSelectWitness,
    onFocusChange,
    ...over,
  };
  const view = render(createElement(WitnessList, props));
  const buttons = (): HTMLButtonElement[] =>
    Array.from(view.container.querySelectorAll('button'));
  return { view, buttons, onSelectWitness, onFocusChange };
}

/** The witness named by a button's data attribute. */
function witnessOf(b: HTMLButtonElement): Witness {
  return b.dataset.gsSceneWitness as Witness;
}

/** What the stubbed ResizeObserver passes to its callback. */
type ObserverReport = (entries: { contentRect: { width: number; height: number } }[]) => void;

/** The model with some witnesses marked checked. */
function checkedModel(checked: readonly Witness[]) {
  const base = makeModel();
  return {
    ...base,
    witnesses: base.witnesses.map((w) => ({
      ...w,
      checked: checked.includes(w.witness),
    })),
  };
}

describe('WitnessList', () => {
  it('renders seven buttons in order, each named "name, part"', () => {
    const { view, buttons } = mount();
    const toolbar = view.container.querySelector('[role="toolbar"]');
    expect(toolbar?.getAttribute('aria-label')).toBe('Scene witnesses');
    expect(toolbar?.getAttribute('aria-orientation')).toBe('horizontal');
    expect(buttons().map((b) => b.getAttribute('aria-label'))).toEqual(
      PART_ORDER.map((w) => `The ${w}, ${WITNESS_PARTS[w].label}`),
    );
    expect(buttons().every((b) => b.type === 'button')).toBe(true);
    expect(buttons().map((b) => b.dataset.gsSceneWitness)).toEqual([
      ...PART_ORDER,
    ]);
  });

  it('has one tab stop: the first button, or the selected witness', () => {
    const first = mount();
    expect(first.buttons().filter((b) => b.tabIndex === 0)).toHaveLength(1);
    expect(first.buttons()[0]?.tabIndex).toBe(0);
    cleanup();
    const sel = mount({ model: makeModel({ selectedWitness: 'bearing' }) });
    const stops = sel.buttons().filter((b) => b.tabIndex === 0);
    expect(stops).toHaveLength(1);
    expect(stops[0]?.getAttribute('aria-label')).toContain('bearing housing');
  });

  it('moves focus with arrows (wrapping), Home and End', () => {
    const { buttons } = mount();
    const b = buttons();
    b[0]?.focus();
    fireEvent.keyDown(b[0] as HTMLElement, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(b[6]);
    fireEvent.keyDown(b[6] as HTMLElement, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(b[0]);
    fireEvent.keyDown(b[0] as HTMLElement, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(b[1]);
    fireEvent.keyDown(b[1] as HTMLElement, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(b[0]);
    fireEvent.keyDown(b[0] as HTMLElement, { key: 'End' });
    expect(document.activeElement).toBe(b[6]);
    fireEvent.keyDown(b[6] as HTMLElement, { key: 'Home' });
    expect(document.activeElement).toBe(b[0]);
  });

  it('activates once per click and keeps focus on the button', () => {
    const { buttons, onSelectWitness } = mount();
    const b = buttons()[2] as HTMLButtonElement;
    b.focus();
    fireEvent.click(b);
    expect(onSelectWitness).toHaveBeenCalledTimes(1);
    expect(onSelectWitness).toHaveBeenCalledWith('belt');
    expect(document.activeElement).toBe(b);
  });

  it('does not call onSelectWitness for Enter or Space keydown itself (native click does)', () => {
    const { buttons, onSelectWitness } = mount();
    const b = buttons()[4] as HTMLButtonElement;
    b.focus();
    fireEvent.keyDown(b, { key: 'Enter' });
    fireEvent.keyDown(b, { key: ' ' });
    expect(onSelectWitness).not.toHaveBeenCalled();
    // The browser turns Enter and Space into one click each.
    fireEvent.click(b);
    fireEvent.click(b);
    expect(onSelectWitness).toHaveBeenCalledTimes(2);
    expect(onSelectWitness).toHaveBeenNthCalledWith(1, 'bearing');
    expect(onSelectWitness).toHaveBeenNthCalledWith(2, 'bearing');
  });

  it('sets aria-pressed only on the selected witness', () => {
    const { buttons } = mount({
      model: makeModel({ selectedWitness: 'logbook' }),
    });
    const pressed = buttons().filter((b) => b.hasAttribute('aria-pressed'));
    expect(pressed).toHaveLength(1);
    expect(pressed[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(pressed[0]?.getAttribute('aria-label')).toContain('PLC cabinet');
  });

  it('marks data-hover on the hovered part only', () => {
    const { buttons } = mount({ hovered: 'stator' });
    const hov = buttons().filter((b) => b.hasAttribute('data-hover'));
    expect(hov).toHaveLength(1);
    expect(hov[0]?.getAttribute('aria-label')).toContain('motor housing');
  });

  it('reports focus and blur', () => {
    const { buttons, onFocusChange } = mount();
    const b = buttons()[3] as HTMLButtonElement;
    b.focus();
    expect(onFocusChange).toHaveBeenLastCalledWith('logbook');
    b.blur();
    expect(onFocusChange).toHaveBeenLastCalledWith(null);
  });

  it('renders nothing in the cold-open phase', () => {
    const { view } = mount({ model: makeModel({ phase: 'cold-open' }) });
    expect(view.container.innerHTML).toBe('');
  });

  it('adds no keydown listener to document or window', () => {
    const doc = vi.spyOn(document, 'addEventListener');
    const win = vi.spyOn(window, 'addEventListener');
    mount();
    expect(doc.mock.calls.filter(([t]) => t === 'keydown')).toHaveLength(0);
    expect(win.mock.calls.filter(([t]) => t === 'keydown')).toHaveLength(0);
  });

  it('shows a diamond and "Not asked yet" until the witness is checked', () => {
    const { buttons } = mount({ model: checkedModel(['stator']) });
    const stator = buttons().find((b) => witnessOf(b) === 'stator');
    const drive = buttons().find((b) => witnessOf(b) === 'drive');
    expect(stator?.dataset.checked).toBe('true');
    expect(stator?.querySelector('.gs-marker-glyph')?.textContent).toBe('✓');
    expect(drive?.dataset.checked).toBe('false');
    expect(drive?.querySelector('.gs-marker-glyph')?.textContent).toBe('◇');
    const textOf = (b: HTMLButtonElement | undefined): string | null => {
      const id = b?.getAttribute('aria-describedby');
      return id === null || id === undefined
        ? null
        : document.getElementById(id)?.textContent ?? null;
    };
    expect(textOf(stator)).toBe('Asked');
    expect(textOf(drive)).toBe('Not asked yet');
  });

  it('keeps the glyph and label out of the accessible tree', () => {
    const { buttons } = mount();
    const spans = buttons().flatMap((b) => Array.from(b.querySelectorAll('span')));
    expect(spans.length).toBeGreaterThan(0);
    expect(spans.every((s) => s.getAttribute('aria-hidden') === 'true')).toBe(
      true,
    );
  });

  it('places each marker at the percent position for the default aspect', () => {
    const { buttons } = mount();
    for (const b of buttons()) {
      const w = witnessOf(b);
      const { left, top } = markerPercent(w, 16 / 9);
      expect(parseFloat(b.style.left)).toBeCloseTo(left, 3);
      expect(parseFloat(b.style.top)).toBeCloseTo(top, 3);
    }
  });

  it('sets data-side="left" only on markers right of 65 percent', () => {
    const { buttons } = mount();
    for (const b of buttons()) {
      const { left } = markerPercent(witnessOf(b), 16 / 9);
      if (left > 65) expect(b.dataset.side).toBe('left');
      else expect(b.dataset.side).toBeUndefined();
    }
  });

  it('moves the markers when the box reports a new size', () => {
      let report: ObserverReport | null = null;
    class FakeObserver {
      constructor(cb: ObserverReport) {
        report = cb;
      }
      observe(): void {}
      disconnect(): void {}
      unobserve(): void {}
    }
    vi.stubGlobal('ResizeObserver', FakeObserver);
    const { buttons } = mount();
    const before = buttons().map((b) => b.style.left);
    act(() => {
      report?.([{ contentRect: { width: 640, height: 480 } }]);
    });
    const after = buttons().map((b) => b.style.left);
    expect(after).not.toEqual(before);
    for (const b of buttons()) {
      const { left } = markerPercent(witnessOf(b), 640 / 480);
      expect(parseFloat(b.style.left)).toBeCloseTo(left, 3);
    }
  });

  it('ignores a zero-sized report and keeps the last aspect', () => {
      let report: ObserverReport | null = null;
    class FakeObserver {
      constructor(cb: ObserverReport) {
        report = cb;
      }
      observe(): void {}
      disconnect(): void {}
      unobserve(): void {}
    }
    vi.stubGlobal('ResizeObserver', FakeObserver);
    const { buttons } = mount();
    const before = buttons().map((b) => b.style.left);
    act(() => {
      report?.([{ contentRect: { width: 0, height: 480 } }]);
    });
    expect(buttons().map((b) => b.style.left)).toEqual(before);
  });
});

describe('WitnessList in Walk_Mode (night-atmosphere D5)', () => {
  it('keeps the seven buttons, their names and one tab stop', () => {
    const { buttons } = mount({ walking: true });
    expect(buttons()).toHaveLength(7);
    expect(buttons().filter((b) => b.tabIndex === 0)).toHaveLength(1);
    for (const b of buttons()) {
      expect(b.getAttribute('aria-label')).toMatch(/, /);
    }
  });

  it('places no button by inline left or top', () => {
    const { buttons } = mount({ walking: true });
    for (const b of buttons()) {
      expect(b.style.left).toBe('');
      expect(b.style.top).toBe('');
    }
  });

  it('marks the toolbar with the walk class and keeps it out of the normal layout', () => {
    const { view } = mount({ walking: true });
    const bar = view.container.querySelector('.gs-scene-witnesses');
    expect(bar?.classList.contains('gs-scene-witnesses--walk')).toBe(true);
  });

  it('leaves the normal layout without the walking flag', () => {
    const { view, buttons } = mount();
    const bar = view.container.querySelector('.gs-scene-witnesses');
    expect(bar?.classList.contains('gs-scene-witnesses--walk')).toBe(false);
    expect(buttons()[0]?.style.left).not.toBe('');
  });

  it('still selects a witness by click in Walk_Mode', () => {
    const { buttons, onSelectWitness } = mount({ walking: true });
    fireEvent.click(buttons()[2] as HTMLButtonElement);
    expect(onSelectWitness).toHaveBeenCalledWith(witnessOf(buttons()[2] as HTMLButtonElement));
  });
});
