import { act, screen, waitFor, within } from '@testing-library/react';
import { useCallback } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WITNESSES, WITNESS_NAMES } from '../../engine';
import type { Witness } from '../../sim';
import { copy } from '../copy';
import type { Ask } from '../narration/use-questions';
import type { SceneLoader } from '../panels/SceneSlot';
import { useDispatch } from '../state/context';
import type { UiState } from '../state/state';
import { OBSERVE, caseDataFor, readyState } from '../test-support/arbitraries';
import { renderWithReducer } from '../test-support/render';
import { createSceneStub } from '../test-support/scene-stub';
import { HOTSPOTS } from './backdrop-layout';
import { RoomView } from './RoomView';

const data = caseDataFor();

function stubWebgl2(available: boolean): void {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
    kind: string,
  ) => (available && kind === 'webgl2' ? {} : null)) as never);
}

beforeEach(() => {
  stubWebgl2(false);
});
afterEach(() => {
  vi.restoreAllMocks();
});

interface SetupOptions {
  loader?: SceneLoader;
  state?: Partial<UiState>;
}

/** A RoomView over the real reducer; `ask` records the question and marks it pending, like the app does. */
function setup(options: SetupOptions = {}) {
  const asked: Array<{ intent: string | undefined; witness: Witness }> = [];
  let seq = 0;
  function Room({ state }: { state: UiState }): React.JSX.Element {
    const dispatch = useDispatch();
    const ask = useCallback<Ask>(
      (question, witness) => {
        const target = witness ?? state.selectedWitness;
        asked.push({
          intent: 'intent' in question ? question.intent : undefined,
          witness: target,
        });
        seq += 1;
        dispatch({
          type: 'questionSent',
          seq,
          witness: target,
          cursor: state.cursor,
          question: OBSERVE,
        });
      },
      [dispatch, state.cursor, state.selectedWitness],
    );
    return (
      <>
        <RoomView
          state={state}
          data={data}
          ask={ask}
          {...(options.loader === undefined
            ? {}
            : { sceneLoader: options.loader })}
        />
        <input aria-label="elsewhere" />
        <output data-testid="selected">{state.selectedWitness}</output>
        <output data-testid="notebook">
          {state.notebook.open ? state.notebook.page : 'closed'}
        </output>
      </>
    );
  }
  const out = renderWithReducer((s) => <Room state={s} />, {
    state: readyState(data, options.state),
    data,
  });
  const read = (id: string): string => screen.getByTestId(id).textContent ?? '';
  const hotspot = (w: Witness): HTMLElement =>
    screen.getByRole('button', {
      name: copy.room.hotspotName(WITNESS_NAMES[w], copy.backdrop[w]),
    });
  return { ...out, asked, read, hotspot };
}

describe('Backdrop Hotspots (4.4, 4.5)', () => {
  it('shows seven Hotspots in witness order, named "name, part"', () => {
    setup();
    const group = screen.getByRole('group', { name: copy.room.witnessGroup });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('data-gs-witness'))).toEqual([
      ...WITNESSES,
    ]);
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(
      WITNESSES.map((w) => `${WITNESS_NAMES[w]}, ${copy.backdrop[w]}`),
    );
    expect(
      screen.getByRole('button', { name: 'The Belt, conveyor belt' }),
    ).toBeInTheDocument();
    // A visible tag carries the witness name.
    expect(buttons[2]?.textContent).toBe('The Belt');
  });

  it('gives each Hotspot at least 24 × 24 CSS px at the smallest 16:9 box', () => {
    setup();
    expect(HOTSPOTS).toHaveLength(7);
    for (const h of HOTSPOTS) {
      expect((h.width / 100) * 640, h.witness).toBeGreaterThanOrEqual(24);
      expect((h.height / 100) * 360, h.witness).toBeGreaterThanOrEqual(24);
      expect(h.left).toBeGreaterThanOrEqual(0);
      expect(h.top).toBeGreaterThanOrEqual(0);
      expect(h.left + h.width).toBeLessThanOrEqual(100);
      expect(h.top + h.height).toBeLessThanOrEqual(100);
    }
    const belt = screen.getByRole('button', { name: /^The Belt/ });
    expect(belt.style.width).toBe('50%');
  });

  it('sets aria-pressed to true on the selected witness only', () => {
    setup({ state: { selectedWitness: 'belt' } });
    for (const w of WITNESSES) {
      const el = screen.getByRole('button', {
        name: new RegExp(`^${WITNESS_NAMES[w]},`),
      });
      if (w === 'belt') expect(el).toHaveAttribute('aria-pressed', 'true');
      else expect(el).not.toHaveAttribute('aria-pressed');
    }
  });

  it('is one tab stop at the selected Hotspot', async () => {
    const { user, hotspot } = setup({ state: { selectedWitness: 'belt' } });
    const stops = WITNESSES.filter((w) => hotspot(w).tabIndex === 0);
    expect(stops).toEqual(['belt']);
    await user.tab();
    expect(hotspot('belt')).toHaveFocus();
    await user.tab();
    expect(hotspot('belt')).not.toHaveFocus();
    expect(document.body.contains(document.activeElement)).toBe(true);
  });

  it('moves with the arrows (wrapping), Home and End, and the tab stop follows', async () => {
    const { user, hotspot } = setup({ state: { selectedWitness: 'belt' } });
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(hotspot('logbook')).toHaveFocus();
    expect(hotspot('logbook').tabIndex).toBe(0);
    expect(hotspot('belt').tabIndex).toBe(-1);
    await user.keyboard('{ArrowDown}');
    expect(hotspot('bearing')).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowUp}');
    expect(hotspot('belt')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(hotspot('drive')).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(hotspot('night-watch')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(hotspot('drive')).toHaveFocus();
    await user.keyboard('{End}');
    expect(hotspot('night-watch')).toHaveFocus();
  });

  it('Enter and Space activate the focused Hotspot', async () => {
    const { user, hotspot, asked, read } = setup();
    act(() => hotspot('stator').focus());
    await user.keyboard('{Enter}');
    expect(asked).toEqual([{ intent: 'observe', witness: 'stator' }]);
    expect(read('selected')).toBe('stator');
    act(() => hotspot('bearing').focus());
    await user.keyboard(' ');
    expect(asked.map((a) => a.witness)).toEqual(['stator', 'bearing']);
  });

  it('hides the drawing from assistive technology', () => {
    const { container } = setup();
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg?.textContent).toBe('');
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('room ask from a Hotspot (2.2, D24)', () => {
  it('selects, opens Witnesses and sends one observe Question; focus stays', async () => {
    const { user, hotspot, asked, read } = setup();
    expect(read('notebook')).toBe('closed');
    await user.click(hotspot('belt'));
    expect(read('selected')).toBe('belt');
    expect(read('notebook')).toBe('witnesses');
    expect(asked).toEqual([{ intent: 'observe', witness: 'belt' }]);
    expect(hotspot('belt')).toHaveFocus();
  });

  it('sends no second Question for the same Hotspot at the same Cursor', async () => {
    const { user, hotspot, asked, read } = setup();
    await user.click(hotspot('belt'));
    await user.click(hotspot('belt'));
    expect(asked).toHaveLength(1);
    expect(read('selected')).toBe('belt');
    expect(read('notebook')).toBe('witnesses');
  });

  it('sends a Question for a different Hotspot', async () => {
    const { user, hotspot, asked } = setup();
    await user.click(hotspot('belt'));
    await user.click(hotspot('drive'));
    expect(asked.map((a) => a.witness)).toEqual(['belt', 'drive']);
  });
});

describe('scene availability (4.1, 4.2, 4.8)', () => {
  it('shows the Backdrop at once when WebGL 2 is missing', async () => {
    setup();
    expect(await screen.findAllByRole('button', { name: /,/ })).toHaveLength(7);
  });

  it('shows the drawing without Hotspots while the scene chunk loads', async () => {
    stubWebgl2(true);
    const { container } = setup({ loader: () => new Promise(() => undefined) });
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.querySelector('[data-gs-witness]')).toBeNull();
    expect(container.querySelector('.gs-backdrop')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(screen.getByRole('main', { name: copy.room.title })).toBeTruthy();
  });

  it('shows the Hotspots when the scene chunk fails to load', async () => {
    stubWebgl2(true);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { container } = setup({
      loader: () => Promise.reject(new Error('no chunk')),
    });
    await waitFor(() =>
      expect(container.querySelectorAll('[data-gs-witness]')).toHaveLength(7),
    );
    expect(container.querySelector('.gs-backdrop')).not.toHaveAttribute(
      'aria-hidden',
    );
  });

  it('moves focus from the Witness_List to the selected Hotspot after the fallback', async () => {
    stubWebgl2(true);
    const stub = createSceneStub();
    const { hotspot } = setup({
      loader: stub.loader,
      state: { selectedWitness: 'belt' },
    });
    const part = await screen.findByRole('button', {
      name: 'Scene: The Drive',
    });
    act(() => part.focus());
    act(() => stub.fail());
    await waitFor(() => expect(hotspot('belt')).toHaveFocus());
    expect(screen.queryByRole('toolbar')).toBeNull();
  });

  it('leaves focus alone when it was elsewhere', async () => {
    stubWebgl2(true);
    const stub = createSceneStub();
    const { hotspot } = setup({ loader: stub.loader });
    await screen.findByRole('toolbar', { name: 'Scene witnesses' });
    const elsewhere = screen.getByLabelText('elsewhere');
    act(() => elsewhere.focus());
    act(() => stub.fail());
    await waitFor(() => expect(hotspot('drive')).toBeInTheDocument());
    expect(elsewhere).toHaveFocus();
  });

  it('selecting a part in the scene runs the same room ask', async () => {
    stubWebgl2(true);
    const stub = createSceneStub();
    const { user, asked, read } = setup({ loader: stub.loader });
    await user.click(
      await screen.findByRole('button', { name: 'Scene: The Belt' }),
    );
    expect(asked).toEqual([{ intent: 'observe', witness: 'belt' }]);
    expect(read('selected')).toBe('belt');
    expect(read('notebook')).toBe('witnesses');
  });
});
