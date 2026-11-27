import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../copy';
import { openFromMenu, openMenu, openRoom } from '../test-support/room';
import { GlossaryPanel } from './GlossaryPanel';
import { TermButton } from './TermButton';

describe('TermButton (17.5, 17.7, 22.7)', () => {
  it('shows a "?" with the accessible name "What is {term}?"', () => {
    render(<TermButton term="rpm" />);
    const button = screen.getByRole('button', { name: 'What is rpm?' });
    expect(button.textContent).toBe('?');
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('has a 24 px minimum size in the stylesheet', () => {
    render(<TermButton term="rpm" />);
    const button = screen.getByRole('button', { name: 'What is rpm?' });
    expect(button).toHaveClass('gs-term-button');
    const css = readFileSync(
      join(process.cwd(), 'src/ui/theme/app.css'),
      'utf8',
    );
    const rule = /\.gs-term-button\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/min-width:\s*24px/);
    expect(rule).toMatch(/min-height:\s*24px/);
  });

  it('opens that one entry by click, moves focus in and back on close', async () => {
    const user = userEvent.setup();
    render(<TermButton term="rpm" />);
    const button = screen.getByRole('button', { name: 'What is rpm?' });
    await user.click(button);
    const dialog = screen.getByRole('dialog', { name: 'rpm' });
    expect(dialog).toHaveTextContent(
      copy.glossary.entries.find((e) => e.term === 'rpm')?.explanation ?? '?',
    );
    expect(screen.getByRole('heading', { name: 'rpm' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: copy.glossary.close }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button).toHaveFocus();
  });

  it('opens by keyboard and closes on Escape', async () => {
    const user = userEvent.setup();
    render(<TermButton term="PLC" />);
    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog', { name: 'PLC' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'What is PLC?' })).toHaveFocus();
  });

  it('does not open on hover alone', async () => {
    const user = userEvent.setup();
    render(<TermButton term="rpm" />);
    await user.hover(screen.getByRole('button', { name: 'What is rpm?' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders nothing for a term the glossary does not hold', () => {
    const { container } = render(<TermButton term="nothing like this" />);
    expect(container.textContent).toBe('');
  });
});

const REQUIRED_TERMS = [
  'rpm',
  'motor current',
  'torque warning',
  'winding temperature',
  'vibration',
  'PLC',
  'status bits',
  'Modbus register',
  'historian',
  'e-stop',
  'thermal trip',
  'normal band',
  'latched and not acknowledged',
  'wire tap',
  'evidence ID',
];

describe('GlossaryPanel (17.1, 17.3)', () => {
  it('lists all 15 entries, each with its explanation', () => {
    render(<GlossaryPanel onClose={() => undefined} />);
    const dialog = screen.getByRole('dialog', { name: copy.glossary.heading });
    const terms = [...dialog.querySelectorAll('dt')].map(
      (el) => el.textContent,
    );
    expect(terms).toEqual(REQUIRED_TERMS);
    expect(dialog.querySelectorAll('dd')).toHaveLength(15);
    for (const entry of copy.glossary.entries) {
      expect(dialog).toHaveTextContent(entry.explanation);
    }
  });

  it('is the same at every time: it takes no Cursor, and names no hypothesis, evidence ID or case time', () => {
    render(<GlossaryPanel onClose={() => undefined} />);
    const text = screen.getByRole('dialog').textContent ?? '';
    for (const label of Object.values(copy.hyp)) {
      expect(text.toLowerCase()).not.toContain(label.toLowerCase());
    }
    expect(text).not.toMatch(/H[123]-|\bEV-[A-Z]+-\d|\d\d:\d\d:\d\d/);
    expect(text).not.toMatch(/jam|jammed|bearing seized|overheated/i);
  });
});

describe('Glossary in the Menu (17.4, 17.5)', () => {
  it('opens the panel with focus inside it, and Escape closes it with focus back on the Menu button', async () => {
    const { user } = await openRoom();
    const menuButton = screen.getByRole('button', { name: copy.room.menu });
    await openFromMenu(user, copy.menu.glossary);
    const dialog = screen.getByRole('dialog', { name: copy.glossary.heading });
    expect(dialog.contains(document.activeElement)).toBe(true);
    // It sits in the tab order right after the Top_Bar.
    expect(screen.getByRole('banner').nextElementSibling).toBe(dialog);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(menuButton).toHaveFocus();
  });

  it('closes with its close button and returns focus to the Menu button', async () => {
    const { user } = await openRoom();
    const menuButton = screen.getByRole('button', { name: copy.room.menu });
    await openFromMenu(user, copy.menu.glossary);
    await user.click(screen.getByRole('button', { name: copy.glossary.close }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(menuButton).toHaveFocus();
  });

  it('opens by keyboard, and never by hover alone', async () => {
    const { user } = await openRoom();
    const menu = await openMenu(user);
    const item = within(menu).getByRole('button', { name: copy.menu.glossary });
    await user.hover(item);
    expect(
      screen.queryByRole('dialog', { name: copy.glossary.heading }),
    ).toBeNull();
    item.focus();
    await user.keyboard('{Enter}');
    expect(
      screen.getByRole('dialog', { name: copy.glossary.heading }),
    ).toBeTruthy();
  });

  it('Escape in the open Notebook closes the panel first, and leaves the Notebook open (D20)', async () => {
    const { user } = await openRoom();
    await user.click(screen.getByRole('button', { name: copy.room.notebook }));
    await openFromMenu(user, copy.menu.glossary);
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('dialog', { name: copy.glossary.heading }),
    ).toBeNull();
    expect(
      screen.getByRole('region', { name: copy.room.notebook }),
    ).toBeTruthy();
  });

  it('keeps the panel off the deck: it is limited by the deck height', () => {
    const css = readFileSync(
      join(process.cwd(), 'src/ui/theme/app.css'),
      'utf8',
    );
    const rule = /\.gs-popover\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(
      /max-height:\s*calc\(100dvh - 48px - var\(--gs-deck-height/,
    );
  });
});
