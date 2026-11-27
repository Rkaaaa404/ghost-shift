import { useId } from 'react';
import { copy } from '../../copy';
import type { LedgerIndex } from '../../data/ledger-index';
import { TermButton } from '../../onboarding/TermButton';
import { WireTapPanel } from '../../panels/WireTapPanel';
import { useDispatch } from '../../state/context';

/**
 * The raw side of the readings (Requirement 10): collapsed by default, and
 * the open state lives in the reducer so it survives page switches. Inside:
 * the wire tap for the poll at the Cursor, and the Modbus probe when a PLC
 * worker exists. It keeps the CRT look on the paper page (8.10).
 */
export function UnderTheHood({
  expanded,
  cursor,
  index,
  worker,
  pins = false,
  onToggle,
}: {
  expanded: boolean;
  cursor: number;
  index: LedgerIndex;
  worker?: Worker | undefined;
  /** Adds a Pin_Control to each register row of the wire tap. */
  pins?: boolean;
  /** Replaces the default toggle, which dispatches `underTheHoodToggled`. */
  onToggle?: (() => void) | undefined;
}): React.JSX.Element {
  const dispatch = useDispatch();
  const regionId = useId();
  return (
    <div className="gs-hood">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={regionId}
        onClick={() =>
          onToggle === undefined
            ? dispatch({ type: 'underTheHoodToggled' })
            : onToggle()
        }
      >
        {copy.machines.underTheHood}
      </button>
      <div id={regionId} hidden={!expanded} className="gs-crt gs-hood-body">
        {expanded ? (
          <>
            <p>
              {copy.machines.underTheHoodLine}
              <TermButton term="historian" />
              <TermButton term="PLC" />
              <TermButton term="Modbus register" />
            </p>
            <WireTapPanel
              cursor={cursor}
              index={index}
              worker={worker}
              pins={pins}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}
