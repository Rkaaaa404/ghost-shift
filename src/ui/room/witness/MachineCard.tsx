import { memo, useId } from 'react';
import { WITNESS_NAMES } from '../../../engine';
import type { Witness } from '../../../sim';
import { copy } from '../../copy';
import type { LedgerIndex } from '../../data/ledger-index';
import type { ChartCode } from '../../panels/charts/axes';
import { SensorReading } from './SensorReading';

/** The witness that owns each charted signal (register-map.md). */
export const MACHINE_WITNESS: Readonly<Record<ChartCode, Witness>> = {
  CUR: 'drive',
  TMP: 'stator',
  SPD: 'belt',
  VIB: 'bearing',
};

/**
 * One machine on the Machines page (9.1, 9.2, 9.4, 9.7, 9.8): the witness
 * name, the sensor reading, and an Ask button when `onAsk` is given.
 */
export const MachineCard = memo(function MachineCard({
  code,
  cursor,
  index,
  onAsk,
}: {
  code: ChartCode;
  cursor: number;
  index: LedgerIndex;
  /** Shows the Ask button only when given. */
  onAsk?: ((witness: Witness) => void) | undefined;
}): React.JSX.Element {
  const titleId = useId();
  const witness = MACHINE_WITNESS[code];
  const name = WITNESS_NAMES[witness];
  return (
    <article className="gs-machine-card" aria-labelledby={titleId}>
      <p className="gs-muted">{name}</p>
      <SensorReading
        code={code}
        cursor={cursor}
        index={index}
        titleId={titleId}
      />
      {onAsk === undefined ? null : (
        <div className="gs-readout-row">
          <button type="button" onClick={() => onAsk(witness)}>
            {copy.machines.ask(name)}
          </button>
        </div>
      )}
    </article>
  );
});
