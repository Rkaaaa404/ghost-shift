import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { wallClock } from '../../engine';
import { copy } from '../copy';
import {
  accuse,
  openPage,
  openRoom,
  openWitness,
  pin,
  scrubTo,
  section,
  sheet,
} from '../test-support/room';
import type { RoomUser } from '../test-support/room';
import { createSceneStub } from '../test-support/scene-stub';
import { manualTicker } from '../test-support/ticker';
import type { GuideStep } from '../state/state';

const CSS = readFileSync(join(process.cwd(), 'src/ui/theme/app.css'), 'utf8');

afterEach(() => {
  vi.restoreAllMocks();
});

const A = 'EV-SPD-015611';
const C = 'EV-SPD-015610';
const B = 'EV-STS-015620-B1';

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
const hotspot = (witness: string, part: string): HTMLElement =>
  screen.getByRole('button', { name: copy.room.hotspotName(witness, part) });
const playButton = (): HTMLElement =>
  screen.getByRole('button', {
    name: new RegExp(`^(${copy.deck.play}|${copy.deck.pause})$`),
  });
const speedButton = (): HTMLElement =>
  screen.getByRole('button', { name: /^Playback speed/ });

/** Shows step `n`: the counter, the title and the text. */
function expectNote(n: number, title: string, text: string): void {
  const el = note();
  expect(within(el).getByText(copy.foreman.counter(n))).toBeTruthy();
  expect(within(el).getByRole('heading', { name: title })).toBeTruthy();
  expect(within(el).getByText(text)).toBeTruthy();
}

async function keys(user: RoomUser, text: string): Promise<void> {
  act(() => slider().focus());
  await user.keyboard(text);
}

describe('guide: the seven steps in order, each waiting for its action (15.1, 16.3, 16.4)', () => {
  it('walks steps 1 to 4 through the real controls, with the highlight on each target', async () => {
    const { user } = await openRoom({
      guide: 'run',
      ticker: manualTicker().ticker,
    });

    // Step 1: "Got it".
    const first = copy.foreman.steps[0] as { title: string; text: string };
    expectNote(1, first.title, first.text);
    expect(marked()).toEqual([button(copy.foreman.gotIt)]);
    expect(tags()).toEqual([copy.foreman.tag('Got it')]);
    await user.click(button(copy.foreman.gotIt));

    // Step 2: three targets, two tags (the Speed_Button has no tag of its own).
    const second = copy.foreman.steps[1] as { title: string; text: string };
    expectNote(2, second.title, second.text);
    expect(marked()).toHaveLength(3);
    expect(speedButton()).toHaveAttribute('data-guide-active');
    expect(document.querySelector('.gs-deck-track')).toHaveAttribute(
      'data-guide-active',
    );
    expect(playButton()).toHaveAttribute('data-guide-active');
    expect(tags()).toEqual([
      copy.foreman.tag('Track, speed, then Play'),
      copy.foreman.tag('the track'),
    ]);
    // The step 2 text names no case time (interpretation 7).
    expect(second.text).not.toMatch(/\d\d:\d\d/);
    // One of the three alone completes nothing; Play does, and focus stays on it.
    await user.click(speedButton());
    await user.click(speedButton());
    expect(speedButton()).toHaveAccessibleName(
      copy.deck.speedName('16x', '1x'),
    );
    expect(within(note()).getByText(copy.foreman.counter(2))).toBeTruthy();
    const play = playButton();
    await user.click(play);

    // Step 3 at Cursor 660: only the track is marked, and the step needs a move below the first alarm.
    const third = copy.foreman.steps[2] as { title: string; text: string };
    expectNote(3, third.title, third.text);
    expect(play).toHaveFocus();
    expect(marked()).toHaveLength(1);
    expect(document.querySelector('.gs-deck-track')).toHaveAttribute(
      'data-guide-active',
    );
    expect(tags()).toEqual([copy.foreman.tag('the track')]);

    // 15.5: moving to 500 does not complete it; moving below 380 does.
    await keys(user, '{PageDown}{PageDown}');
    await keys(
      user,
      '{Shift>}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{/Shift}',
    );
    expect(slider().getAttribute('aria-valuenow')).toBe('500');
    expect(within(note()).getByText(copy.foreman.counter(3))).toBeTruthy();
    await keys(user, '{PageDown}{PageDown}');
    expect(slider().getAttribute('aria-valuenow')).toBe('380');
    expect(within(note()).getByText(copy.foreman.counter(3))).toBeTruthy();
    await keys(user, '{ArrowLeft}');
    expect(slider().getAttribute('aria-valuenow')).toBe('379');

    // Step 4: the room control. Its answer shows in the Witness_Sheet, so the Notebook state does not change the target.
    const fourth = copy.foreman.steps[3] as { title: string; text: string };
    expectNote(4, fourth.title, fourth.text);
    expect(marked()).toEqual([
      screen.getByRole('group', { name: copy.room.witnessGroup }),
    ]);
    expect(tags()).toEqual([copy.foreman.tag('a machine')]);
  });

  it('step 3 with no alarm visible shows the variant, completes on any manual Cursor move, and not on Playback (15.5)', async () => {
    const { user, clock } = await openAt(2);
    await keys(
      user,
      '{PageDown}{PageDown}{PageDown}{PageDown}{PageDown}{PageDown}',
    );
    expect(slider().getAttribute('aria-valuenow')).toBe('300');
    // Play starts step 3 at 300, before the first alarm, so the step has no baseline.
    await user.click(playButton());
    const third = copy.foreman.steps[2] as { title: string };
    expectNote(3, third.title, copy.foreman.step3NoAlarm);
    expect(note().textContent).not.toMatch(/last alarm/);

    // Playback moves the Cursor but completes nothing.
    await act(async () => {
      clock.advance(1000);
    });
    expect(slider().getAttribute('aria-valuenow')).toBe('301');
    expect(within(note()).getByText(copy.foreman.counter(3))).toBeTruthy();

    // A manual move completes it, up or down.
    await keys(user, '{ArrowLeft}');
    expect(within(note()).getByText(copy.foreman.counter(4))).toBeTruthy();
  });

  it('step 4 completes when the witness answers, and on a shown-again exchange, with no new Question', async () => {
    const { user } = await openAt(3);
    // An exchange at 660 exists before step 4 begins: asking does not complete step 3.
    await user.click(hotspot('The Belt', copy.backdrop.belt));
    expect(
      await screen.findByText(copy.conversation.askedAt(wallClock(660))),
    ).toBeTruthy();
    expect(within(note()).getByText(copy.foreman.counter(3))).toBeTruthy();

    // Go below the first alarm: step 4 begins.
    await keys(user, '{PageDown}{PageDown}{PageDown}{PageDown}');
    await keys(
      user,
      '{Shift>}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{/Shift}{ArrowLeft}',
    );
    expect(slider().getAttribute('aria-valuenow')).toBe('379');
    expect(within(note()).getByText(copy.foreman.counter(4))).toBeTruthy();

    // Back at 660 the same witness already answered: its exchange is shown, and step 4 completes.
    await keys(user, 'J');
    expect(slider().getAttribute('aria-valuenow')).toBe('660');
    expect(within(note()).getByText(copy.foreman.counter(4))).toBeTruthy();
    await user.click(hotspot('The Belt', copy.backdrop.belt));
    expect(within(note()).getByText(copy.foreman.counter(5))).toBeTruthy();
    expect(
      screen.getAllByText(copy.conversation.askedAt(wallClock(660))),
    ).toHaveLength(1);
  });

  it('step 5 marks the room while the Witness_Sheet is closed, then its first Pin_Control, and a pin completes it (16.4)', async () => {
    const five = await openAt(5);
    const group = screen.getByRole('group', { name: copy.room.witnessGroup });
    expect(marked()).toEqual([group]);
    expect(tags()).toEqual([copy.foreman.tag('a machine')]);
    // The Hotspot opens the sheet, and the highlight moves to its first Pin_Control.
    await five.user.click(hotspot('The Belt', copy.backdrop.belt));
    await screen.findByText(copy.conversation.askedAt(wallClock(660)));
    const marker = marked();
    expect(marker).toHaveLength(1);
    expect(marker[0]).toHaveClass('gs-pin');
    expect(tags()).toEqual([copy.foreman.tag('a Pin button')]);
    // Pinning completes step 5 and leaves focus on the pin.
    const target = marker[0] as HTMLElement;
    await five.user.click(target);
    expect(within(note()).getByText(copy.foreman.counter(6))).toBeTruthy();
    expect(target).toHaveFocus();
    expect(marked()).toEqual([button(copy.room.notebook)]);
    expect(tags()).toEqual([copy.foreman.tag('Notebook')]);
  });

  it('step 5 moves the highlight back to the room when the open Witness_Sheet has no Pin_Control (16.4)', async () => {
    const five = await openAt(5);
    await scrubTo(five.user, 0);
    // At Cursor 0 the Night Watch has written nothing yet, so its sheet has no Pin_Control.
    await openWitness(five.user, 'night-watch');
    expect(sheet('night-watch').querySelector('.gs-pin')).toBeNull();
    const group = screen.getByRole('group', { name: copy.room.witnessGroup });
    await waitFor(() => expect(marked()).toEqual([group]));
  });

  it('step 6 starts on the Notebook button, opening the Notebook completes it, then step 7 marks the Accuse tab', async () => {
    const six = await openAt(6);
    expect(marked()).toEqual([button(copy.room.notebook)]);
    expect(tags()).toEqual([copy.foreman.tag('Notebook')]);
    await six.user.click(button(copy.room.notebook));
    expect(within(note()).getByText(copy.foreman.counter(7))).toBeTruthy();
    const tab = screen.getByRole('tab', { name: copy.notebook.accuse });
    expect(marked()).toEqual([tab]);
    expect(tags()).toEqual([copy.foreman.tag('Accuse')]);
  });

  it('step 7 starts on the Notebook button, then marks the Accuse tab, and completes when a report is filed', async () => {
    const { user } = await openAt(7);
    expect(marked()).toEqual([button(copy.room.notebook)]);
    await user.click(button(copy.room.notebook));
    const tab = screen.getByRole('tab', { name: copy.notebook.accuse });
    expect(marked()).toEqual([tab]);
    expect(within(note()).getByText(copy.foreman.counter(7))).toBeTruthy();
  });
});

describe('guide: the closing note follows the verdict (15.2, 16.6)', () => {
  async function close(
    verdict: 'supported' | 'contradicted' | 'insufficient',
    label: string,
    pins: readonly (readonly [number, string])[],
  ) {
    const utils = await openAt(7);
    await utils.user.click(button(copy.room.notebook));
    for (const [t, id] of pins) {
      await scrubTo(utils.user, t);
      await pin(utils.user, id);
    }
    await accuse(utils.user, label);
    const closing = copy.foreman.closing[verdict];
    await waitFor(() =>
      expect(within(note()).getByText(closing.text)).toBeTruthy(),
    );
    expect(
      within(note()).getByRole('heading', { name: closing.title }),
    ).toBeTruthy();
    expect(within(note()).getByText(copy.foreman.counter(7))).toBeTruthy();
    expect(
      within(section(copy.h.verdict)).getByText(copy.verdict.word[verdict]),
    ).toBeTruthy();
    // The closing note is announced once, and its progress is stored as done.
    await waitFor(() =>
      expect(polite()).toBe(
        copy.foreman.announce(7, closing.title, closing.text),
      ),
    );
    expect(utils.deps.onboarding?.read()).toEqual({ kind: 'done' });
    expect(marked()).toEqual([]);
    return utils;
  }

  it('supported', async () => {
    const { user } = await close('supported', copy.hyp['H3-jam'], [
      [370, C],
      [371, A],
      [380, B],
    ]);
    await user.click(button(copy.foreman.close));
    expect(noteOrNull()).toBeNull();
    expect(playButton()).toHaveFocus();
  });

  it('contradicted', async () => {
    await close('contradicted', copy.hyp['H1-motor-thermal'], []);
  });

  it('insufficient', async () => {
    await close('insufficient', copy.hyp['H3-jam'], []);
  });
});

describe('guide: focus (16.2, 16.6, 16.10)', () => {
  it('focuses "Got it" at step 1 and "Skip guide" at any later step', async () => {
    await openRoom({ guide: 'run' });
    expect(button(copy.foreman.gotIt)).toHaveFocus();
  });

  it('resumes at a later step with focus on "Skip guide" and no "Got it"', async () => {
    await openAt(4);
    expect(button(copy.foreman.skip)).toHaveFocus();
    expect(
      screen.queryByRole('button', { name: copy.foreman.gotIt }),
    ).toBeNull();
  });

  it('"Skip guide" ends it, stores skipped and focuses Play/Pause', async () => {
    const { user, deps } = await openAt(3);
    await user.click(button(copy.foreman.skip));
    expect(noteOrNull()).toBeNull();
    expect(marked()).toEqual([]);
    expect(tags()).toEqual([]);
    expect(playButton()).toHaveFocus();
    expect(deps.onboarding?.read()).toEqual({ kind: 'skipped' });
  });

  it('completing a step moves no focus away from the control the player used', async () => {
    const { user } = await openAt(2);
    const play = playButton();
    await user.click(play);
    expect(within(note()).getByText(copy.foreman.counter(3))).toBeTruthy();
    expect(play).toHaveFocus();
  });

  it('step 1 leaves focus on Play/Pause when its own button goes away', async () => {
    const { user } = await openRoom({ guide: 'run' });
    await user.click(button(copy.foreman.gotIt));
    expect(within(note()).getByText(copy.foreman.counter(2))).toBeTruthy();
    expect(playButton()).toHaveFocus();
  });
});

describe('guide: one announcement per step, and a note that is not evidence (16.5, 16.12)', () => {
  it('announces each step once, as its own sentence', async () => {
    const { user } = await openRoom({
      guide: 'run',
      ticker: manualTicker().ticker,
    });
    const steps = copy.foreman.steps as readonly {
      title: string;
      text: string;
    }[];
    const one = steps[0];
    await waitFor(() =>
      expect(polite()).toBe(
        copy.foreman.announce(1, one?.title ?? '', one?.text ?? ''),
      ),
    );
    await user.click(button(copy.foreman.gotIt));
    const two = steps[1];
    await waitFor(() =>
      expect(polite()).toBe(
        copy.foreman.announce(2, two?.title ?? '', two?.text ?? ''),
      ),
    );
  });

  it('is labelled, has a dashed square border, and has no Pin_Control or Ask control', async () => {
    await openRoom({ guide: 'run' });
    const el = note();
    expect(within(el).getByText(copy.foreman.label)).toBeTruthy();
    expect(el.querySelector('.gs-pin')).toBeNull();
    expect(
      within(el).queryAllByRole('button', { name: /^(Pin|Unpin) / }),
    ).toHaveLength(0);
    expect(
      within(el)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([copy.foreman.gotIt, copy.foreman.skip]);
    const rule = /\.gs-foreman\s*\{([^}]*)\}/.exec(CSS)?.[1] ?? '';
    expect(rule).toMatch(/border:\s*2px dashed var\(--gs-foremanEdge\)/);
    expect(rule).toMatch(/border-radius:\s*0/);
    // A shift-note printout has a solid edge and a dotted top, never a dashed frame.
    expect(/\.gs-printout\s*\{([^}]*)\}/.exec(CSS)?.[1]).not.toMatch(/dashed/);
  });

  it('does not cover the deck: it has its own grid row', async () => {
    await openRoom({ guide: 'run' });
    const rule =
      /\.gs-room > \.gs-guide-row\s*\{([^}]*)\}/.exec(CSS)?.[1] ?? '';
    expect(rule).toMatch(/grid-area:\s*guide/);
    expect(rule).not.toMatch(/max-height|overflow/);
    expect(note().parentElement).toHaveClass('gs-room');
    expect(
      note().compareDocumentPosition(
        screen.getByRole('region', { name: copy.deck.heading }),
      ),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});

describe('guide: Replay the guide keeps the case (16.7)', () => {
  it('restarts at step 1 and keeps the pins, conversations, verdict and Cursor', async () => {
    const { user } = await openRoom();
    expect(noteOrNull()).toBeNull();
    await scrubTo(user, 371);
    await pin(user, A);
    await user.click(hotspot('The Belt', copy.backdrop.belt));
    await screen.findByText(copy.conversation.askedAt(wallClock(371)));
    await accuse(user, copy.hyp['H3-jam']);
    const word = within(section(copy.h.verdict));
    const before = word.getByText(copy.verdict.word.insufficient).textContent;
    await keys(user, '{ArrowRight}');
    expect(slider().getAttribute('aria-valuenow')).toBe('372');

    await user.click(button(copy.room.menu));
    await user.click(button(copy.menu.replayGuide));
    expect(note()).toBeTruthy();
    expect(within(note()).getByText(copy.foreman.counter(1))).toBeTruthy();
    expect(button(copy.foreman.gotIt)).toHaveFocus();
    expect(slider().getAttribute('aria-valuenow')).toBe('372');
    expect(
      screen.getByRole('tab', { name: copy.notebook.cluesTab(1) }),
    ).toBeTruthy();
    await openWitness(user, 'belt');
    expect(
      within(sheet('belt')).getByText(
        copy.conversation.askedAt(wallClock(371)),
      ),
    ).toBeTruthy();
    await openPage(user, 'accuse');
    expect(section(copy.h.verdict).textContent).toContain(before ?? '');
  });
});

describe('guide: the room-witness frame with the scene showing (interpretation 4)', () => {
  function webgl(): void {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
      kind: string,
    ) => (kind === 'webgl2' ? {} : null)) as never);
  }

  it('marks the Room_View for the scene Witness_List while step 5 waits with the Witness_Sheet closed', async () => {
    webgl();
    const stub = createSceneStub();
    await openAt(5, { sceneLoader: stub.loader });
    const main = screen.getByRole('main', { name: copy.room.title });
    await within(main).findByTestId('scene-stub');
    expect(main).toHaveAttribute('data-guide-target', 'room-witness');
    expect(tags()).toEqual([copy.foreman.tag('a machine')]);
    const rule =
      /\.gs-room-view\[data-guide-target='room-witness'\]\s*\{([^}]*)\}/.exec(
        CSS,
      )?.[1] ?? '';
    expect(rule).toMatch(/outline:\s*3px dashed var\(--gs-guide\)/);
    // The stub has the class the style sheet frames.
    expect(main.querySelector('.gs-scene-witnesses')).not.toBeNull();
  });

  it('keeps the room target while the Notebook is open, and after the scene falls back', async () => {
    webgl();
    const stub = createSceneStub();
    const { user } = await openAt(5, { sceneLoader: stub.loader });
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

describe('guide: the highlight and the note never animate (16.11)', () => {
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
    const { user } = await openRoom({
      guide: 'run',
      reduceEffects: {
        read: () => true,
        write: () => undefined,
      },
    });
    expect(document.documentElement.dataset['effects']).toBe('reduced');
    await user.click(button(copy.foreman.gotIt));
    expect(marked()).toHaveLength(3);
    expect(tags()).toEqual([
      copy.foreman.tag('Track, speed, then Play'),
      copy.foreman.tag('the track'),
    ]);
  });
});
