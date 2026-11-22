import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { renderPanel, renderWithReducer } from '../test-support/render';
import { EvidenceChip } from './EvidenceChip';

const data = caseDataFor();
const ID = 'EV-SPD-015610';

describe('EvidenceChip (11.4)', () => {
  it('shows "{witness name}, {time}", then the ID, then a Pin control', () => {
    renderPanel(<EvidenceChip id={ID} />, {
      state: readyState(data, { cursor: 660 }),
    });
    const names = screen.getAllByRole('button').map((b) => b.textContent);
    expect(names).toEqual(['The Belt, 01:56:10', ID, 'Pin']);
    expect(
      screen.getByRole('button', { name: 'The Belt, 01:56:10' }),
    ).toBeDefined();
    expect(screen.getByRole('button', { name: `Pin ${ID}` })).toBeDefined();
  });

  it('opens the Evidence_Detail from the label and from the ID', async () => {
    const { user, dispatch } = renderPanel(<EvidenceChip id={ID} />, {
      state: readyState(data, { cursor: 660 }),
    });
    await user.click(
      screen.getByRole('button', { name: 'The Belt, 01:56:10' }),
    );
    await user.click(screen.getByRole('button', { name: ID }));
    expect(dispatch).toHaveBeenNthCalledWith(1, {
      type: 'detailOpened',
      id: ID,
    });
    expect(dispatch).toHaveBeenNthCalledWith(2, {
      type: 'detailOpened',
      id: ID,
    });
  });

  it('pins and unpins through the reducer', async () => {
    const { user } = renderWithReducer(
      (state) => (
        <>
          <EvidenceChip id={ID} />
          <output>{state.pinSet.join(',')}</output>
        </>
      ),
      { state: readyState(data, { cursor: 660 }) },
    );
    await user.click(screen.getByRole('button', { name: `Pin ${ID}` }));
    expect(screen.getByRole('status')).toHaveTextContent(ID);
    expect(screen.getByRole('button', { name: `Unpin ${ID}` })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: `Unpin ${ID}` }));
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('shows only the ID and the Pin for an unknown ID', () => {
    renderPanel(<EvidenceChip id="EV-XXX-000000" />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'EV-XXX-000000',
      'Pin',
    ]);
  });
});
