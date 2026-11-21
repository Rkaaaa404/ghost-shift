import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MAX_PINS } from '../constants';
import {
  applyActions,
  caseDataFor,
  readyState,
} from '../test-support/arbitraries';
import { renderPanel, renderWithReducer } from '../test-support/render';
import { EvidenceLink } from './EvidenceLink';
import { PinControl } from './PinControl';

const data = caseDataFor();

describe('PinControl', () => {
  it('is a toggle button named "Pin <id>" when the entry is not pinned', () => {
    renderPanel(<PinControl id="EV-SPD-015610" />);
    const button = screen.getByRole('button', { name: 'Pin EV-SPD-015610' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveTextContent('Pin');
  });

  it('is named "Unpin <id>" and pressed when the entry is in Visible_Pins', () => {
    const state = applyActions(readyState(data, { cursor: 380 }), {
      type: 'pin',
      id: 'EV-SPD-015610',
    });
    renderPanel(<PinControl id="EV-SPD-015610" />, { state });
    expect(
      screen.getByRole('button', { name: 'Unpin EV-SPD-015610' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('pins and unpins through the reducer', async () => {
    const { user } = renderWithReducer(
      (state) => (
        <>
          <PinControl id="EV-SPD-015610" />
          <output>{state.pinSet.join(',')}</output>
        </>
      ),
      { state: readyState(data, { cursor: 380 }) },
    );
    await user.click(screen.getByRole('button', { name: 'Pin EV-SPD-015610' }));
    expect(screen.getByRole('status')).toHaveTextContent('EV-SPD-015610');
    expect(
      screen.getByRole('button', { name: 'Unpin EV-SPD-015610' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await user.click(
      screen.getByRole('button', { name: 'Unpin EV-SPD-015610' }),
    );
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('shows a hidden pin as not pressed', () => {
    const state = applyActions(
      readyState(data, { cursor: 380 }),
      { type: 'pin', id: 'EV-STS-015620-B1' },
      { type: 'cursorSet', t: 370 },
    );
    renderPanel(<PinControl id="EV-SPD-015610" />, { state });
    expect(
      screen.getByRole('button', { name: 'Pin EV-SPD-015610' }),
    ).toHaveAttribute('aria-pressed', 'false');
  });

  it('disables pinning, but not unpinning, while the board holds 64 IDs', () => {
    const ids = data.ledger
      .visibleAt(900)
      .slice(0, MAX_PINS)
      .map((e) => e.id);
    const state = applyActions(
      readyState(data, { cursor: 900 }),
      ...ids.map((id) => ({ type: 'pin' as const, id })),
    );
    expect(state.pinSet).toHaveLength(MAX_PINS);
    const free = data.ledger.visibleAt(900).find((e) => !ids.includes(e.id));
    expect(free).toBeDefined();
    renderPanel(
      <>
        <PinControl id={free?.id ?? ''} />
        <PinControl id={ids[0] ?? ''} />
      </>,
      { state },
    );
    expect(
      screen.getByRole('button', { name: `Pin ${free?.id}` }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: `Unpin ${ids[0]}` }),
    ).toBeEnabled();
  });
});

describe('EvidenceLink', () => {
  it('dispatches detailOpened for its ID', async () => {
    const { user, dispatch } = renderPanel(<EvidenceLink id="EV-SPD-015610" />);
    await user.click(screen.getByRole('button', { name: 'EV-SPD-015610' }));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'detailOpened',
      id: 'EV-SPD-015610',
    });
  });
});
