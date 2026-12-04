import { createContext, useContext, useId, useState } from 'react';
import { Dialog } from '../a11y/Dialog';
import { copy } from '../copy';
import type { AlarmLevel } from '../scene-model';

/** The shell's own settings (Should 23, 27). They are not part of the case state. */
export interface ShellSettings {
  /** The browser can play sound. */
  soundAvailable: boolean;
  soundOn: boolean;
  toggleSound(): void;
  reduceEffects: boolean;
  toggleReduceEffects(): void;
  /** The "3D view" switch (Should 29.3): off shows the Backdrop and mounts no scene. */
  view3d: boolean;
  toggleView3d(): void;
  /** Shows the cold open again; the layer comes back at the same cursor. */
  replayColdOpen(): void;
  /** A short sound for stepping across an alarm; silent unless sound is on. */
  cue(): void;
  /** Asks for the tape sound while Playback runs (Should 30.2); silent unless sound is on and effects are not reduced. */
  tape(playing: boolean): void;
  /** The klaxon at a ghost level (night-atmosphere 7.5). Missing means a silent shell, as in the no-op settings. */
  klaxonAt?(level: AlarmLevel): void;
}

const NOOP_SETTINGS: ShellSettings = {
  soundAvailable: false,
  soundOn: false,
  toggleSound: () => undefined,
  reduceEffects: false,
  toggleReduceEffects: () => undefined,
  view3d: true,
  toggleView3d: () => undefined,
  replayColdOpen: () => undefined,
  cue: () => undefined,
  tape: () => undefined,
};

export const ShellContext = createContext<ShellSettings>(NOOP_SETTINGS);

/** Sound is off by default; the label names the action (Should 23.1). */
export function SoundControl(): React.JSX.Element | null {
  const { soundAvailable, soundOn, toggleSound } = useContext(ShellContext);
  if (!soundAvailable) return null;
  return (
    <button type="button" onClick={toggleSound}>
      {soundOn ? copy.mute : copy.unmute}
    </button>
  );
}

/** A switch that applies the Reduced_Motion behaviour whatever the OS says (Should 23.3). */
export function ReduceEffectsSwitch(): React.JSX.Element {
  const { reduceEffects, toggleReduceEffects } = useContext(ShellContext);
  const descriptionId = useId();
  return (
    <span className="gs-shell-switch">
      <button
        type="button"
        role="switch"
        aria-checked={reduceEffects}
        aria-describedby={descriptionId}
        onClick={toggleReduceEffects}
      >
        {copy.reduceEffects}
      </button>{' '}
      <span id={descriptionId} className="gs-muted">
        {copy.reduceEffectsDescription}
      </span>
    </span>
  );
}

/** Shows the Backdrop instead of the 3D scene when off (Should 29.3). */
export function View3dSwitch(): React.JSX.Element {
  const { view3d, toggleView3d } = useContext(ShellContext);
  const descriptionId = useId();
  return (
    <span className="gs-shell-switch">
      <button
        type="button"
        role="switch"
        aria-checked={view3d}
        aria-describedby={descriptionId}
        onClick={toggleView3d}
      >
        {copy.view3d}
      </button>{' '}
      <span id={descriptionId} className="gs-muted">
        {copy.view3dDescription}
      </span>
    </span>
  );
}

/** Enabled only while the cursor is at or after the stop the cold open names (Should 23.2). */
export function ReplayColdOpenButton({
  enabled,
}: {
  enabled: boolean;
}): React.JSX.Element {
  const { replayColdOpen } = useContext(ShellContext);
  return (
    <button type="button" disabled={!enabled} onClick={replayColdOpen}>
      {copy.replayColdOpen}
    </button>
  );
}

/** The About notice (Should 27). The Dialog returns focus to this button on close. */
export function AboutButton(): React.JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        {copy.about}
      </button>
      {open ? (
        <Dialog title={copy.about} onClose={() => setOpen(false)}>
          <p>{copy.aboutText}</p>
          <div className="gs-dialog-actions">
            <button type="button" onClick={() => setOpen(false)}>
              {copy.close}
            </button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
