import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BAD_PINS_MESSAGE, check } from '../../engine';
import { copy } from '../copy';
import {
  applyActions,
  caseDataFor,
  readyState,
} from '../test-support/arbitraries';
import {
  accuse,
  openPage,
  openRoom,
  pin,
  scrubTo,
  section,
} from '../test-support/room';
import { renderPanel } from '../test-support/render';
import { VerdictPanel } from './VerdictPanel';
import { VERDICT_TEXT } from './verdict-copy';

const data = caseDataFor();
const verdict = (): HTMLElement => section(copy.h.verdict);
const coroner = (): HTMLElement => section(copy.h.coroner);

/** Text of the coroner section without its heading. */
function coronerBody(): string {
  const s = coroner();
  const head = s.querySelector('.gs-panel-head')?.textContent ?? '';
  return (s.textContent ?? '').replace(head, '');
}

describe('VerdictPanel (14.1 to 14.13)', () => {
  it('H1 at 02:01:00 with no pins is CONTRADICTED with three unpinned IDs (14.12)', async () => {
    const { user } = await openRoom();
    await openPage(user, 'accuse');
    expect(within(verdict()).getByText(copy.verdict.none)).toBeDefined();
    await accuse(user, 'Motor overheated');

    const v = verdict();
    expect(within(v).getByText(/CONTRADICTED/)).toBeDefined();
    expect(
      within(v).getByText('Accused: Motor overheated at 02:01:00'),
    ).toBeDefined();
    expect(within(v).getByText(VERDICT_TEXT.h1Contradicted)).toBeDefined();
    const items = within(v)
      .getAllByRole('listitem')
      .map((li) => li.textContent ?? '');
    expect(items).toHaveLength(3);
    ['EV-SPD-015611', 'EV-STS-015620-B1', 'EV-CUR-015621'].forEach((id, i) => {
      expect(items[i]).toContain(id);
      expect(items[i]).toMatch(/not pinned$/);
    });
    expect(items[0]).toContain('01:56:11');
    expect(items[0]).toContain(data.ledger.byId('EV-SPD-015611')?.summary);
    // The ID opens its Evidence_Detail.
    await user.click(within(v).getByRole('button', { name: 'EV-CUR-015621' }));
    expect(
      screen.getByRole('dialog', { name: copy.detailTitle('EV-CUR-015621') }),
    ).toBeDefined();
    await user.keyboard('{Escape}');
    // No report content after a contradicted verdict (15.3).
    expect(coronerBody()).toBe('');
  });

  it('moves focus to the Verdict heading and announces the verdict', async () => {
    const { user } = await openRoom();
    await accuse(user, 'Motor overheated');
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: copy.h.verdict }),
    );
    await waitFor(() =>
      expect(document.querySelector('[data-live="verdict"]')?.textContent).toBe(
        'Verdict: CONTRADICTED. Motor overheated.',
      ),
    );
  });

  it('marks contradicting IDs that are Visible_Pins as pinned', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 380);
    await pin(user, 'EV-STS-015620-B1');
    await accuse(user, 'Motor overheated');
    const items = within(verdict()).getAllByRole('listitem');
    const sts = items.find((li) =>
      li.textContent?.includes('EV-STS-015620-B1'),
    );
    expect(sts?.textContent).toMatch(/ pinned$/);
    expect(sts?.textContent).not.toMatch(/not pinned$/);
    expect(
      within(verdict()).getByText(VERDICT_TEXT.h1ContradictedInBand),
    ).toBeDefined();
  });

  it('H2 at 02:01:00 is contradicted with the trend line', async () => {
    const { user } = await openRoom();
    await accuse(user, 'Bearing seized');
    expect(within(verdict()).getByText(/CONTRADICTED/)).toBeDefined();
    expect(within(verdict()).getByText(VERDICT_TEXT.h2Trend)).toBeDefined();
    expect(
      within(verdict()).getAllByText(/EV-TRD-VIB-/).length,
    ).toBeGreaterThan(0);
  });

  it('H1 at 01:56:10 is insufficient with the fixed text', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 370);
    await accuse(user, 'Motor overheated');
    expect(within(verdict()).getByText(/INSUFFICIENT/)).toBeDefined();
    expect(
      within(verdict()).getByText(
        'Not enough visible evidence at 01:56:10 to rule on this accusation.',
      ),
    ).toBeDefined();
    expect(coronerBody()).toBe('');
  });

  it('H3 at 01:56:20 with two pins shows only hint (c), and EV-SPD-015610 only after Show me (14.13)', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 371);
    await pin(user, 'EV-SPD-015611');
    await scrubTo(user, 380);
    await pin(user, 'EV-STS-015620-B1');
    await accuse(user, 'Conveyor jammed');
    const v = verdict();
    expect(within(v).getByText(/INSUFFICIENT/)).toBeDefined();
    expect(within(v).getByText(VERDICT_TEXT.h3Insufficient)).toBeDefined();
    expect(within(v).getByText(copy.hint.heading)).toBeDefined();
    expect(
      within(v).getByText(
        'Missing: a belt-speed reading still inside its normal band, from before it slowed.',
      ),
    ).toBeDefined();
    expect(
      within(v).queryByText(/Missing: a belt-speed reading below/),
    ).toBeNull();
    expect(within(v).queryByText(/Missing: a drive-current/)).toBeNull();
    expect(v.textContent).not.toContain('EV-SPD-015610');
    await user.click(within(v).getByRole('button', { name: copy.hint.showMe }));
    expect(
      within(v).getByRole('button', { name: 'EV-SPD-015610' }),
    ).toBeDefined();
    expect(
      within(v).queryByRole('button', { name: copy.hint.showMe }),
    ).toBeNull();
    expect(coronerBody()).toBe('');
  });

  it('a checker input error shows its message and keeps the previous verdict (14.8)', () => {
    const base = applyActions(
      readyState(data),
      { type: 'hypothesisSelected', hypothesis: 'H1-motor-thermal' },
      { type: 'accused' },
    );
    const state = { ...base, checkerError: BAD_PINS_MESSAGE };
    renderPanel(<VerdictPanel state={state} pins={[]} />, { state, data });
    expect(screen.getByText(BAD_PINS_MESSAGE)).toBeDefined();
    expect(screen.getByText(/CONTRADICTED/)).toBeDefined();
  });

  it('accusing again replaces the result', async () => {
    const { user } = await openRoom();
    await accuse(user, 'Motor overheated');
    expect(within(verdict()).getByText(/CONTRADICTED/)).toBeDefined();
    await scrubTo(user, 370);
    await accuse(user, 'Motor overheated');
    expect(within(verdict()).queryByText(/CONTRADICTED/)).toBeNull();
    expect(within(verdict()).getByText(/INSUFFICIENT/)).toBeDefined();
    expect(within(verdict()).getByText(/at 01:56:10$/)).toBeDefined();
  });

  it('shows only the hidden message after scrubbing earlier, and the verdict again after scrubbing back', async () => {
    const { user } = await openRoom();
    await accuse(user, 'Motor overheated');
    await scrubTo(user, 370);
    const v = verdict();
    expect(v.textContent).toContain(copy.verdictHidden('02:01:00'));
    expect(v.querySelector('time[data-player-time]')?.textContent).toBe(
      '02:01:00',
    );
    expect(within(v).queryByText(/CONTRADICTED/)).toBeNull();
    expect(within(v).queryByRole('button', { name: copy.reveal })).toBeNull();
    expect(v.textContent).not.toContain('EV-');
    await scrubTo(user, 660);
    expect(within(verdict()).getByText(/CONTRADICTED/)).toBeDefined();
  });

  it('renders the stored result: the words and IDs equal check()', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 605);
    await accuse(user, 'Bearing seized');
    const r = check(data.ledger, {
      hypothesis: 'H2-bearing',
      pins: [],
      cursor: 605,
    });
    if (!r.ok) throw new Error('setup');
    const v = verdict();
    expect(v.textContent).toContain(copy.verdict.word[r.value.verdict]);
    for (const id of r.value.contradictingIds) {
      expect(within(v).getByRole('button', { name: id })).toBeDefined();
    }
  });
});

describe('VerdictPanel plain sentence and Hint_Record (13.3, 18.8)', () => {
  function accusedAt(
    cursor: number,
    hypothesis: 'H1-motor-thermal' | 'H2-bearing' | 'H3-jam',
    pins: string[] = [],
  ) {
    return applyActions(
      readyState(data, { cursor: 380 }),
      ...pins.map((id) => ({ type: 'pin' as const, id })),
      { type: 'cursorSet', t: cursor },
      { type: 'hypothesisSelected', hypothesis },
      { type: 'accused' },
    );
  }

  const cases = [
    {
      verdict: 'contradicted' as const,
      state: () => accusedAt(660, 'H1-motor-thermal'),
    },
    {
      verdict: 'insufficient' as const,
      state: () => accusedAt(370, 'H1-motor-thermal'),
    },
    {
      verdict: 'supported' as const,
      state: () =>
        accusedAt(380, 'H3-jam', [
          'EV-SPD-015610',
          'EV-SPD-015611',
          'EV-STS-015620-B1',
        ]),
    },
  ];

  it.each(cases)(
    '$verdict: the verdict word is followed by its plain sentence',
    ({ verdict: word, state: make }) => {
      const state = make();
      expect(state.current?.result.verdict).toBe(word);
      const { container } = renderPanel(
        <VerdictPanel state={state} pins={[]} />,
        { state, data },
      );
      const sentence = screen.getByText(copy.verdictPlain[word]);
      const wordEl = container.querySelector('.gs-verdict-word');
      expect(wordEl?.textContent).toContain(copy.verdict.word[word]);
      expect(
        wordEl !== null &&
          wordEl.compareDocumentPosition(sentence) &
            Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    },
  );

  it('shows "Hints used: none" when no hint was opened before accusing', () => {
    const state = accusedAt(660, 'H1-motor-thermal');
    expect(state.current?.hintRecord).toEqual([]);
    renderPanel(<VerdictPanel state={state} pins={[]} />, { state, data });
    expect(screen.getByText('Hints used: none')).toBeDefined();
  });

  it('shows the tiers recorded with the accusation', () => {
    const base = accusedAt(660, 'H1-motor-thermal');
    if (base.current === null) throw new Error('setup');
    const state = {
      ...base,
      current: { ...base.current, hintRecord: [1, 2, 3] as const },
    };
    renderPanel(<VerdictPanel state={state} pins={[]} />, { state, data });
    expect(screen.getByText('Hints used: 1, 2, 3')).toBeDefined();
    expect(screen.queryByText('Hints used: none')).toBeNull();
  });

  it('shows no plain sentence or Hint_Record while the verdict is hidden', () => {
    const base = accusedAt(660, 'H1-motor-thermal');
    const state = applyActions(base, { type: 'cursorSet', t: 300 });
    renderPanel(<VerdictPanel state={state} pins={[]} />, { state, data });
    expect(screen.queryByText(copy.verdictPlain.contradicted)).toBeNull();
    expect(screen.queryByText(/Hints used/)).toBeNull();
    expect(screen.queryByText(copy.verdictNext.contradicted ?? '')).toBeNull();
  });
  describe('the Next_Line under the verdict (gameplay-clarity 7.9, 7.10)', () => {
    it('shows the contradicted Next_Line straight after the verdict sentence', () => {
      const state = accusedAt(660, 'H1-motor-thermal');
      renderPanel(<VerdictPanel state={state} pins={[]} />, { state, data });
      const plain = screen.getByText(copy.verdictPlain.contradicted);
      const next = screen.getByText(copy.verdictNext.contradicted ?? 'missing');
      expect(plain.parentElement?.nextElementSibling).toBe(next);
      expect(next.textContent).toBe(
        'Read what contradicts you. Pin it, then file again or pick another cause.',
      );
    });

    it('shows the insufficient Next_Line for an insufficient verdict', () => {
      const state = accusedAt(370, 'H1-motor-thermal');
      renderPanel(<VerdictPanel state={state} pins={[]} />, { state, data });
      expect(screen.getByText(copy.verdictPlain.insufficient)).toBeDefined();
      expect(
        screen.getByText('Add the clue the verdict asks for, then file again.'),
      ).toBeDefined();
    });

    it('shows no Next_Line for a supported verdict', () => {
      const state = accusedAt(380, 'H3-jam', [
        'EV-SPD-015610',
        'EV-SPD-015611',
        'EV-STS-015620-B1',
      ]);
      renderPanel(<VerdictPanel state={state} pins={[]} />, { state, data });
      expect(screen.getByText(copy.verdictPlain.supported)).toBeDefined();
      expect(
        screen.queryByText(copy.verdictNext.contradicted ?? 'missing'),
      ).toBeNull();
      expect(
        screen.queryByText(copy.verdictNext.insufficient ?? 'missing'),
      ).toBeNull();
    });

    it('names no ID, time or hypothesis label in the Next_Line', () => {
      for (const text of [
        copy.verdictNext.contradicted ?? '',
        copy.verdictNext.insufficient ?? '',
      ]) {
        expect(text).not.toMatch(/EV-|\d{2}:\d{2}/);
        for (const label of Object.values(copy.hyp)) {
          expect(text).not.toContain(label);
        }
      }
    });
  });
});
