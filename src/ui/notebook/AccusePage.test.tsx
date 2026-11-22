import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HYPOTHESIS_IDS } from '../../engine';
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

const data = caseDataFor();
const SOLVING = ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'];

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

describe('AccusePage (13.1 to 13.7)', () => {
  it("shows Incident report, Verdict and Coroner's report in order, the last two with the Simulated label", () => {
    setup(readyState(data, { cursor: 660 }));
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent),
    ).toEqual([
      copy.notebook.pageHeadings.accuse,
      expect.stringContaining(copy.h.verdict),
      expect.stringContaining(copy.h.coroner),
    ]);
    for (const name of [copy.h.verdict, copy.h.coroner]) {
      expect(within(panel(name)).getByText(copy.simulated)).toBeDefined();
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
      expect(radio).toHaveAccessibleDescription(
        `${copy.accuse.expectLabel}: ${copy.causeLine[h]}`,
      );
    });
  });

  it('lists the attached clues with witness name and time beside each ID, and their count', () => {
    setup(pinnedAt(380, SOLVING));
    const report = panel(copy.notebook.pageHeadings.accuse);
    expect(within(report).getByText(copy.attached(3))).toBeDefined();
    const items = within(report)
      .getAllByRole('listitem')
      .map((li) => li.textContent ?? '');
    expect(items).toEqual([
      expect.stringMatching(/^The Belt 01:56:10 EV-SPD-015610$/),
      expect.stringMatching(/^The Belt 01:56:11 EV-SPD-015611$/),
      expect.stringMatching(/^The Logbook 01:56:20 EV-STS-015620-B1$/),
    ]);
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
    await user.click(screen.getByRole('radio', { name: copy.hyp['H3-jam'] }));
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
    await user.click(
      screen.getByRole('radio', { name: copy.hyp['H1-motor-thermal'] }),
    );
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
    await user.click(
      screen.getByRole('radio', { name: copy.hyp['H1-motor-thermal'] }),
    );
    await user.click(screen.getByRole('button', { name: copy.accuse.button }));
    expect(
      within(panel(copy.h.verdict)).getByText(copy.verdictPlain.insufficient),
    ).toBeDefined();
  });

  it("shows the coroner's report after Reveal following a wrong accusation", async () => {
    const { user } = setup(readyState(data, { cursor: 660 }));
    await user.click(
      screen.getByRole('radio', { name: copy.hyp['H1-motor-thermal'] }),
    );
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
