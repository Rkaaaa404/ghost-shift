import { screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ShellContext } from '../components/ShellControls';
import type { ShellSettings } from '../components/ShellControls';
import { copy } from '../copy';
import { openFromMenu, openMenu, openRoom } from '../test-support/room';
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

interface Hooks {
  replayEnabled?: boolean;
  stopAtAlarms?: boolean;
  onHint?: () => void;
  onGlossary?: () => void;
}

function Host({
  replayEnabled = true,
  stopAtAlarms = false,
  onHint = () => undefined,
  onGlossary = () => undefined,
}: Hooks): React.JSX.Element {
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
          stopAtAlarms={stopAtAlarms}
          onHint={onHint}
          onGlossary={onGlossary}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function setup(
  settings: ShellSettings = shell(),
  replayEnabled = true,
  hooks: Omit<Hooks, 'replayEnabled'> = {},
) {
  return renderPanel(
    <ShellContext.Provider value={settings}>
      <Host replayEnabled={replayEnabled} {...hooks} />
    </ShellContext.Provider>,
  );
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
      copy.menu.hint,
      copy.menu.glossary,
      copy.menu.replayGuide,
      copy.menu.keys,
      copy.about,
      copy.menu.close,
    ]) {
      expect(within(menu).getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('holds the Help group, then the Settings group, then "Close menu"', async () => {
    const { user } = setup();
    const menu = await openMenu(user);
    const help = within(menu).getByRole('heading', {
      level: 3,
      name: copy.menu.help,
    });
    const settings = within(menu).getByRole('heading', {
      level: 3,
      name: copy.menu.settings,
    });
    const hint = within(menu).getByRole('button', { name: copy.menu.hint });
    const keys = within(menu).getByRole('button', { name: copy.menu.keys });
    const stop = within(menu).getByRole('switch', {
      name: copy.menu.stopAtAlarms,
    });
    const close = within(menu).getByRole('button', { name: copy.menu.close });
    const before = (a: HTMLElement, b: HTMLElement): boolean =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(help, hint)).toBe(true);
    expect(before(hint, keys)).toBe(true);
    expect(before(keys, settings)).toBe(true);
    expect(before(settings, stop)).toBe(true);
    expect(before(stop, close)).toBe(true);
  });

  it('holds Help and Settings in two columns of one wrapper (10.1 fit)', async () => {
    const { user } = setup();
    const menu = await openMenu(user);
    const columns = menu.querySelectorAll<HTMLElement>(
      '.gs-menu-columns > .gs-menu-column',
    );
    expect(columns).toHaveLength(2);
    expect(
      within(columns[0]).getByRole('heading', {
        level: 3,
        name: copy.menu.help,
      }),
    ).toBeInTheDocument();
    expect(
      within(columns[1]).getByRole('heading', {
        level: 3,
        name: copy.menu.settings,
      }),
    ).toBeInTheDocument();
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

  it('Hint closes the menu and calls onHint once; Glossary does the same with onGlossary', async () => {
    const onHint = vi.fn();
    const onGlossary = vi.fn();
    const { user } = setup(shell(), true, { onHint, onGlossary });
    let menu = await openMenu(user);
    await user.click(
      within(menu).getByRole('button', { name: copy.menu.hint }),
    );
    expect(onHint).toHaveBeenCalledTimes(1);
    expect(onGlossary).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();

    menu = await openMenu(user);
    await user.click(
      within(menu).getByRole('button', { name: copy.menu.glossary }),
    );
    expect(onGlossary).toHaveBeenCalledTimes(1);
    expect(onHint).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('the Stop at alarms switch shows its state and dispatches the toggle', async () => {
    const off = setup(shell(), true, { stopAtAlarms: false });
    const menu = await openMenu(off.user);
    const stop = within(menu).getByRole('switch', {
      name: copy.menu.stopAtAlarms,
    });
    expect(stop).toHaveAttribute('aria-checked', 'false');
    await off.user.click(stop);
    expect(off.dispatch).toHaveBeenCalledWith({ type: 'stopAtAlarmsToggled' });
    off.unmount();

    const on = setup(shell(), true, { stopAtAlarms: true });
    const menu2 = await openMenu(on.user);
    expect(
      within(menu2).getByRole('switch', { name: copy.menu.stopAtAlarms }),
    ).toHaveAttribute('aria-checked', 'true');
  });
});

describe('Menu opens its popovers in the room (1.5, D11)', () => {
  it('Hint closes the menu and opens the Hint popover; Escape returns focus to the Menu button', async () => {
    const { user } = await openRoom();
    const button = screen.getByRole('button', { name: copy.room.menu });
    await openFromMenu(user, copy.menu.hint);
    expect(screen.queryByRole('dialog', { name: copy.room.menu })).toBeNull();
    expect(
      screen.getByRole('dialog', { name: copy.hints.heading }),
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button).toHaveFocus();
  });

  it('Glossary closes the menu and opens the Glossary panel; Escape returns focus to the Menu button', async () => {
    const { user } = await openRoom();
    const button = screen.getByRole('button', { name: copy.room.menu });
    await openFromMenu(user, copy.menu.glossary);
    expect(screen.queryByRole('dialog', { name: copy.room.menu })).toBeNull();
    expect(
      screen.getByRole('dialog', { name: copy.glossary.heading }),
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button).toHaveFocus();
  });
});
