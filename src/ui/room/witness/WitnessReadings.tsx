import { useId } from 'react';
import type { Witness } from '../../../sim';
import type { LedgerIndex } from '../../data/ledger-index';
import type { ChartCode } from '../../panels/charts/axes';
import { NotesPanel } from '../../panels/NotesPanel';
import { StatusPanel } from '../../panels/StatusPanel';
import { MACHINE_WITNESS } from './MachineCard';
import { SensorReading } from './SensorReading';

/** The charted signal of a sensor witness, or undefined for the others. */
function sensorCodeOf(witness: Witness): ChartCode | undefined {
  return (Object.keys(MACHINE_WITNESS) as ChartCode[]).find(
    (code) => MACHINE_WITNESS[code] === witness,
  );
}

/**
 * The Reading_Section of the Witness_Sheet (Requirement 3.3): the sensor
 * reading for a machine, the status bits for The Logbook, or that witness's
 * shift notes for a human. Everything is taken at the Cursor.
 */
export function WitnessReadings({
  witness,
  cursor,
  index,
}: {
  witness: Witness;
  cursor: number;
  index: LedgerIndex;
}): React.JSX.Element {
  const titleId = useId();
  const code = sensorCodeOf(witness);
  let body: React.JSX.Element;
  if (code !== undefined) {
    body = (
      <SensorReading
        code={code}
        cursor={cursor}
        index={index}
        titleId={titleId}
      />
    );
  } else if (witness === 'logbook') {
    body = <StatusPanel cursor={cursor} index={index} variant="plain" />;
  } else {
    body = <NotesPanel cursor={cursor} index={index} witness={witness} />;
  }
  return <div className="gs-readings">{body}</div>;
}
