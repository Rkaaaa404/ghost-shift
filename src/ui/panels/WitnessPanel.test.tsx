import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { QUESTION_INTENTS, WITNESSES, WITNESS_NAMES } from '../../engine';
import { copy } from '../copy';
import {
  applyActions,
  caseDataFor,
  readyState,
} from '../test-support/arbitraries';
import { createFakeFetch } from '../test-support/fake-fetch';
import type { FakeFetch } from '../test-support/fake-fetch';
import { renderPanel } from '../test-support/render';
import { openPage, openRoom, scrubTo, section } from '../test-support/room';
import type { RoomUser } from '../test-support/room';
import { TestimonyView } from './TestimonyView';

/** The room with the Witnesses page open: the WitnessPanel and the Conversation_Log live there. */
async function open(options: { offline?: boolean; fetch?: FakeFetch } = {}) {
  const utils = await openRoom({
    ...(options.offline === undefined ? {} : { offline: options.offline }),
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
  });
  await openPage(utils.user, 'witnesses');
  return utils;
}

const testimony = (): HTMLElement => section(copy.h.testimony);

async function choose(user: RoomUser, witness: string): Promise<void> {
  await user.click(screen.getByRole('radio', { name: witness }));
}

describe('WitnessPanel and Conversation_Log (9.1 to 9.13)', () => {
  it('lists the seven witnesses in order with descriptions, operable by keyboard', async () => {
    const { user } = await open();
    const radios = within(section(copy.h.witnesses)).getAllByRole('radio');
    expect(radios.map((r) => r.textContent)).toEqual(
      WITNESSES.map((w) => `${WITNESS_NAMES[w]}${copy.source[w]}`),
    );
    expect(radios[0]).toHaveAccessibleName('The Drive');
    expect(radios[0]).toHaveAccessibleDescription('Motor current sensor');
    expect(radios[5]).toHaveAccessibleDescription('Shift note');
    expect(radios[6]).toHaveAccessibleDescription('Shift notes');
    // Plain sources: no register number in the list (19.4, D22).
    for (const r of radios) expect(r.textContent).not.toMatch(/4000\d/);
    expect(radios[0]?.getAttribute('aria-checked')).toBe('true');

    act(() => radios[0]?.focus());
    await user.keyboard('{ArrowRight}');
    expect(radios[1]?.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(radios[1]);
    await user.keyboard('{End}');
    expect(radios[6]?.getAttribute('aria-checked')).toBe('true');
    await user.keyboard('{Home}');
    expect(radios[0]?.getAttribute('aria-checked')).toBe('true');
    // Tab leaves the group: only one radio is tabbable.
    expect(radios.filter((r) => r.tabIndex === 0)).toHaveLength(1);
  });

  it('shows one button per intent except other, with the copy labels', async () => {
    await open();
    const panel = section(copy.h.witnesses);
    for (const intent of QUESTION_INTENTS) {
      if (intent === 'other') continue;
      expect(
        within(panel).getByRole('button', { name: copy.intent[intent] }),
      ).toBeDefined();
    }
    expect(within(panel).getAllByRole('button')).toHaveLength(6 + 1);
  });

  it('free text: count, 200-character limit and Ask disabled for whitespace', async () => {
    const { user } = await open();
    const box = screen.getByRole('textbox', { name: copy.ask.label });
    const ask = screen.getByRole('button', { name: copy.ask.button });
    expect(box.getAttribute('maxlength')).toBe('200');
    expect(screen.getByText('0/200')).toBeDefined();
    expect((ask as HTMLButtonElement).disabled).toBe(true);
    await user.type(box, '   ');
    expect(screen.getByText('3/200')).toBeDefined();
    expect((ask as HTMLButtonElement).disabled).toBe(true);
    await user.clear(box);
    await user.type(box, 'x'.repeat(205));
    expect((box as HTMLTextAreaElement).value).toHaveLength(200);
    expect(screen.getByText('200/200')).toBeDefined();
    expect((ask as HTMLButtonElement).disabled).toBe(false);
  });

  it('The Night Watch is silent at 01:55:00 and cites EV-NOTE-2 at 01:55:40 (9.13)', async () => {
    const { user } = await open();
    await scrubTo(user, 300);
    await choose(user, 'The Night Watch');
    await user.click(screen.getByRole('button', { name: copy.intent.observe }));
    expect(
      await within(testimony()).findByText(
        copy.silent('The Night Watch', '01:55:00'),
      ),
    ).toBeDefined();

    await scrubTo(user, 340);
    await user.click(screen.getByRole('button', { name: copy.intent.observe }));
    expect(
      await within(testimony()).findByText(
        copy.conversation.askedAt('01:55:40'),
      ),
    ).toBeDefined();
    expect(
      within(testimony()).getByRole('button', { name: 'EV-NOTE-2' }),
    ).toBeDefined();
  });

  it('an evidence link opens the Evidence_Detail', async () => {
    const { user } = await open();
    await scrubTo(user, 340);
    await choose(user, 'The Night Watch');
    await user.click(screen.getByRole('button', { name: copy.intent.observe }));
    const link = await within(testimony()).findByRole('button', {
      name: 'EV-NOTE-2',
    });
    await user.click(link);
    const dialog = screen.getByRole('dialog', {
      name: copy.detailTitle('EV-NOTE-2'),
    });
    expect(dialog).toBeDefined();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(link);
  });

  it('a cause question before any verdict shows the UNSUPPORTED stamp and its source', async () => {
    const { user } = await open();
    await choose(user, 'The Belt');
    await user.click(screen.getByRole('button', { name: copy.intent.cause }));
    expect(
      await within(testimony()).findByText(copy.unsupported.stamp),
    ).toBeDefined();
    expect(within(testimony()).getByText(copy.unsupported.text)).toBeDefined();
    const source = within(testimony()).getByText(/^Source: /);
    expect(source.textContent).toMatch(
      /^Source: (casebook \(cached testimony\)|template \(built-in text\))$/,
    );
  });

  it('hides testimony after scrubbing earlier and shows it again after scrubbing back', async () => {
    const { user } = await open();
    await choose(user, 'The Belt');
    await user.click(screen.getByRole('button', { name: copy.intent.observe }));
    const label = await within(testimony()).findByText(
      copy.conversation.askedAt('02:01:00'),
    );
    const shown = label.closest('section')?.textContent ?? '';

    await scrubTo(user, 380);
    expect(
      within(testimony()).getByText(copy.conversation.hidden),
    ).toBeDefined();
    expect(within(testimony()).queryByText(/^asked at /)).toBeNull();
    expect(within(testimony()).queryAllByRole('button')).toHaveLength(0);

    await scrubTo(user, 660);
    expect(testimony().textContent).toBe(shown);
  });

  it('keeps focus on the control used and announces the testimony', async () => {
    const { user } = await open();
    await choose(user, 'The Belt');
    const button = screen.getByRole('button', { name: copy.intent.observe });
    await user.click(button);
    await within(testimony()).findByText(copy.conversation.askedAt('02:01:00'));
    expect(document.activeElement).toBe(button);
    await waitFor(() =>
      expect(
        document.querySelector('[data-live="polite"]')?.textContent,
      ).toMatch(/^The Belt at 02:01:00: /),
    );
  });

  it('renders question text as plain text, clears the field and keeps it only in the Conversation_Log', async () => {
    const { user } = await open();
    await choose(user, 'The Belt');
    const box = screen.getByRole('textbox', { name: copy.ask.label });
    await user.type(box, '<b>what</b> did you see?');
    await user.click(screen.getByRole('button', { name: copy.ask.button }));
    await within(testimony()).findByText(copy.conversation.askedAt('02:01:00'));
    expect((box as HTMLTextAreaElement).value).toBe('');
    // Plain text: the markup is shown as characters, never built into elements.
    expect(document.querySelector('b')).toBeNull();
    expect(
      within(testimony()).getByText('<b>what</b> did you see?'),
    ).toBeDefined();
    // The log is the only place that holds it (D12, R9).
    const log = testimony();
    expect(log.querySelectorAll('.gs-question')).toHaveLength(1);
    const outside = (document.body.textContent ?? '').replace(
      log.textContent ?? '',
      '',
    );
    expect(outside).not.toContain('did you see?');
    expect(
      document.querySelector('[data-live="polite"]')?.textContent,
    ).not.toContain('did you see?');
    expect(JSON.stringify({ ...localStorage })).not.toContain('did you see?');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('did you see?');
  });

  it('a newer question discards the reply to an older one (9.5)', async () => {
    // Probe answers 405 JSON, so the first question goes online and hangs.
    const f = createFakeFetch(
      {
        kind: 'reply',
        status: 405,
        body: { error: 'Method not allowed' },
      },
      { kind: 'hang-deaf' },
    );
    const { user } = await open({ offline: false, fetch: f });
    await waitFor(() =>
      expect(
        within(screen.getByRole('banner')).queryByText(copy.seance.unreachable),
      ).toBeNull(),
    );
    await choose(user, 'The Belt');
    await user.click(screen.getByRole('button', { name: copy.intent.observe }));
    expect(
      within(testimony()).getByText(copy.pending('The Belt')),
    ).toBeDefined();
    expect(f.calls).toHaveLength(2);

    // Other controls stay usable while it is pending; the newer question is offline.
    await user.click(screen.getByRole('button', { name: copy.room.menu }));
    await user.click(screen.getByRole('switch', { name: copy.seance.label }));
    await scrubTo(user, 380);
    await user.click(screen.getByRole('button', { name: copy.intent.observe }));
    expect(
      await within(testimony()).findByText(
        copy.conversation.askedAt('01:56:20'),
      ),
    ).toBeDefined();
    expect(f.calls[1]?.signal?.aborted).toBe(true);
    await scrubTo(user, 660);
    // The 02:01:00 question never lands.
    await new Promise((r) => setTimeout(r, 20));
    expect(
      within(testimony()).queryByText(copy.conversation.askedAt('02:01:00')),
    ).toBeNull();
    expect(
      within(testimony()).getByText(copy.conversation.askedAt('01:56:20')),
    ).toBeDefined();
  });
});

describe('TestimonyView latest mode (unit cases kept, 9.4 to 9.10)', () => {
  const data = caseDataFor();

  /** A state with one answered question per entry of `cursors`, asked by The Belt at that cursor. */
  function answeredAt(cursors: readonly number[], now: number) {
    let seq = 0;
    const actions = cursors.flatMap((cursor) => {
      seq += 1;
      return [
        { type: 'cursorSet' as const, t: cursor },
        {
          type: 'questionSent' as const,
          seq,
          witness: 'belt' as const,
          cursor,
          question: { kind: 'intent' as const, intent: 'observe' as const },
        },
        {
          type: 'narrationReceived' as const,
          seq,
          body: { kind: 'no-answer' as const },
          live: 'skipped' as const,
        },
      ];
    });
    return applyActions(
      readyState(data, { selectedWitness: 'belt' }),
      ...actions,
      { type: 'cursorSet', t: now },
    );
  }

  it('lists the last three answers newest first, each labelled with its cursor', () => {
    const state = answeredAt([370, 371, 372, 373], 373);
    renderPanel(<TestimonyView state={state} />, { state, data });
    const items = [...document.querySelectorAll('ol > li')];
    expect(items.map((li) => li.querySelector('strong')?.textContent)).toEqual([
      copy.testimonyLabel('The Belt', '01:56:13'),
      copy.testimonyLabel('The Belt', '01:56:12'),
      copy.testimonyLabel('The Belt', '01:56:11'),
    ]);
    // The oldest of the four is dropped.
    expect(document.body.textContent).not.toContain(
      copy.testimonyLabel('The Belt', '01:56:10'),
    );
  });

  it('hides each answer from a later time on its own, and shows it again on return', () => {
    const later = answeredAt([370, 371, 372], 372);
    const at371 = applyActions(later, { type: 'cursorSet', t: 371 });
    const view = renderPanel(<TestimonyView state={at371} />, {
      state: at371,
      data,
    });
    let items = [...document.querySelectorAll('ol > li')];
    expect(items).toHaveLength(3);
    // Newest (372) is hidden; 371 and 370 still show.
    expect(items[0]?.textContent).toBe(copy.testimony.hidden);
    expect(items[1]?.textContent).toContain(
      copy.testimonyLabel('The Belt', '01:56:11'),
    );
    expect(items[2]?.textContent).toContain(
      copy.testimonyLabel('The Belt', '01:56:10'),
    );
    view.unmount();

    const at370 = applyActions(later, { type: 'cursorSet', t: 370 });
    renderPanel(<TestimonyView state={at370} />, { state: at370, data });
    items = [...document.querySelectorAll('ol > li')];
    expect(items.map((li) => li.textContent === copy.testimony.hidden)).toEqual(
      [true, true, false],
    );
    expect(queryButtons()).toHaveLength(0);
  });

  function queryButtons(): HTMLElement[] {
    return screen.queryAllByRole('button');
  }
});
