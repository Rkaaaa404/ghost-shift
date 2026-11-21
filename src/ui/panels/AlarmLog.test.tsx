import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../copy';
import { caseDataFor } from '../test-support/arbitraries';
import { renderPanel } from '../test-support/render';
import { AlarmLog } from './AlarmLog';
import { StatusPanel } from './StatusPanel';

const data = caseDataFor();

function setup(cursor: number) {
  return renderPanel(
    <>
      <AlarmLog cursor={cursor} index={data.index} />
      <StatusPanel cursor={cursor} index={data.index} />
    </>,
    { data },
  );
}

const bitRow = (name: string): HTMLElement => {
  const row = screen.getByText(name).closest('li');
  if (row === null) throw new Error(`no row for ${name}`);
  return row;
};

describe('AlarmLog and StatusPanel (7.1 to 7.5)', () => {
  it('at 379 the torque warning is OFF and EV-ALM-1 is absent', () => {
    setup(379);
    expect(bitRow('Torque warning').textContent).toContain(copy.off);
    expect(bitRow('Torque warning').textContent).not.toContain(copy.on);
    expect(screen.queryByText('EV-ALM-1')).toBeNull();
    expect(screen.queryByText(copy.latched, { exact: false })).toBeNull();
  });

  it('at 380 the torque warning is ON, latched, and EV-ALM-1 and EV-STS-015620-B1 are listed with Pin controls', () => {
    setup(380);
    expect(bitRow('Torque warning').textContent).toContain(copy.on);
    // The latched tag shows in the Status_Panel and on the EV-ALM-1 row.
    expect(screen.getAllByText(copy.latched, { exact: false })).toHaveLength(2);
    const alarmRow = screen.getByText('EV-ALM-1').closest('tr');
    if (alarmRow === null) throw new Error('no alarm row');
    expect(alarmRow.textContent).toContain(copy.latched);
    expect(
      within(alarmRow).getByRole('button', { name: 'Pin EV-ALM-1' }),
    ).toBeDefined();
    const changeRow = screen.getByText('EV-STS-015620-B1').closest('tr');
    if (changeRow === null) throw new Error('no status-change row');
    expect(
      within(changeRow).getByRole('button', { name: 'Pin EV-STS-015620-B1' }),
    ).toBeDefined();
  });

  it('at 605 the thermal trip and E-stop are ON with a triangle and Run is OFF', () => {
    setup(605);
    for (const name of ['Thermal trip', 'E-stop']) {
      const row = bitRow(name);
      expect(row.textContent).toContain(copy.on);
      expect(row.textContent).toContain(copy.glyph.alarm);
    }
    expect(bitRow('Run').textContent).toContain(copy.off);
    expect(bitRow('Run').textContent).not.toContain(copy.glyph.alarm);
  });

  it('gives every bit state both text and a shape', () => {
    for (const c of [0, 379, 380, 605]) {
      const { unmount } = setup(c);
      for (const name of copy.bit) {
        const text = bitRow(name).textContent ?? '';
        expect(text).toMatch(/ON|OFF/);
        expect(text).toMatch(/[■□]/);
      }
      unmount();
    }
  });

  it('lists the status-change rows with a diamond and the alarm rows with a triangle', () => {
    setup(605);
    const alarm = screen.getByText('EV-ALM-2').closest('tr');
    const status = screen.getByText('EV-STS-015620-B1').closest('tr');
    expect(alarm?.textContent).toContain(copy.glyph.alarm);
    expect(status?.textContent).toContain(copy.glyph.status);
  });
});
