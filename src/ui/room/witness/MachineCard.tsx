import { memo, useId } from 'react';
import { WITNESS_NAMES } from '../../../engine';
import type { Witness } from '../../../sim';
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
 * One machine on the sheet's reading (room-simplification 3.3): the witness
 * name and the sensor reading.
 */
export const MachineCard = memo(function MachineCard({
  code,
  cursor,
  index,
}: {
  code: ChartCode;
  cursor: number;
  index: LedgerIndex;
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
    </article>
  );
});
