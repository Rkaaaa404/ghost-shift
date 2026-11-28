import { useId, useState } from 'react';
import { Popover } from '../a11y/Popover';
import {
  AboutButton,
  ReduceEffectsSwitch,
  ReplayColdOpenButton,
  SoundControl,
  View3dSwitch,
} from '../components/ShellControls';
import { copy } from '../copy';
import { SeanceSwitch } from '../panels/SeanceSwitch';
import { useDispatch } from '../state/context';
import type { EndpointState } from '../state/state';
import { KeysDialog } from './KeysDialog';

interface MenuProps {
  seanceOffline: boolean;
  endpoint: EndpointState;
  /** "Replay cold open" is enabled once the Cursor has passed the stop the cold open names. */
  replayEnabled: boolean;
  /** The Stop at alarms setting (`playback.stopAtAlarms`). */
  stopAtAlarms: boolean;
  /** Opens the Hint popover. The Menu closes first, so the popover returns focus here. */
  onHint: () => void;
  /** Opens the Glossary panel. The Menu closes first, so the panel returns focus here. */
  onGlossary: () => void;
  onClose: () => void;
}

/**
 * The Stop at alarms switch (6.4). It flips the same state as the `A` key, and
 * the reducer announces the change once.
 */
function StopAtAlarmsSwitch({ on }: { on: boolean }): React.JSX.Element {
  const dispatch = useDispatch();
  const descriptionId = useId();
  return (
    <span className="gs-shell-switch">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-describedby={descriptionId}
        onClick={() => dispatch({ type: 'stopAtAlarmsToggled' })}
      >
        {copy.menu.stopAtAlarms}
      </button>{' '}
      <span id={descriptionId} className="gs-muted">
        {copy.menu.stopAtAlarmsDescription}
      </span>
    </span>
  );
}

/**
 * The Menu popover (1.4): two groups, Help (Hint, Glossary, Keys, Replay the
 * guide) and Settings (Séance offline, sound, Reduce effects, 3D view, Stop at
 * alarms, Replay cold open, About), then "Close menu". Escape or "Close menu"
 * closes it, and focus returns to the Menu button because the Popover gives it
 * back to the element that had it when the menu opened. Hint and Glossary close
 * the Menu before they open their own popover.
 */
export function Menu({
  seanceOffline,
  endpoint,
  replayEnabled,
  stopAtAlarms,
  onHint,
  onGlossary,
  onClose,
}: MenuProps): React.JSX.Element {
  const dispatch = useDispatch();
  const [keysOpen, setKeysOpen] = useState(false);
  return (
    <Popover title={copy.room.menu} onClose={onClose} className="gs-menu">
      <div className="gs-menu-columns">
        <div className="gs-menu-column">
          <h3 className="gs-menu-group">{copy.menu.help}</h3>
          <ul className="gs-menu-list">
            <li>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onHint();
                }}
              >
                {copy.menu.hint}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGlossary();
                }}
              >
                {copy.menu.glossary}
              </button>
            </li>
            <li>
              <button type="button" onClick={() => setKeysOpen(true)}>
                {copy.menu.keys}
              </button>
              {keysOpen ? (
                <KeysDialog onClose={() => setKeysOpen(false)} />
              ) : null}
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: 'guideReplayed' });
                  onClose();
                }}
              >
                {copy.menu.replayGuide}
              </button>
            </li>
          </ul>
        </div>
        <div className="gs-menu-column">
          <h3 className="gs-menu-group">{copy.menu.settings}</h3>
          <ul className="gs-menu-list">
            <li>
              <SeanceSwitch offline={seanceOffline} endpoint={endpoint} />
            </li>
            <li>
              <SoundControl />
            </li>
            <li>
              <ReduceEffectsSwitch />
            </li>
            <li>
              <View3dSwitch />
            </li>
            <li>
              <StopAtAlarmsSwitch on={stopAtAlarms} />
            </li>
            <li>
              <ReplayColdOpenButton enabled={replayEnabled} />
            </li>
            <li>
              <AboutButton />
            </li>
          </ul>
        </div>
      </div>
      <button type="button" onClick={onClose}>
        {copy.menu.close}
      </button>
    </Popover>
  );
}
