import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../copy';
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
