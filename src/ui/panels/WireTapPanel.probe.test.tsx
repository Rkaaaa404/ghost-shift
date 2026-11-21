import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';
import { toHex } from '../../sim';
import type { WorkerRequest } from '../../sim';
import { copy } from '../copy';
import { loadCase } from '../data/load-case';
import type { CaseData } from '../data/load-case';
import { caseDataFor } from '../test-support/arbitraries';
import { createFakeWorker } from '../test-support/fake-worker';
import type { FakeWorker } from '../test-support/fake-worker';
import { renderPanel } from '../test-support/render';
import { WireTapPanel } from './WireTapPanel';

let data: CaseData;
let worker: FakeWorker;

beforeAll(async () => {
  const w = createFakeWorker('ok');
  data = await loadCase({
    createWorker: () => w,
    buildOnMainThread: () => {
      throw new Error('the fake worker must load the case');
    },
    importCache: () => Promise.resolve(null),
    afterPaint: () => Promise.resolve(),
    workerTimeoutMs: 20_000,
  });
  if (data.worker === undefined) throw new Error('worker was not kept alive');
  worker = w;
}, 60_000);

const probe = (): HTMLElement =>
  document.querySelector('form.gs-probe') as HTMLElement;

const fc03Messages = (w: FakeWorker): WorkerRequest[] =>
  (w.posted as WorkerRequest[]).filter((m) => m.type === 'fc03');

/** Types into a labelled number field. */
function enter(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

/** The hex of one labelled field inside a frame of the probe. */
function probeField(frame: string, label: string): string | undefined {
  const title = within(probe()).getByRole('heading', { name: frame });
  const dt = within(title.parentElement as HTMLElement).getByText(label);
  return dt.nextElementSibling?.textContent ?? undefined;
}

describe('WireTapPanel probe (Should 25)', () => {
  it('shows the form only when the PLC worker exists', () => {
    renderPanel(
      <WireTapPanel cursor={380} index={data.index} worker={worker} />,
      { data },
    );
    expect(screen.getByText(copy.probe.heading)).toBeDefined();
    expect(screen.getByLabelText(copy.probe.offset)).toBeDefined();
    expect(screen.getByLabelText(copy.probe.quantity)).toBeDefined();
    expect(screen.getByRole('button', { name: copy.probe.send })).toBeDefined();
  });

  it('is hidden on the fallback path, where there is no worker', () => {
    const fallback = caseDataFor();
    expect(fallback.worker).toBeUndefined();
    renderPanel(<WireTapPanel cursor={380} index={fallback.index} />, {
      data: fallback,
    });
    expect(screen.queryByText(copy.probe.heading)).toBeNull();
    expect(screen.queryByRole('button', { name: copy.probe.send })).toBeNull();
    // The wire tap itself is unchanged.
    expect(screen.getAllByText('Register values').length).toBeGreaterThan(0);
  });

  it('sends an FC03 request at the cursor and shows request and reply bytes', async () => {
    const { user } = renderPanel(
      <WireTapPanel cursor={380} index={data.index} worker={worker} />,
      { data },
    );
    const before = fc03Messages(worker).length;
    enter(copy.probe.offset, '1');
    enter(copy.probe.quantity, '2');
    await user.click(screen.getByRole('button', { name: copy.probe.send }));

    const sent = fc03Messages(worker)[before];
    expect(sent?.type).toBe('fc03');
    expect(sent?.type === 'fc03' ? sent.t : null).toBe(380);
    const frame = sent?.type === 'fc03' ? sent.frame : new Uint8Array();
    expect(frame).toHaveLength(12);
    expect(frame[7]).toBe(0x03);
    expect(toHex(frame.subarray(8, 10))).toBe('00 01');
    expect(toHex(frame.subarray(10, 12))).toBe('00 02');

    await waitFor(() =>
      expect(within(probe()).getByText(copy.tap.response)).toBeDefined(),
    );
    expect(probeField(copy.tap.request, copy.tap.label.startAddress)).toBe(
      '00 01',
    );
    expect(probeField(copy.tap.request, copy.tap.label.quantity)).toBe('00 02');
    expect(probeField(copy.tap.response, copy.tap.label.byteCount)).toBe('04');
    // Registers 1 and 2 of the poll at 380: the same two values as the poll.
    const record = data.index.pollAt(380);
    if (record === undefined) throw new Error('no poll at 380');
    expect(probeField(copy.tap.response, copy.tap.label.values)).toBe(
      toHex(record.response.subarray(11, 15)),
    );
    const rows = within(probe()).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('40002');
    expect(rows[1]?.textContent).toContain('40003');
  });

  it('shows the exception reply for an offset outside 0 to 4', async () => {
    const { user } = renderPanel(
      <WireTapPanel cursor={380} index={data.index} worker={worker} />,
      { data },
    );
    enter(copy.probe.offset, '5');
    enter(copy.probe.quantity, '1');
    await user.click(screen.getByRole('button', { name: copy.probe.send }));

    await waitFor(() =>
      expect(
        within(probe()).getByText(/Exception 02: Illegal Data Address/),
      ).toBeDefined(),
    );
    expect(copy.modbusException(2)).toBe('Exception 02: Illegal Data Address');
    expect(probeField(copy.tap.response, copy.tap.label.functionCode)).toBe(
      '83',
    );
    expect(probeField(copy.tap.response, copy.tap.label.exceptionCode)).toBe(
      '02',
    );
    expect(within(probe()).queryByRole('table')).toBeNull();
  });

  it('also answers with the exception when the range only starts inside 0 to 4', async () => {
    const { user } = renderPanel(
      <WireTapPanel cursor={380} index={data.index} worker={worker} />,
      { data },
    );
    enter(copy.probe.offset, '3');
    enter(copy.probe.quantity, '3');
    await user.click(screen.getByRole('button', { name: copy.probe.send }));
    await waitFor(() =>
      expect(within(probe()).getByText(/Illegal Data Address/)).toBeDefined(),
    );
  });

  it('sends nothing for a value outside the allowed ranges', async () => {
    const { user } = renderPanel(
      <WireTapPanel cursor={380} index={data.index} worker={worker} />,
      { data },
    );
    const bad: [string, string][] = [
      ['65536', '1'],
      ['0', '0'],
      ['0', '126'],
      ['-1', '1'],
      ['1.5', '1'],
      ['abc', '1'],
      ['', '1'],
      ['65535', '2'],
    ];
    for (const [offset, quantity] of bad) {
      const before = fc03Messages(worker).length;
      enter(copy.probe.offset, offset);
      enter(copy.probe.quantity, quantity);
      await user.click(screen.getByRole('button', { name: copy.probe.send }));
      expect(
        screen.getByText(copy.probe.invalid),
        offset + '/' + quantity,
      ).toBeDefined();
      expect(fc03Messages(worker)).toHaveLength(before);
    }
  });

  it('accepts the extremes of the allowed ranges', async () => {
    const { user } = renderPanel(
      <WireTapPanel cursor={380} index={data.index} worker={worker} />,
      { data },
    );
    const before = fc03Messages(worker).length;
    enter(copy.probe.offset, '65535');
    enter(copy.probe.quantity, '1');
    await user.click(screen.getByRole('button', { name: copy.probe.send }));
    enter(copy.probe.offset, '0');
    enter(copy.probe.quantity, '125');
    await user.click(screen.getByRole('button', { name: copy.probe.send }));
    expect(fc03Messages(worker)).toHaveLength(before + 2);
    expect(screen.queryByText(copy.probe.invalid)).toBeNull();
  });

  it('always sends t equal to the cursor', async () => {
    for (const cursor of [0, 1, 379, 380, 660, 900]) {
      const { user, unmount } = renderPanel(
        <WireTapPanel cursor={cursor} index={data.index} worker={worker} />,
        { data },
      );
      const before = fc03Messages(worker).length;
      await user.click(screen.getByRole('button', { name: copy.probe.send }));
      const sent = fc03Messages(worker).slice(before);
      expect(sent).toHaveLength(1);
      expect(sent[0]?.type === 'fc03' ? sent[0].t : null).toBe(cursor);
      await waitFor(() =>
        expect(within(probe()).getByText(copy.tap.response)).toBeDefined(),
      );
      unmount();
    }
  });

  it('hides a reply while the cursor is earlier than the time it was sent at', async () => {
    function Host(): React.JSX.Element {
      const [cursor, setCursor] = useState(380);
      return (
        <>
          <button type="button" onClick={() => setCursor(300)}>
            earlier
          </button>
          <button type="button" onClick={() => setCursor(380)}>
            later
          </button>
          <WireTapPanel cursor={cursor} index={data.index} worker={worker} />
        </>
      );
    }
    const { user } = renderPanel(<Host />, { data });
    await user.click(screen.getByRole('button', { name: copy.probe.send }));
    await waitFor(() => expect(probe().querySelector('table')).not.toBeNull());
    await user.click(screen.getByRole('button', { name: 'earlier' }));
    expect(probe().querySelector('table')).toBeNull();
    expect(probe().textContent).not.toContain(copy.tap.response);
    await user.click(screen.getByRole('button', { name: 'later' }));
    expect(probe().querySelector('table')).not.toBeNull();
  });

  it('shows a failure message when the worker answers with an error', async () => {
    const bad = createFakeWorker('error-reply');
    const { user } = renderPanel(
      <WireTapPanel cursor={380} index={data.index} worker={bad} />,
      { data },
    );
    await user.click(screen.getByRole('button', { name: copy.probe.send }));
    expect(await screen.findByText(copy.probe.failed)).toBeDefined();
  });
});
