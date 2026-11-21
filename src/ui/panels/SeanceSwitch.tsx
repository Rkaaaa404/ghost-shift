import { memo, useId } from 'react';
import { copy } from '../copy';
import { useDispatch } from '../state/context';
import type { EndpointState } from '../state/state';

/**
 * The "Séance offline" switch (12.1). A native button, so Space and Enter
 * toggle it. While the séance is on and the endpoint is not reachable, the
 * unreachable text sits beside it (12.5).
 */
export const SeanceSwitch = memo(function SeanceSwitch({
  offline,
  endpoint,
}: {
  offline: boolean;
  endpoint: EndpointState;
}): React.JSX.Element {
  const dispatch = useDispatch();
  const descriptionId = useId();
  return (
    <div className="gs-seance">
      <button
        type="button"
        role="switch"
        aria-checked={offline}
        aria-describedby={descriptionId}
        onClick={() => dispatch({ type: 'seanceToggled' })}
      >
        {copy.seance.label}
      </button>{' '}
      <span id={descriptionId} className="gs-muted">
        {copy.seance.description}
      </span>
      {!offline && endpoint !== 'available' ? (
        <span className="gs-seance-unreachable">
          {' '}
          {copy.seance.unreachable}
        </span>
      ) : null}
    </div>
  );
});
