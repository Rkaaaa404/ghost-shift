import { act, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SEANCE_STORAGE_KEY } from '../constants';
import { copy } from '../copy';
import { readyState } from '../test-support/arbitraries';
import { createFakeFetch } from '../test-support/fake-fetch';
import {
  memoryPreferences,
  renderApp,
  renderPanel,
} from '../test-support/render';
import { createPreferenceStore } from '../storage';
import { openPage } from '../test-support/room';
import { SeanceSwitch } from './SeanceSwitch';

/** Dismisses the cold open and shows the room; the switch is in the Menu, so it stays closed until a test opens it. */
async function openRoom(user: ReturnType<typeof renderApp>['user']) {
  await user.keyboard('{Enter}');
  await screen.findByRole('slider', { name: copy.scrub.label });
}

/** The room with the Menu open, where the Séance offline switch lives (1.4). */
async function openMenu(user: ReturnType<typeof renderApp>['user']) {
  await openRoom(user);
  await user.click(screen.getByRole('button', { name: copy.room.menu }));
}

const seanceSwitch = (): HTMLElement =>
  screen.getByRole('switch', { name: copy.seance.label });

describe('SeanceSwitch (12.1 to 12.6)', () => {
  it('is a switch with aria-checked and the description', () => {
    renderPanel(<SeanceSwitch offline={true} endpoint="unknown" />, {
      state: readyState(),
    });
    const sw = seanceSwitch();
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(sw).toHaveAccessibleDescription(copy.seance.description);
  });

  it('Space and Enter toggle it, and each toggle is stored at once', async () => {
    const prefs = memoryPreferences(null);
    const write = vi.spyOn(prefs, 'write');
    const { user } = renderApp({ preferences: prefs });
    await openMenu(user);
    const sw = seanceSwitch();
    expect(sw.getAttribute('aria-checked')).toBe('false');
    act(() => sw.focus());
    await user.keyboard(' ');
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(write).toHaveBeenLastCalledWith(true);
    await user.keyboard('{Enter}');
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(write).toHaveBeenLastCalledWith(false);
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('reads the stored value at start', async () => {
    const storage = new Map<string, string>([[SEANCE_STORAGE_KEY, 'on']]);
    const prefs = createPreferenceStore(
      () =>
        ({
          getItem: (k: string) => storage.get(k) ?? null,
          setItem: (k: string, v: string) => storage.set(k, v),
        }) as unknown as Storage,
    );
    const fetchFn = createFakeFetch({ kind: 'throw' });
    const { user } = renderApp({ preferences: prefs, fetch: fetchFn });
    await openMenu(user);
    expect(seanceSwitch().getAttribute('aria-checked')).toBe('true');
    // Offline from the start: no probe (U5).
    expect(fetchFn.calls).toHaveLength(0);
    await user.click(seanceSwitch());
    expect(storage.get(SEANCE_STORAGE_KEY)).toBe('off');
  });

  it('works within the session and still answers questions when localStorage throws on every call (12.6)', async () => {
    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    } as unknown as Storage;
    const prefs = createPreferenceStore(() => throwing);
    const fetchFn = createFakeFetch({ kind: 'throw' });
    const { user } = renderApp({ preferences: prefs, fetch: fetchFn });
    await openMenu(user);
    const sw = seanceSwitch();
    expect(sw.getAttribute('aria-checked')).toBe('false');
    await user.click(sw);
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(prefs.read()).toBe(true);

    const calls = fetchFn.calls.length;
    await openPage(user, 'witnesses');
    await user.click(screen.getByRole('button', { name: copy.intent.observe }));
    const testimony = screen
      .getByRole('heading', { name: copy.h.testimony })
      .closest('section') as HTMLElement;
    expect(
      await within(testimony).findByText(copy.conversation.askedAt('02:01:00')),
    ).toBeDefined();
    expect(fetchFn.calls.length).toBe(calls);
    expect(screen.queryByText(copy.panelError)).toBeNull();
  });

  it('shows the unreachable text only while online and the endpoint is not available', () => {
    const cases = [
      { offline: false, endpoint: 'unknown', shown: true },
      { offline: false, endpoint: 'available', shown: false },
      { offline: false, endpoint: 'unavailable', shown: true },
      { offline: true, endpoint: 'unavailable', shown: false },
      { offline: true, endpoint: 'unknown', shown: false },
    ] as const;
    for (const c of cases) {
      const { unmount } = renderPanel(
        <SeanceSwitch offline={c.offline} endpoint={c.endpoint} />,
      );
      expect(screen.queryByText(copy.seance.unreachable) !== null).toBe(
        c.shown,
      );
      unmount();
    }
  });

  it('shows the unreachable text after a failed probe and removes it when the probe succeeds', async () => {
    const failing = renderApp({ fetch: createFakeFetch({ kind: 'throw' }) });
    await openRoom(failing.user);
    // The Top_Bar carries it with the Menu closed (1.6) ...
    const bar = (): HTMLElement => screen.getByRole('banner');
    expect(
      await within(bar()).findByText(copy.seance.unreachable),
    ).toBeDefined();
    // ... and the switch repeats it beside itself when the Menu is open.
    await failing.user.click(
      screen.getByRole('button', { name: copy.room.menu }),
    );
    expect(screen.getAllByText(copy.seance.unreachable)).toHaveLength(2);
    failing.unmount();

    const ok = renderApp({
      fetch: createFakeFetch({
        kind: 'reply',
        status: 405,
        body: { error: 'Method not allowed' },
      }),
    });
    await openRoom(ok.user);
    await vi.waitFor(() =>
      expect(screen.queryByText(copy.seance.unreachable)).toBeNull(),
    );
  });
});
