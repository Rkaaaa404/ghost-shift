import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import { useDispatch } from '../state/context';
import type { UiState } from '../state/state';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { renderWithReducer } from '../test-support/render';
import { Notebook } from './Notebook';

const data = caseDataFor();
const PINS = ['EV-SPD-015610', 'EV-SPD-015611'] as unknown as UiState['pinSet'];

function Opener(): React.JSX.Element {
  const dispatch = useDispatch();
  return (
    <button type="button" onClick={() => dispatch({ type: 'notebookOpened' })}>
      Open notebook
    </button>
  );
}

function setup(
  extra: Partial<UiState> = {},
  caseData: CaseData = data,
  moveFocus = true,
) {
  const ask = vi.fn();
  const onAskMachine = vi.fn();
  const out = renderWithReducer(
    (s: UiState) => (
      <>
        <Opener />
        <Notebook
          state={s}
          data={caseData}
          ask={ask}
          onAskMachine={onAskMachine}
          moveFocus={moveFocus}
        />
        <output data-testid="page">{s.notebook.page}</output>
      </>
    ),
    { state: readyState(caseData, { cursor: 660, ...extra }), data: caseData },
  );
  return { ...out, ask, onAskMachine };
}

const tab = (name: string | RegExp): HTMLElement =>
  screen.getByRole('tab', { name });
const page = (): string => screen.getByTestId('page').textContent ?? '';

describe('Notebook (8.3 to 8.9)', () => {
  it('renders nothing while closed', () => {
    setup();
    expect(screen.queryByRole('region', { name: 'Notebook' })).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
  });

  it('opens on the Machines page with four tabs and labels with counts', async () => {
    const { user } = setup({
      pinSet: PINS,
    });
    await user.click(screen.getByRole('button', { name: 'Open notebook' }));
    const names = screen.getAllByRole('tab').map((t) => t.textContent);
    expect(names).toEqual([
      'Machines',
      'Witnesses: The Drive',
      'Clues (2)',
      'Accuse',
    ]);
    expect(tab('Machines')).toHaveAttribute('aria-selected', 'true');
    expect(tab('Machines')).toHaveClass('gs-tab-selected');
    expect(tab('Accuse')).toHaveAttribute('aria-selected', 'false');
    expect(
      screen.getByRole('heading', {
        name: copy.notebook.pageHeadings.machines,
      }),
    ).toBeInTheDocument();
  });

  it('counts only visible pins in the Clues tab', async () => {
    const { user } = setup({
      cursor: 300,
      maxVisited: 660,
      pinSet: PINS,
    });
    await user.click(screen.getByRole('button', { name: 'Open notebook' }));
    // 15611 (t = 371) is later than 300, and so is 15610 (t = 370).
    expect(screen.getByRole('tab', { name: 'Clues (0)' })).toBeInTheDocument();
  });

  it('has one tabpanel with only the active Page', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Open notebook' }));
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Machines');
    await user.click(tab('Accuse'));
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Accuse');
    expect(
      screen.queryByRole('heading', {
        name: copy.notebook.pageHeadings.machines,
      }),
    ).toBeNull();
    expect(
      screen.getByRole('heading', {
        name: copy.notebook.pageHeadings.accuse,
        level: 2,
      }),
    ).toBeInTheDocument();
  });

  it('moves with arrows, Home and End, and selection follows focus', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Open notebook' }));
    expect(tab('Machines')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(tab(/^Witnesses/)).toHaveFocus();
    expect(page()).toBe('witnesses');
    await user.keyboard('{End}');
    expect(tab('Accuse')).toHaveFocus();
    expect(page()).toBe('accuse');
    await user.keyboard('{ArrowRight}');
    expect(tab('Machines')).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(tab('Accuse')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(tab('Machines')).toHaveFocus();
    expect(page()).toBe('machines');
  });

  it('uses a roving tabindex: only the selected tab is a tab stop', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Open notebook' }));
    await user.click(tab('Accuse'));
    const stops = screen
      .getAllByRole('tab')
      .filter((t) => t.getAttribute('tabindex') === '0');
    expect(stops).toEqual([tab('Accuse')]);
  });

  it('opens on the last active page after the first open', async () => {
    const { user } = setup();
    const open = screen.getByRole('button', { name: 'Open notebook' });
    await user.click(open);
    expect(page()).toBe('machines');
    await user.click(tab(/^Clues/));
    await user.click(screen.getByRole('button', { name: copy.notebook.close }));
    expect(screen.queryByRole('tablist')).toBeNull();
    await user.click(open);
    expect(page()).toBe('clues');
    expect(tab(/^Clues/)).toHaveAttribute('aria-selected', 'true');
  });

  it('moves focus to the active tab on open and back to the opener on Close', async () => {
    const { user } = setup();
    const open = screen.getByRole('button', { name: 'Open notebook' });
    await user.click(open);
    expect(tab('Machines')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: copy.notebook.close }));
    expect(open).toHaveFocus();
  });

  it('closes on Escape and returns focus to the opener', async () => {
    const { user } = setup();
    const open = screen.getByRole('button', { name: 'Open notebook' });
    await user.click(open);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(open).toHaveFocus();
  });

  it('Escape in an open term popover closes only the popover', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Open notebook' }));
    await user.click(
      screen.getAllByRole('button', { name: /^What is /i })[0] as HTMLElement,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('tablist')).toBeInTheDocument();
  });

  it('does not move focus when moveFocus is off', async () => {
    const { user } = setup({}, data, false);
    const open = screen.getByRole('button', { name: 'Open notebook' });
    await user.click(open);
    expect(open).toHaveFocus();
  });

  it('wraps the existing panels on every page, with panel headings at level 3', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Open notebook' }));
    await user.click(tab(/^Witnesses/));
    expect(
      screen.getByRole('heading', { name: copy.h.witnesses, level: 3 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: copy.h.testimony, level: 3 }),
    ).toBeInTheDocument();
    await user.click(tab(/^Clues/));
    expect(
      screen.getByRole('heading', { name: copy.h.board, level: 3 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: copy.h.alarmLog, level: 3 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: copy.h.notes, level: 3 }),
    ).toBeInTheDocument();
    await user.click(tab('Accuse'));
    // The Incident_Report panel (task 8.7) is "Incident report", like the page.
    for (const h of [
      copy.notebook.pageHeadings.accuse,
      copy.h.verdict,
      copy.h.coroner,
    ]) {
      expect(
        screen.getByRole('heading', { name: h, level: 3 }),
      ).toBeInTheDocument();
    }
    expect(
      within(screen.getByRole('tabpanel')).getAllByRole('button', {
        name: copy.accuse.button,
      }),
    ).toHaveLength(1);
  });

  it('shows the panel error for a page that throws and keeps the tabs working', async () => {
    const broken: CaseData = {
      ...data,
      index: {
        ...data.index,
        sampleAt: () => {
          throw new Error('boom');
        },
      },
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = setup({}, broken);
    await user.click(screen.getByRole('button', { name: 'Open notebook' }));
    expect(screen.getByText(copy.panelError)).toBeInTheDocument();
    await user.click(tab('Accuse'));
    expect(screen.queryByText(copy.panelError)).toBeNull();
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    spy.mockRestore();
  });
});
