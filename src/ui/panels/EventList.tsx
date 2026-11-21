import { memo } from 'react';
import { wallClock } from '../../engine';
import { copy } from '../copy';
import type { TimelineEvent } from '../data/ledger-index';
import { useDispatch } from '../state/context';

/**
 * Events up to the cursor, each a button that jumps back to it (4.6, 4.8).
 * There is deliberately no control that names a later event.
 */
export const EventList = memo(function EventList({
  events,
}: {
  events: readonly TimelineEvent[];
}): React.JSX.Element {
  const dispatch = useDispatch();
  if (events.length === 0)
    return <p className="gs-muted">{copy.events.empty}</p>;
  return (
    <ul className="gs-events">
      {events.map((e) => (
        <li key={e.id}>
          <button
            type="button"
            className="gs-event gs-mono"
            onClick={() => dispatch({ type: 'eventJump', t: e.t })}
          >
            {copy.eventItem(wallClock(e.t), e.summary)}
          </button>
        </li>
      ))}
    </ul>
  );
});
