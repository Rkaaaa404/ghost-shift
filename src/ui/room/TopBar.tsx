import { memo, useState } from 'react';
import type { Ref } from 'react';
import { SimulatedLabel } from '../components/SimulatedLabel';
import { NOTEBOOK_ID } from '../constants';
import { copy } from '../copy';
import { useDispatch } from '../state/context';
import type { EndpointState } from '../state/state';
import { Menu } from './Menu';
import { ObjectiveTracker } from './ObjectiveTracker';

interface TopBarProps {
  /** The Objective_Tracker line, from `objectiveText`. */
  objective: string;
  seanceOffline: boolean;
  endpoint: EndpointState;
  notebookOpen: boolean;
  /** "Replay cold open" is enabled; a boolean so the bar needs no Cursor. */
  replayEnabled: boolean;
  onHint: () => void;
  onGlossary: () => void;
  /** The Menu button, so the room can return focus to it after a replay of the cold open. */
  menuRef?: Ref<HTMLButtonElement>;
}

/**
 * The Top_Bar (Requirement 1): the banner with the Objective_Tracker, the
 * "Simulated incident" label, the séance-unreachable text, and the Notebook,
 * Hint, Glossary and Menu buttons. It takes no Cursor, so a cursor step never
 * re-renders it (25.3). The Hint and Glossary buttons only report clicks; the
 * room shows their popovers.
 */
export const TopBar = memo(function TopBar({
  objective,
  seanceOffline,
  endpoint,
  notebookOpen,
  replayEnabled,
  onHint,
  onGlossary,
  menuRef,
}: TopBarProps): React.JSX.Element {
  const dispatch = useDispatch();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className="gs-topbar">
      <h1 className="gs-visually-hidden">{copy.appTitle}</h1>
      <ObjectiveTracker text={objective} />
      <SimulatedLabel />
      {!seanceOffline && endpoint !== 'available' ? (
        <span className="gs-seance-unreachable">{copy.seance.unreachable}</span>
      ) : null}
      <div className="gs-topbar-actions">
        <button
          type="button"
          aria-expanded={notebookOpen}
          aria-controls={NOTEBOOK_ID}
          onClick={() =>
            dispatch({
              type: notebookOpen ? 'notebookClosed' : 'notebookOpened',
            })
          }
        >
          {copy.room.notebook}
        </button>
        <button type="button" onClick={onHint}>
          {copy.room.hint}
        </button>
        <button type="button" onClick={onGlossary}>
          {copy.room.glossary}
        </button>
        <div className="gs-menu-anchor">
          <button
            ref={menuRef}
            type="button"
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {copy.room.menu}
          </button>
          {menuOpen ? (
            <Menu
              seanceOffline={seanceOffline}
              endpoint={endpoint}
              replayEnabled={replayEnabled}
              onClose={() => setMenuOpen(false)}
            />
          ) : null}
        </div>
      </div>
    </header>
  );
});
