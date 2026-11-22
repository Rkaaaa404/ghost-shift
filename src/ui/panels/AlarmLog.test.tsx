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

describe('AlarmLog printout variant (12.3)', () => {
  function printouts(cursor: number) {
    const out = renderPanel(
      <AlarmLog cursor={cursor} index={data.index} variant="printout" />,
      { data },
    );
    const slips = Array.from(
      out.container.querySelectorAll<HTMLElement>('.gs-printout'),
    );
    return { ...out, slips };
  }

  it('shows nothing but the empty line before any alarm or status change', () => {
    const { slips } = printouts(0);
    expect(slips).toHaveLength(0);
    expect(screen.getByText(copy.log.empty)).toBeDefined();
  });

  it('at 380 renders one slip per row with time, shape, summary, latched tag, ID and Pin, in that order', () => {
    const { slips, container } = printouts(380);
    expect(container.querySelector('table')).toBeNull();
    const rows = data.index.logRowsUpTo(380);
    expect(slips).toHaveLength(rows.length);
    const alarm = slips.find((s) => s.textContent?.includes('EV-ALM-1'));
    if (alarm === undefined) throw new Error('no EV-ALM-1 slip');
    const text = alarm.textContent ?? '';
    const entry = rows.find((r) => r.id === 'EV-ALM-1');
    const at = [
      '01:56:20',
      copy.glyph.alarm,
      entry?.summary ?? 'missing',
      copy.latched,
      'EV-ALM-1',
    ].map((part) => text.indexOf(part));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(
      within(alarm).getByRole('button', { name: 'Pin EV-ALM-1' }),
    ).toBeDefined();
    const change = slips.find((s) =>
      s.textContent?.includes('EV-STS-015620-B1'),
    );
    expect(change?.textContent).toContain(copy.glyph.status);
    expect(change?.textContent).not.toContain(copy.latched);
  });

  it('at 379 has no EV-ALM-1 slip and no latched tag', () => {
    const { container } = printouts(379);
    expect(container.textContent).not.toContain('EV-ALM-1');
    expect(container.textContent).not.toContain(copy.latched);
  });

  it('at 605 keeps the rows in time order', () => {
    const { slips } = printouts(605);
    const ids = data.index.logRowsUpTo(605).map((r) => r.id);
    expect(
      slips.map((s) => ids.find((id) => s.textContent?.includes(id))),
    ).toEqual(ids);
  });
});
