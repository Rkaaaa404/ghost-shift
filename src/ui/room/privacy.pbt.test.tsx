import { act, screen, waitFor, within } from '@testing-library/react';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NOTEBOOK_PAGE_STORAGE_KEY,
  ONBOARDING_STORAGE_KEY,
  REDUCE_EFFECTS_STORAGE_KEY,
  SEANCE_STORAGE_KEY,
  UNDER_THE_HOOD_STORAGE_KEY,
  VIEW_3D_STORAGE_KEY,
} from '../constants';
import { copy } from '../copy';
import {
  createOnboardingStore,
  createPageStore,
  createPreferenceStore,
  createReduceEffectsStore,
  createUnderTheHoodStore,
  createView3dStore,
} from '../storage';
import type { NotebookPage } from '../state/state';
import { askTextArb } from '../test-support/arbitraries';
import { createFakeFetch } from '../test-support/fake-fetch';
import { renderApp } from '../test-support/render';
import { openPage } from '../test-support/room';

/**
 * P14 (stores): free text stays in memory. The whole App runs over the real
 * stores on a recording `Storage`, with generated sequences of player actions
 * that always include free-text questions. Storage may see writes of the six
 * known keys with their known values only, and no write, announcement or
 * `console` call may contain a question's text (11.10, 16.8, R9).
 */

const KNOWN_VALUES: Readonly<Record<string, RegExp>> = {
  [SEANCE_STORAGE_KEY]: /^(on|off)$/,
  [REDUCE_EFFECTS_STORAGE_KEY]: /^(on|off)$/,
  [VIEW_3D_STORAGE_KEY]: /^(on|off)$/,
  [UNDER_THE_HOOD_STORAGE_KEY]: /^(on|off)$/,
  [NOTEBOOK_PAGE_STORAGE_KEY]: /^(machines|witnesses|clues|accuse)$/,
  [ONBOARDING_STORAGE_KEY]: /^(step-[1-7]|done|skipped)$/,
};

const PAGES: readonly NotebookPage[] = [
  'machines',
  'witnesses',
  'clues',
  'accuse',
];

type Op =
  | { kind: 'ask'; text: string; pick: number }
  | { kind: 'scrub'; key: string }
  | { kind: 'gotIt' }
  | { kind: 'skip' }
  | { kind: 'replay' }
  | { kind: 'seance' }
  | { kind: 'reduce' }
  | { kind: 'view3d' }
  | { kind: 'page'; page: NotebookPage }
  | { kind: 'hood' };

// A dedicated arbitrary that always sends free text.
const askArb: fc.Arbitrary<Op> = fc
  .record({ text: askTextArb, pick: fc.nat(6) })
  .map((r): Op => ({ kind: 'ask', ...r }));

const otherArb: fc.Arbitrary<Op> = fc.oneof(
  {
    weight: 3,
    arbitrary: fc
      .constantFrom('{ArrowRight}', '{ArrowLeft}', '{PageUp}', '{End}')
      .map((key): Op => ({ kind: 'scrub', key })),
  },
  { weight: 2, arbitrary: fc.constant<Op>({ kind: 'gotIt' }) },
  { weight: 2, arbitrary: fc.constant<Op>({ kind: 'skip' }) },
  { weight: 1, arbitrary: fc.constant<Op>({ kind: 'replay' }) },
  { weight: 2, arbitrary: fc.constant<Op>({ kind: 'seance' }) },
  { weight: 2, arbitrary: fc.constant<Op>({ kind: 'reduce' }) },
  { weight: 2, arbitrary: fc.constant<Op>({ kind: 'view3d' }) },
  {
    weight: 2,
    arbitrary: fc
      .constantFrom(...PAGES)
      .map((page): Op => ({ kind: 'page', page })),
  },
  { weight: 2, arbitrary: fc.constant<Op>({ kind: 'hood' }) },
  { weight: 3, arbitrary: askArb },
);

// Every case asks at least two free-text questions, so 25 cases send 50 or more.
const opsArb: fc.Arbitrary<Op[]> = fc
  .tuple(askArb, fc.array(otherArb, { minLength: 0, maxLength: 4 }), askArb)
  .map(([first, middle, last]) => [first, ...middle, last]);

interface Write {
  method: 'setItem' | 'removeItem' | 'clear';
  key: string;
  value: string;
}

const writes: Write[] = [];
const consoleText: string[] = [];
const liveText: string[] = [];
let observer: MutationObserver | null = null;

beforeEach(() => {
  writes.length = 0;
  consoleText.length = 0;
  liveText.length = 0;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    (() => null) as never,
  );
  const setItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
    this: Storage,
    key: string,
    value: string,
  ) {
    writes.push({ method: 'setItem', key, value });
    setItem.call(this, key, value);
  });
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (
    key: string,
  ) {
    writes.push({ method: 'removeItem', key, value: '' });
  });
  vi.spyOn(Storage.prototype, 'clear').mockImplementation(function () {
    writes.push({ method: 'clear', key: '', value: '' });
  });
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      consoleText.push(args.map((a) => String(a)).join(' '));
    });
  }
  // Every text a live region ever held, not only the last one.
  observer = new MutationObserver(() => {
    for (const el of document.querySelectorAll('[data-live]')) {
      if (el.textContent !== '') liveText.push(el.textContent ?? '');
    }
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
  });
});
afterEach(() => {
  observer?.disconnect();
  vi.restoreAllMocks();
});

/** Presses a button by name when it is on screen. */
async function pressIfPresent(
  user: ReturnType<typeof renderApp>['user'],
  name: string,
): Promise<void> {
  const button = screen.queryByRole('button', { name });
  if (button !== null) await user.click(button);
}

/** Opens the Menu, runs `use` inside it, and closes it. */
async function inMenu(
  user: ReturnType<typeof renderApp>['user'],
  use: (menu: HTMLElement) => Promise<void>,
): Promise<void> {
  await user.click(screen.getByRole('button', { name: copy.room.menu }));
  const menu = screen.getByRole('dialog', { name: copy.room.menu });
  await use(menu);
  await user.click(within(menu).getByRole('button', { name: copy.menu.close }));
}

/** Returns how many free-text questions this op sent. */
async function perform(
  user: ReturnType<typeof renderApp>['user'],
  op: Op,
): Promise<number> {
  switch (op.kind) {
    case 'ask': {
      await openPage(user, 'witnesses');
      const box = screen.getByRole('textbox', { name: copy.ask.label });
      await user.type(box, op.text);
      const form = box.closest('form');
      if (form === null) throw new Error('no ask form');
      await user.click(
        within(form).getByRole('button', { name: copy.ask.button }),
      );
      return (box as HTMLTextAreaElement).value === '' ? 1 : 0;
    }
    case 'scrub': {
      act(() => screen.getByRole('slider', { name: copy.scrub.label }).focus());
      await user.keyboard(op.key);
      return 0;
    }
    case 'gotIt':
      await pressIfPresent(user, copy.foreman.gotIt);
      return 0;
    case 'skip':
      await pressIfPresent(user, copy.foreman.skip);
      return 0;
    case 'replay':
      await inMenu(user, async (menu) => {
        await user.click(
          within(menu).getByRole('button', { name: copy.menu.replayGuide }),
        );
      });
      return 0;
    case 'seance':
      await inMenu(user, async (menu) => {
        await user.click(
          within(menu).getByRole('switch', { name: copy.seance.label }),
        );
      });
      return 0;
    case 'reduce':
      await inMenu(user, async (menu) => {
        await user.click(
          within(menu).getByRole('switch', { name: copy.reduceEffects }),
        );
      });
      return 0;
    case 'view3d':
      await inMenu(user, async (menu) => {
        await user.click(
          within(menu).getByRole('switch', { name: copy.view3d }),
        );
      });
      return 0;
    case 'page':
      await openPage(user, op.page);
      return 0;
    case 'hood':
      await openPage(user, 'machines');
      await user.click(
        screen.getByRole('button', { name: copy.machines.underTheHood }),
      );
      return 0;
  }
}

describe('P14 (stores): free text stays in memory', () => {
  let sent = 0;
  let announced = 0;
  const seenKeys = new Set<string>();

  async function run(ops: readonly Op[]): Promise<void> {
    // Setup is not a product write: seed the preference, then start recording.
    window.localStorage.removeItem(SEANCE_STORAGE_KEY);
    window.localStorage.removeItem(REDUCE_EFFECTS_STORAGE_KEY);
    window.localStorage.removeItem(VIEW_3D_STORAGE_KEY);
    window.localStorage.removeItem(NOTEBOOK_PAGE_STORAGE_KEY);
    window.localStorage.removeItem(UNDER_THE_HOOD_STORAGE_KEY);
    window.localStorage.removeItem(ONBOARDING_STORAGE_KEY);
    window.localStorage.setItem(SEANCE_STORAGE_KEY, 'on');
    writes.length = 0;
    consoleText.length = 0;
    liveText.length = 0;

    const { user, unmount } = renderApp({
      preferences: createPreferenceStore(),
      reduceEffects: createReduceEffectsStore(),
      view3d: createView3dStore(),
      notebookPage: createPageStore(),
      underTheHood: createUnderTheHoodStore(),
      onboarding: createOnboardingStore(),
      fetch: createFakeFetch({ kind: 'throw' }),
    });
    await user.keyboard('{Enter}');
    await screen.findByRole('slider', { name: copy.scrub.label });
    for (const op of ops) sent += await perform(user, op);
    // Let a pending announcement frame land before reading the live regions.
    await waitFor(() => undefined);
    unmount();

    announced += liveText.length;
    const texts = ops.flatMap((op) => (op.kind === 'ask' ? [op.text] : []));
    for (const w of writes) {
      expect(w.method, `storage ${w.method} ${w.key}`).toBe('setItem');
      const known = KNOWN_VALUES[w.key];
      expect(known, `unknown storage key ${w.key}`).toBeDefined();
      expect(w.value, `value of ${w.key}`).toMatch(known as RegExp);
      seenKeys.add(w.key);
    }
    for (const text of texts) {
      for (const w of writes) {
        expect(w.key + w.value, 'a storage write').not.toContain(text);
      }
      for (const line of consoleText) {
        expect(line, 'a console call').not.toContain(text);
      }
      for (const line of liveText) {
        expect(line, 'an announcement').not.toContain(text);
      }
    }
  }

  // Pinned: one sequence that writes all six keys around two free-text questions.
  const all: Op[] = [
    { kind: 'ask', text: 'qzxwvu ypmlkj', pick: 0 },
    { kind: 'seance' },
    { kind: 'reduce' },
    { kind: 'view3d' },
    { kind: 'hood' },
    { kind: 'page', page: 'accuse' },
    { kind: 'skip' },
    { kind: 'ask', text: 'jkmpyu vwxzqa', pick: 3 },
  ];

  it('writes only the six known keys with known values and never a question', async () => {
    await fc.assert(
      fc.asyncProperty(opsArb, async (ops) => run(ops)),
      { numRuns: 25, examples: [[all]] },
    );
    // Each case sends two or more free-text questions; the property sent at least 40.
    expect(sent, 'free-text questions sent').toBeGreaterThanOrEqual(40);
    expect(announced, 'announcements observed').toBeGreaterThan(0);
    expect([...seenKeys].sort()).toEqual(
      [
        NOTEBOOK_PAGE_STORAGE_KEY,
        ONBOARDING_STORAGE_KEY,
        REDUCE_EFFECTS_STORAGE_KEY,
        SEANCE_STORAGE_KEY,
        UNDER_THE_HOOD_STORAGE_KEY,
        VIEW_3D_STORAGE_KEY,
      ].sort(),
    );
  }, 600_000);
});
