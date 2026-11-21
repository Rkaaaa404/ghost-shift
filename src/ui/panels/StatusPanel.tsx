import { memo } from 'react';
import { PinControl } from '../components/PinControl';
import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';
import { TORQUE_WARNING_MASK, statusWordAt } from './status-word';

/** Bits 1 to 3 (torque warning, thermal trip, E-stop) are fault bits. */
const FAULT_FROM_BIT = 1;

/**
 * The four status bits at the cursor (7.2 to 7.4). Each shows ON or OFF as
 * text and a square shape; an ON fault bit also shows a triangle.
 */
export const StatusPanel = memo(function StatusPanel({
  cursor,
  index,
}: {
  cursor: number;
  index: LedgerIndex;
}): React.JSX.Element {
  const sts = statusWordAt(index, cursor);
  if (sts === undefined) return <p className="gs-muted">{copy.tap.none}</p>;
  const latched = (sts.raw & TORQUE_WARNING_MASK) !== 0;
  return (
    <div>
      <ul className="gs-bits">
        {copy.bit.map((name, bit) => {
          const on = (sts.raw & (1 << bit)) !== 0;
          return (
            <li key={name} className="gs-bit">
              <span className="gs-bit-name">{name}</span>{' '}
              <span className="gs-mono">
                <span aria-hidden="true">
                  {on ? copy.glyph.on : copy.glyph.off}
                </span>{' '}
                {on ? copy.on : copy.off}
              </span>
              {on && bit >= FAULT_FROM_BIT ? (
                <span aria-hidden="true"> {copy.glyph.alarm}</span>
              ) : null}
              {bit === 1 && latched ? (
                <strong className="gs-latched"> {copy.latched}</strong>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="gs-readout-row">
        <span className="gs-mono">{copy.statusSample(sts.id)}</span>
        <PinControl id={sts.id} />
      </div>
    </div>
  );
});
