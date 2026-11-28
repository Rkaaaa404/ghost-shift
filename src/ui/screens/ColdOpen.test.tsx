import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../copy';
import { ColdOpen } from './ColdOpen';

function mockReducedMotion(matches: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

afterEach(() => {
  Reflect.deleteProperty(window, 'matchMedia');
});

describe('ColdOpen (3.1, 3.2, 3.5, 3.6)', () => {
  it('shows the alarm, the stop line, the title and the hook, with no Simulated label', () => {
    render(<ColdOpen onOpen={() => undefined} />);
    expect(screen.getByText('ALARM')).toBeVisible();
    expect(screen.getByText('Line 3 stopped 02:00:05')).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'The 2:00 AM Line Stop' }),
    ).toBeVisible();
    expect(screen.getByText(copy.coldOpen.hook)).toBeVisible();
    expect(screen.queryByText(/Simulated incident/)).toBeNull();
  });

  it('shows the hook as static text between the title and the open button', () => {
    render(<ColdOpen onOpen={() => undefined} />);
    const hook = screen.getByText(copy.coldOpen.hook);
    expect(hook.tagName).toBe('P');
    expect(hook).toHaveClass('gs-cold-open-hook');
    const title = screen.getByRole('heading', { level: 1 });
    const open = screen.getByRole('button', { name: copy.coldOpen.open });
    expect(
      title.compareDocumentPosition(hook) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      hook.compareDocumentPosition(open) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('focuses the "Open the case file" button', () => {
    render(<ColdOpen onOpen={() => undefined} />);
    expect(
      screen.getByRole('button', { name: 'Open the case file' }),
    ).toHaveFocus();
  });

  it('is dismissed at once by a click', async () => {
    const onOpen = vi.fn();
    render(<ColdOpen onOpen={onOpen} />);
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Open the case file' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Enter', '{Enter}'],
    ['Space', ' '],
    ['Escape', '{Escape}'],
  ])('is dismissed at once by %s', async (_name, keys) => {
    const onOpen = vi.fn();
    render(<ColdOpen onOpen={onOpen} />);
    await userEvent.setup().keyboard(keys);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('is dismissed by a key even when the button has lost focus', async () => {
    const onOpen = vi.fn();
    render(<ColdOpen onOpen={onOpen} />);
    (document.activeElement as HTMLElement).blur();
    await userEvent.setup().keyboard('{Escape}');
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('ignores other keys', async () => {
    const onOpen = vi.fn();
    render(<ColdOpen onOpen={onOpen} />);
    await userEvent.setup().keyboard('a{ArrowRight}{Tab}');
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('stops listening once it is unmounted', async () => {
    const onOpen = vi.fn();
    const { unmount } = render(<ColdOpen onOpen={onOpen} />);
    unmount();
    await userEvent.setup().keyboard('{Escape}');
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('shows no time other than 02:00:05 and no ledger-derived value', () => {
    const { container } = render(<ColdOpen onOpen={() => undefined} />);
    const text = container.textContent ?? '';
    const times = text.match(/\d{2}:\d{2}:\d{2}/g) ?? [];
    expect(times).toEqual(['02:00:05']);
    expect(text).not.toMatch(/EV-/);
    expect(text).not.toMatch(/rpm|°C|mm\/s/);
  });

  it('animates the beacon, and holds it static under reduced motion', () => {
    mockReducedMotion(false);
    const { container, unmount } = render(
      <ColdOpen onOpen={() => undefined} />,
    );
    expect(container.querySelector('.gs-beacon')).toHaveAttribute(
      'data-motion',
      'full',
    );
    unmount();
    mockReducedMotion(true);
    const reduced = render(<ColdOpen onOpen={() => undefined} />);
    expect(reduced.container.querySelector('.gs-beacon')).toHaveAttribute(
      'data-motion',
      'reduced',
    );
  });

  it('hides the beacon icon from assistive technology and keeps the ALARM text', () => {
    const { container } = render(<ColdOpen onOpen={() => undefined} />);
    expect(container.querySelector('.gs-beacon')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(screen.getByText('ALARM')).toBeInTheDocument();
  });
});
