import { useState } from 'react';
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
  onClose: () => void;
}

/**
 * The Menu popover (1.4): the Séance offline switch, sound, Reduce effects,
 * Replay cold open, Replay the guide, Keys and About. Escape or "Close menu"
 * closes it, and focus returns to the Menu button because the Popover gives it
 * back to the element that had it when the menu opened.
 */
export function Menu({
  seanceOffline,
  endpoint,
  replayEnabled,
  onClose,
}: MenuProps): React.JSX.Element {
  const dispatch = useDispatch();
  const [keysOpen, setKeysOpen] = useState(false);
  return (
    <Popover title={copy.room.menu} onClose={onClose} className="gs-menu">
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
          <ReplayColdOpenButton enabled={replayEnabled} />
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
        <li>
          <button type="button" onClick={() => setKeysOpen(true)}>
            {copy.menu.keys}
          </button>
          {keysOpen ? <KeysDialog onClose={() => setKeysOpen(false)} /> : null}
        </li>
        <li>
          <AboutButton />
        </li>
        <li>
          <button type="button" onClick={onClose}>
            {copy.menu.close}
          </button>
        </li>
      </ul>
    </Popover>
  );
}
