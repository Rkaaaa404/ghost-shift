import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { copy } from '../../copy';
import { renderPanel } from '../../test-support/render';
import { AskBox } from './AskBox';

function setup() {
  const ask = vi.fn();
  renderPanel(<AskBox ask={ask} />);
  return { ask, user: userEvent.setup() };
}

const box = (): HTMLTextAreaElement =>
  screen.getByRole('textbox', { name: copy.ask.label }) as HTMLTextAreaElement;
const send = (): HTMLButtonElement =>
  screen.getByRole('button', { name: copy.ask.button }) as HTMLButtonElement;

describe('AskBox (3.6)', () => {
  it('sends an intent button as an intent question', async () => {
    const { ask, user } = setup();
    const group = screen.getByRole('group', { name: copy.witness.quick });
    await user.click(
      within(group).getByRole('button', { name: copy.intent.observe }),
    );
    expect(ask).toHaveBeenCalledWith({ intent: 'observe' });
  });

  it('sends typed text, then clears the field', async () => {
    const { ask, user } = setup();
    await user.type(box(), 'what did you hear?');
    await user.click(send());
    expect(ask).toHaveBeenCalledWith({ text: 'what did you hear?' });
    expect(box().value).toBe('');
  });

  it('keeps Ask disabled for empty or whitespace-only text', async () => {
    const { ask, user } = setup();
    expect(send().disabled).toBe(true);
    await user.type(box(), '   ');
    expect(send().disabled).toBe(true);
    await user.click(send());
    expect(ask).not.toHaveBeenCalled();
  });

  it('stops at 200 characters and shows the count', async () => {
    const { user } = setup();
    expect(box().getAttribute('maxlength')).toBe('200');
    await user.type(box(), 'x'.repeat(205));
    expect(box().value).toHaveLength(200);
    expect(screen.getByText('200/200')).toBeDefined();
    expect(send().disabled).toBe(false);
  });
});
