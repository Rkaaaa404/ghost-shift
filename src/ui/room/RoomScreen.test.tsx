import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WITNESS_NAMES } from '../../engine';
import { copy } from '../copy';
import {
  memoryOnboarding,
  memoryPreferences,
  renderApp,
} from '../test-support/render';
import {
  openFromMenu,
  openMenu,
  openPage,
  openRoom,
  openWitness,
} from '../test-support/room';
import { createSceneStub } from '../test-support/scene-stub';
import { fakeTicker } from '../test-support/ticker';

// A part that throws on demand, to check that the others keep working (1.8).
const flags = vi.hoisted(() => ({
  deck: false,
  roomView: false,
  clues: false,
}));
vi.mock('./ReplayDeck', async (original) => {
  const real = await original<typeof import('./ReplayDeck')>();
  return {
    ...real,
    ReplayDeck: (props: Parameters<typeof real.ReplayDeck>[0]) => {
      if (flags.deck) throw new Error('deck failed');
      return createElement(real.ReplayDeck, props);
    },
  };
});
vi.mock('./RoomView', async (original) => {
  const real = await original<typeof import('./RoomView')>();
  return {
    ...real,
    RoomView: (props: Parameters<typeof real.RoomView>[0]) => {
      if (flags.roomView) throw new Error('room view failed');
      return real.RoomView(props);
    },
  };
});
vi.mock('../notebook/CluesPage', async (original) => {
  const real = await original<typeof import('../notebook/CluesPage')>();
  return {
    ...real,
    CluesPage: (props: Parameters<typeof real.CluesPage>[0]) => {
      if (flags.clues) throw new Error('page failed');
      return real.CluesPage(props);
    },
  };
});

beforeEach(() => {
  flags.deck = false;
  flags.roomView = false;
  flags.clues = false;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    (() => null) as never,
  );
});
afterEach(() => {
  vi.restoreAllMocks();
});

const CSS = readFileSync(
  join(process.cwd(), 'src/ui/theme/app.css'),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

/**
 * Runs `run` with app.css loaded. jsdom evaluates media queries against a fixed
 * 1024 px window, so the 1024 px case is the sheet as written, and the 1280 px
 * case moves every `min-width: 1280px` query down to 1000 px (the same rules,
 * on at this window size).
 */
function atWidth<T>(width: 1024 | 1280, run: () => T): T {
  const style = document.createElement('style');
  style.textContent =
    width === 1280
      ? CSS.replaceAll('(min-width: 1280px)', '(min-width: 1000px)')
      : CSS;
  document.head.append(style);
  try {
    return run();
  } finally {
    style.remove();
  }
}
const squash = (text: string): string => text.replace(/\s+/g, ' ').trim();

describe('RoomScreen landmarks and headings (1.7)', () => {
  it('exposes the banner, the main landmark "Line 3", the "Replay deck" region and a "Notebook" region once opened', async () => {
    const { user } = await openRoom();
    const banner = screen.getByRole('banner');
    expect(
      within(banner).getByRole('heading', { level: 1, name: copy.appTitle }),
    ).toBeInTheDocument();
    const main = screen.getByRole('main', { name: copy.room.title });
    expect(
      within(main).getByRole('heading', { name: copy.room.title }),
    ).toBeInTheDocument();
    const deck = screen.getByRole('region', { name: copy.deck.heading });
    expect(
      within(deck).getByRole('heading', { name: copy.deck.heading }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: copy.room.notebook }),
    ).toBeNull();

    await user.click(screen.getByRole('button', { name: copy.room.notebook }));
    const notebook = screen.getByRole('region', { name: copy.room.notebook });
    expect(
      within(notebook).getByRole('heading', {
        level: 2,
        name: copy.room.notebook,
      }),
    ).toBeInTheDocument();
  });

  it('has exactly one main landmark and one banner', async () => {
    await openRoom();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getAllByRole('banner')).toHaveLength(1);
  });
});

describe('no "Simulated incident" text on any view (1.5)', () => {
  it('is absent with the Notebook closed, with a Witness_Sheet open, and on every Page', async () => {
    const { user } = await openRoom();
    const bar = (): HTMLElement =>
      document.querySelector('.gs-topbar') as HTMLElement;
    expect(within(bar()).queryByText(/Simulated incident/)).toBeNull();
    await openWitness(user, 'belt');
    expect(within(bar()).queryByText(/Simulated incident/)).toBeNull();
    for (const page of ['clues', 'accuse'] as const) {
      await openPage(user, page);
      expect(within(bar()).queryByText(/Simulated incident/)).toBeNull();
    }
    expect(screen.queryByText(/Simulated incident/)).toBeNull();
  });
});

describe('Top_Bar (1.3)', () => {
  it('holds the Objective_Tracker, and the Notebook and Menu buttons only', async () => {
    await openRoom();
    const bar = screen.getByRole('banner');
    expect(
      within(bar).getByRole('group', {
        name: copy.objective.lead(1, copy.foreman.leads[0]?.title ?? ''),
      }),
    ).toBeInTheDocument();
    for (const name of [copy.room.notebook, copy.room.menu]) {
      expect(within(bar).getByRole('button', { name })).toBeInTheDocument();
    }
    expect(within(bar).getAllByRole('button')).toHaveLength(2);
  });

  it('moves focus to Play/Pause when the room opens', async () => {
    await openRoom();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: copy.deck.play }),
    );
  });
});

describe('séance text (1.6)', () => {
  it('shows "Séance unreachable: offline testimony" while Séance offline is off and the endpoint is not available', async () => {
    const { user } = await openRoom({ offline: false });
    const menu = await openMenu(user);
    expect(
      await within(menu).findByText(copy.seance.unreachable),
    ).toBeInTheDocument();
    expect(screen.getAllByText(copy.seance.unreachable)).toHaveLength(1);
  });

  it('shows no such text while Séance offline is on', async () => {
    const { user } = await openRoom({ offline: true });
    const menu = await openMenu(user);
    expect(within(menu).queryByText(copy.seance.unreachable)).toBeNull();
  });
});

describe('error boundaries (1.8)', () => {
  /** Renders the app with the guide skipped and the cold open dismissed; the deck may be the part that throws. */
  async function boot() {
    const { user } = renderApp({
      onboarding: memoryOnboarding({ kind: 'skipped' }),
    });
    await user.keyboard('{Enter}');
    return user;
  }

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('a throwing Replay_Deck shows the panel error and the rest still works', async () => {
    flags.deck = true;
    const user = await boot();
    const error = await screen.findByText(copy.panelError);
    expect(error).toBeInTheDocument();
    expect(screen.getAllByText(copy.panelError)).toHaveLength(1);
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.getByRole('main', { name: copy.room.title })).toBeVisible();
    await user.click(screen.getByRole('button', { name: copy.room.notebook }));
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: copy.room.menu }));
    expect(
      screen.getByRole('dialog', { name: copy.room.menu }),
    ).toBeInTheDocument();
  });

  it('a throwing Room_View leaves the deck, the Top_Bar and the Notebook usable', async () => {
    flags.roomView = true;
    const user = await boot();
    await screen.findByRole('slider', { name: copy.scrub.label });
    expect(screen.getAllByText(copy.panelError)).toHaveLength(1);
    expect(screen.queryByRole('main')).toBeNull();
    await user.click(screen.getByRole('button', { name: copy.room.notebook }));
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    screen.getByRole('slider', { name: copy.scrub.label }).focus();
    await user.keyboard('{ArrowRight}');
    expect(
      screen
        .getByRole('slider', { name: copy.scrub.label })
        .getAttribute('aria-valuenow'),
    ).toBe('661');
  });

  it('a throwing Page shows the panel error in the Notebook and the other Pages still work', async () => {
    flags.clues = true;
    const user = await boot();
    await screen.findByRole('slider', { name: copy.scrub.label });
    await user.click(screen.getByRole('button', { name: copy.room.notebook }));
    const notebook = screen.getByRole('region', { name: copy.room.notebook });
    expect(within(notebook).getByText(copy.panelError)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: copy.notebook.accuse }));
    expect(within(notebook).queryByText(copy.panelError)).toBeNull();
    expect(
      within(notebook).getByRole('button', { name: copy.accuse.button }),
    ).toBeInTheDocument();
    // The deck and the room are untouched.
    expect(screen.getByRole('main', { name: copy.room.title })).toBeVisible();
  });
});

describe('scene container (2.1)', () => {
  it('puts the scene inside the Room_View, and the style sheet sizes it to the whole view', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
      kind: string,
    ) => (kind === 'webgl2' ? {} : null)) as never);
    const stub = createSceneStub();
    await openRoom({ sceneLoader: stub.loader });
    const main = screen.getByRole('main', { name: copy.room.title });
    await within(main).findByTestId('scene-stub');
    expect(main.querySelector('.gs-room-view, .gs-room-slot')).not.toBeNull();
    const rule = /\.gs-room-view \.gs-scene\s*\{([^}]*)\}/.exec(CSS);
    expect(rule?.[1]).toMatch(/width:\s*100%/);
    expect(rule?.[1]).toMatch(/height:\s*100%/);
  });

  it('closing the Witness_Sheet returns focus to Play/Pause and clears witness selection in the room', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
      kind: string,
    ) => (kind === 'webgl2' ? {} : null)) as never);
    const stub = createSceneStub();
    const { user } = await openRoom({ sceneLoader: stub.loader });
    await screen.findByTestId('scene-stub');
    expect(stub.props()?.model.selectedWitness).toBeNull();
    await openWitness(user, 'belt');
    expect(stub.props()?.model.selectedWitness).toBe('belt');
    const sheet = screen.getByRole('region', {
      name: copy.witness.region(WITNESS_NAMES.belt),
    });
    within(sheet).getByRole('button', { name: copy.witness.close }).focus();
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('region', {
        name: copy.witness.region(WITNESS_NAMES.belt),
      }),
    ).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: copy.deck.play }),
    );
    expect(document.activeElement?.closest('main')).toBeNull();
    expect(stub.props()?.model.selectedWitness).toBeNull();

    // Clicking Close also clears selectedWitness and keeps focus out of the room markers.
    await openWitness(user, 'belt');
    expect(stub.props()?.model.selectedWitness).toBe('belt');
    await user.click(screen.getByRole('button', { name: copy.witness.close }));
    expect(stub.props()?.model.selectedWitness).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: copy.deck.play }),
    );
  });
});

describe('layout (2.5, 24.2, 24.3, D7)', () => {
  it('marks the open side panel on the room root', async () => {
    const { user, container } = await openRoom();
    const root = container.querySelector('.gs-room');
    expect(root?.getAttribute('data-side')).toBe('none');
    await user.click(screen.getByRole('button', { name: copy.room.notebook }));
    expect(root?.getAttribute('data-side')).toBe('notebook');
    await openWitness(user, 'belt');
    expect(root?.getAttribute('data-side')).toBe('witness');
  });

  it('at 1280 px and wider an open Notebook has its own column beside the room', async () => {
    const { user, container } = await openRoom();
    await user.click(screen.getByRole('button', { name: copy.room.notebook }));
    const root = container.querySelector<HTMLElement>(
      '.gs-room',
    ) as HTMLElement;
    const notebook = screen.getByRole('region', { name: copy.room.notebook });
    atWidth(1280, () => {
      expect(squash(getComputedStyle(root).gridTemplateAreas)).toBe(
        '"top top" "room side" "guide guide" "deck deck"',
      );
      expect(getComputedStyle(notebook).gridArea).toBe('side');
      expect(getComputedStyle(screen.getByRole('main')).gridArea).toBe('room');
    });
  });

  it('below 1280 px the Notebook shares the room area and lies above it', async () => {
    const { user, container } = await openRoom();
    await user.click(screen.getByRole('button', { name: copy.room.notebook }));
    const root = container.querySelector<HTMLElement>(
      '.gs-room',
    ) as HTMLElement;
    const notebook = screen.getByRole('region', { name: copy.room.notebook });
    atWidth(1024, () => {
      expect(squash(getComputedStyle(root).gridTemplateAreas)).toBe(
        '"top" "room" "guide" "deck"',
      );
      expect(getComputedStyle(notebook).gridArea).toBe('room');
      expect(Number(getComputedStyle(notebook).zIndex)).toBeGreaterThan(0);
    });
  });

  it('closed, the room takes the whole width at any size', async () => {
    const { container } = await openRoom();
    const root = container.querySelector<HTMLElement>(
      '.gs-room',
    ) as HTMLElement;
    atWidth(1280, () => {
      expect(squash(getComputedStyle(root).gridTemplateAreas)).toBe(
        '"top" "room" "guide" "deck"',
      );
    });
  });

  it('keeps the Notebook column at most half the viewport and opens it without a width transition', () => {
    expect(CSS).toMatch(
      /grid-template-columns:\s*minmax\(0,\s*1fr\)\s+min\(50vw,\s*44rem\)/,
    );
    expect(CSS).not.toMatch(/transition:[^;]*(width|grid-template)/);
    expect(CSS).toMatch(/animation:\s*gs-notebook-in\s+160ms/);
  });

  it('keeps absolutely positioned text inside the scrolling Notebook page', () => {
    // Visually hidden spans are position: absolute. Without a positioned page they
    // take .gs-room as containing block and stretch it to the page's full length,
    // so find-in-page or scrollIntoView could scroll the whole room (14.2).
    expect(CSS).toMatch(/\.gs-notebook-page\s*\{[^}]*position:\s*relative/);
  });

  it('sizes the deck and guide rows by their content, and scrolls only Notebook pages', () => {
    expect(CSS).toMatch(
      /grid-template-rows:\s*minmax\(48px,\s*auto\)\s+minmax\(0,\s*1fr\)\s+auto\s+auto/,
    );
    const slot =
      /\.gs-room\s*>\s*\.gs-deck-slot\s*\{([^}]*)\}/.exec(CSS)?.[1] ?? '';
    const guide =
      /\.gs-room\s*>\s*\.gs-guide-row\s*\{([^}]*)\}/.exec(CSS)?.[1] ?? '';
    // A capped, scrolling row clipped the deck and let its hidden text grow the room's scroll height.
    expect(slot).not.toMatch(/max-height|overflow/);
    expect(slot).toMatch(/position:\s*relative/);
    expect(guide).not.toMatch(/max-height|overflow/);
    expect(CSS).toMatch(/\.gs-room\s*\{[^}]*overflow:\s*hidden/);
    expect(CSS).toMatch(/\.gs-notebook-page\s*\{[^}]*overflow-y:\s*auto/);
  });

  it('hides the deck transport labels below 1280 px with a clipped, not removed, style', () => {
    const media =
      /@media \(max-width: 1279px\)\s*\{([\s\S]*?)\n\}/.exec(CSS)?.[1] ?? '';
    expect(media).toMatch(/\.gs-deck-label\s*\{[^}]*clip-path/);
    expect(media).not.toMatch(/\.gs-deck-label\s*\{[^}]*display:\s*none/);
  });
});

describe('deck height (18.9)', () => {
  it('sets --gs-deck-height on the room root from a ResizeObserver on the deck', async () => {
    let notify: ResizeObserverCallback = () => undefined;
    class FakeObserver {
      constructor(cb: ResizeObserverCallback) {
        notify = cb;
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', FakeObserver);
    try {
      const { container } = await openRoom();
      const root = container.querySelector<HTMLElement>(
        '.gs-room',
      ) as HTMLElement;
      act(() =>
        notify(
          [{ contentRect: { height: 96.4 } } as ResizeObserverEntry],
          {} as ResizeObserver,
        ),
      );
      expect(root.style.getPropertyValue('--gs-deck-height')).toBe('97px');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('the deck and the Top_Bar with the Notebook open (8.2)', () => {
  it('stay operable', async () => {
    const { user } = await openRoom();
    await openPage(user, 'clues');
    const slider = screen.getByRole('slider', { name: copy.scrub.label });
    slider.focus();
    await user.keyboard('{ArrowRight}');
    expect(slider.getAttribute('aria-valuenow')).toBe('661');
    await user.click(screen.getByRole('button', { name: copy.room.menu }));
    expect(
      screen.getByRole('dialog', { name: copy.room.menu }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: copy.room.notebook }),
    ).toBeInTheDocument();
    expect(
      screen
        .getByRole('region', { name: copy.room.notebook })
        .getAttribute('aria-modal'),
    ).toBeNull();
  });
});

describe('one Accuse button (13.6)', () => {
  it('exists only on the Accuse page', async () => {
    const { user } = await openRoom();
    const buttons = (): HTMLElement[] =>
      screen.queryAllByRole('button', { name: copy.accuse.button });
    expect(buttons()).toHaveLength(0);
    await openWitness(user, 'belt');
    expect(buttons(), 'the Witness_Sheet').toHaveLength(0);
    await openPage(user, 'clues');
    expect(buttons(), 'clues').toHaveLength(0);
    await openPage(user, 'accuse');
    expect(buttons()).toHaveLength(1);
  });
});

describe('the old panel layout (1.2)', () => {
  const OLD_LAYOUT = '.gs-layer, .gs-main, .gs-col, .gs-header, .gs-top';
  const heading = (name: string): HTMLElement | null =>
    screen.queryByRole('heading', { name });

  it('shows none of the old panels while the Notebook is closed', async () => {
    const { container } = await openRoom();
    expect(container.querySelector(OLD_LAYOUT)).toBeNull();
    for (const name of Object.values(copy.h)) {
      expect(heading(name), name).toBeNull();
    }
  });

  it('never shows the timeline, event or signal panels, on any Page or sheet', async () => {
    const { user, container } = await openRoom();
    await openWitness(user, 'belt');
    expect(container.querySelector(OLD_LAYOUT), 'the Witness_Sheet').toBeNull();
    for (const page of ['clues', 'accuse'] as const) {
      await openPage(user, page);
      expect(container.querySelector(OLD_LAYOUT), page).toBeNull();
      for (const name of [copy.h.timeline, copy.h.events, copy.h.signals]) {
        expect(heading(name), `${page}: ${name}`).toBeNull();
      }
    }
  });
});

describe('motion and flashing (6.9, 23.1, 23.2, 23.3)', () => {
  /** Rule blocks of the sheet as [selector, declarations], with @keyframes frames left out. */
  function ruleBlocks(css: string): [string, string][] {
    const bare = css.replace(
      /@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g,
      '',
    );
    return [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, s, d]) => [
      (s ?? '').trim(),
      d ?? '',
    ]);
  }
  const MOTION = /(?:^|[;\s])(?:animation|transition)(?:-name)?\s*:(?!\s*none)/;
  const matches = (el: Element, selector: string): boolean => {
    try {
      return el.matches(selector.replace(/::?(?:before|after)\b/g, ''));
    } catch {
      return false;
    }
  };
  /** Rules that start motion (an animation or transition other than none) on `el`, not counting the reduced rules. */
  function motionRulesOn(el: Element): string[] {
    return ruleBlocks(CSS)
      .filter(([, body]) => MOTION.test(body))
      .flatMap(([selector]) => selector.split(','))
      .map((s) => s.trim())
      .filter((s) => matches(el, s));
  }

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: (query: string): MediaQueryList =>
        ({
          matches: query.includes('prefers-reduced-motion'),
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    });
  });
  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  /** The Notebook, a popover and the guide's first target, all on screen at once. */
  async function openEverything(reduce: boolean) {
    const out = await openRoom({
      guide: 'run',
      ...(reduce ? { reduceEffects: memoryPreferences(true) } : {}),
    });
    await out.user.click(
      screen.getByRole('button', { name: copy.room.notebook, expanded: false }),
    );
    await openFromMenu(out.user, copy.menu.hint);
    return out;
  }

  /** The two surfaces that must stay still: the Backdrop and the Tick_Strip. */
  function expectStill(root: ParentNode): void {
    for (const el of root.querySelectorAll('*')) {
      expect(
        ['animate', 'animatetransform', 'animatemotion', 'set'].includes(
          el.localName.toLowerCase(),
        ),
        `<${el.localName}> is an animation element`,
      ).toBe(false);
      expect(el.getAttribute('class') ?? '').not.toMatch(
        /anim|blink|pulse|flash|spin|beacon/i,
      );
      expect(el.getAttribute('style') ?? '').not.toMatch(
        /animation|transition/i,
      );
      expect(motionRulesOn(el), `${el.localName}.${el.className}`).toEqual([]);
    }
  }

  it('under "Reduce effects" the sheet removes every animation and transition from the Notebook, the popovers and the Guide_Highlight', async () => {
    await openEverything(true);
    expect(document.documentElement.dataset['effects']).toBe('reduced');
    const rule = ruleBlocks(CSS).find(([s]) =>
      s.includes("html[data-effects='reduced'] *,"),
    );
    expect(rule?.[1]).toMatch(/animation:\s*none\s*!important/);
    expect(rule?.[1]).toMatch(/transition:\s*none\s*!important/);
    const notebook = document.querySelector('.gs-notebook');
    const popover = document.querySelector('.gs-hint');
    const highlighted = document.querySelectorAll('[data-guide-active]');
    expect(notebook).not.toBeNull();
    expect(popover).not.toBeNull();
    expect(highlighted.length).toBeGreaterThan(0);
    for (const el of [notebook, popover, ...highlighted]) {
      // The universal rule matches the element and it is the last word (!important).
      expect(el?.matches("html[data-effects='reduced'] *")).toBe(true);
    }
  });

  it('under prefers-reduced-motion the media block removes every animation and transition', async () => {
    await openEverything(false);
    expect(document.documentElement.dataset['effects']).toBeUndefined();
    const media =
      /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/.exec(CSS);
    expect(media?.[1]).toMatch(/animation:\s*none\s*!important/);
    expect(media?.[1]).toMatch(/transition:\s*none\s*!important/);
    expect(media?.[1]).toMatch(/\*,\s*\*::before,\s*\*::after/);
    expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(
      true,
    );
  });

  it('gives the Guide_Highlight no animation and no transition in any mode', () => {
    const rules = ruleBlocks(CSS).filter(([selector]) =>
      /data-guide-active|gs-guide-tag|data-guide-target/.test(selector),
    );
    expect(rules.length).toBeGreaterThan(0);
    for (const [selector, body] of rules) {
      expect(body, selector).not.toMatch(/animation|transition/);
    }
  });

  it('opens the Notebook in at most 200 ms, and with no width transition', () => {
    const uses = [...CSS.matchAll(/animation:\s*gs-notebook-in\s+(\d+)ms/g)];
    expect(uses.length).toBeGreaterThan(0);
    for (const use of uses) expect(Number(use[1])).toBeLessThanOrEqual(200);
  });

  it('keeps the Backdrop and the Tick_Strip free of animation elements and animated classes', async () => {
    for (const reduce of [false, true]) {
      const { unmount } = await openEverything(reduce);
      const backdrop = document.querySelector('.gs-backdrop');
      const ticks = document.querySelector('.gs-ticks');
      expect(backdrop).not.toBeNull();
      expect(ticks).not.toBeNull();
      expectStill(backdrop as Element);
      expectStill(ticks as Element);
      unmount();
    }
  });

  it('still advances playback under reduced motion', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { user } = await openRoom({
        reduceEffects: memoryPreferences(true),
        ticker: fakeTicker(),
      });
      const slider = screen.getByRole('slider', { name: copy.scrub.label });
      const before = Number(slider.getAttribute('aria-valuenow'));
      await user.click(screen.getByRole('button', { name: copy.deck.play }));
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(Number(slider.getAttribute('aria-valuenow'))).toBeGreaterThan(
        before,
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
