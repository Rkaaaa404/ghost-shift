import { memo } from 'react';
import { PinControl } from '../components/PinControl';
import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';
import { TermButton } from '../onboarding/TermButton';
import { TORQUE_WARNING_MASK, statusWordAt } from './status-word';

/** Bits 1 to 3 (torque warning, thermal trip, E-stop) are fault bits. */
const FAULT_FROM_BIT = 1;

/**
 * The four status bits at the cursor (7.2 to 7.4). Each shows ON or OFF as
 * text and a square shape; an ON fault bit also shows a triangle.
 */
/** Glossary term next to each plain bit row, by bit number. */
const BIT_TERMS: Readonly<Record<number, string>> = {
  2: 'thermal trip',
  3: 'e-stop',
};

export const StatusPanel = memo(function StatusPanel({
  cursor,
  index,
  variant = 'full',
}: {
  cursor: number;
  index: LedgerIndex;
  /** 'plain' is the Machines page Logbook card: words and shapes, no status-word ID text (9.5). */
  variant?: 'full' | 'plain';
}): React.JSX.Element {
  const sts = statusWordAt(index, cursor);
  if (sts === undefined) return <p className="gs-muted">{copy.tap.none}</p>;
  const latched = (sts.raw & TORQUE_WARNING_MASK) !== 0;
  if (variant === 'plain') {
    return (
      <div>
        <ul className="gs-bits">
          {copy.machines.bits.map((name, bit) => {
            const on = (sts.raw & (1 << bit)) !== 0;
            const term = BIT_TERMS[bit];
            return (
              <li key={name} className="gs-bit">
                <span aria-hidden="true">
                  {on ? copy.glyph.on : copy.glyph.off}
                </span>{' '}
                <span className="gs-mono">
                  {copy.machines.bitState(name, on)}
                </span>
                {on && bit >= FAULT_FROM_BIT ? (
                  <span aria-hidden="true"> {copy.glyph.alarm}</span>
                ) : null}
                {term === undefined ? null : <TermButton term={term} />}
                {bit === 1 && latched ? (
                  <>
                    <strong className="gs-latched"> {copy.latched}</strong>
                    <TermButton term="latched and not acknowledged" />
                    <p className="gs-muted">{copy.machines.nobodyAck}</p>
                  </>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div className="gs-readout-row">
          <TermButton term="status bits" />
          <PinControl id={sts.id} />
        </div>
      </div>
    );
  }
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
