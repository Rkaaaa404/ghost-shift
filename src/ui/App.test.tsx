import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WITNESS_NAMES } from '../engine';
import type { CaseData } from './data/load-case';
import { copy } from './copy';
import { caseDataFor } from './test-support/arbitraries';
import { memoryOnboarding, renderApp } from './test-support/render';
import { openPage, openWitness, sheet } from './test-support/room';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The four sensor witnesses and the heading of each reading in its sheet. */
const SENSORS = [
  ['drive', copy.machines.name.CUR],
  ['stator', copy.machines.name.TMP],
  ['belt', copy.machines.name.SPD],
  ['bearing', copy.machines.name.VIB],
] as const;

const open = (): HTMLElement =>
  screen.getByRole('button', { name: 'Open the case file' });

function deferred(): {
  promise: Promise<CaseData>;
  resolve: (d: CaseData) => void;
  reject: (e: Error) => void;
} {
  let resolve!: (d: CaseData) => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<CaseData>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('App: loading (2.1, 2.4, 2.5, 2.7)', () => {
  it('uses only the injected loadCase and creates no worker (2.7)', async () => {
    const WorkerSpy = vi.fn();
    vi.stubGlobal('Worker', WorkerSpy);
    const { deps, user } = renderApp();
    await user.click(open());
    await screen.findByRole('region', { name: copy.deck.heading });
    expect(deps.loadCase).toHaveBeenCalled();
    expect(WorkerSpy).not.toHaveBeenCalled();
  });

  it('starts loading while the cold open is still showing (2.1)', () => {
    const { deps } = renderApp();
    expect(open()).toBeInTheDocument();
    expect(deps.loadCase).toHaveBeenCalledTimes(1);
  });

  it('shows the error and Retry, and no panel, when loadCase rejects (2.5)', async () => {
    const { user } = renderApp({
      loadCase: () => Promise.reject(new Error('no ledger')),
    });
    await user.click(open());
    expect(await screen.findByText(copy.loadError)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(screen.queryAllByRole('region')).toHaveLength(0);
  });

  it('calls loadCase again on Retry and then shows the layer', async () => {
    const data = caseDataFor();
    const loadCase = vi
      .fn<() => Promise<CaseData>>()
      .mockRejectedValueOnce(new Error('first attempt fails'))
      .mockResolvedValue(data);
    const { user } = renderApp({ loadCase });
    await user.click(open());
    await user.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByRole('region', { name: copy.deck.heading }),
    ).toBeInTheDocument();
    expect(loadCase).toHaveBeenCalledTimes(2);
  });
});

describe('App: cold open to investigation (3.3, 3.4, 5.12)', () => {
  it('shows the room with focus on Play/Pause when the ledger is ready and the guide is skipped', async () => {
    const { user } = renderApp({
      onboarding: memoryOnboarding({ kind: 'skipped' }),
    });
    await waitFor(() => expect(open()).toBeInTheDocument());
    await act(async () => {
      await Promise.resolve();
    });
    await user.click(open());
    const slider = await screen.findByRole('slider', { name: 'Scrub time' });
    expect(screen.getByRole('button', { name: copy.deck.play })).toHaveFocus();
    expect(slider).toHaveAttribute('aria-valuenow', '660');
    expect(slider).toHaveAttribute('aria-valuetext', '02:01:00');
    expect(
      screen.queryByRole('button', { name: 'Open the case file' }),
    ).toBeNull();
  });

  it('focuses "Skip guide" when the guide starts or resumes at a later Lead (8.9)', async () => {
    const first = renderApp();
    await first.user.click(open());
    await screen.findByRole('slider', { name: 'Scrub time' });
    expect(
      screen.getByRole('complementary', { name: copy.foreman.region }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: copy.foreman.skip }),
    ).toHaveFocus();
    first.unmount();

    const resumed = renderApp({
      onboarding: memoryOnboarding({ kind: 'step', step: 3 }),
    });
    await resumed.user.click(open());
    await screen.findByRole('slider', { name: 'Scrub time' });
    expect(
      screen.getByRole('button', { name: copy.foreman.skip }),
    ).toHaveFocus();
    expect(
      screen.getByRole('complementary', { name: copy.foreman.region }),
    ).toHaveTextContent(copy.foreman.counter(3));
  });

  it('shows the loading status first, then the layer, when dismissed while loading (3.4)', async () => {
    const pending = deferred();
    const { user } = renderApp({
      loadCase: () => pending.promise,
      onboarding: memoryOnboarding({ kind: 'skipped' }),
    });
    await user.click(open());
    expect(screen.getByRole('status')).toHaveTextContent(copy.loading);
    expect(screen.queryAllByRole('region')).toHaveLength(0);
    await act(async () => {
      pending.resolve(caseDataFor());
      await pending.promise;
    });
    await screen.findByRole('slider', { name: 'Scrub time' });
    expect(screen.getByRole('button', { name: copy.deck.play })).toHaveFocus();
    expect(screen.queryByText(copy.loading)).toBeNull();
  });

  it('dismisses with the Escape key', async () => {
    const { user } = renderApp();
    await user.keyboard('{Escape}');
    expect(
      await screen.findByRole('region', { name: copy.deck.heading }),
    ).toBeInTheDocument();
  });
});

describe('App: regions and the cold open (1.1, 1.2)', () => {
  it('shows no "Simulated incident" text on the cold open, the loading screen or the layer', async () => {
    const pending = deferred();
    const { user } = renderApp({ loadCase: () => pending.promise });
    expect(screen.queryByText(/Simulated incident/)).toBeNull();
    await user.click(open());
    expect(screen.queryByText(/Simulated incident/)).toBeNull();
    await act(async () => {
      pending.resolve(caseDataFor());
      await pending.promise;
    });
    await screen.findByRole('region', { name: copy.deck.heading });
    expect(screen.queryByText(/Simulated incident/)).toBeNull();
  });

  it('shows no label in the Verdict and Coroner regions of the Accuse page', async () => {
    const { user } = renderApp({
      onboarding: memoryOnboarding({ kind: 'skipped' }),
    });
    await user.click(open());
    await screen.findByRole('region', { name: copy.deck.heading });
    await openPage(user, 'accuse');
    for (const name of [copy.h.verdict, copy.h.coroner]) {
      const region = await screen.findByRole('region', { name });
      expect(within(region).queryByText(/Simulated incident/)).toBeNull();
    }
  });

  it('has the room landmarks, and every panel of each Page as a region with a heading', async () => {
    const { user } = renderApp({
      onboarding: memoryOnboarding({ kind: 'skipped' }),
    });
    await user.click(open());
    await screen.findByRole('region', { name: copy.deck.heading });
    // The banner, the main landmark "Line 3", and the deck (the old Timeline) (1.7).
    expect(screen.getByRole('banner')).toBeInTheDocument();
    const main = screen.getByRole('main', { name: copy.room.title });
    expect(
      within(main).getByRole('heading', { name: copy.room.title }),
    ).toBeInTheDocument();
    const deck = screen.getByRole('region', { name: copy.deck.heading });
    expect(
      within(deck).getByRole('heading', { name: copy.deck.heading }),
    ).toBeInTheDocument();
    // The old panels live on the Pages: one region with a heading each.
    const regionsOf: Readonly<Record<string, readonly string[]>> = {
      clues: [copy.h.board, copy.h.alarmLog, copy.h.notes],
      accuse: [
        copy.notebook.pageHeadings.accuse,
        copy.h.verdict,
        copy.h.coroner,
      ],
    };
    for (const [page, names] of Object.entries(regionsOf)) {
      await openPage(user, page as 'clues' | 'accuse');
      for (const name of names) {
        const region = screen.getByRole('region', { name });
        expect(
          within(region).getByRole('heading', { name }),
          `${page}: ${name}`,
        ).toBeInTheDocument();
      }
    }
    expect(
      screen.getByRole('region', { name: copy.room.notebook }),
    ).toBeInTheDocument();
    // Each sensor's Witness_Sheet is a region holding its reading, its ask and its wire tap disclosure.
    for (const [witness, name] of SENSORS) {
      await openWitness(user, witness);
      const region = sheet(witness);
      expect(
        within(region).getByRole('heading', { name: WITNESS_NAMES[witness] }),
      ).toBeInTheDocument();
      expect(within(region).getByRole('heading', { name })).toBeInTheDocument();
      expect(
        within(region).getByRole('button', {
          name: copy.machines.underTheHood,
        }),
      ).toBeInTheDocument();
    }
    expect(
      screen.queryByRole('region', { name: copy.room.notebook }),
    ).toBeNull();
  });

  it('injects every colour token as a custom property', async () => {
    renderApp();
    const css = document.querySelector('style')?.textContent ?? '';
    expect(css).toContain('--gs-bg:#07090a');
    expect(css).toContain('--gs-focus:#6ad8ff');
  });
});

describe('App: live regions', () => {
  it('renders the polite and verdict regions once the layer is shown', async () => {
    const { user, container } = renderApp();
    await user.click(open());
    await screen.findByRole('region', { name: copy.deck.heading });
    expect(container.querySelector('[data-live="polite"]')).toBeInTheDocument();
    expect(
      container.querySelector('[data-live="verdict"]'),
    ).toBeInTheDocument();
  });
});
