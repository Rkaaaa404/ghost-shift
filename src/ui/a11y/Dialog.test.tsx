import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Dialog } from './Dialog';

function Harness(): React.JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open it</button>
      {open ? (
        <Dialog title="Evidence EV-1" onClose={() => setOpen(false)}>
          <button>First</button>
          <button>Middle</button>
          <button onClick={() => setOpen(false)}>Close</button>
        </Dialog>
      ) : null}
    </>
  );
}

const button = (name: string): HTMLElement =>
  screen.getByRole('button', { name });

describe('Dialog', () => {
  it('has the dialog role, a name, and focus on its heading when it opens', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(button('Open it'));
    const dialog = screen.getByRole('dialog', { name: 'Evidence EV-1' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(
      screen.getByRole('heading', { name: 'Evidence EV-1' }),
    ).toHaveFocus();
  });

  it('cycles Tab and Shift+Tab inside the dialog', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(button('Open it'));
    await user.tab();
    expect(button('First')).toHaveFocus();
    await user.tab();
    expect(button('Middle')).toHaveFocus();
    await user.tab();
    expect(button('Close')).toHaveFocus();
    await user.tab();
    expect(button('First')).toHaveFocus();
    await user.tab({ shift: true });
    expect(button('Close')).toHaveFocus();
    await user.tab({ shift: true });
    await user.tab({ shift: true });
    expect(button('First')).toHaveFocus();
    await user.tab({ shift: true });
    expect(button('Close')).toHaveFocus();
  });

  it('wraps Shift+Tab from the heading to the last control', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(button('Open it'));
    await user.tab({ shift: true });
    expect(button('Close')).toHaveFocus();
  });

  it('closes on Escape and returns focus to the opener', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(button('Open it'));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button('Open it')).toHaveFocus();
  });

  it('returns focus to the opener when closed with its own button', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(button('Open it'));
    await user.click(button('Close'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button('Open it')).toHaveFocus();
  });

  it('keeps focus on the heading when the dialog has no controls', async () => {
    const user = userEvent.setup();
    render(
      <Dialog title="Empty" onClose={() => undefined}>
        <p>Nothing to press.</p>
      </Dialog>,
    );
    await user.tab();
    expect(screen.getByRole('heading', { name: 'Empty' })).toHaveFocus();
  });
});
