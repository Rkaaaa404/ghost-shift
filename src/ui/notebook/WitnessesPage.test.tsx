import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WITNESSES, WITNESS_NAMES } from '../../engine';
import type { Narration } from '../../engine';
import type { Witness } from '../../sim';
import { copy } from '../copy';
import type { Action } from '../state/actions';
import type { QuestionLabel, UiState } from '../state/state';
import {
  OBSERVE,
  applyActions,
  caseDataFor,
  readyState,
} from '../test-support/arbitraries';
import { renderPanel, renderWithReducer } from '../test-support/render';
import { WitnessesPage } from './WitnessesPage';

const data = caseDataFor();

/** A reply that cites one visible entry of the witness. */
function reply(witness: Witness, cursor: number, ids: string[]): Narration {
  return {
    kind: 'testimony',
    witness,
    cursor,
    claims: [{ text: 'It looked steady.', evidence_ids: ids }] as never,
    unsupported: false,
    source: 'template',
  };
}

function exchange(
  seq: number,
  witness: Witness,
  cursor: number,
  question: QuestionLabel,
  body: Narration = reply(witness, cursor, []),
): Action[] {
  return [
    { type: 'questionSent', seq, witness, cursor, question },
    { type: 'narrationReceived', seq, body, live: 'skipped' },
  ];
}

function stateWith(
  cursor: number,
  witness: Witness,
  ...actions: Action[]
): UiState {
  return applyActions(
    readyState(data, { cursor, selectedWitness: witness }),
    ...actions,
  );
}

const items = (container: HTMLElement): HTMLElement[] =>
  Array.from(container.querySelectorAll<HTMLElement>('.gs-conversation > li'));

const noop = vi.fn();

describe('WitnessesPage (11.1 to 11.9)', () => {
  it('lists the seven witnesses with plain sources and data-gs-witness', () => {
    const { container } = renderPanel(
      <WitnessesPage state={readyState(data, { cursor: 660 })} ask={noop} />,
    );
    const radios = within(
      screen.getByRole('radiogroup', { name: copy.h.witnesses }),
    ).getAllByRole('radio');
    expect(radios.map((r) => r.getAttribute('data-gs-witness'))).toEqual([
      ...WITNESSES,
    ]);
    expect(radios[2]).toHaveAccessibleDescription('Belt speed sensor');
    expect(radios[3]).toHaveAccessibleDescription('PLC status and alarms');
    expect(container.textContent).not.toMatch(/4000\d/);
  });

  it('shows exchanges oldest first with the question and "asked at" time', () => {
    const state = stateWith(
      660,
      'belt',
      ...exchange(1, 'belt', 300, { kind: 'intent', intent: 'baseline' }),
      ...exchange(2, 'belt', 380, { kind: 'text', text: 'tell me more' }),
    );
    const { container } = renderPanel(
      <WitnessesPage state={state} ask={noop} />,
      { state },
    );
    const rows = items(container);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(copy.intent.baseline);
    expect(rows[0]).toHaveTextContent(copy.conversation.askedAt('01:55:00'));
    expect(rows[1]).toHaveTextContent('tell me more');
    expect(rows[1]).toHaveTextContent(copy.conversation.askedAt('01:56:20'));
  });

  it('cites evidence as Evidence_Chips that open the detail and pin', async () => {
    const id = 'EV-SPD-015610';
    const state = stateWith(
      660,
      'belt',
      ...exchange(1, 'belt', 660, OBSERVE, reply('belt', 660, [id])),
    );
    const { user, dispatch, container } = renderPanel(
      <WitnessesPage state={state} ask={noop} />,
      { state },
    );
    const log = container.querySelector<HTMLElement>('.gs-conversation');
    if (log === null) throw new Error('No conversation log.');
    await user.click(
      within(log).getByRole('button', {
        name: copy.conversation.chip(WITNESS_NAMES.belt, '01:56:10'),
      }),
    );
    expect(dispatch).toHaveBeenCalledWith({ type: 'detailOpened', id });
    await user.click(within(log).getByRole('button', { name: `Pin ${id}` }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'pin', id });
  });

  it('shows one hidden marker after scrubbing back, with nothing from later replies', () => {
    const id = 'EV-SPD-015610';
    const late = stateWith(
      660,
      'belt',
      ...exchange(1, 'belt', 300, OBSERVE),
      ...exchange(2, 'belt', 600, OBSERVE, reply('belt', 600, [id])),
      ...exchange(3, 'belt', 660, { kind: 'text', text: 'late words' }),
    );
    const state = applyActions(late, { type: 'cursorSet', t: 400 });
    const { container } = renderPanel(
      <WitnessesPage state={state} ask={noop} />,
      { state },
    );
    expect(screen.getAllByText(copy.conversation.hidden)).toHaveLength(1);
    expect(items(container)).toHaveLength(2);
    expect(container.textContent).not.toContain(id);
    expect(container.textContent).not.toContain('late words');
  });

  it('shows "Waiting for {name}…" at the end while a question is pending', () => {
    const state = stateWith(660, 'belt', ...exchange(1, 'belt', 660, OBSERVE), {
      type: 'questionSent',
      seq: 2,
      witness: 'belt',
      cursor: 660,
      question: OBSERVE,
    });
    const { container } = renderPanel(
      <WitnessesPage state={state} ask={noop} />,
      { state },
    );
    expect(screen.getByText(copy.pending('The Belt'))).toBeDefined();
    expect(items(container)).toHaveLength(1);
    const pending = screen.getByText(copy.pending('The Belt'));
    const list = container.querySelector('.gs-conversation');
    expect(
      list !== null &&
        list.compareDocumentPosition(pending) &
          Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('shows the empty line when there is no exchange', () => {
    renderPanel(
      <WitnessesPage state={readyState(data, { cursor: 660 })} ask={noop} />,
    );
    expect(screen.getByText(copy.conversation.empty)).toBeDefined();
  });

  it('renders a question as plain text, never as HTML', () => {
    const state = stateWith(
      660,
      'belt',
      ...exchange(1, 'belt', 660, { kind: 'text', text: '<b>what</b> now' }),
    );
    const { container } = renderPanel(
      <WitnessesPage state={state} ask={noop} />,
      { state },
    );
    expect(container.querySelector('b')).toBeNull();
    expect(container.textContent).toContain('<b>what</b> now');
  });

  it('keeps the newest 20 of 21 questions to one witness, in order', () => {
    const actions = Array.from({ length: 21 }, (_, i) =>
      exchange(i + 1, 'belt', i, { kind: 'text', text: `Question ${i}` }),
    ).flat();
    const state = stateWith(660, 'belt', ...actions);
    const { container } = renderPanel(
      <WitnessesPage state={state} ask={noop} />,
      { state },
    );
    const rows = items(container);
    expect(rows).toHaveLength(20);
    expect(
      rows.map((r) => /Question (\d+)/.exec(r.textContent ?? '')?.[1]),
    ).toEqual(Array.from({ length: 20 }, (_, i) => String(i + 1)));
  });

  it('marks exactly the revealSeq exchange "Shown again"', () => {
    const base = stateWith(
      660,
      'belt',
      ...exchange(1, 'belt', 300, OBSERVE),
      ...exchange(2, 'belt', 660, OBSERVE),
    );
    const state: UiState = {
      ...base,
      notebook: {
        ...base.notebook,
        open: true,
        page: 'witnesses',
        revealSeq: 2,
      },
    };
    const { container } = renderPanel(
      <WitnessesPage state={state} ask={noop} />,
      { state },
    );
    expect(screen.getAllByText(copy.conversation.shownAgainTag)).toHaveLength(
      1,
    );
    const rows = items(container);
    expect(rows[0]).not.toHaveTextContent(copy.conversation.shownAgainTag);
    expect(rows[1]).toHaveTextContent(copy.conversation.shownAgainTag);
  });

  it('"What do you see now?" always sends, even when an exchange exists at the Cursor', async () => {
    const state = stateWith(660, 'belt', ...exchange(1, 'belt', 660, OBSERVE));
    const ask = vi.fn();
    const { user } = renderWithReducer(
      (s) => <WitnessesPage state={s} ask={ask} />,
      { state },
    );
    await user.click(screen.getByRole('button', { name: copy.intent.observe }));
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask).toHaveBeenCalledWith({ intent: 'observe' });
  });

  it('sends free text and clears the field', async () => {
    const ask = vi.fn();
    const { user } = renderWithReducer(
      (s) => <WitnessesPage state={s} ask={ask} />,
      { state: readyState(data, { cursor: 660, selectedWitness: 'belt' }) },
    );
    const box = screen.getByRole('textbox', { name: copy.ask.label });
    await user.type(box, 'anything odd');
    await user.click(screen.getByRole('button', { name: copy.ask.button }));
    expect(ask).toHaveBeenCalledWith({ text: 'anything odd' });
    expect((box as HTMLTextAreaElement).value).toBe('');
  });
});
