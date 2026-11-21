import { act, screen, within } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it } from 'vitest';
import { LiveRegions } from '../a11y/LiveRegions';
import { Panel } from '../components/Panel';
import { copy } from '../copy';
import { hiddenPinCount, visiblePins } from '../state/selectors';
import type { UiState } from '../state/state';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { renderWithReducer } from '../test-support/render';
import { AlarmLog } from './AlarmLog';
import { EvidenceBoard } from './EvidenceBoard';
import { Scrubber } from './Scrubber';
import { SignalChart } from './charts/SignalChart';

const data = caseDataFor();

function Board({ s }: { s: UiState }): React.JSX.Element {
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <Panel heading={copy.h.board} headingRef={heading}>
      <EvidenceBoard
        pins={visiblePins(s, data.index)}
        hiddenCount={hiddenPinCount(s, data.index)}
        cursor={s.cursor}
        headingRef={heading}
      />
    </Panel>
  );
}

function setup(cursor: number, overrides: Partial<UiState> = {}) {
  return renderWithReducer(
    (s) => (
      <>
        <Scrubber
          cursor={s.cursor}
          hasPrevious={data.index.previousEventT(s.cursor) !== null}
        />
        <SignalChart code="CUR" cursor={s.cursor} index={data.index} />
        <SignalChart code="TMP" cursor={s.cursor} index={data.index} />
        <SignalChart code="SPD" cursor={s.cursor} index={data.index} />
        <AlarmLog cursor={s.cursor} index={data.index} />
        <Board s={s} />
        <LiveRegions polite={s.announce.polite} verdict={s.announce.verdict} />
      </>
    ),
    {
      state: readyState(data, { cursor, maxVisited: cursor, ...overrides }),
      data,
    },
  );
}

const board = (): HTMLElement =>
  screen
    .getByRole('heading', { name: copy.h.board })
    .closest('section') as HTMLElement;

const boardItems = (): HTMLElement[] =>
  within(board()).queryAllByRole('listitem');

describe('EvidenceBoard (13.1, 13.3 to 13.8)', () => {
  it('pins from a Readout and from the Alarm_Log, with aria-pressed and accessible names', async () => {
    const { user } = setup(380);
    const pinSpd = screen.getByRole('button', { name: 'Pin EV-SPD-015620' });
    expect(pinSpd.getAttribute('aria-pressed')).toBe('false');
    await user.click(pinSpd);
    await user.click(screen.getByRole('button', { name: 'Pin EV-ALM-1' }));
    expect(
      screen
        .getAllByRole('button', { name: 'Unpin EV-SPD-015620' })[0]
        ?.getAttribute('aria-pressed'),
    ).toBe('true');
    // Sorted by t then ID: EV-ALM-1 and EV-SPD-015620 are both at 380.
    expect(boardItems().map((li) => li.textContent)).toEqual([
      expect.stringContaining('EV-ALM-1'),
      expect.stringContaining('EV-SPD-015620'),
    ]);
    const first = boardItems()[0] as HTMLElement;
    expect(first.textContent).toContain('01:56:20');
    expect(first.textContent).toContain('The Logbook');
    expect(first.textContent).toContain('Alarm 1: TORQUE WARNING');
  });

  it('unpins from the board, and the Readout control goes back to Pin', async () => {
    const { user } = setup(380);
    await user.click(screen.getByRole('button', { name: 'Pin EV-SPD-015620' }));
    await user.click(
      within(boardItems()[0] as HTMLElement).getByRole('button', {
        name: 'Unpin EV-SPD-015620',
      }),
    );
    expect(boardItems()).toHaveLength(0);
    expect(screen.getByText(copy.board.empty)).toBeDefined();
    expect(
      screen
        .getByRole('button', { name: 'Pin EV-SPD-015620' })
        .getAttribute('aria-pressed'),
    ).toBe('false');
  });

  it('Delete and Backspace unpin the focused item and move focus on', async () => {
    const { user } = setup(380);
    for (const id of ['EV-CUR-015620', 'EV-TMP-015620', 'EV-SPD-015620']) {
      await user.click(screen.getByRole('button', { name: `Pin ${id}` }));
    }
    expect(boardItems()).toHaveLength(3);
    const heading = screen.getByRole('heading', { name: copy.h.board });

    act(() => (boardItems()[0] as HTMLElement).focus());
    await user.keyboard('{Delete}');
    expect(boardItems()).toHaveLength(2);
    expect(document.activeElement).toBe(boardItems()[0]);
    expect(boardItems()[0]?.textContent).toContain('EV-SPD-015620');

    act(() => (boardItems()[1] as HTMLElement).focus());
    await user.keyboard('{Backspace}');
    expect(boardItems()).toHaveLength(1);
    expect(document.activeElement).toBe(boardItems()[0]);

    await user.keyboard('{Delete}');
    expect(boardItems()).toHaveLength(0);
    expect(document.activeElement).toBe(heading);
    expect(heading.getAttribute('tabindex')).toBe('-1');
  });

  it('disables pinning and shows "Board full (64)" at 64 pins', async () => {
    const ids = data.ledger
      .visibleAt(660)
      .filter((e) => e.kind === 'sample' && e.code === 'VIB')
      .slice(0, 64)
      .map((e) => e.id);
    expect(ids).toHaveLength(64);
    setup(660, { pinSet: ids });
    expect(screen.getByText(copy.board.full)).toBeDefined();
    const pin = screen.getByRole('button', { name: 'Pin EV-CUR-020100' });
    expect((pin as HTMLButtonElement).disabled).toBe(true);
    // A pinned control stays usable, so the player can make room.
    const unpin = screen.getAllByRole('button', { name: `Unpin ${ids[0]}` })[0];
    expect((unpin as HTMLButtonElement).disabled).toBe(false);
  });

  it('hides a later pin, announces it without naming it, and restores it when the cursor returns', async () => {
    const { user } = setup(380);
    const later = 'EV-STS-015620-B1';
    await user.click(screen.getByRole('button', { name: `Pin ${later}` }));
    expect(boardItems()).toHaveLength(1);

    const slider = screen.getByRole('slider', { name: copy.scrub.label });
    act(() => slider.focus());
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(slider.getAttribute('aria-valuenow')).toBe('370');

    const notice = copy.hiddenPins(1, '01:56:10');
    expect(notice).toBe('1 pin(s) hidden: later than 01:56:10');
    expect(within(board()).getByText(notice)).toBeDefined();
    expect(boardItems()).toHaveLength(0);
    expect(document.querySelector('[data-live="polite"]')?.textContent).toBe(
      notice,
    );

    // Nothing about the hidden pin is anywhere in the document.
    const text = document.body.textContent ?? '';
    const entry = data.ledger.byId(later);
    expect(entry).toBeDefined();
    expect(text).not.toContain(later);
    expect(text).not.toContain(entry?.summary ?? 'missing');
    expect(text).not.toContain('01:56:20');
    expect(document.body.outerHTML).not.toContain(later);

    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(slider.getAttribute('aria-valuenow')).toBe('380');
    expect(boardItems()).toHaveLength(1);
    expect(boardItems()[0]?.textContent).toContain(later);
    expect(within(board()).queryByText(/pin\(s\) hidden/)).toBeNull();
  });
});
