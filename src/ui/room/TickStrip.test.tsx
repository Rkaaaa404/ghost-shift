import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { renderWithReducer } from '../test-support/render';
import type { UiState } from '../state/state';
import { TickStrip } from './TickStrip';

const data = caseDataFor();

function setup(cursor: number, extra: Partial<UiState> = {}) {
  const out = renderWithReducer(
    (s: UiState) => (
      <>
        <TickStrip cursor={s.cursor} index={data.index} />
        <output data-testid="cursor">{s.cursor}</output>
        <output data-testid="status">{s.playback.status}</output>
      </>
    ),
    {
      state: readyState(data, {
        cursor,
        maxVisited: Math.max(660, cursor),
        ...extra,
      }),
      data,
    },
  );
  const ticks = (): HTMLElement[] =>
    within(
      screen.getByRole('toolbar', { name: 'Alarms so far' }),
    ).queryAllByRole('button');
  return { ...out, ticks };
}

describe('TickStrip (7.1 to 7.7)', () => {
  it('has no marker before the first alarm (379)', () => {
    const { ticks } = setup(379);
    expect(ticks()).toHaveLength(0);
  });

  it('shows one marker for ALM-1 at 380', () => {
    const { ticks } = setup(380);
    expect(ticks()).toHaveLength(1);
    const [t] = ticks();
    expect(t?.textContent).toContain('ALM-1');
    expect(t?.getAttribute('aria-label')).toMatch(/^01:56:20: /);
    expect(parseFloat(t?.style.left ?? '')).toBeCloseTo((380 / 900) * 100, 2);
  });

  it('groups ALM-2 and ALM-3 at 605', () => {
    const { ticks } = setup(605);
    const all = ticks();
    expect(all).toHaveLength(2);
    expect(all[0]?.textContent).toContain('ALM-1');
    expect(all[1]?.textContent).toContain('ALM-2, ALM-3');
    expect(all[1]?.getAttribute('aria-label')).toMatch(/^02:00:05: .+, .+/);
  });

  it('is one tab stop and moves with arrows', async () => {
    const { user, ticks } = setup(605);
    const [a, b] = ticks();
    expect(a).toHaveAttribute('tabindex', '0');
    expect(b).toHaveAttribute('tabindex', '-1');
    a?.focus();
    await user.keyboard('{ArrowRight}');
    expect(b).toHaveFocus();
    expect(b).toHaveAttribute('tabindex', '0');
    await user.keyboard('{ArrowRight}');
    expect(a).toHaveFocus();
    await user.keyboard('{End}');
    expect(b).toHaveFocus();
    await user.keyboard('{Home}');
    expect(a).toHaveFocus();
  });

  it('activation pauses playback and jumps to the alarm time', async () => {
    const { user, ticks } = setup(605, {
      playback: { status: 'playing', speed: 1, stopAtAlarms: false },
    });
    const [a] = ticks();
    if (a === undefined) throw new Error('no tick');
    await user.click(a);
    expect(screen.getByTestId('cursor').textContent).toBe('380');
    expect(screen.getByTestId('status').textContent).toBe('paused');
  });
});

describe('TickStrip shift notes (Should 30.3)', () => {
  const noteTicks = (): HTMLElement[] =>
    within(
      screen.getByRole('toolbar', { name: 'Shift notes so far' }),
    ).queryAllByRole('button');

  it('has no note row before the first note on the tape (339)', () => {
    setup(339);
    expect(screen.queryByRole('toolbar', { name: 'Shift notes so far' })).toBe(
      null,
    );
  });

  it('marks NOTE-2 at 340 with a diamond, a label and a time, and never the note from before the shift', () => {
    setup(340);
    const [only, ...rest] = noteTicks();
    expect(rest).toHaveLength(0);
    expect(only?.textContent).toContain('◆');
    expect(only?.textContent).toContain('NOTE-2');
    expect(only?.textContent).not.toContain('NOTE-1');
    expect(only?.getAttribute('aria-label')).toMatch(/^01:55:40: /);
    expect(parseFloat(only?.style.left ?? '')).toBeCloseTo(
      (340 / 900) * 100,
      2,
    );
  });

  it('adds NOTE-3 at 660 and keeps the alarm row unchanged', () => {
    const { ticks } = setup(660);
    expect(noteTicks().map((b) => b.textContent)).toEqual([
      '◆ NOTE-2',
      '◆ NOTE-3',
    ]);
    expect(ticks().map((b) => b.textContent)).toEqual([
      '▲ ALM-1',
      '▲ ALM-2, ALM-3',
    ]);
  });

  it('jumps back to the note time and pauses', async () => {
    const { user } = setup(660, {
      playback: { status: 'playing', speed: 1, stopAtAlarms: false },
    });
    await user.click(noteTicks()[0] as HTMLElement);
    expect(screen.getByTestId('cursor').textContent).toBe('340');
    expect(screen.getByTestId('status').textContent).toBe('paused');
  });

  it('is its own tab stop with arrow keys', async () => {
    const { user } = setup(660);
    const [a, b] = noteTicks();
    expect(a).toHaveAttribute('tabindex', '0');
    expect(b).toHaveAttribute('tabindex', '-1');
    a?.focus();
    await user.keyboard('{ArrowRight}');
    expect(b).toHaveFocus();
  });
});
