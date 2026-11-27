// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Witness } from './model';
import { makeModel } from './test-support/models';
import { WitnessList, type WitnessListProps } from './WitnessList';
import { PART_ORDER, WITNESS_PARTS } from './witness-parts';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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

describe('WitnessList', () => {
  it('renders seven buttons in order with "name, part" labels', () => {
    const { view, buttons } = mount();
    const toolbar = view.container.querySelector('[role="toolbar"]');
    expect(toolbar?.getAttribute('aria-label')).toBe('Scene witnesses');
    expect(toolbar?.getAttribute('aria-orientation')).toBe('horizontal');
    expect(buttons().map((b) => b.textContent)).toEqual(
      PART_ORDER.map((w) => `The ${w}, ${WITNESS_PARTS[w].label}`),
    );
    expect(buttons().every((b) => b.type === 'button')).toBe(true);
    // RoomScreen returns focus here when the Witness_Sheet closes (room-simplification 3.8).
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
    expect(stops[0]?.textContent).toContain('bearing housing');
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
    expect(pressed[0]?.textContent).toContain('PLC cabinet');
  });

  it('marks data-hover on the hovered part only', () => {
    const { buttons } = mount({ hovered: 'stator' });
    const hov = buttons().filter((b) => b.hasAttribute('data-hover'));
    expect(hov).toHaveLength(1);
    expect(hov[0]?.textContent).toContain('motor housing');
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
});
