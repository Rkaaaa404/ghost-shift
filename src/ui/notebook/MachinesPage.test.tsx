import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { copy } from '../copy';
import type { UiState } from '../state/state';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { renderPanel, renderWithReducer } from '../test-support/render';
import { MachinesPage } from './MachinesPage';

const data = caseDataFor();

function page(cursor: number, extra: Partial<UiState> = {}) {
  const onAsk = vi.fn();
  const state = readyState(data, { cursor, maxVisited: 660, ...extra });
  const out = renderPanel(
    <MachinesPage
      cursor={cursor}
      index={data.index}
      underTheHood={false}
      onAsk={onAsk}
    />,
    { data, state },
  );
  return { ...out, onAsk };
}

describe('MachinesPage (9.1 to 9.9)', () => {
  it('lists the cards in witness order: Drive, Stator, Belt, Logbook, Bearing', () => {
    page(380);
    const titles = screen
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent?.replace(/\?$/, '').trim());
    expect(titles[0]).toContain('Motor current');
    const order = [
      'Motor current',
      'Winding temperature',
      'Belt speed',
      copy.machines.logbook,
      'Vibration',
    ];
    let from = 0;
    for (const t of order) {
      const at = titles.findIndex((x, i) => i >= from && x?.includes(t));
      expect(at, t).toBeGreaterThanOrEqual(from);
      from = at + 1;
    }
  });

  it('at 370 reads "Belt: 1,197 rpm, normal" with a Pin for EV-SPD-015610', () => {
    page(370);
    expect(screen.getByText('Belt: 1,197 rpm, normal')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Pin EV-SPD-015610' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Normal: 1,150–1,250 rpm')).toBeInTheDocument();
  });

  it('at 371 reads below normal with a Pin for EV-SPD-015611', () => {
    page(371);
    const reading = screen.getByText(/^Belt: .* rpm, below normal$/);
    expect(reading).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Pin EV-SPD-015611' }),
    ).toBeInTheDocument();
  });

  it('marks the band with a shape and the words', () => {
    page(371);
    const reading = screen.getByText(/below normal$/);
    expect(reading.textContent).toContain('▼');
    expect(reading.textContent).toContain('below normal');
  });

  it('at 380 shows "Torque warning: on" and the latched tag with the plain sentence', () => {
    page(380);
    expect(screen.getByText('Torque warning: on')).toBeInTheDocument();
    expect(
      screen.getByText(copy.latched, { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.machines.nobodyAck)).toBeInTheDocument();
    expect(screen.getByText('Running: on')).toBeInTheDocument();
    expect(screen.getByText('E-stop: off')).toBeInTheDocument();
  });

  it('shows no latched tag before the warning', () => {
    page(300);
    expect(screen.getByText('Torque warning: off')).toBeInTheDocument();
    expect(screen.queryByText(copy.machines.nobodyAck)).toBeNull();
    expect(screen.queryByText(copy.latched, { exact: false })).toBeNull();
  });

  it('shows no status-word ID text on the Logbook card', () => {
    page(380);
    const card = screen
      .getByRole('heading', { name: copy.machines.logbook })
      .closest('article') as HTMLElement;
    expect(card.textContent).not.toMatch(/EV-STS/);
    expect(card.textContent).not.toMatch(/40004/);
    expect(
      within(card).getByRole('button', { name: /^Pin EV-STS-/ }),
    ).toBeInTheDocument();
  });

  it('puts a Term_Button on the card labels', () => {
    page(380);
    for (const term of [
      'motor current',
      'winding temperature',
      'rpm',
      'vibration',
      'status bits',
      'thermal trip',
      'e-stop',
      'latched and not acknowledged',
    ]) {
      expect(
        screen.getByRole('button', { name: `What is ${term}?` }),
      ).toBeInTheDocument();
    }
  });

  it('calls onAsk with the card witness', async () => {
    const { user, onAsk } = page(380);
    await user.click(screen.getByRole('button', { name: 'Ask The Belt' }));
    expect(onAsk).toHaveBeenLastCalledWith('belt');
    await user.click(screen.getByRole('button', { name: 'Ask The Logbook' }));
    expect(onAsk).toHaveBeenLastCalledWith('logbook');
    await user.click(screen.getByRole('button', { name: 'Ask The Drive' }));
    await user.click(screen.getByRole('button', { name: 'Ask The Stator' }));
    await user.click(screen.getByRole('button', { name: 'Ask The Bearing' }));
    expect(onAsk.mock.calls.map((c) => c[0])).toEqual([
      'belt',
      'logbook',
      'drive',
      'stator',
      'bearing',
    ]);
  });

  it('has Last 8 hours only on the Stator and Bearing cards', async () => {
    const { user } = page(380);
    const toggles = screen.getAllByRole('button', {
      name: copy.machines.last8h,
    });
    expect(toggles).toHaveLength(2);
    expect(toggles[0]).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(copy.trend.TMP, { exact: false })).toBeNull();
    await user.click(toggles[0] as HTMLElement);
    expect(toggles[0]).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('img', { name: new RegExp(copy.trend.TMP) }),
    ).toBeInTheDocument();
  });

  it('renders no live region, so a Cursor change announces nothing (9.9)', async () => {
    const { container } = page(380);
    expect(
      container.querySelector(
        '[aria-live], [role="status"], [role="alert"], [role="log"]',
      ),
    ).toBeNull();
    const out = renderWithReducer(
      (s: UiState) => (
        <MachinesPage
          cursor={s.cursor}
          index={data.index}
          underTheHood={false}
          onAsk={() => undefined}
        />
      ),
      { state: readyState(data, { cursor: 300, maxVisited: 660 }), data },
    );
    expect(out.container.querySelector('[aria-live]')).toBeNull();
  });
});
