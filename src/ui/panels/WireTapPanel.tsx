import { memo } from 'react';
import { wallClock } from '../../engine';
import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';
import { decodePoll } from './wire-fields';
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

/**
 * The request and response of the poll at the cursor, as hex groups and a
 * decoded table (6.1 to 6.5). It reads only `pollAt(cursor)`.
 */
export const WireTapPanel = memo(function WireTapPanel({
  cursor,
  index,
}: {
  cursor: number;
  index: LedgerIndex;
}): React.JSX.Element {
  const record = index.pollAt(cursor);
  if (record === undefined) return <p className="gs-muted">{copy.tap.none}</p>;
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
              </tr>
            </thead>
            <tbody>
              {decoded.rows.map((row) => (
                <tr key={row.address}>
                  <td className="gs-mono">{row.address}</td>
                  <td className="gs-mono">{row.code}</td>
                  <td className="gs-mono">{row.raw}</td>
                  <td className="gs-mono">{row.value}</td>
                </tr>
              ))}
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
    </div>
  );
});
