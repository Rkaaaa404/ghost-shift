import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CaseData } from './data/load-case';
import { copy } from './copy';
import { caseDataFor } from './test-support/arbitraries';
import { renderApp } from './test-support/render';

afterEach(() => {
  vi.unstubAllGlobals();
});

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

const REGIONS = [
  copy.h.timeline,
  copy.h.events,
  copy.h.signals,
  copy.h.trend,
  copy.h.wireTap,
  copy.h.alarmLog,
  copy.h.status,
  copy.h.notes,
  copy.h.witnesses,
  copy.h.testimony,
  copy.h.board,
  copy.h.accuse,
  copy.h.verdict,
  copy.h.coroner,
];

describe('App: loading (2.1, 2.4, 2.5, 2.7)', () => {
  it('uses only the injected loadCase and creates no worker (2.7)', async () => {
    const WorkerSpy = vi.fn();
    vi.stubGlobal('Worker', WorkerSpy);
    const { deps, user } = renderApp();
    await user.click(open());
    await screen.findByRole('region', { name: copy.h.timeline });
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
      await screen.findByRole('region', { name: copy.h.timeline }),
    ).toBeInTheDocument();
    expect(loadCase).toHaveBeenCalledTimes(2);
  });
});

describe('App: cold open to investigation (3.3, 3.4)', () => {
  it('shows the layer with focus on the Scrubber target when the ledger is ready', async () => {
    const { user } = renderApp();
    await waitFor(() => expect(open()).toBeInTheDocument());
    await act(async () => {
      await Promise.resolve();
    });
    await user.click(open());
    const slider = await screen.findByRole('slider', { name: 'Scrub time' });
    expect(slider).toHaveFocus();
    expect(slider).toHaveAttribute('aria-valuenow', '660');
    expect(slider).toHaveAttribute('aria-valuetext', '02:01:00');
    expect(
      screen.queryByRole('button', { name: 'Open the case file' }),
    ).toBeNull();
  });

  it('shows the loading status first, then the layer, when dismissed while loading (3.4)', async () => {
    const pending = deferred();
    const { user } = renderApp({ loadCase: () => pending.promise });
    await user.click(open());
    expect(screen.getByRole('status')).toHaveTextContent(copy.loading);
    expect(screen.queryAllByRole('region')).toHaveLength(0);
    await act(async () => {
      pending.resolve(caseDataFor());
      await pending.promise;
    });
    expect(
      await screen.findByRole('slider', { name: 'Scrub time' }),
    ).toHaveFocus();
    expect(screen.queryByText(copy.loading)).toBeNull();
  });

  it('dismisses with the Escape key', async () => {
    const { user } = renderApp();
    await user.keyboard('{Escape}');
    expect(
      await screen.findByRole('region', { name: copy.h.timeline }),
    ).toBeInTheDocument();
  });
});

describe('App: Simulated label and regions (1.1, 1.2)', () => {
  it('shows "Simulated incident" on the cold open, the loading screen and the layer', async () => {
    const pending = deferred();
    const { user } = renderApp({ loadCase: () => pending.promise });
    expect(screen.getByText(copy.simulated)).toBeVisible();
    await user.click(open());
    expect(screen.getByText(copy.simulated)).toBeVisible();
    await act(async () => {
      pending.resolve(caseDataFor());
      await pending.promise;
    });
    await screen.findByRole('region', { name: copy.h.timeline });
    expect(screen.getAllByText(copy.simulated).length).toBeGreaterThanOrEqual(
      1,
    );
  });

  it('shows the label in the Verdict and Coroner regions', async () => {
    const { user } = renderApp();
    await user.click(open());
    for (const name of [copy.h.verdict, copy.h.coroner]) {
      const region = await screen.findByRole('region', { name });
      expect(within(region).getByText(copy.simulated)).toBeVisible();
    }
  });

  it('has every region with a heading and a region role', async () => {
    const { user } = renderApp();
    await user.click(open());
    await screen.findByRole('region', { name: copy.h.timeline });
    for (const name of REGIONS) {
      const region = screen.getByRole('region', { name });
      expect(within(region).getByRole('heading', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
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
    await screen.findByRole('region', { name: copy.h.timeline });
    expect(container.querySelector('[data-live="polite"]')).toBeInTheDocument();
    expect(
      container.querySelector('[data-live="verdict"]'),
    ).toBeInTheDocument();
  });
});
