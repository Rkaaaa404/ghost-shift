import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Popover } from './Popover';

function Harness({
  outerKeys = false,
}: {
  outerKeys?: boolean;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [outer, setOuter] = useState(true);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open it</button>
      {outer ? (
        <section
          aria-label="Outer layer"
          onKeyDown={(e) => {
            if (outerKeys && e.key === 'Escape') setOuter(false);
          }}
        >
          {open ? (
            <Popover title="Term" onClose={() => setOpen(false)}>
              <button>Inside</button>
            </Popover>
          ) : null}
        </section>
      ) : null}
      <button>After</button>
    </>
  );
}

describe('Popover', () => {
  it('is a non-modal dialog with a name, and focus moves in', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Open it' }));
    const dialog = screen.getByRole('dialog', { name: 'Term' });
    expect(dialog).toHaveAttribute('aria-modal', 'false');
    expect(screen.getByRole('heading', { name: 'Term' })).toHaveFocus();
  });

  it('returns focus to the opener on close and on Escape', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open it' });
    await user.click(opener);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });

  it('Escape closes only the innermost layer', async () => {
    const user = userEvent.setup();
    render(<Harness outerKeys />);
    await user.click(screen.getByRole('button', { name: 'Open it' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('region', { name: 'Outer layer' })).toBeTruthy();
  });

  it('does not trap Tab', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Open it' }));
    await user.tab();
    expect(screen.getByRole('button', { name: 'Inside' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});
