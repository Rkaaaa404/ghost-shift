import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { toHex } from '../../sim';
import { copy } from '../copy';
import { caseDataFor } from '../test-support/arbitraries';
import { renderPanel } from '../test-support/render';
import { WireTapPanel } from './WireTapPanel';

const data = caseDataFor();

/** The hex text of one labelled field inside the Request or Response frame. */
function fieldHex(frame: string, label: string): string | undefined {
  const title = screen.getByRole('heading', { name: frame });
  const dt = within(title.parentElement as HTMLElement).getByText(label);
  return dt.nextElementSibling?.textContent ?? undefined;
}

describe('WireTapPanel (6.1, 6.2, 6.3, 6.5)', () => {
  it('shows labelled byte groups and a decoded table at 380', () => {
    renderPanel(<WireTapPanel cursor={380} index={data.index} />, { data });
    const record = data.index.pollAt(380);
    if (record === undefined) throw new Error('no poll at 380');
    expect(record.request).toHaveLength(12);
    expect(record.response).toHaveLength(19);

    for (const label of [
      'Transaction ID',
      'Protocol ID',
      'Length',
      'Unit ID',
      'Function code',
      'Starting address',
      'Quantity',
      'Byte count',
      'Register values',
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    // The whole request and response appear as hex, split over the groups.
    expect(fieldHex('Request', 'Starting address')).toBe(
      toHex(record.request.subarray(8, 10)),
    );
    expect(fieldHex('Request', 'Quantity')).toBe('00 05');
    expect(fieldHex('Response', 'Byte count')).toBe('0a');
    expect(fieldHex('Response', 'Register values')).toBe(
      toHex(record.response.subarray(9, 19)),
    );

    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(
      rows.map((r) => within(r).getAllByRole('cell')[0]?.textContent),
    ).toEqual(['40001', '40002', '40003', '40004', '40005']);
    const sts = rows[3];
    if (sts === undefined) throw new Error('no STS row');
    // The poll at 380 precedes the scan that sets bit 1 (6.6: decoded = sample at t).
    expect(sts.textContent).toContain('Run');
    expect(sts.textContent).not.toContain('Torque warning');
    expect(rows[2]?.textContent).toContain('rpm');
  });

  it('names the set status bits once the poll after the change is shown (381)', () => {
    renderPanel(<WireTapPanel cursor={381} index={data.index} />, { data });
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows[3]?.textContent).toContain('Run, Torque warning');
  });

  it('renders the hex as plain selectable text', () => {
    const { container } = renderPanel(
      <WireTapPanel cursor={380} index={data.index} />,
      { data },
    );
    const hex = container.querySelector('.gs-hex');
    expect(hex?.tagName).toBe('DD');
    expect(hex?.children).toHaveLength(0);
  });

  it('shows "Malformed frame" with the raw hex for a corrupted record', () => {
    const record = data.index.pollAt(380);
    if (record === undefined) throw new Error('no poll at 380');
    const corrupt = { ...record, response: record.response.slice(0, 12) };
    const index = { ...data.index, pollAt: () => corrupt };
    renderPanel(<WireTapPanel cursor={380} index={index} />, { data });
    expect(screen.getByText(new RegExp(copy.tap.malformed))).toBeDefined();
    expect(screen.getByText(new RegExp(toHex(corrupt.response)))).toBeDefined();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows an exception reply as malformed with its code', () => {
    const record = data.index.pollAt(380);
    if (record === undefined) throw new Error('no poll at 380');
    const exception = new Uint8Array([0, 1, 0, 0, 0, 3, 1, 0x83, 2]);
    const index = {
      ...data.index,
      pollAt: () => ({ ...record, response: exception }),
    };
    renderPanel(<WireTapPanel cursor={380} index={index} />, { data });
    expect(screen.getByText(new RegExp(copy.tap.malformed))).toBeDefined();
    expect(screen.getByText(copy.modbusException(2))).toBeDefined();
  });
});
