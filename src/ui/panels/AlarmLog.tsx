import { memo } from 'react';
import { wallClock } from '../../engine';
import { PinControl } from '../components/PinControl';
import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';
import { torqueLatched } from './status-word';

/**
 * Alarms and status-bit changes up to the cursor, in order (7.1, 7.3, 7.4).
 * Alarms get a triangle and status changes a diamond, so no state is colour alone.
 * `printout` (12.3) renders each row as a paper slip: time, shape, summary,
 * latched tag, ID and Pin_Control.
 */
export const AlarmLog = memo(function AlarmLog({
  cursor,
  index,
  variant = 'table',
}: {
  cursor: number;
  index: LedgerIndex;
  variant?: 'table' | 'printout';
}): React.JSX.Element {
  const rows = index.logRowsUpTo(cursor);
  if (rows.length === 0) return <p className="gs-muted">{copy.log.empty}</p>;
  const latched = torqueLatched(index, cursor);
  if (variant === 'printout') {
    return (
      <ol className="gs-printouts gs-log-printouts">
        {rows.map((row) => (
          <li key={row.id} className="gs-printout">
            <span className="gs-mono">{wallClock(row.t)}</span>{' '}
            <span aria-hidden="true">
              {row.kind === 'alarm' ? copy.glyph.alarm : copy.glyph.status}
            </span>{' '}
            <span>{row.summary}</span>
            {latched && row.id === 'EV-ALM-1' ? (
              <strong className="gs-latched"> {copy.latched}</strong>
            ) : null}{' '}
            <span className="gs-mono gs-printout-id">{row.id}</span>{' '}
            <PinControl id={row.id} />
          </li>
        ))}
      </ol>
    );
  }
  return (
    <table className="gs-table gs-log">
      <thead>
        <tr>
          <th scope="col">{copy.log.head.time}</th>
          <th scope="col">{copy.log.head.id}</th>
          <th scope="col">{copy.log.head.entry}</th>
          <th scope="col">{copy.log.head.pin}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            <td className="gs-mono">{wallClock(row.t)}</td>
            <td className="gs-mono">{row.id}</td>
            <td>
              <span aria-hidden="true">
                {row.kind === 'alarm' ? copy.glyph.alarm : copy.glyph.status}
              </span>{' '}
              {row.summary}
              {latched && row.id === 'EV-ALM-1' ? (
                <strong className="gs-latched"> {copy.latched}</strong>
              ) : null}
            </td>
            <td>
              <PinControl id={row.id} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
});
