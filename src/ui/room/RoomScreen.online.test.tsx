import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CASE_1_ENGINE, narrate } from '../../engine';
import type { Narration } from '../../engine';
import { LIVE_TIMEOUT_MS } from '../constants';
import { copy } from '../copy';
import { caseDataFor } from '../test-support/arbitraries';
import { createFakeFetch } from '../test-support/fake-fetch';
import type { FakeFetch, FetchScript } from '../test-support/fake-fetch';
import { openMenu, openRoom, openWitness, sheet } from '../test-support/room';
import type { RoomUser } from '../test-support/room';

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

const testimony = (): HTMLElement => sheet('belt');

/** The Séance line sits in Menu → Settings (gameplay-clarity 1.3), not in the Top_Bar. */
/** Opens the Menu, runs `check` on its dialog, then closes the Menu again with Escape. */
async function inMenu(
  user: RoomUser,
  check: (menu: HTMLElement) => Promise<void>,
): Promise<void> {
  const menu = await openMenu(user);
  await check(menu);
  await user.keyboard('{Escape}');
}

/** Waits until the endpoint probe has settled and the Séance line is not shown. */
async function seanceLineHidden(user: RoomUser): Promise<void> {
  await inMenu(user, (menu) =>
    waitFor(() =>
      expect(within(menu).queryByText(copy.seance.unreachable)).toBeNull(),
    ),
  );
}

/** Shows the Séance line in the Menu, once the endpoint probe has failed. */
async function seanceLineShown(user: RoomUser): Promise<void> {
  await inMenu(user, async (menu) => {
    await within(menu).findByText(copy.seance.unreachable);
  });
}

/**
 * Online (Séance offline off) with The Belt's Witness_Sheet open. Opening the
 * sheet sends the room question at the Cursor (investigation-room D24), so the
 * tests read that exchange instead of asking it again.
 */
async function openOnline(f: FakeFetch) {
  const utils = await openRoom({ offline: false, fetch: f });
  await openWitness(utils.user, 'belt');
  return utils;
}

const sourceName = {
  live: 'séance (live model)',
  cache: 'casebook (cached testimony)',
  template: 'template (built-in text)',
} as const;

async function expectLocalShown(exchanges = 1): Promise<void> {
  await waitFor(() =>
    expect(testimony().querySelectorAll('ol > li')).toHaveLength(exchanges),
  );
  // The Conversation_Log lists the exchanges oldest first, so the newest is last.
  const all = testimony().querySelectorAll('ol > li');
  const newest = all[all.length - 1] as HTMLElement;
  expect(within(newest).getByText(copy.intent.observe)).toBeDefined();
  expect(within(newest).getByText(/^asked at 02:01:00/)).toBeDefined();
  for (const claim of local.claims) {
    expect(newest.textContent).toContain(claim.text);
  }
  expect(within(newest).getByText(/^Source: /).textContent).toBe(
    `Source: ${sourceName[local.source]}`,
  );
  expect(screen.queryByText(copy.panelError)).toBeNull();
  expect(screen.queryByText(copy.noAnswer)).toBeNull();
}
describe('RoomScreen online (11.2, 11.5, 11.9, 12.5)', () => {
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
    await seanceLineHidden(user);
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
    await seanceLineHidden(user);
    await expectLocalShown();
    expect(document.body.textContent).not.toContain('From the future.');
  });

  it('a network error shows the Local_Narrate testimony with no error', async () => {
    const f = createFakeFetch(PROBE_OK, { kind: 'throw' });
    const { user } = await openOnline(f);
    await seanceLineHidden(user);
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
    await seanceLineHidden(user);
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
    await seanceLineHidden(user);
    await within(testimony()).findAllByText(/asked at 02:01:00/);
    await seanceLineHidden(user);
    await user.click(
      screen.getByRole('button', { name: copy.intent.peak }),
    );
    await waitFor(() => expect(f.calls).toHaveLength(3));
    await seanceLineShown(user);
    await user.click(
      screen.getByRole('button', {
        name: copy.room.hotspotName('The Belt', copy.backdrop.belt),
      }),
    );
    await waitFor(() =>
      expect(
        within(testimony()).getAllByText(copy.intent.observe).length,
      ).toBeGreaterThan(0),
    );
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
    await seanceLineShown(user);
    expect(f.calls).toHaveLength(1);
    await expectLocalShown();
    expect(f.calls).toHaveLength(1);
  });
});
