import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HYPOTHESIS_IDS, check } from '../../engine';
import { copy } from '../copy';
import { visiblePins } from '../state/selectors';
import type { UiState } from '../state/state';
import {
  applyActions,
  caseDataFor,
  readyState,
} from '../test-support/arbitraries';
import { renderWithReducer } from '../test-support/render';
import { AccusePage } from './AccusePage';

// A spy around the real checker, to see the pins that reach check().
vi.mock('../../engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../engine')>();
  return { ...actual, check: vi.fn(actual.check) };
});

const data = caseDataFor();
const SOLVING = ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'];
const MOTOR = copy.hyp['H1-motor-thermal'];
const JAM = copy.hyp['H3-jam'];

function setup(state: UiState) {
  return renderWithReducer(
    (s) => <AccusePage state={s} pins={visiblePins(s, data.index)} />,
    { state, data },
  );
}

const pinnedAt = (cursor: number, ids: readonly string[]): UiState =>
  applyActions(
    readyState(data, { cursor: 380, maxVisited: 660 }),
    ...ids.map((id) => ({ type: 'pin' as const, id })),
    { type: 'cursorSet', t: cursor },
  );

const panel = (name: string): HTMLElement =>
  screen
    .getByRole('heading', { name, level: 3 })
    .closest('section') as HTMLElement;

/** The option whose accessible name is the cause label. */
const radioFor = (label: string): HTMLElement =>
  screen.getByRole('radio', { name: label });

describe('AccusePage (13.1 to 13.7)', () => {
  it("shows the two acts, the verdict and the coroner's report in order", () => {
    setup(readyState(data, { cursor: 660 }));
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent),
    ).toEqual([
      copy.notebook.pageHeadings.accuse,
      copy.accuse.act1,
      copy.accuse.act2,
      copy.h.verdict,
      copy.h.coroner,
    ]);
    for (const name of [copy.h.verdict, copy.h.coroner]) {
      expect(within(panel(name)).queryByText(/Simulated incident/)).toBeNull();
    }
    expect(
      screen.getAllByRole('button', { name: copy.accuse.button }),
    ).toHaveLength(1);
  });

  it('asks "What stopped Line 3?" with a Cause_Line under each hypothesis, in the fixed order', () => {
    setup(readyState(data, { cursor: 660 }));
    const group = screen.getByRole('radiogroup', {
      name: 'What stopped Line 3?',
    });
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(HYPOTHESIS_IDS.length);
    HYPOTHESIS_IDS.forEach((h, i) => {
      const radio = radios[i] as HTMLElement;
      expect(radio).toHaveAccessibleName(copy.hyp[h]);
      expect(radio).toHaveAttribute('aria-describedby');
      const tag = h === 'H1-motor-thermal' ? `${copy.accuse.coverStory}. ` : '';
      expect(radio).toHaveAccessibleDescription(
        `${tag}${copy.accuse.expectLabel}: ${copy.causeLine[h]}`,
      );
    });
  });

  it('tags the motor-heat cause "Night shift\'s claim" before any verdict', () => {
    setup(readyState(data, { cursor: 660 }));
    const motor = radioFor(MOTOR);
    expect(motor.querySelector('.gs-radio-tag')?.textContent).toBe(
      copy.accuse.coverStory,
    );
    expect(radioFor(JAM).querySelector('.gs-radio-tag')).toBeNull();
  });

  it('marks the motor-heat cause "✕ Disproved" after its contradicted verdict', async () => {
    const { user } = setup(readyState(data, { cursor: 660 }));
    await user.click(radioFor(MOTOR));
    await user.click(screen.getByRole('button', { name: copy.accuse.button }));
    expect(radioFor(MOTOR).querySelector('.gs-radio-tag')?.textContent).toBe(
      copy.accuse.disproved,
    );
    expect(radioFor(MOTOR)).toHaveAccessibleName(MOTOR);
  });

  it('restores "Night shift\'s claim" after a verdict on another cause', async () => {
    const { user } = setup(pinnedAt(380, SOLVING));
    await user.click(radioFor(JAM));
    await user.click(screen.getByRole('button', { name: copy.accuse.button }));
    expect(radioFor(MOTOR).querySelector('.gs-radio-tag')?.textContent).toBe(
      copy.accuse.coverStory,
    );
  });

  it('shows the Proof_Board read-only in Act 2, with no Unpin button and one Accuse button', () => {
    setup(pinnedAt(380, SOLVING));
    const report = panel(copy.notebook.pageHeadings.accuse);
    expect(
      within(report).queryAllByRole('button', { name: /^Unpin/ }),
    ).toHaveLength(0);
    expect(
      report.querySelectorAll('.gs-proof-board [tabindex="0"]'),
    ).toHaveLength(0);
    expect(report.querySelectorAll('.gs-primary')).toHaveLength(1);
    expect(
      within(report).getByRole('button', { name: copy.accuse.button }),
    ).toHaveClass('gs-primary');
  });

  it('lists the attached clues in their slots, with witness name, time and ID', () => {
    setup(pinnedAt(380, SOLVING));
    const report = panel(copy.notebook.pageHeadings.accuse);
    expect(within(report).getByText(copy.attached(3))).toBeDefined();
    const items = within(report)
      .getAllByRole('listitem')
      .map((li) => li.textContent ?? '');
    expect(items).toHaveLength(3);
    expect(items[0]).toMatch(/The Belt 01:56:10 .*EV-SPD-015610/);
    expect(items[1]).toMatch(/The Belt 01:56:11 .*EV-SPD-015611/);
    expect(items[2]).toMatch(/The Logbook 01:56:20 .*EV-STS-015620-B1/);
  });

  it('shows the Hint_Record line on the form', () => {
    const base = readyState(data, { cursor: 660 });
    setup(base);
    expect(
      within(panel(copy.notebook.pageHeadings.accuse)).getByText(
        'Hints used: none',
      ),
    ).toBeDefined();
  });

  it("a supported accusation gives the plain sentence, focuses the Verdict heading and shows the coroner's report", async () => {
    const { user } = setup(pinnedAt(380, SOLVING));
    await user.click(radioFor(JAM));
    await user.click(screen.getByRole('button', { name: copy.accuse.button }));
    const verdict = panel(copy.h.verdict);
    expect(
      within(verdict).getByText(copy.verdictPlain.supported),
    ).toBeDefined();
    expect(within(verdict).getByText('Hints used: none')).toBeDefined();
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: copy.h.verdict }),
    );
    const coroner = panel(copy.h.coroner);
    expect(
      within(coroner).getByText('The belt slows: the jam begins'),
    ).toBeDefined();
  });

  it("a wrong accusation lists its contradicting IDs and shows no coroner's report", async () => {
    const { user } = setup(readyState(data, { cursor: 660 }));
    await user.click(radioFor(MOTOR));
    await user.click(screen.getByRole('button', { name: copy.accuse.button }));
    const verdict = panel(copy.h.verdict);
    expect(
      within(verdict).getByText(copy.verdictPlain.contradicted),
    ).toBeDefined();
    for (const id of ['EV-SPD-015611', 'EV-STS-015620-B1', 'EV-CUR-015621']) {
      expect(within(verdict).getByRole('button', { name: id })).toBeDefined();
    }
    const coroner = panel(copy.h.coroner);
    expect(
      within(coroner).queryByText('The belt slows: the jam begins'),
    ).toBeNull();
  });

  it('an insufficient accusation gives its plain sentence', async () => {
    const { user } = setup(readyState(data, { cursor: 370, maxVisited: 660 }));
    await user.click(radioFor(MOTOR));
    await user.click(screen.getByRole('button', { name: copy.accuse.button }));
    expect(
      within(panel(copy.h.verdict)).getByText(copy.verdictPlain.insufficient),
    ).toBeDefined();
  });

  it('sends a Supporting_List pin to check() exactly as a slot pin', async () => {
    const { user } = setup(pinnedAt(380, [...SOLVING, 'EV-ALM-1']));
    const report = panel(copy.notebook.pageHeadings.accuse);
    expect(within(report).getByText('EV-ALM-1')).toBeDefined();
    await user.click(radioFor(JAM));
    vi.mocked(check).mockClear();
    await user.click(screen.getByRole('button', { name: copy.accuse.button }));
    const calls = vi.mocked(check).mock.calls;
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[1].pins).toHaveLength(4);
    expect(calls[0]?.[1].pins).toEqual(
      expect.arrayContaining([...SOLVING, 'EV-ALM-1']),
    );
    expect(
      within(panel(copy.h.verdict)).getByText(copy.verdictPlain.supported),
    ).toBeDefined();
  });

  it("shows the coroner's report after Reveal following a wrong accusation", async () => {
    const { user } = setup(readyState(data, { cursor: 660 }));
    await user.click(radioFor(MOTOR));
    await user.click(screen.getByRole('button', { name: copy.accuse.button }));
    await user.click(screen.getByRole('button', { name: copy.reveal }));
    await user.click(
      screen.getByRole('button', { name: copy.revealConfirmButton }),
    );
    expect(
      within(panel(copy.h.coroner)).getByText('The belt slows: the jam begins'),
    ).toBeDefined();
  });
});
