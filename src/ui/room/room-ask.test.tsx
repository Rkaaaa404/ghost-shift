import { act, screen, waitFor, within } from '@testing-library/react';
import { useCallback } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Question } from '../../engine';
import type { Witness } from '../../sim';
import { copy } from '../copy';
import type { Ask } from '../narration/use-questions';
import { useQuestions } from '../narration/use-questions';
import { useDispatch } from '../state/context';
import type { UiState } from '../state/state';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { createFakeFetch } from '../test-support/fake-fetch';
import type { FakeFetch, FetchScript } from '../test-support/fake-fetch';
import { renderWithReducer } from '../test-support/render';
import { createSceneStub } from '../test-support/scene-stub';
import type { SceneStub } from '../test-support/scene-stub';
import { fakeTicker } from '../test-support/ticker';
import { RoomScreen } from './RoomScreen';

/**
 * The repeat rule of 2.2 (R2, D24) through the whole room, with a counting
 * `ask` spy and a counting `fetch` stub. Default seed, Cursor 660.
 */

const data = caseDataFor();
const SHOWN_AGAIN = copy.conversation.shownAgain('The Belt');
const PROBE_OK: FetchScript = {
  kind: 'reply',
  status: 405,
  body: { error: 'Method not allowed' },
};

const scrollIntoView = vi.fn();
beforeEach(() => {
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
    kind: string,
  ) => (kind === 'webgl2' ? {} : null)) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
});

interface Asked {
  question: Question;
  witness: Witness | undefined;
}

/** The room over the real reducer and the real question flow; every `ask` is counted. */
function setup(options: { fetch: FakeFetch; offline: boolean }) {
  const asked: Asked[] = [];
  const stub: SceneStub = createSceneStub();
  const ticker = fakeTicker();
  function Harness({ state }: { state: UiState }): React.JSX.Element {
    const dispatch = useDispatch();
    const real = useQuestions(state, dispatch, options.fetch);
    const ask = useCallback<Ask>(
      (question, witness) => {
        asked.push({ question, witness });
        real(question, witness);
      },
      [real],
    );
    return (
      <RoomScreen
        state={state}
        data={data}
        ask={ask}
        ticker={ticker}
        sceneLoader={stub.loader}
      />
    );
  }
  const out = renderWithReducer((s) => <Harness state={s} />, {
    state: readyState(data, { seanceOffline: options.offline }),
    data,
  });
  return { ...out, asked, stub };
}

const slider = (): HTMLElement =>
  screen.getByRole('slider', { name: copy.scrub.label });
const exchanges = (): HTMLElement[] =>
  Array.from(
    screen
      .getByRole('heading', { name: copy.h.testimony })
      .closest('section')
      ?.querySelectorAll<HTMLElement>('ol > li') ?? [],
  );
const roomBelt = (): HTMLElement =>
  screen.getByRole('button', { name: 'Scene: The Belt' });
const hotspotBelt = (): HTMLElement =>
  screen.getByRole('button', {
    name: copy.room.hotspotName('The Belt', copy.backdrop.belt),
  });
const tab = (name: string | RegExp): HTMLElement =>
  screen.getByRole('tab', { name });

/** Records each text the polite live region shows, so "once each time" can be counted. */
function watchPolite() {
  const region = document.querySelector('[data-live="polite"]') as HTMLElement;
  const seen: string[] = [];
  const observer = new MutationObserver(() =>
    seen.push(region.textContent ?? ''),
  );
  observer.observe(region, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  return {
    count: (text: string): number => seen.filter((s) => s === text).length,
    stop: () => observer.disconnect(),
  };
}

describe('room ask repeat rule (2.2, D24)', () => {
  it('sends one Question from the room, and no more from the room, a Hotspot or the Machine_Card "Ask"', async () => {
    const f = createFakeFetch({ kind: 'throw' });
    const { user, asked, stub } = setup({ fetch: f, offline: true });
    await screen.findByTestId('scene-stub');
    const polite = watchPolite();

    await user.click(roomBelt());
    expect(asked).toHaveLength(1);
    expect(asked[0]?.question).toEqual({ intent: 'observe' });
    expect(asked[0]?.witness).toBe('belt');
    // It opens the Notebook on the Witnesses page, and focus stays on the control used.
    expect(tab(/^Witnesses: The Belt/)).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(document.activeElement).toBe(roomBelt());
    await waitFor(() => expect(exchanges()).toHaveLength(1));
    expect(polite.count(SHOWN_AGAIN)).toBe(0);
    expect(
      within(exchanges()[0] as HTMLElement).queryByText('Shown again'),
    ).toBeNull();

    // 1. The room control again.
    await user.click(roomBelt());
    expect(asked).toHaveLength(1);
    expect(exchanges()).toHaveLength(1);
    expect(
      within(exchanges()[0] as HTMLElement).getByText(
        copy.conversation.shownAgainTag,
      ),
    ).toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(exchanges()[0]);
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest' });
    await waitFor(() => expect(polite.count(SHOWN_AGAIN)).toBe(1));
    expect(document.activeElement).toBe(roomBelt());

    // 2. A Hotspot, after the scene gives way to the Backdrop.
    act(() => stub.fail());
    await user.click(hotspotBelt());
    expect(asked).toHaveLength(1);
    expect(exchanges()).toHaveLength(1);
    expect(tab(/^Witnesses: The Belt/)).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(polite.count(SHOWN_AGAIN)).toBe(2));

    // 3. The Machine_Card "Ask": leave the page first, so the card is on screen.
    await user.click(tab(copy.notebook.machines));
    await user.click(
      screen.getByRole('button', { name: copy.machines.ask('The Belt') }),
    );
    expect(asked).toHaveLength(1);
    expect(tab(/^Witnesses: The Belt/)).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(exchanges()).toHaveLength(1);
    expect(
      within(exchanges()[0] as HTMLElement).getByText(
        copy.conversation.shownAgainTag,
      ),
    ).toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalledTimes(3);
    await waitFor(() => expect(polite.count(SHOWN_AGAIN)).toBe(3));
    // The "Ask" button is gone with its page, so focus goes to the active tab (D17).
    expect(document.activeElement).toBe(tab(/^Witnesses: The Belt/));
    // Nothing went to the network in Séance offline.
    expect(f.calls).toHaveLength(0);
    polite.stop();
  });

  it('sends nothing for a second activation while the first Question is pending', async () => {
    const f = createFakeFetch(PROBE_OK, { kind: 'hang' });
    const { user, asked } = setup({ fetch: f, offline: false });
    await screen.findByTestId('scene-stub');
    await waitFor(() => expect(f.calls).toHaveLength(1));
    const polite = watchPolite();

    await user.click(roomBelt());
    await waitFor(() => expect(f.calls).toHaveLength(2));
    expect(asked).toHaveLength(1);
    expect(
      await screen.findByText(copy.pending('The Belt')),
    ).toBeInTheDocument();

    await user.click(roomBelt());
    await user.click(roomBelt());
    expect(asked).toHaveLength(1);
    expect(f.calls).toHaveLength(2);
    expect(screen.getAllByText(copy.pending('The Belt'))).toHaveLength(1);
    // A pending Question is not an exchange yet: nothing is announced as already shown.
    expect(polite.count(SHOWN_AGAIN)).toBe(0);
    polite.stop();
  });

  it('sends a new Question after one step to 661', async () => {
    const f = createFakeFetch({ kind: 'throw' });
    const { user, asked } = setup({ fetch: f, offline: true });
    await screen.findByTestId('scene-stub');
    await user.click(roomBelt());
    await waitFor(() => expect(exchanges()).toHaveLength(1));
    await user.click(roomBelt());
    expect(asked).toHaveLength(1);

    act(() => slider().focus());
    await user.keyboard('{ArrowRight}');
    expect(slider()).toHaveAttribute('aria-valuenow', '661');
    await user.click(roomBelt());
    expect(asked).toHaveLength(2);
    await waitFor(() => expect(exchanges()).toHaveLength(2));
    // The two exchanges are at different times, oldest first.
    expect(exchanges().map((li) => li.textContent)).toEqual([
      expect.stringContaining(copy.conversation.askedAt('02:01:00')),
      expect.stringContaining(copy.conversation.askedAt('02:01:01')),
    ]);
  });

  it('still sends from the "What do you see now?" button on the Witnesses page', async () => {
    const f = createFakeFetch({ kind: 'throw' });
    const { user, asked } = setup({ fetch: f, offline: true });
    await screen.findByTestId('scene-stub');
    await user.click(roomBelt());
    await waitFor(() => expect(exchanges()).toHaveLength(1));
    expect(asked).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: copy.intent.observe }));
    expect(asked).toHaveLength(2);
    expect(asked[1]?.question).toEqual({ intent: 'observe' });
    await waitFor(() => expect(exchanges()).toHaveLength(2));
  });

  it('in live mode, the repeat makes no /api/narrate request', async () => {
    const reply = {
      kind: 'testimony',
      witness: 'belt',
      cursor: 660,
      claims: [
        {
          text: 'I keep turning, steady and cold.',
          evidence_ids: ['EV-SPD-020100'],
        },
      ],
      unsupported: false,
      source: 'live',
    };
    const f = createFakeFetch(PROBE_OK, {
      kind: 'reply',
      status: 200,
      body: reply,
    });
    const { user, asked } = setup({ fetch: f, offline: false });
    await screen.findByTestId('scene-stub');
    await waitFor(() => expect(f.calls).toHaveLength(1));

    await user.click(roomBelt());
    await waitFor(() => expect(exchanges()).toHaveLength(1));
    expect(exchanges()[0]).toHaveTextContent(
      /I keep turning, steady and cold\./,
    );
    const posts = (): number =>
      f.calls.filter(
        (c) => c.method === 'POST' && c.url.endsWith('/api/narrate'),
      ).length;
    expect(posts()).toBe(1);

    await user.click(roomBelt());
    await user.click(roomBelt());
    expect(asked).toHaveLength(1);
    expect(posts()).toBe(1);
    expect(f.calls).toHaveLength(2);
  });
});
