import { memo, useState } from 'react';
import type { Ref } from 'react';
import { SimulatedLabel } from '../components/SimulatedLabel';
import { NOTEBOOK_ID } from '../constants';
import { copy } from '../copy';
import { useGuideTarget } from '../onboarding/GuideContext';
import { GuideTag } from '../onboarding/GuideTag';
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
  /** The Stop at alarms setting, shown as the Menu switch's state. */
  stopAtAlarms: boolean;
  onHint: () => void;
  onGlossary: () => void;
  /** The Menu button, so the room can return focus to it after a replay of the cold open. */
  menuRef?: Ref<HTMLButtonElement>;
}

/** The Narrator_Status words of 1.2: offline, live, or the endpoint is not reachable. */
function narratorText(offline: boolean, endpoint: EndpointState): string {
  if (offline) return copy.room.narrator.offline;
  return endpoint === 'available'
    ? copy.room.narrator.live
    : copy.room.narrator.unreachable;
}

/**
 * The Top_Bar (Requirement 1): the Objective_Tracker, the "Simulated incident"
 * label, the Narrator_Status text, and exactly two buttons, Notebook and Menu.
 * It takes no Cursor, so a cursor step never re-renders it (25.3). Hint and
 * Glossary are Menu items now (1.4).
 */
export const TopBar = memo(function TopBar({
  objective,
  seanceOffline,
  endpoint,
  notebookOpen,
  replayEnabled,
  stopAtAlarms,
  onHint,
  onGlossary,
  menuRef,
}: TopBarProps): React.JSX.Element {
  const dispatch = useDispatch();
  const notebookGuide = useGuideTarget('notebook-button');
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className="gs-topbar">
      <h1 className="gs-visually-hidden">{copy.appTitle}</h1>
      <ObjectiveTracker text={objective} />
      <SimulatedLabel />
      <span className="gs-muted">{narratorText(seanceOffline, endpoint)}</span>
      <div className="gs-topbar-actions">
        <button
          type="button"
          aria-expanded={notebookOpen}
          aria-controls={NOTEBOOK_ID}
          {...notebookGuide}
          onClick={() =>
            dispatch({
              type: notebookOpen ? 'notebookClosed' : 'notebookOpened',
            })
          }
        >
          {copy.room.notebook}
        </button>
        <GuideTag target="notebook-button" />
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
              stopAtAlarms={stopAtAlarms}
              onHint={onHint}
              onGlossary={onGlossary}
              onClose={() => setMenuOpen(false)}
            />
          ) : null}
        </div>
      </div>
    </header>
  );
});
