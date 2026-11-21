import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../copy';
import { EvidenceLink } from '../components/EvidenceLink';
import type { UiState } from '../state/state';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { renderWithReducer } from '../test-support/render';
import { EvidenceDetail } from './EvidenceDetail';

const data = caseDataFor();

function setup(cursor: number) {
  return renderWithReducer(
    (s: UiState) => (
      <>
        <EvidenceLink id="EV-SPD-015610" />
        <EvidenceLink id="EV-NOTE-2" />
        <EvidenceLink id="EV-SPD-015700" />
        <output data-testid="pins">{s.pinSet.join(',')}</output>
        {s.detail === null ? null : (
          <EvidenceDetail id={s.detail.id} cursor={s.cursor} />
        )}
      </>
    ),
    { state: readyState(data, { cursor, maxVisited: cursor }), data },
  );
}

describe('EvidenceDetail (10.1 to 10.3)', () => {
  it('shows ID, time, witness, register, raw value and summary for a sample', async () => {
    const { user } = setup(380);
    await user.click(screen.getByRole('button', { name: 'EV-SPD-015610' }));
    const dialog = screen.getByRole('dialog');
    const entry = data.ledger.byId('EV-SPD-015610');
    if (entry === undefined || entry.register === null)
      throw new Error('entry');
    const text = dialog.textContent ?? '';
    expect(text).toContain('EV-SPD-015610');
    expect(text).toContain('01:56:10');
    expect(text).toContain('The Belt');
    expect(text).toContain('40003');
    expect(text).toContain(String(entry.raw));
    expect(text).toContain(entry.summary);
    expect(
      within(dialog).getByRole('button', { name: 'Pin EV-SPD-015610' }),
    ).toBeDefined();
  });

  it('shows a note without register and raw value', async () => {
    const { user } = setup(380);
    await user.click(screen.getByRole('button', { name: 'EV-NOTE-2' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('The Night Watch');
    expect(within(dialog).queryByText(copy.detail.label.register)).toBeNull();
    expect(within(dialog).queryByText(copy.detail.label.raw)).toBeNull();
  });

  it('does not open for an entry later than the cursor', async () => {
    const { user } = setup(380);
    await user.click(screen.getByRole('button', { name: 'EV-SPD-015700' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('moves focus into the dialog and returns it to the opener on Escape and on Close', async () => {
    const { user } = setup(380);
    const opener = screen.getByRole('button', { name: 'EV-SPD-015610' });
    await user.click(opener);
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);

    await user.click(opener);
    await user.click(screen.getByRole('button', { name: copy.close }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('pins from the dialog', async () => {
    const { user } = setup(380);
    await user.click(screen.getByRole('button', { name: 'EV-SPD-015610' }));
    await user.click(screen.getByRole('button', { name: 'Pin EV-SPD-015610' }));
    expect(screen.getByTestId('pins').textContent).toBe('EV-SPD-015610');
  });
});
