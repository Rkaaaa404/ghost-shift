import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NOTEBOOK_ID } from '../constants';
import { copy } from '../copy';
import type { EndpointState } from '../state/state';
import { renderPanel } from '../test-support/render';
import { TopBar } from './TopBar';

interface Options {
  objective?: string;
  seanceOffline?: boolean;
  endpoint?: EndpointState;
  notebookOpen?: boolean;
}

function setup(options: Options = {}) {
  const onHint = vi.fn();
  const onGlossary = vi.fn();
  const out = renderPanel(
    <TopBar
      objective={options.objective ?? 'Find what stopped Line 3'}
      seanceOffline={options.seanceOffline ?? true}
      endpoint={options.endpoint ?? 'unknown'}
      notebookOpen={options.notebookOpen ?? false}
      replayEnabled={true}
      stopAtAlarms={false}
      onHint={onHint}
      onGlossary={onGlossary}
    />,
  );
  return { ...out, onHint, onGlossary };
}

describe('TopBar (1.1, 1.2, 1.3, 1.7, 2.1, 2.3)', () => {
  it('is a banner with a visually hidden h1 "Ghost Shift"', () => {
    setup();
    const banner = screen.getByRole('banner');
    const h1 = within(banner).getByRole('heading', { level: 1 });
    expect(h1).toHaveTextContent(copy.appTitle);
    expect(h1).toHaveClass('gs-visually-hidden');
  });

  it('lists the parts in order: objective, label, Notebook, Menu', () => {
    setup();
    const banner = screen.getByRole('banner');
    const order = [
      within(banner).getByRole('group', { name: 'Find what stopped Line 3' }),
      within(banner).getByText(copy.simulated),
      within(banner).getByRole('button', { name: copy.room.notebook }),
      within(banner).getByRole('button', { name: copy.room.menu }),
    ];
    for (let i = 1; i < order.length; i += 1) {
      const before = order[i - 1] as HTMLElement;
      const after = order[i] as HTMLElement;
      expect(
        before.compareDocumentPosition(after) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        `part ${i}`,
      ).toBeTruthy();
    }
  });

  it('holds exactly two buttons, Notebook then Menu, and no Hint or Glossary button', () => {
    setup();
    const buttons = within(screen.getByRole('banner')).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual([
      copy.room.notebook,
      copy.room.menu,
    ]);
    expect(
      screen.queryByRole('button', { name: copy.menu.hint }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: copy.menu.glossary }),
    ).not.toBeInTheDocument();
  });

  it('shows "Simulated incident" as visible text with the notebook open or closed', () => {
    const closed = setup({ notebookOpen: false });
    expect(screen.getByText(copy.simulated)).toBeVisible();
    closed.unmount();
    setup({ notebookOpen: true });
    expect(screen.getByText(copy.simulated)).toBeVisible();
  });

  it('shows the séance-unreachable text while the séance is on and the endpoint is not reachable', () => {
    const states: Array<[boolean, EndpointState, boolean]> = [
      [false, 'unavailable', true],
      [false, 'unknown', true],
      [false, 'available', false],
      [true, 'unavailable', false],
    ];
    for (const [offline, endpoint, shown] of states) {
      const out = setup({ seanceOffline: offline, endpoint });
      const found = screen.queryByText(copy.seance.unreachable);
      expect(found !== null, `${String(offline)} ${endpoint}`).toBe(shown);
      out.unmount();
    }
  });

  it('shows one Narrator_Status text: offline, live, or unreachable (1.2)', () => {
    const cases: Array<[boolean, EndpointState, string]> = [
      [true, 'available', copy.room.narrator.offline],
      [true, 'unavailable', copy.room.narrator.offline],
      [false, 'available', copy.room.narrator.live],
      [false, 'unavailable', copy.room.narrator.unreachable],
    ];
    for (const [offline, endpoint, text] of cases) {
      const out = setup({ seanceOffline: offline, endpoint });
      const status = within(screen.getByRole('banner')).getByText(text);
      expect(status.tagName).toBe('SPAN');
      expect(status.closest('button')).toBeNull();
      out.unmount();
    }
  });

  it('exposes aria-expanded and aria-controls on the Notebook button, and toggles it', async () => {
    const closed = setup({ notebookOpen: false });
    const button = screen.getByRole('button', { name: copy.room.notebook });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('aria-controls', NOTEBOOK_ID);
    await closed.user.click(button);
    expect(closed.dispatch).toHaveBeenCalledWith({ type: 'notebookOpened' });
    closed.unmount();

    const open = setup({ notebookOpen: true });
    const openButton = screen.getByRole('button', {
      name: copy.room.notebook,
    });
    expect(openButton).toHaveAttribute('aria-expanded', 'true');
    await open.user.click(openButton);
    expect(open.dispatch).toHaveBeenCalledWith({ type: 'notebookClosed' });
  });

  it('opens the Menu from its button with aria-expanded', async () => {
    const { user } = setup();
    const button = screen.getByRole('button', { name: copy.room.menu });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog', { name: copy.room.menu })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
  });
});
