import type { Witness } from '../../sim';
import type { LedgerIndex } from '../data/ledger-index';
import { LogbookCard } from '../room/witness/LogbookCard';
import { MachineCard } from '../room/witness/MachineCard';
import { UnderTheHood } from '../room/witness/UnderTheHood';

interface MachinesPageProps {
  cursor: number;
  index: LedgerIndex;
  worker?: Worker | undefined;
  underTheHood: boolean;
  /** The Room wires this to the room ask decision (D17, D24). */
  onAsk: (witness: Witness) => void;
}

/**
 * The Machines page (Requirement 9): the five witnesses' machines in
 * `WITNESSES` order, then Under_The_Hood. It renders nothing into a live
 * region, so a Cursor change announces nothing (9.9).
 */
export function MachinesPage({
  cursor,
  index,
  worker,
  underTheHood,
  onAsk,
}: MachinesPageProps): React.JSX.Element {
  return (
    <div className="gs-machines">
      <MachineCard code="CUR" cursor={cursor} index={index} onAsk={onAsk} />
      <MachineCard code="TMP" cursor={cursor} index={index} onAsk={onAsk} />
      <MachineCard code="SPD" cursor={cursor} index={index} onAsk={onAsk} />
      <LogbookCard cursor={cursor} index={index} onAsk={onAsk} />
      <MachineCard code="VIB" cursor={cursor} index={index} onAsk={onAsk} />
      <UnderTheHood
        expanded={underTheHood}
        cursor={cursor}
        index={index}
        worker={worker}
        pins
      />
    </div>
  );
}
