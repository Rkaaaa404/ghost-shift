import { act, screen, within } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { check, narrate } from '../../engine';
import { LiveRegions } from '../a11y/LiveRegions';
import { Panel } from '../components/Panel';
import { copy } from '../copy';
import { hiddenPinCount, visiblePins } from '../state/selectors';
import type { UiState } from '../state/state';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { createFakeFetch } from '../test-support/fake-fetch';
import {
  accuse,
  openPage,
  openRoom,
  openWitness,
  pin,
  scrubTo,
  section,
  sheet,
} from '../test-support/room';
import { renderWithReducer } from '../test-support/render';
import { AlarmLog } from './AlarmLog';
import { EvidenceBoard } from './EvidenceBoard';
import { Scrubber } from './Scrubber';
import { SignalChart } from './charts/SignalChart';

// Spies around the real checker and narrator, to see exactly what the UI passes them.
vi.mock('../../engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../engine')>();
  return {
    ...actual,
    check: vi.fn(actual.check),
    narrate: vi.fn(actual.narrate),
  };
});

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
        <Scrubber cursor={s.cursor} />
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

/** The evidence ID on a board item. */
const idOf = (li: HTMLElement): string =>
  /EV-[A-Z]+-[\w-]+/.exec(li.textContent ?? '')?.[0] ?? 'missing';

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
    // The first out-of-band pin fills "First change"; the alarm goes to the Supporting_List.
    expect(boardItems().map(idOf)).toEqual(['EV-SPD-015620', 'EV-ALM-1']);
    const alarm = boardItems()[1] as HTMLElement;
    expect(alarm.textContent).toContain('01:56:20');
    expect(alarm.textContent).toContain('The Logbook');
    expect(alarm.textContent).toContain('Alarm 1: TORQUE WARNING');
    // Order (12.2): witness name, time, summary, then the ID.
    const text = alarm.textContent ?? '';
    const at = [
      'The Logbook',
      '01:56:20',
      'Alarm 1: TORQUE WARNING',
      'EV-ALM-1',
    ].map((part) => text.indexOf(part));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('is headed "Pinned clues"', () => {
    setup(380);
    expect(copy.h.board).toBe('Pinned clues');
    expect(screen.getByRole('heading', { name: 'Pinned clues' })).toBeDefined();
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
    for (const prompt of copy.proof.empty) {
      expect(screen.getByText(prompt)).toBeDefined();
    }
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
    const [a, b, c] = boardItems().map(idOf);
    const itemById = (id: string | undefined): HTMLElement =>
      boardItems().find((li) => idOf(li) === id) as HTMLElement;

    act(() => itemById(a).focus());
    await user.keyboard('{Delete}');
    expect(boardItems()).toHaveLength(2);
    expect(document.activeElement).toBe(itemById(b));

    act(() => itemById(c).focus());
    await user.keyboard('{Backspace}');
    expect(boardItems()).toHaveLength(1);
    expect(document.activeElement).toBe(itemById(b));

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

  it('accuses and asks with no hidden pin, then restores the pin when the cursor returns (11.12, 13.6, 13.11, 14.2)', async () => {
    const later = 'EV-STS-015620-B1';
    const f = createFakeFetch(
      { kind: 'reply', status: 405, body: { error: 'Method not allowed' } },
      { kind: 'reply', status: 500, body: { error: 'down' } },
    );
    const { user } = await openRoom({ offline: false, fetch: f });
    await scrubTo(user, 380);
    await pin(user, later);
    await scrubTo(user, 370);
    await openPage(user, 'accuse');
    const accusePanel = section(copy.notebook.pageHeadings.accuse);
    expect(
      within(accusePanel).getByText('Evidence attached: 0 pin(s)'),
    ).toBeDefined();
    expect(accusePanel.textContent).not.toContain(later);

    vi.mocked(check).mockClear();
    await accuse(user, 'Conveyor jammed');
    const calls = vi.mocked(check).mock.calls;
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[1]).toEqual({
      hypothesis: 'H3-jam',
      pins: [],
      cursor: 370,
    });
    const stored = vi.mocked(check).mock.results[0]?.value as ReturnType<
      typeof check
    >;
    expect(stored.ok && stored.value.pins).toEqual([]);

    vi.mocked(narrate).mockClear();
    const callsBefore = f.calls.length;
    await openWitness(user, 'belt');
    await within(sheet('belt')).findByText(
      copy.conversation.askedAt('01:56:10'),
    );
    const posted = f.calls.slice(callsBefore).find((c) => c.method === 'POST');
    expect(posted).toBeDefined();
    const body = JSON.parse(posted?.body ?? '{}') as {
      pins: string[];
      accusation?: { pins: string[]; cursor: number };
    };
    expect(body.pins).toEqual([]);
    expect(body.accusation).toEqual({
      hypothesis: 'H3-jam',
      pins: [],
      cursor: 370,
    });
    expect(posted?.body).not.toContain(later);
    const narrateCalls = vi.mocked(narrate).mock.calls;
    expect(narrateCalls).toHaveLength(1);
    expect(narrateCalls[0]?.[0].pins).toEqual([]);
    expect(JSON.stringify(narrateCalls[0]?.[0])).not.toContain(later);
    expect(document.body.outerHTML).not.toContain(later);

    await scrubTo(user, 380);
    await openPage(user, 'clues');
    expect(boardItems()).toHaveLength(1);
    expect(boardItems()[0]?.textContent).toContain(later);
    await openPage(user, 'accuse');
    expect(
      within(section(copy.notebook.pageHeadings.accuse)).getByText(
        'Evidence attached: 1 pin(s)',
      ),
    ).toBeDefined();
  });
});
