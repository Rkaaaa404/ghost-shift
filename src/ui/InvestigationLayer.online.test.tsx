import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CASE_1_ENGINE, narrate } from '../engine';
import type { Narration } from '../engine';
import { LIVE_TIMEOUT_MS } from './constants';
import { copy } from './copy';
import { caseDataFor } from './test-support/arbitraries';
import { createFakeFetch } from './test-support/fake-fetch';
import type { FakeFetch, FetchScript } from './test-support/fake-fetch';
import { memoryPreferences, renderApp } from './test-support/render';

const data = caseDataFor();
const PROBE_OK: FetchScript = {
  kind: 'reply',
  status: 405,
  body: { error: 'Method not allowed' },
};

/** Local_Narrate's answer for The Belt, "What do you see now?", at 02:01:00 with no pins. */
let local: Extract<Narration, { kind: 'testimony' }>;

beforeAll(async () => {
  const r = await narrate(
    {
      caseId: 'case-1',
      witness: 'belt',
      cursor: 660,
      pins: [],
      question: { intent: 'observe' },
      verdict: null,
    },
    { ledger: data.ledger, config: CASE_1_ENGINE, cache: data.cache },
  );
  if (!r.ok || r.value.kind !== 'testimony') throw new Error('setup');
  local = r.value;
});

afterEach(() => {
  vi.useRealTimers();
});

const testimony = (): HTMLElement =>
  screen
    .getByRole('heading', { name: copy.h.testimony })
    .closest('section') as HTMLElement;

async function openOnline(f: FakeFetch) {
  const utils = renderApp({ preferences: memoryPreferences(false), fetch: f });
  await utils.user.keyboard('{Enter}');
  await screen.findByRole('slider', { name: copy.scrub.label });
  await utils.user.click(screen.getByRole('radio', { name: 'The Belt' }));
  return utils;
}

async function askObserve(user: ReturnType<typeof renderApp>['user']) {
  await user.click(screen.getByRole('button', { name: copy.intent.observe }));
}

const sourceName = {
  live: 'séance (live model)',
  cache: 'casebook (cached testimony)',
  template: 'template (built-in text)',
} as const;

async function expectLocalShown(): Promise<void> {
  await within(testimony()).findAllByText(/The Belt at 02:01:00/);
  // The Testimony_View keeps the last three answers, newest first (Should 24.3).
  const newest = testimony().querySelector('ol > li') as HTMLElement;
  for (const claim of local.claims) {
    expect(newest.textContent).toContain(claim.text);
  }
  expect(within(newest).getByText(/^Source: /).textContent).toBe(
    `Source: ${sourceName[local.source]}`,
  );
  expect(screen.queryByText(copy.panelError)).toBeNull();
  expect(screen.queryByText(copy.noAnswer)).toBeNull();
}

describe('InvestigationLayer online (11.2, 11.5, 11.9, 12.5)', () => {
  it('a 405 JSON probe makes the layer online, and a valid reply is shown with its source', async () => {
    const liveClaims = [
      {
        text: 'I keep turning, steady and cold.',
        evidence_ids: ['EV-SPD-020100'],
      },
    ];
    const f = createFakeFetch(PROBE_OK, {
      kind: 'reply',
      status: 200,
      body: {
        kind: 'testimony',
        witness: 'belt',
        cursor: 660,
        claims: liveClaims,
        unsupported: false,
        source: 'live',
      },
    });
    const { user } = await openOnline(f);
    await waitFor(() =>
      expect(screen.queryByText(copy.seance.unreachable)).toBeNull(),
    );
    await askObserve(user);
    expect(
      await within(testimony()).findByText(/I keep turning, steady and cold\./),
    ).toBeDefined();
    expect(within(testimony()).getByText(/^Source: /).textContent).toBe(
      `Source: ${sourceName.live}`,
    );
    expect(f.calls).toHaveLength(2);
    expect(f.calls[1]?.method).toBe('POST');
    expect(JSON.parse(f.calls[1]?.body ?? '{}')).toEqual({
      caseId: 'case-1',
      witness: 'belt',
      cursor: 660,
      pins: [],
      question: { intent: 'observe' },
    });
  });

  it('an invalid reply shows the Local_Narrate testimony with no error', async () => {
    const f = createFakeFetch(PROBE_OK, {
      kind: 'reply',
      status: 200,
      body: {
        kind: 'testimony',
        witness: 'belt',
        cursor: 660,
        claims: [{ text: 'From the future.', evidence_ids: ['EV-SPD-020200'] }],
        unsupported: false,
        source: 'live',
      },
    });
    const { user } = await openOnline(f);
    await waitFor(() =>
      expect(screen.queryByText(copy.seance.unreachable)).toBeNull(),
    );
    await askObserve(user);
    await expectLocalShown();
    expect(document.body.textContent).not.toContain('From the future.');
  });

  it('a network error shows the Local_Narrate testimony with no error', async () => {
    const f = createFakeFetch(PROBE_OK, { kind: 'throw' });
    const { user } = await openOnline(f);
    await waitFor(() =>
      expect(screen.queryByText(copy.seance.unreachable)).toBeNull(),
    );
    await askObserve(user);
    await expectLocalShown();
    expect(f.calls).toHaveLength(2);
  });

  it('a timeout shows the Local_Narrate testimony with no error', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout'],
      shouldAdvanceTime: true,
    });
    const f = createFakeFetch(PROBE_OK, { kind: 'hang-deaf' });
    const { user } = await openOnline(f);
    await waitFor(() =>
      expect(screen.queryByText(copy.seance.unreachable)).toBeNull(),
    );
    await askObserve(user);
    expect(
      within(testimony()).getByText(copy.pending('The Belt')),
    ).toBeDefined();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_TIMEOUT_MS);
    });
    expect(f.calls[1]?.signal?.aborted).toBe(true);
    await expectLocalShown();
  });

  it('two failures make later questions go offline without fetch (11.9)', async () => {
    const f = createFakeFetch(PROBE_OK, { kind: 'throw' });
    const { user } = await openOnline(f);
    await waitFor(() =>
      expect(screen.queryByText(copy.seance.unreachable)).toBeNull(),
    );
    await askObserve(user);
    await within(testimony()).findAllByText(/The Belt at 02:01:00/);
    expect(screen.queryByText(copy.seance.unreachable)).toBeNull();
    await user.click(
      screen.getByRole('button', { name: copy.intent.baseline }),
    );
    await waitFor(() => expect(f.calls).toHaveLength(3));
    expect(await screen.findByText(copy.seance.unreachable)).toBeDefined();
    await askObserve(user);
    await expectLocalShown();
    expect(f.calls).toHaveLength(3);
  });

  it('a failed probe shows the unreachable text and answers locally without fetch', async () => {
    const f = createFakeFetch({
      kind: 'reply',
      status: 200,
      headers: { 'Content-Type': 'text/html' },
      body: '<!doctype html><title>vite</title>',
    });
    const { user } = await openOnline(f);
    expect(await screen.findByText(copy.seance.unreachable)).toBeDefined();
    expect(f.calls).toHaveLength(1);
    await askObserve(user);
    await expectLocalShown();
    expect(f.calls).toHaveLength(1);
  });
});
