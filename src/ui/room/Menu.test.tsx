import { screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ShellContext } from '../components/ShellControls';
import type { ShellSettings } from '../components/ShellControls';
import { copy } from '../copy';
import { renderPanel } from '../test-support/render';
import { Menu } from './Menu';

function shell(overrides: Partial<ShellSettings> = {}): ShellSettings {
  return {
    soundAvailable: true,
    soundOn: false,
    toggleSound: vi.fn(),
    reduceEffects: false,
    toggleReduceEffects: vi.fn(),
    view3d: true,
    toggleView3d: vi.fn(),
    replayColdOpen: vi.fn(),
    cue: vi.fn(),
    tape: vi.fn(),
    ...overrides,
  };
}

function Host({
  replayEnabled = true,
}: {
  replayEnabled?: boolean;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        {copy.room.menu}
      </button>
      {open ? (
        <Menu
          seanceOffline={true}
          endpoint="unknown"
          replayEnabled={replayEnabled}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function setup(settings: ShellSettings = shell(), replayEnabled = true) {
  return renderPanel(
    <ShellContext.Provider value={settings}>
      <Host replayEnabled={replayEnabled} />
    </ShellContext.Provider>,
  );
}

async function openMenu(user: ReturnType<typeof setup>['user']) {
  await user.click(screen.getByRole('button', { name: copy.room.menu }));
  return screen.getByRole('dialog', { name: copy.room.menu });
}

describe('Menu (1.4)', () => {
  it('holds every item', async () => {
    const { user } = setup();
    const menu = await openMenu(user);
    expect(
      within(menu).getByRole('switch', { name: copy.seance.label }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole('button', { name: copy.unmute }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole('switch', { name: copy.reduceEffects }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole('switch', { name: copy.view3d }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole('button', { name: copy.replayColdOpen }),
    ).toBeEnabled();
    for (const name of [
      copy.menu.replayGuide,
      copy.menu.keys,
      copy.about,
      copy.menu.close,
    ]) {
      expect(within(menu).getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('moves focus in on open and back to the Menu button on Escape', async () => {
    const { user } = setup();
    const button = screen.getByRole('button', { name: copy.room.menu });
    await openMenu(user);
    expect(screen.getByRole('heading', { name: copy.room.menu })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button).toHaveFocus();
  });

  it('closes with "Close menu" and returns focus to the Menu button', async () => {
    const { user } = setup();
    const button = screen.getByRole('button', { name: copy.room.menu });
    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole('button', { name: copy.menu.close }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button).toHaveFocus();
  });

  it('opens the Keys dialog with the full key list; Escape closes only the dialog', async () => {
    const { user } = setup();
    const menu = await openMenu(user);
    const keys = within(menu).getByRole('button', { name: copy.menu.keys });
    await user.click(keys);
    const dialog = screen.getByRole('dialog', { name: copy.menu.keys });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(
      within(dialog).getByRole('heading', { name: copy.menu.keys }),
    ).toHaveFocus();
    for (const line of copy.deck.keysFull) {
      expect(within(dialog).getByText(line)).toBeInTheDocument();
    }
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: copy.menu.keys })).toBeNull();
    expect(screen.getByRole('dialog', { name: copy.room.menu })).toBeTruthy();
    expect(keys).toHaveFocus();
  });

  it('Replay the guide dispatches once and closes the menu', async () => {
    const { user, dispatch } = setup();
    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole('button', { name: copy.menu.replayGuide }),
    );
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith({ type: 'guideReplayed' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Replay cold open is disabled until it is allowed, then calls the shell', async () => {
    const off = setup(shell(), false);
    const menu = await openMenu(off.user);
    expect(
      within(menu).getByRole('button', { name: copy.replayColdOpen }),
    ).toBeDisabled();
    off.unmount();

    const settings = shell();
    const on = setup(settings, true);
    const menu2 = await openMenu(on.user);
    await on.user.click(
      within(menu2).getByRole('button', { name: copy.replayColdOpen }),
    );
    expect(settings.replayColdOpen).toHaveBeenCalledTimes(1);
  });

  it('opens the About notice from the menu', async () => {
    const { user } = setup();
    const menu = await openMenu(user);
    await user.click(within(menu).getByRole('button', { name: copy.about }));
    expect(
      screen.getByRole('dialog', { name: copy.about }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.aboutText)).toBeInTheDocument();
  });
});
