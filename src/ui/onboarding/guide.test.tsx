import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultLedger } from '../test-support/ledgers';
import { buildLedgerIndex } from '../data/ledger-index';
import { copy } from '../copy';
import {
  accuse,
  openFromMenu,
  openPage,
  openRoom,
  pin,
  scrubTo,
  section,
} from '../test-support/room';
import { createSceneStub } from '../test-support/scene-stub';
import { manualTicker } from '../test-support/ticker';
import type { GuideStep } from '../state/state';
import { foremanNoteFor } from './guide';

const CSS = readFileSync(join(process.cwd(), 'src/ui/theme/app.css'), 'utf8');

afterEach(() => {
  vi.restoreAllMocks();
});

const A = 'EV-SPD-015611';

const LEADS = copy.foreman.leads as readonly { title: string; text: string }[];

/** Opens the room with the guide resumed at `step` and a ticker the test steps by hand. */
async function openAt(
  step: GuideStep,
  extra: { sceneLoader?: () => Promise<unknown> } = {},
) {
  const clock = manualTicker();
  const utils = await openRoom({
    progress: { kind: 'step', step },
    ticker: clock.ticker,
    ...extra,
  });
  return { ...utils, clock };
}

const note = (): HTMLElement =>
  screen.getByRole('complementary', { name: copy.foreman.region });
const noteOrNull = (): HTMLElement | null =>
  screen.queryByRole('complementary', { name: copy.foreman.region });
const marked = (): Element[] => [
  ...document.querySelectorAll('[data-guide-active]'),
];
const tags = (): string[] =>
  [...document.querySelectorAll('.gs-guide-tag')].map(
    (el) => el.textContent ?? '',
  );
const polite = (): string =>
  document.querySelector('[data-live="polite"]')?.textContent ?? '';
const button = (name: string): HTMLElement =>
  screen.getByRole('button', { name });
const slider = (): HTMLElement =>
  screen.getByRole('slider', { name: copy.scrub.label });
const playButton = (): HTMLElement =>
  screen.getByRole('button', {
    name: new RegExp(`^(${copy.deck.play}|${copy.deck.pause})$`),
  });

/** Shows Lead `n`: the counter, the title and the text. */
function expectLead(n: number, title: string, text: string): void {
  const el = note();
  expect(within(el).getByText(copy.foreman.counter(n))).toBeTruthy();
  expect(within(el).getByRole('heading', { name: title })).toBeTruthy();
  expect(within(el).getByText(text)).toBeTruthy();
}

describe('guide: four live Leads (8.1, 8.7, 8.8)', () => {
  it('opens on Lead 1 with its counter, text and the Notebook highlight, and no "Got it"', async () => {
    await openRoom({ guide: 'run' });
    expectLead(1, LEADS[0]?.title ?? '', LEADS[0]?.text ?? '');
    expect(marked()).toEqual([button(copy.room.notebook)]);
    expect(tags()).toEqual([copy.foreman.tag('Notebook')]);
    const el = note();
    expect(within(el).queryByRole('button', { name: copy.foreman.close })).toBeNull();
    expect(within(el).getByRole('button', { name: copy.foreman.skip })).toBeTruthy();
    expect(within(el).queryAllByRole('button')).toHaveLength(1);
  });

  it('moves to Lead 2 when the motor-heat cause is filed, and announces it once', async () => {
    const { user } = await openRoom({ guide: 'run' });
    await accuse(user, copy.hyp['H1-motor-thermal']);
    expectLead(2, LEADS[1]?.title ?? '', LEADS[1]?.text ?? '');
    expect(tags()).toEqual([
      copy.foreman.tag('Rewind'),
      copy.foreman.tag('the track'),
    ]);
    expect(polite()).toContain(
      copy.foreman.announce(2, LEADS[1]?.title ?? '', LEADS[1]?.text ?? ''),
    );
  });

  it('shows the Lead 2 alarm variant while an alarm is visible at the Cursor', async () => {
    await openAt(2);
    expect(within(note()).getByText(LEADS[1]?.text ?? '')).toBeTruthy();
  });

  it('gives the Lead 2 text with no alarm when none is visible, and names no time or ID', () => {
    const ledger = buildLedgerIndex(defaultLedger());
    const without = foremanNoteFor(2, { cursor: 300 }, ledger);
    expect(without.text).toBe(copy.foreman.lead2NoAlarm);
    expect(without.cursorRef).toBe(0);
    const withAlarm = foremanNoteFor(2, { cursor: 660 }, ledger);
    expect(withAlarm.cursorRef).toBe(380);
    for (const text of [without.text, withAlarm.text]) {
      expect(text).not.toMatch(/\d\d:\d\d/);
      expect(text).not.toMatch(/EV-/);
    }
  });

  it('marks the Track and Rewind on Lead 2, with a tag for each', async () => {
    await openAt(2);
    expect(marked()).toHaveLength(2);
    expect(tags()).toEqual([
      copy.foreman.tag('Rewind'),
      copy.foreman.tag('the track'),
    ]);
    expect(
      document.querySelector('.gs-deck-track'),
    ).toHaveAttribute('data-guide-active');
  });

  it('marks the room witness control on Lead 3 while the sheet is closed', async () => {
    await openAt(3);
    expect(
      screen.getByRole('group', { name: copy.room.witnessGroup }),
    ).toHaveAttribute('data-guide-active');
    expect(tags()).toEqual([copy.foreman.tag('a machine')]);
  });

  it('shows the closing note for the verdict word on Lead 4, with "Close guide" as the only primary', async () => {
    const { user } = await openAt(4);
    await accuse(user, copy.hyp['H3-jam']);
    const el = note();
    expect(
      within(el).getByRole('heading', {
        name: copy.foreman.closing.insufficient.title,
      }),
    ).toBeTruthy();
    const close = within(el).getByRole('button', { name: copy.foreman.close });
    expect(close.className).toContain('gs-primary');
    expect(el.querySelectorAll('.gs-primary')).toHaveLength(1);
    await user.click(close);
    expect(noteOrNull()).toBeNull();
    expect(playButton()).toHaveFocus();
  });

  it('a contradicted Lead 4 shows the contradicted closing note', async () => {
    const { user } = await openAt(4);
    await accuse(user, copy.hyp['H2-bearing']);
    expect(
      within(note()).getByRole('heading', {
        name: copy.foreman.closing.contradicted.title,
      }),
    ).toBeTruthy();
  });
});

describe('guide: skip, replay and focus (8.9, 8.10)', () => {
  it('"Skip guide" ends the guide, leaves the open Lead in the tracker, and focuses Play/Pause', async () => {
    const { user } = await openRoom({ guide: 'run' });
    await user.click(button(copy.foreman.skip));
    expect(noteOrNull()).toBeNull();
    expect(
      screen.getByRole('group', {
        name: copy.objective.lead(1, LEADS[0]?.title ?? ''),
      }),
    ).toBeTruthy();
    expect(playButton()).toHaveFocus();
  });

  it('focuses "Skip guide" when a resumed guide starts (8.9)', async () => {
    await openAt(3);
    expect(button(copy.foreman.skip)).toHaveFocus();
  });

  it('Replay the guide skips the Leads already satisfied and keeps the case', async () => {
    const { user } = await openRoom();
    expect(noteOrNull()).toBeNull();
    // Lead 1 (the motor-heat cause) and Lead 2 (cursor before the alarm at 380) are satisfied.
    await scrubTo(user, 371);
    await pin(user, A);
    await accuse(user, copy.hyp['H1-motor-thermal']);
    const before = section(copy.h.verdict).textContent;

    await openFromMenu(user, copy.menu.replayGuide);
    expectLead(3, LEADS[2]?.title ?? '', LEADS[2]?.text ?? '');
    expect(button(copy.foreman.skip)).toHaveFocus();
    expect(slider().getAttribute('aria-valuenow')).toBe('371');
    await openPage(user, 'accuse');
    expect(section(copy.h.verdict).textContent).toBe(before);
  });
});

describe('guide: the closing note and the room-witness frame with the scene (interpretation 4)', () => {
  function webgl(): void {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
      kind: string,
    ) => (kind === 'webgl2' ? {} : null)) as never);
  }

  it('marks the Room_View for the scene Witness_List while Lead 3 waits with the sheet closed', async () => {
    webgl();
    const stub = createSceneStub();
    await openAt(3, { sceneLoader: stub.loader });
    const main = screen.getByRole('main', { name: copy.room.title });
    await within(main).findByTestId('scene-stub');
    expect(main).toHaveAttribute('data-guide-target', 'room-witness');
    expect(tags()).toEqual([copy.foreman.tag('a machine')]);
    const rule =
      /\.gs-room-view\[data-guide-target='room-witness'\]\s*\{([^}]*)\}/.exec(
        CSS,
      )?.[1] ?? '';
    expect(rule).toMatch(/outline:\s*3px dashed var\(--gs-guide\)/);
    expect(main.querySelector('.gs-scene-witnesses')).not.toBeNull();
  });

  it('keeps the room target while the Notebook is open, and after the scene falls back', async () => {
    webgl();
    const stub = createSceneStub();
    const { user } = await openAt(3, { sceneLoader: stub.loader });
    const main = screen.getByRole('main', { name: copy.room.title });
    await within(main).findByTestId('scene-stub');
    act(() => stub.fail());
    expect(main).not.toHaveAttribute('data-guide-target');
    expect(
      screen.getByRole('group', { name: copy.room.witnessGroup }),
    ).toHaveAttribute('data-guide-active');
    await user.click(button(copy.room.notebook));
    expect(marked().length).toBeGreaterThan(0);
  });
});

describe('guide: the highlight and the note never animate (8.8, 10.6)', () => {
  /** Every rule in the style sheet whose selector names the guide, including inside media queries. */
  function guideRules(): { selector: string; body: string }[] {
    const rules: { selector: string; body: string }[] = [];
    for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = (m[1] ?? '').trim();
      if (/data-guide|gs-guide|gs-foreman/.test(selector)) {
        rules.push({ selector, body: m[2] ?? '' });
      }
    }
    return rules;
  }

  it('has no animation, transition or keyframes anywhere in a guide rule', () => {
    const rules = guideRules();
    expect(rules.length).toBeGreaterThan(5);
    for (const r of rules) {
      expect(r.body, r.selector).not.toMatch(/animation|transition|@keyframes/);
    }
    expect(CSS).not.toMatch(/@keyframes[^{]*guide/);
    const frame = rules.find(
      (r) => r.selector === '[data-guide-active]::after',
    );
    expect(frame?.body).toMatch(/border:\s*3px dashed var\(--gs-guide\)/);
    expect(frame?.body).toMatch(/pointer-events:\s*none/);
  });

  it('draws the same static frame and tag under Reduce effects', async () => {
    await openRoom({
      guide: 'run',
      reduceEffects: {
        read: () => true,
        write: () => undefined,
      },
    });
    expect(document.documentElement.dataset['effects']).toBe('reduced');
    expect(marked()).toEqual([button(copy.room.notebook)]);
    expect(tags()).toEqual([copy.foreman.tag('Notebook')]);
  });
});
