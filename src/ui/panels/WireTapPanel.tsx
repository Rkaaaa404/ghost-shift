import { memo, useEffect, useId, useRef, useState } from 'react';
import { wallClock } from '../../engine';
import { decodeResponse } from '../../sim';
import type { WorkerRequest, WorkerResponse } from '../../sim';
import { PinControl } from '../components/PinControl';
import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';
import {
  POLL_SIGNALS,
  decodePoll,
  decodedRow,
  encodeFc03Request,
  exceptionFields,
  parseProbeForm,
  requestFields,
  responseFieldsFor,
} from './wire-fields';
import type { FieldGroup } from './wire-fields';

function Fields({
  title,
  groups,
}: {
  title: string;
  groups: readonly FieldGroup[];
}): React.JSX.Element {
  return (
    <div className="gs-frame">
      <h3 className="gs-frame-title">{title}</h3>
      <dl className="gs-fields">
        {groups.map((g) => (
          <div key={g.label} className="gs-field">
            <dt className="gs-muted">{g.label}</dt>
            <dd className="gs-mono gs-hex">{g.hex}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

interface ProbeResult {
  /** The cursor the request was sent at. */
  t: number;
  request: Uint8Array;
  /** The starting offset that was requested. */
  start: number;
  /** Null when the PLC did not reply. */
  reply: Uint8Array | null;
}

function ProbeReply({
  reply,
  start,
}: {
  reply: Uint8Array | null;
  start: number;
}): React.JSX.Element {
  if (reply === null) return <p className="gs-muted">{copy.probe.noReply}</p>;
  const decoded = decodeResponse(reply);
  if (!decoded.ok) {
    return (
      <p className="gs-malformed-text">
        {copy.glyph.alarm} {copy.tap.malformed}
      </p>
    );
  }
  const value = decoded.value;
  if (value.kind === 'exception') {
    return (
      <>
        <Fields title={copy.tap.response} groups={exceptionFields(reply)} />
        <p className="gs-malformed-text">
          {copy.glyph.alarm} {copy.modbusException(value.exceptionCode)}
        </p>
      </>
    );
  }
  return (
    <>
      <Fields title={copy.tap.response} groups={responseFieldsFor(reply)} />
      <ProbeRows start={start} values={value.values} />
    </>
  );
}

function ProbeRows({
  start,
  values,
}: {
  start: number;
  values: readonly number[];
}): React.JSX.Element {
  return (
    <table className="gs-table">
      <thead>
        <tr>
          <th scope="col">{copy.tap.head.address}</th>
          <th scope="col">{copy.tap.head.signal}</th>
          <th scope="col">{copy.tap.head.raw}</th>
          <th scope="col">{copy.tap.head.value}</th>
        </tr>
      </thead>
      <tbody>
        {values.map((raw, i) => {
          const code = POLL_SIGNALS[start + i];
          const row =
            code === undefined ? null : decodedRow(code, start + i, raw);
          return (
            <tr key={start + i}>
              <td className="gs-mono">{40001 + start + i}</td>
              <td className="gs-mono">{row?.code ?? ''}</td>
              <td className="gs-mono">{raw}</td>
              <td className="gs-mono">{row?.value ?? ''}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * Sends the player's own FC03 request to the PLC worker (Should 25). The
 * request always carries the cursor as its time, and a reply is shown only
 * while the cursor is at or after the time it was sent at.
 */
function ModbusProbe({
  cursor,
  worker,
}: {
  cursor: number;
  worker: Worker;
}): React.JSX.Element {
  const ids = useId();
  const [offset, setOffset] = useState('0');
  const [quantity, setQuantity] = useState('5');
  const [invalid, setInvalid] = useState(false);
  const [failed, setFailed] = useState(false);
  const [result, setResult] = useState<ProbeResult | null>(null);
  const transaction = useRef(0);
  const pending = useRef<{
    t: number;
    request: Uint8Array;
    start: number;
  } | null>(null);

  useEffect(() => {
    function onMessage(event: MessageEvent<WorkerResponse>): void {
      const msg = event.data;
      const waiting = pending.current;
      if (waiting === null) return;
      if (msg.type === 'fc03' && msg.t === waiting.t) {
        pending.current = null;
        setResult({ ...waiting, reply: msg.frame });
      } else if (msg.type === 'error') {
        pending.current = null;
        setFailed(true);
      }
    }
    worker.addEventListener('message', onMessage);
    return () => worker.removeEventListener('message', onMessage);
  }, [worker]);

  function send(event: React.FormEvent): void {
    event.preventDefault();
    const parsed = parseProbeForm(offset, quantity);
    setInvalid(parsed === null);
    if (parsed === null) return;
    transaction.current = (transaction.current + 1) & 0xffff;
    const frame = encodeFc03Request(
      transaction.current,
      parsed.offset,
      parsed.quantity,
    );
    pending.current = { t: cursor, request: frame, start: parsed.offset };
    setFailed(false);
    const message: WorkerRequest = { type: 'fc03', t: cursor, frame };
    worker.postMessage(message);
  }

  const shown = result !== null && result.t <= cursor ? result : null;
  return (
    <form className="gs-probe" onSubmit={send}>
      <h3 className="gs-frame-title">{copy.probe.heading}</h3>
      <div className="gs-probe-fields">
        <label htmlFor={`${ids}-offset`}>{copy.probe.offset}</label>
        <input
          id={`${ids}-offset`}
          className="gs-mono"
          inputMode="numeric"
          value={offset}
          onChange={(e) => setOffset(e.target.value)}
        />
        <label htmlFor={`${ids}-quantity`}>{copy.probe.quantity}</label>
        <input
          id={`${ids}-quantity`}
          className="gs-mono"
          inputMode="numeric"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
        <button type="submit">{copy.probe.send}</button>
      </div>
      {invalid ? <p className="gs-panel-error">{copy.probe.invalid}</p> : null}
      {failed ? <p className="gs-panel-error">{copy.probe.failed}</p> : null}
      {shown === null ? null : (
        <div>
          <p className="gs-muted gs-mono">{copy.tapPoll(wallClock(shown.t))}</p>
          <Fields
            title={copy.tap.request}
            groups={requestFields(shown.request)}
          />
          <ProbeReply reply={shown.reply} start={shown.start} />
        </div>
      )}
    </form>
  );
}
/**
 * The request and response of the poll at the cursor, as hex groups and a
 * decoded table (6.1 to 6.5). It reads only `pollAt(cursor)`.
 */
export const WireTapPanel = memo(function WireTapPanel({
  cursor,
  index,
  worker,
  pins = false,
}: {
  cursor: number;
  index: LedgerIndex;
  /** Adds a Pin_Control to each register row, for the sample the poll read (Under_The_Hood, 12.4). */
  pins?: boolean;
  /** The PLC worker; the probe is offered only when it exists (Should 25). */
  worker?: Worker | undefined;
}): React.JSX.Element {
  const record = index.pollAt(cursor);
  const probe =
    worker === undefined ? null : (
      <ModbusProbe cursor={cursor} worker={worker} />
    );
  if (record === undefined) {
    return (
      <div>
        <p className="gs-muted">{copy.tap.none}</p>
        {probe}
      </div>
    );
  }
  const decoded = decodePoll(record);
  return (
    <div>
      <p className="gs-muted gs-mono">{copy.tapPoll(wallClock(record.t))}</p>
      {decoded.ok ? (
        <>
          <Fields title={copy.tap.request} groups={decoded.request} />
          <Fields title={copy.tap.response} groups={decoded.response} />
          <table className="gs-table">
            <thead>
              <tr>
                <th scope="col">{copy.tap.head.address}</th>
                <th scope="col">{copy.tap.head.signal}</th>
                <th scope="col">{copy.tap.head.raw}</th>
                <th scope="col">{copy.tap.head.value}</th>
                {pins ? <th scope="col">{copy.tap.head.pin}</th> : null}
              </tr>
            </thead>
            <tbody>
              {decoded.rows.map((row) => {
                const sample = pins
                  ? index.sampleAt(row.code, record.t)
                  : undefined;
                return (
                  <tr key={row.address}>
                    <td className="gs-mono">{row.address}</td>
                    <td className="gs-mono">{row.code}</td>
                    <td className="gs-mono">{row.raw}</td>
                    <td className="gs-mono">{row.value}</td>
                    {pins ? (
                      <td>
                        {sample === undefined ? null : (
                          <PinControl id={sample.id} />
                        )}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      ) : (
        <div className="gs-malformed">
          <p className="gs-malformed-text">
            {copy.glyph.alarm} {copy.tap.malformed}
          </p>
          {decoded.exceptionCode === null ? null : (
            <p className="gs-mono">
              {copy.modbusException(decoded.exceptionCode)}
            </p>
          )}
          <p className="gs-mono gs-hex">
            {copy.tap.request}: {decoded.requestHex}
          </p>
          <p className="gs-mono gs-hex">
            {copy.tap.response}: {decoded.responseHex}
          </p>
        </div>
      )}
      {probe}
    </div>
  );
});
