import { act, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Narration } from '../../../engine';
import { WITNESS_NAMES } from '../../../engine';
import type { Witness } from '../../../sim';
import { copy } from '../../copy';
import { ShellContext, type ShellSettings } from '../../components/ShellControls';
import { useDispatch } from '../../state/context';
import type { Action } from '../../state/actions';
import type { QuestionLabel, UiState } from '../../state/state';
import {
  OBSERVE,
  applyActions,
  caseDataFor,
  readyState,
} from '../../test-support/arbitraries';
import { renderPanel, renderWithReducer } from '../../test-support/render';
import { roomAskDecision } from '../room-ask';
import { WitnessSheet } from './WitnessSheet';

const data = caseDataFor();
const noop = vi.fn();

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

function sheet(state: UiState, ask = noop, onClose = noop) {
  return renderPanel(
    <WitnessSheet state={state} data={data} ask={ask} onClose={onClose} />,
    { state, data },
  );
}

describe('WitnessSheet structure (3.2, 3.5)', () => {
  it('is a region named for the witness, with the parts in order', () => {
    const state = stateWith(660, 'belt');
    const { container } = sheet(state);
    const section = screen.getByRole('region', {
      name: copy.witness.region('The Belt'),
    });
    expect(
      within(section).getByRole('heading', { level: 2 }),
    ).toHaveTextContent('The Belt');
    expect(section).toHaveTextContent(copy.source.belt);

    const readings = container.querySelector('.gs-readings');
    const conversation = screen.getByRole('heading', {
      name: copy.witness.conversation,
    });
    const quick = screen.getByRole('group', { name: copy.witness.quick });
    const hood = screen.getByRole('button', {
      name: copy.machines.underTheHood,
    });
    const after = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(readings).not.toBeNull();
    if (readings === null) return;
    expect(after(readings, conversation)).toBe(true);
    expect(after(conversation, quick)).toBe(true);
    expect(after(quick, hood)).toBe(true);
  });

  it('shows the Belt reading at the Cursor', () => {
    sheet(stateWith(370, 'belt'));
    expect(screen.getByText('Belt: 1,197 rpm, normal')).toBeInTheDocument();
  });

  it('Close calls onClose', async () => {
    const onClose = vi.fn();
    const { user } = sheet(stateWith(660, 'belt'), noop, onClose);
    await user.click(screen.getByRole('button', { name: copy.witness.close }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape inside the sheet calls onClose', async () => {
    const onClose = vi.fn();
    const { user } = sheet(stateWith(660, 'belt'), noop, onClose);
    await user.click(
      screen.getByRole('button', { name: copy.machines.underTheHood }),
    );
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('WitnessSheet Under the hood (3.8, 10.1)', () => {
  it('is collapsed by default with no Pin button inside', () => {
    const { container } = sheet(stateWith(660, 'belt'));
    const toggle = screen.getByRole('button', {
      name: copy.machines.underTheHood,
    });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const body = container.querySelector('.gs-hood-body');
    expect(body?.querySelectorAll('button')).toHaveLength(0);
  });

  it('expands with aria-expanded and holds no Pin button', async () => {
    const state = stateWith(660, 'belt');
    const { user, container } = renderWithReducer(
      (s) => <WitnessSheet state={s} data={data} ask={noop} onClose={noop} />,
      { state },
    );
    const toggle = screen.getByRole('button', {
      name: copy.machines.underTheHood,
    });
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const body = container.querySelector('.gs-hood-body');
    expect(body).not.toBeNull();
    expect(
      body?.querySelectorAll('button[aria-label^="Pin "]') ?? [],
    ).toHaveLength(0);
    expect(
      body?.querySelectorAll('button[aria-label^="Unpin "]') ?? [],
    ).toHaveLength(0);
  });
});

describe('WitnessSheet asking (3.6)', () => {
  it('an intent button sends the question', async () => {
    const ask = vi.fn();
    const { user } = sheet(stateWith(660, 'belt'), ask);
    await user.click(screen.getByRole('button', { name: copy.intent.timeline }));
    expect(ask).toHaveBeenCalledWith({ intent: 'timeline' });
  });

  it('free text sends and clears the field', async () => {
    const ask = vi.fn();
    const { user } = sheet(stateWith(660, 'belt'), ask);
    const box = screen.getByRole('textbox', { name: copy.ask.label });
    await user.type(box, 'anything odd');
    await user.click(screen.getByRole('button', { name: copy.ask.button }));
    expect(ask).toHaveBeenCalledWith({ text: 'anything odd' });
    expect((box as HTMLTextAreaElement).value).toBe('');
  });
});

describe('WitnessSheet Conversation_Log (3.5, 3.7)', () => {
  it('shows exchanges oldest first with the question and "asked at" time', () => {
    const state = stateWith(
      660,
      'belt',
      ...exchange(1, 'belt', 300, { kind: 'intent', intent: 'baseline' }),
      ...exchange(2, 'belt', 380, { kind: 'text', text: 'tell me more' }),
    );
    const { container } = sheet(state);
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
    const { user, dispatch, container } = sheet(state);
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
    const { container } = sheet(state);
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
    const { container } = sheet(state);
    const pending = screen.getByText(copy.pending('The Belt'));
    expect(items(container)).toHaveLength(1);
    const list = container.querySelector('.gs-conversation');
    expect(
      list !== null &&
        list.compareDocumentPosition(pending) &
          Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('shows the empty line when there is no exchange', () => {
    sheet(readyState(data, { cursor: 660, selectedWitness: 'belt' }));
    expect(screen.getByText(copy.conversation.empty)).toBeDefined();
  });

  it('renders a question as plain text, never as HTML', () => {
    const state = stateWith(
      660,
      'belt',
      ...exchange(1, 'belt', 660, { kind: 'text', text: '<b>what</b> now' }),
    );
    const { container } = sheet(state);
    expect(container.querySelector('b')).toBeNull();
    expect(container.textContent).toContain('<b>what</b> now');
  });

  it('keeps the newest 20 of 21 questions to one witness, in order', () => {
    const actions = Array.from({ length: 21 }, (_, i) =>
      exchange(i + 1, 'belt', i, { kind: 'text', text: `Question ${i}` }),
    ).flat();
    const { container } = sheet(stateWith(660, 'belt', ...actions));
    const rows = items(container);
    expect(rows).toHaveLength(20);
    expect(
      rows.map((r) => /Question (\d+)/.exec(r.textContent ?? '')?.[1]),
    ).toEqual(Array.from({ length: 20 }, (_, i) => String(i + 1)));
  });

  it('marks exactly the witnessPanel.revealSeq exchange "Shown again"', () => {
    const base = stateWith(
      660,
      'belt',
      ...exchange(1, 'belt', 300, OBSERVE),
      ...exchange(2, 'belt', 660, OBSERVE),
    );
    const state: UiState = {
      ...base,
      witnessPanel: { ...base.witnessPanel, open: true, revealSeq: 2 },
    };
    const { container } = sheet(state);
    expect(screen.getAllByText(copy.conversation.shownAgainTag)).toHaveLength(
      1,
    );
    const rows = items(container);
    expect(rows[0]).not.toHaveTextContent(copy.conversation.shownAgainTag);
    expect(rows[1]).toHaveTextContent(copy.conversation.shownAgainTag);
  });

  it('announces nothing when the Cursor changes', async () => {
    function Step(): React.JSX.Element {
      const dispatch = useDispatch();
      return (
        <button
          type="button"
          onClick={() => dispatch({ type: 'cursorSet', t: 400 })}
        >
          step
        </button>
      );
    }
    const state = stateWith(660, 'belt', ...exchange(1, 'belt', 300, OBSERVE));
    const { user, container } = renderWithReducer(
      (s) => (
        <>
          <WitnessSheet state={s} data={data} ask={noop} onClose={noop} />
          <Step />
        </>
      ),
      { state },
    );
    const section = container.querySelector('section');
    if (section === null) throw new Error('No sheet.');
    const liveRegions = () =>
      section.querySelectorAll(
        '[aria-live="polite"], [aria-live="assertive"], [role="status"], [role="alert"]',
      ).length;
    expect(liveRegions()).toBe(0);
    await user.click(screen.getByRole('button', { name: 'step' }));
    expect(liveRegions()).toBe(0);
    expect(screen.queryByRole('status')).toBeNull();
  });
});

function soundSettings(soundOn: boolean): ShellSettings {
  return {
    soundAvailable: true,
    soundOn,
    toggleSound: () => undefined,
    reduceEffects: false,
    toggleReduceEffects: () => undefined,
    view3d: false,
    toggleView3d: () => undefined,
    replayColdOpen: () => undefined,
    cue: () => undefined,
    tape: () => undefined,
  };
}

describe('WitnessSheet speech (5.6, E3)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('speaks a new reply once and does not speak a reply shown again', () => {
    const speak = vi.fn();
    vi.stubGlobal('speechSynthesis', { speak, cancel: vi.fn() });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        pitch = 1;
        rate = 1;
        volume = 1;
        lang = '';
        constructor(public text: string) {}
      },
    );
    let send: ((action: Action) => void) | null = null;
    function Grab() {
      send = useDispatch();
      return null;
    }
    const start = readyState(data, { cursor: 660, selectedWitness: 'belt' });
    renderWithReducer(
      (state) => (
        <ShellContext.Provider value={soundSettings(true)}>
          <Grab />
          <WitnessSheet state={state} data={data} ask={noop} onClose={noop} />
        </ShellContext.Provider>
      ),
      { state: start, data },
    );
    expect(speak).not.toHaveBeenCalled();

    const ask = (seq: number) =>
      exchange(seq, 'belt', 660, { kind: 'text', text: 'anything' });
    act(() => {
      for (const action of ask(1)) send?.(action);
    });
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak.mock.calls[0]?.[0]).toMatchObject({
      text: 'It looked steady.',
    });

    // Shown again: the room asks for the existing exchange, which adds no record.
    act(() => {
      const again = roomAskDecision(
        applyActions(start, ...ask(1)),
        'belt',
      );
      send?.({
        type: 'roomWitnessActivated',
        witness: 'belt',
        reuse: again,
      });
    });
    expect(speak).toHaveBeenCalledTimes(1);
  });
});