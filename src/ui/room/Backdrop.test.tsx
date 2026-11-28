import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
import { TOKENS } from '../theme/tokens';
import { contrastRatio, relativeLuminance } from '../theme/contrast';
import type { TokenName } from '../theme/tokens';
import {
  BACKDROP_HEIGHT,
  BACKDROP_WIDTH,
  BEACON_BOX,
  DIM_PATH,
  HOTSPOTS,
  PART_RECTS,
} from './backdrop-layout';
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
        <output data-testid="sheet">
          {state.witnessPanel.open ? 'open' : 'closed'}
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
    expect(buttons[2]?.querySelector('.gs-hotspot-tag')?.textContent).toBe(
      'The Belt',
    );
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

  it('sets aria-pressed to true on the selected witness only while the Witness_Sheet is open', () => {
    const closed = setup({ state: { selectedWitness: 'belt' } });
    for (const w of WITNESSES) {
      const el = screen.getByRole('button', {
        name: new RegExp(`^${WITNESS_NAMES[w]},`),
      });
      expect(el).not.toHaveAttribute('aria-pressed');
    }
    closed.unmount();

    setup({
      state: {
        selectedWitness: 'belt',
        witnessPanel: { open: true, underTheHood: false, revealSeq: null },
      },
    });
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
  it('selects, opens the Witness_Sheet and sends one observe Question; focus stays', async () => {
    const { user, hotspot, asked, read } = setup();
    expect(read('notebook')).toBe('closed');
    await user.click(hotspot('belt'));
    expect(read('selected')).toBe('belt');
    expect(read('sheet')).toBe('open');
    expect(read('notebook')).toBe('closed');
    expect(asked).toEqual([{ intent: 'observe', witness: 'belt' }]);
    expect(hotspot('belt')).toHaveFocus();
  });

  it('sends no second Question for the same Hotspot at the same Cursor', async () => {
    const { user, hotspot, asked, read } = setup();
    await user.click(hotspot('belt'));
    await user.click(hotspot('belt'));
    expect(asked).toHaveLength(1);
    expect(read('selected')).toBe('belt');
    expect(read('sheet')).toBe('open');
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

  it('shows no 2D Backdrop while the scene chunk loads', async () => {
    stubWebgl2(true);
    const { container } = setup({ loader: () => new Promise(() => undefined) });
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.querySelector('svg')).toBeNull();
    expect(container.querySelector('.gs-backdrop')).toBeNull();
    expect(container.querySelector('[data-gs-witness]')).toBeNull();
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
    expect(read('sheet')).toBe('open');
    expect(read('notebook')).toBe('closed');
  });
});

describe('Backdrop lights and beacon (Should 29.2, 23.1)', () => {
  const lamps = (container: HTMLElement) => {
    const svg = container.querySelector('.gs-backdrop-lights');
    return {
      lights: svg?.getAttribute('data-lights'),
      beacon: svg?.getAttribute('data-beacon'),
      shade: svg?.querySelector('.gs-shed-dim') !== null,
      rays: svg?.querySelectorAll('.gs-shed-ray').length,
      lamp: svg?.querySelector('circle')?.getAttribute('class'),
    };
  };

  it('puts the lights out at 605 and not at 604, with a shade of static classes', () => {
    const before = setup({ state: { cursor: 604 } });
    expect(lamps(before.container)).toMatchObject({
      lights: 'on',
      shade: false,
    });
    before.unmount();
    const after = setup({ state: { cursor: 605 } });
    expect(lamps(after.container)).toMatchObject({
      lights: 'off',
      shade: true,
    });
  });

  it('lights the beacon at 380 and not at 379, with rays as well as colour', () => {
    const before = setup({ state: { cursor: 379 } });
    expect(lamps(before.container)).toMatchObject({
      beacon: 'off',
      rays: 0,
      lamp: 'gs-shed-lamp',
    });
    before.unmount();
    const after = setup({ state: { cursor: 380 } });
    expect(lamps(after.container)).toMatchObject({
      beacon: 'on',
      rays: 5,
      lamp: 'gs-shed-lamp-lit',
    });
  });

  it('keeps the beacon lit and the lights out at 660, with seven Hotspots still in place', () => {
    const { container } = setup({ state: { cursor: 660 } });
    expect(lamps(container)).toMatchObject({ lights: 'off', beacon: 'on' });
    expect(container.querySelectorAll('.gs-hotspot')).toHaveLength(7);
  });

  it('draws the same with reduced motion on, because nothing here moves', () => {
    const normal = setup({ state: { cursor: 660 } });
    const html = normal.container.querySelector(
      '.gs-backdrop-lights',
    )?.outerHTML;
    normal.unmount();
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    try {
      const reduced = setup({ state: { cursor: 660 } });
      expect(
        reduced.container.querySelector('.gs-backdrop-lights')?.outerHTML,
      ).toBe(html);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  describe('flash safety', () => {
    const css = readFileSync(
      join(process.cwd(), 'src/ui/theme/app.css'),
      'utf8',
    ).replace(/\/\*[\s\S]*?\*\//g, '');
    const LAMP_SELECTORS = [
      '.gs-backdrop-lights',
      '.gs-shed-dim',
      '.gs-shed-lamp',
      '.gs-shed-lamp-lit',
      '.gs-shed-ray',
    ];
    const ruleBody = (selector: string): string => {
      const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(
        (m) => (m[1] as string).trim() === selector,
      );
      if (found === undefined) throw new Error(`no rule for ${selector}`);
      return found[2] as string;
    };
    const number = (selector: string, property: string): number => {
      const m = new RegExp(`${property}:\\s*([0-9.]+)`).exec(
        ruleBody(selector),
      );
      if (m === null) throw new Error(`${selector} has no ${property}`);
      return Number(m[1]);
    };
    /** `fill-opacity` of the shade over a colour: the sRGB blend SVG paints. */
    const shaded = (color: TokenName): string => {
      const o = number('.gs-shed-dim', 'fill-opacity');
      const mix = (c: string, s: string): string =>
        Math.round(
          Number.parseInt(c, 16) * (1 - o) + Number.parseInt(s, 16) * o,
        )
          .toString(16)
          .padStart(2, '0');
      const [from, shade] = [TOKENS[color], TOKENS.bg];
      return `#${[1, 3, 5].map((i) => mix(from.slice(i, i + 2), shade.slice(i, i + 2))).join('')}`;
    };

    it('declares no animation or transition on any lamp rule', () => {
      for (const selector of LAMP_SELECTORS) {
        expect(ruleBody(selector), selector).not.toMatch(
          /animation|transition|@keyframes/,
        );
      }
      expect(ruleBody('.gs-backdrop-lights')).toMatch(/pointer-events:\s*none/);
    });

    it('shades only the space around the seven parts', () => {
      // One outer rectangle and one hole per part, so each part keeps its look.
      expect(DIM_PATH.match(/M/g)).toHaveLength(1 + HOTSPOTS.length);
      for (const rect of Object.values(PART_RECTS)) {
        expect(DIM_PATH).toContain(
          `M${rect.x} ${rect.y}h${rect.width}v${rect.height}h${-rect.width}Z`,
        );
      }
    });

    it('changes the luminance of the shaded areas by less than a flash step of 0.1', () => {
      // The wall, floor and booth fills are what the shade covers (23.1, WCAG flash step).
      for (const color of ['shedWall', 'shedBg'] as const) {
        const step = Math.abs(
          relativeLuminance(TOKENS[color]) - relativeLuminance(shaded(color)),
        );
        expect(step, color).toBeLessThan(0.1);
      }
    });

    it('keeps every part and the lit lamp at 3:1 or better against the shaded shed', () => {
      for (const part of ['shedMachine', 'shedPaper', 'shedPlc'] as const) {
        for (const ground of ['shedWall', 'shedBg'] as const) {
          expect(
            contrastRatio(TOKENS[part], shaded(ground)),
            `${part} on shaded ${ground}`,
          ).toBeGreaterThanOrEqual(3);
        }
      }
      for (const ground of ['shedWall', 'shedBg'] as const) {
        expect(
          contrastRatio(TOKENS.amber, shaded(ground)),
          `lit lamp on shaded ${ground}`,
        ).toBeGreaterThanOrEqual(3);
      }
    });

    it('keeps the lit beacon far smaller than the area at which a flash counts', () => {
      // WCAG general flash area: 341 x 256 px of a 1024 x 768 screen, 11.1%.
      const share =
        (BEACON_BOX.width * BEACON_BOX.height) /
        (BACKDROP_WIDTH * BACKDROP_HEIGHT);
      expect(share).toBeLessThan(0.111 / 10);
    });
  });
});

describe('Witness_Markers on the Hotspots (gameplay-clarity 3.4)', () => {
  const marker = (w: Witness): HTMLElement =>
    screen
      .getByRole('button', {
        name: copy.room.hotspotName(WITNESS_NAMES[w], copy.backdrop[w]),
      })
      .querySelector<HTMLElement>('.gs-marker-glyph') as HTMLElement;
  const description = (w: Witness): string | null => {
    const button = screen.getByRole('button', {
      name: copy.room.hotspotName(WITNESS_NAMES[w], copy.backdrop[w]),
    });
    const id = button.getAttribute('aria-describedby');
    return id === null
      ? null
      : (document.getElementById(id)?.textContent ?? null);
  };
  const replyAt = (witness: Witness, cursor: number): UiState['testimony'] => [
    { seq: 1, witness, cursor, question: OBSERVE, body: { kind: 'no-answer' } },
  ];

  it('shows an empty diamond on every Hotspot before any reply', () => {
    setup();
    for (const w of WITNESSES) {
      expect(marker(w).textContent, w).toBe('◇');
      expect(description(w), w).toBe(copy.marker.notAsked);
      expect(
        screen.getByRole('button', {
          name: copy.room.hotspotName(WITNESS_NAMES[w], copy.backdrop[w]),
        }),
      ).toHaveAttribute('data-checked', 'false');
    }
  });

  it('shows a check mark on the witness that has replied at the Cursor, and no other', () => {
    setup({ state: { cursor: 380, testimony: replyAt('stator', 380) } });
    expect(marker('stator').textContent).toBe('✓');
    expect(description('stator')).toBe(copy.marker.asked);
    for (const w of WITNESSES.filter((x) => x !== 'stator')) {
      expect(marker(w).textContent, w).toBe('◇');
    }
  });

  it('unchecks the Hotspot when the Cursor is before the only reply', () => {
    setup({ state: { cursor: 300, testimony: replyAt('stator', 380) } });
    expect(marker('stator').textContent).toBe('◇');
    expect(description('stator')).toBe(copy.marker.notAsked);
  });

  it('keeps the marker out of the accessible name, which stays "name, part"', () => {
    setup({ state: { cursor: 380, testimony: replyAt('stator', 380) } });
    const button = screen.getByRole('button', {
      name: copy.room.hotspotName(WITNESS_NAMES.stator, copy.backdrop.stator),
    });
    expect(button.getAttribute('aria-label')).toBe(
      copy.room.hotspotName(WITNESS_NAMES.stator, copy.backdrop.stator),
    );
    expect(marker('stator')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('hotspot name tags on hover, focus and selection (room-simplification 4.4)', () => {
  const css = readFileSync(
    join(process.cwd(), 'src/ui/theme/app.css'),
    'utf8',
  ).replace(/\/\*[\s\S]*?\*\//g, '');
  /** The declarations of every rule whose selector list names `selector`. */
  const rulesFor = (selector: string): string =>
    [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((m) =>
        (m[1] as string)
          .split(',')
          .map((s) => s.trim())
          .includes(selector),
      )
      .map((m) => m[2] as string)
      .join(';');

  it('hides each name tag at rest and shows it on hover, focus and selection', () => {
    expect(rulesFor('.gs-hotspot-tag')).toMatch(/visibility:\s*hidden/);
    for (const selector of [
      '.gs-hotspot:hover .gs-hotspot-tag',
      '.gs-hotspot:focus-visible .gs-hotspot-tag',
      ".gs-hotspot[aria-pressed='true'] .gs-hotspot-tag",
    ]) {
      expect(rulesFor(selector), selector).toMatch(/visibility:\s*visible/);
    }
  });

  it('keeps every name tag and aria-label in the DOM, so the hidden tags stay named', () => {
    const { container } = setup({ state: { cursor: 660 } });
    const tags = [...container.querySelectorAll('.gs-hotspot-tag')].map(
      (t) => t.textContent,
    );
    expect(tags).toEqual(WITNESSES.map((w) => WITNESS_NAMES[w]));
    expect(container.querySelectorAll('.gs-hotspot[aria-label]')).toHaveLength(
      7,
    );
  });
});
