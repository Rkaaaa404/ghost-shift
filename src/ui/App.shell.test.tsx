import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudioEngine } from './audio/audio-engine';
import type { AudioContextLike } from './audio/audio-engine';
import { copy } from './copy';
import {
  createPageStore,
  createReduceEffectsStore,
  createUnderTheHoodStore,
  createView3dStore,
} from './storage';
import {
  memoryPage,
  memoryPreferences,
  renderApp,
} from './test-support/render';
import {
  openPage,
  openRoom,
  openWitness,
  pin,
  scrubTo,
  sheet,
} from './test-support/room';
import { manualTicker } from './test-support/ticker';
import type { RoomUser } from './test-support/room';
import type { SceneProps } from './scene-model';

// Each test opens the whole room and scrubs key by key, so a loaded machine needs more than 5 s.
vi.setConfig({ testTimeout: 30_000 });

/** Shell settings and extras: sound, replay of the cold open, Reduce effects, About (Should 23, 27). */

function stubAudio() {
  const log = { contexts: 0, oscillators: 0, peak: 0, resumed: 0 };
  const note = (v: number): void => {
    log.peak = Math.max(log.peak, v);
  };
  const factory = (): AudioContextLike => {
    log.contexts += 1;
    return {
      currentTime: 0,
      destination: {},
      resume() {
        log.resumed += 1;
      },
      createOscillator() {
        log.oscillators += 1;
        return {
          type: '',
          frequency: { setValueAtTime: () => undefined },
          connect: () => undefined,
          start: () => undefined,
          stop: () => undefined,
        };
      },
      createGain() {
        return {
          gain: {
            setValueAtTime: (v: number) => note(v),
            linearRampToValueAtTime: (v: number) => note(v),
          },
          connect: () => undefined,
        };
      },
    };
  };
  return { log, engine: createAudioEngine(factory) };
}

beforeEach(() => {
  delete document.documentElement.dataset['effects'];
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const coldOpenButton = (): HTMLElement =>
  screen.getByRole('button', { name: copy.coldOpen.open });
const slider = (): HTMLElement =>
  screen.getByRole('slider', { name: copy.scrub.label });
/** The shell controls live in the Menu once the room is shown (1.4). */
async function openMenu(user: RoomUser): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: copy.room.menu }));
  return screen.getByRole('dialog', { name: copy.room.menu });
}

describe('sound (Should 23.1)', () => {
  it('stays silent and touches no audio API before a user gesture', async () => {
    const { log, engine } = stubAudio();
    const { user } = renderApp({ audio: engine });
    // The cold open, then the layer, with no click on the sound control.
    await user.keyboard('{Enter}');
    await screen.findByRole('slider', { name: copy.scrub.label });
    expect(log.contexts).toBe(0);
    expect(log.oscillators).toBe(0);
    expect(engine.enabled).toBe(false);
  });

  it('is off by default, and the control offers to unmute', () => {
    const { engine } = stubAudio();
    renderApp({ audio: engine });
    expect(
      screen.getByRole('button', { name: copy.unmute }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: copy.mute })).toBeNull();
  });

  it('plays the klaxon on the cold open once unmuted, at a low volume', async () => {
    const { log, engine } = stubAudio();
    const { user } = renderApp({ audio: engine });
    await user.click(screen.getByRole('button', { name: copy.unmute }));
    expect(log.contexts).toBe(1);
    expect(log.resumed).toBe(1);
    expect(log.oscillators).toBeGreaterThanOrEqual(2);
    expect(log.peak).toBeGreaterThan(0);
    expect(log.peak).toBeLessThanOrEqual(0.1);
    // The cold open stays: sound is not a way to skip it.
    expect(coldOpenButton()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: copy.mute })).toBeInTheDocument();
  });

  it('plays a cue when a one-second step crosses an alarm, and not on other steps', async () => {
    const { log, engine } = stubAudio();
    const { user } = await openRoom({ audio: engine });
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: copy.unmute }));
    await scrubTo(user, 379);
    const before = log.oscillators;
    await user.keyboard('{ArrowRight}');
    expect(slider().getAttribute('aria-valuenow')).toBe('380');
    expect(log.oscillators).toBe(before + 1);
    await user.keyboard('{ArrowRight}');
    expect(log.oscillators).toBe(before + 1);
  });

  it('plays nothing while muted, even when stepping across an alarm', async () => {
    const { log, engine } = stubAudio();
    const { user } = await openRoom({ audio: engine });
    // Never unmuted: no context, no sound.
    await scrubTo(user, 379);
    await user.keyboard('{ArrowRight}');
    expect(log.contexts).toBe(0);
    expect(log.oscillators).toBe(0);
    // Unmuted and muted again: the context exists, but nothing plays.
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: copy.unmute }));
    await user.click(screen.getByRole('button', { name: copy.mute }));
    const before = log.oscillators;
    await scrubTo(user, 379);
    await user.keyboard('{ArrowRight}');
    expect(log.oscillators).toBe(before);
    expect(
      screen.getByRole('button', { name: copy.unmute }),
    ).toBeInTheDocument();
  });

  it('shows no sound control when the browser has no Web Audio', () => {
    renderApp({ audio: createAudioEngine(null) });
    expect(screen.queryByRole('button', { name: copy.unmute })).toBeNull();
    renderApp();
    expect(screen.queryByRole('button', { name: copy.unmute })).toBeNull();
  });

  it('survives an audio context that throws', async () => {
    const engine = createAudioEngine(() => {
      throw new Error('blocked');
    });
    const { user } = renderApp({ audio: engine });
    await user.click(screen.getByRole('button', { name: copy.unmute }));
    expect(engine.enabled).toBe(false);
    expect(coldOpenButton()).toBeInTheDocument();
  });

  it('does not dismiss the cold open when a key is pressed on the sound control', async () => {
    const { engine } = stubAudio();
    const { user } = renderApp({ audio: engine });
    screen.getByRole('button', { name: copy.unmute }).focus();
    await user.keyboard('{Enter}');
    expect(coldOpenButton()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: copy.mute })).toBeInTheDocument();
  });
});

describe('tape sound in the room (Should 30.2)', () => {
  function tapeAudio() {
    const log = { started: 0, stopped: 0 };
    const engine = createAudioEngine((): AudioContextLike => ({
      currentTime: 0,
      destination: {},
      createOscillator: () => ({
        type: '',
        frequency: { setValueAtTime: () => undefined },
        connect: () => undefined,
        start: () => {
          log.started += 1;
        },
        stop: () => {
          log.stopped += 1;
        },
      }),
      createGain: () => ({
        gain: {
          setValueAtTime: () => undefined,
          linearRampToValueAtTime: () => undefined,
        },
        connect: () => undefined,
      }),
    }));
    return { log, engine };
  }
  const running = (log: { started: number; stopped: number }): number =>
    log.started - log.stopped;
  const play = (): HTMLElement =>
    screen.getByRole('button', { name: copy.deck.play });
  const pause = (): HTMLElement =>
    screen.getByRole('button', { name: copy.deck.pause });

  it('plays only while Playback runs and sound is on, and stops on pause', async () => {
    const { log, engine } = tapeAudio();
    const { user } = await openRoom({
      audio: engine,
      ticker: manualTicker().ticker,
    });
    // Playing with sound still off: silent.
    await user.click(play());
    expect(running(log)).toBe(0);
    await user.click(pause());
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: copy.unmute }));
    // Unmuted but paused: silent.
    expect(running(log)).toBe(0);
    await user.keyboard('{Escape}');
    await user.click(play());
    expect(running(log)).toBe(1);
    await user.click(pause());
    expect(running(log)).toBe(0);
  });

  it('stops when sound is muted while the tape plays', async () => {
    const { log, engine } = tapeAudio();
    const { user } = await openRoom({
      audio: engine,
      ticker: manualTicker().ticker,
    });
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: copy.unmute }));
    await user.keyboard('{Escape}');
    await user.click(play());
    expect(running(log)).toBe(1);
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: copy.mute }));
    expect(running(log)).toBe(0);
  });

  it('stays silent under Reduce effects, and follows the switch while playing', async () => {
    const { log, engine } = tapeAudio();
    const { user } = await openRoom({
      audio: engine,
      ticker: manualTicker().ticker,
      reduceEffects: memoryPreferences(true),
    });
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: copy.unmute }));
    await user.keyboard('{Escape}');
    await user.click(play());
    expect(running(log)).toBe(0);
    await openMenu(user);
    await user.click(screen.getByRole('switch', { name: copy.reduceEffects }));
    expect(running(log)).toBe(1);
  });
});

describe('Replay cold open (Should 23.2)', () => {
  it('is disabled at 604 and enabled at 605', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 604);
    await openMenu(user);
    expect(
      screen.getByRole('button', { name: copy.replayColdOpen }),
    ).toBeDisabled();
    // The Menu took focus, so the Track needs it back for the next key.
    act(() => slider().focus());
    await user.keyboard('{ArrowRight}');
    expect(slider().getAttribute('aria-valuenow')).toBe('605');
    expect(
      screen.getByRole('button', { name: copy.replayColdOpen }),
    ).toBeEnabled();
  });

  it('shows the cold open, then restores the cursor, the pins and focus on the Menu button', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 700);
    await pin(user, 'EV-SPD-020140');
    await openMenu(user);
    const replay = screen.getByRole('button', { name: copy.replayColdOpen });
    await user.click(replay);

    expect(coldOpenButton()).toBeInTheDocument();
    expect(screen.getByText(copy.coldOpen.stopped)).toBeInTheDocument();
    expect(screen.queryByRole('slider', { name: copy.scrub.label })).toBeNull();
    expect(document.activeElement).toBe(coldOpenButton());

    await user.keyboard('{Enter}');
    expect(slider().getAttribute('aria-valuenow')).toBe('700');
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: copy.room.menu }),
    );
    await openPage(user, 'clues');
    const board = screen
      .getByRole('heading', { name: copy.h.board })
      .closest('section') as HTMLElement;
    expect(within(board).getByText('EV-SPD-020140')).toBeInTheDocument();
  });
  it('is not offered on the first cold open', () => {
    renderApp();
    expect(
      screen.queryByRole('button', { name: copy.replayColdOpen }),
    ).toBeNull();
  });
});

describe('Reduce effects (Should 23.3)', () => {
  const reduce = (): HTMLElement =>
    screen.getByRole('switch', { name: copy.reduceEffects });

  it('is a switch with a description, off by default', () => {
    renderApp();
    expect(reduce()).toHaveAttribute('aria-checked', 'false');
    expect(reduce()).toHaveAccessibleDescription(copy.reduceEffectsDescription);
  });

  it('applies the reduced behaviour at once, stores the choice and starts the next session on', async () => {
    const stored = memoryPreferences();
    const { user, unmount } = renderApp({ reduceEffects: stored });
    expect(document.querySelector('.gs-beacon')).toHaveAttribute(
      'data-motion',
      'full',
    );
    await user.click(reduce());
    expect(reduce()).toHaveAttribute('aria-checked', 'true');
    expect(document.querySelector('.gs-beacon')).toHaveAttribute(
      'data-motion',
      'reduced',
    );
    expect(document.documentElement.dataset['effects']).toBe('reduced');
    expect(stored.read()).toBe(true);
    unmount();
    expect(document.documentElement.dataset['effects']).toBeUndefined();

    renderApp({ reduceEffects: stored });
    expect(reduce()).toHaveAttribute('aria-checked', 'true');
    expect(document.documentElement.dataset['effects']).toBe('reduced');
  });

  it('works in the room too, and a second press turns it off', async () => {
    const { user } = await openRoom();
    await openMenu(user);
    await user.click(reduce());
    expect(reduce()).toHaveAttribute('aria-checked', 'true');
    await user.click(reduce());
    expect(reduce()).toHaveAttribute('aria-checked', 'false');
    expect(document.documentElement.dataset['effects']).toBeUndefined();
  });

  it('works with storage that throws, keeps the choice for the session and shows no error', async () => {
    const throwing = createReduceEffectsStore(() => {
      throw new Error('denied');
    });
    const { user } = await openRoom({ reduceEffects: throwing });
    await openMenu(user);
    await user.click(reduce());
    expect(reduce()).toHaveAttribute('aria-checked', 'true');
    expect(throwing.read()).toBe(true);
    expect(screen.queryByText(copy.panelError)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('feeds the scene flags whatever the OS setting is', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
      kind: string,
    ) => (kind === 'webgl2' ? {} : null)) as never);
    const seen: boolean[] = [];
    function Scene({ model }: SceneProps): React.JSX.Element {
      seen.push(model.reducedMotion);
      return <div data-testid="scene" />;
    }
    const { user } = await openRoom({
      sceneLoader: () => Promise.resolve({ Scene }),
    });
    await screen.findByTestId('scene');
    expect(seen[seen.length - 1]).toBe(false);
    await openMenu(user);
    await user.click(reduce());
    expect(seen[seen.length - 1]).toBe(true);
  });
});

describe('"3D view" switch (Should 29.3)', () => {
  const view = (): HTMLElement =>
    screen.getByRole('switch', { name: copy.view3d });
  const webgl = (): void => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
      kind: string,
    ) => (kind === 'webgl2' ? {} : null)) as never);
  };
  const sceneModule = () => {
    function Scene(): React.JSX.Element {
      return <div data-testid="scene" />;
    }
    return () => Promise.resolve({ Scene });
  };

  it('is a switch in the Menu with a description, on by default', async () => {
    const { user } = await openRoom();
    await openMenu(user);
    expect(view()).toHaveAttribute('aria-checked', 'true');
    expect(view()).toHaveAccessibleDescription(copy.view3dDescription);
  });

  it('off shows the Backdrop with seven Hotspots and mounts no scene; on brings the scene back', async () => {
    webgl();
    const { user } = await openRoom({ sceneLoader: sceneModule() });
    await screen.findByTestId('scene');
    expect(document.querySelector('[data-gs-witness]')).toBeNull();
    await openMenu(user);
    await user.click(view());
    expect(view()).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByTestId('scene')).toBeNull();
    expect(document.querySelectorAll('.gs-hotspot')).toHaveLength(7);
    await user.click(view());
    expect(view()).toHaveAttribute('aria-checked', 'true');
    await screen.findByTestId('scene');
    expect(document.querySelector('.gs-hotspot')).toBeNull();
  });

  it('starts the next session with the stored choice and never loads the scene while off', async () => {
    webgl();
    const stored = memoryPreferences();
    const first = await openRoom({ view3d: stored });
    await openMenu(first.user);
    await first.user.click(view());
    expect(stored.read()).toBe(false);
    first.unmount();

    const loader = vi.fn(sceneModule());
    await openRoom({ view3d: stored, sceneLoader: loader });
    expect(document.querySelectorAll('.gs-hotspot')).toHaveLength(7);
    expect(screen.queryByTestId('scene')).toBeNull();
    expect(loader).not.toHaveBeenCalled();
  });

  it('keeps the choice for the session when storage throws, with no error shown', async () => {
    const throwing = createView3dStore(() => {
      throw new Error('denied');
    });
    const { user } = await openRoom({ view3d: throwing });
    await openMenu(user);
    await user.click(view());
    expect(view()).toHaveAttribute('aria-checked', 'false');
    expect(throwing.read()).toBe(false);
    expect(screen.queryByText(copy.panelError)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a Hotspot still asks the witness while the 3D view is off', async () => {
    const { user } = await openRoom({ view3d: memoryPreferences(false) });
    await user.click(
      screen.getByRole('button', { name: /^The Belt, conveyor belt/ }),
    );
    expect(sheet('belt')).toBeInTheDocument();
  });
});

describe('About (Should 27)', () => {
  it('opens a notice with focus inside, and Escape returns focus to About', async () => {
    const { user } = await openRoom();
    await openMenu(user);
    const about = screen.getByRole('button', { name: copy.about });
    await user.click(about);
    const dialog = screen.getByRole('dialog', { name: copy.about });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    expect(within(dialog).getByText(copy.aboutText)).toBeInTheDocument();
    expect(copy.aboutText).toMatch(/simulated/i);
    expect(copy.aboutText).toMatch(
      /not industrial control, safety, or diagnostic/,
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: copy.about })).toBeNull();
    // Escape closed the notice only; the Menu behind it stays open (D20).
    expect(
      screen.getByRole('dialog', { name: copy.room.menu }),
    ).toBeInTheDocument();
    expect(document.activeElement).toBe(about);
  });

  it('closes with its Close button and returns focus to About', async () => {
    const { user } = await openRoom();
    await openMenu(user);
    const about = screen.getByRole('button', { name: copy.about });
    await user.click(about);
    await user.click(screen.getByRole('button', { name: copy.close }));
    expect(screen.queryByRole('dialog', { name: copy.about })).toBeNull();
    expect(document.activeElement).toBe(about);
  });

  it('keeps the Simulated label and gives no safety advice', async () => {
    const { user } = await openRoom();
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: copy.about }));
    expect(screen.getAllByText(copy.simulated).length).toBeGreaterThan(0);
    const text =
      screen.getByRole('dialog', { name: copy.about }).textContent ?? '';
    expect(text).not.toMatch(
      /\b(should|must|ensure|always|never|lock ?out|shut ?down|wear|evacuate)\b/i,
    );
  });
});

describe('stored Page and Under the hood (Should 31.3)', () => {
  const hoodButton = (): HTMLElement =>
    screen.getByRole('button', { name: copy.machines.underTheHood });
  const openNotebook = async (user: RoomUser): Promise<void> => {
    await user.click(
      screen.getByRole('button', { name: copy.room.notebook, expanded: false }),
    );
  };

  it('opens the Witness_Sheet with the hood closed when nothing is stored', async () => {
    const { user } = await openRoom({
      notebookPage: memoryPage(),
      underTheHood: memoryPreferences(),
    });
    await openWitness(user, 'belt');
    expect(hoodButton()).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens on Clues when the stored Page is an old one', async () => {
    const oldStorage = {
      getItem: () => 'machines',
      setItem: () => undefined,
    } as unknown as Storage;
    const { user } = await openRoom({
      notebookPage: createPageStore(() => oldStorage),
    });
    await openNotebook(user);
    expect(screen.getByRole('tab', { name: /^Clues \(/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.queryByRole('tab', { name: /^Machines$/ })).toBeNull();
  });

  it('stores each Page change and the hood flag, and the next session starts there', async () => {
    const page = memoryPage();
    const hood = memoryPreferences();
    const first = await openRoom({ notebookPage: page, underTheHood: hood });
    await openPage(first.user, 'accuse');
    expect(page.read()).toBe('accuse');
    await openWitness(first.user, 'belt');
    await first.user.click(hoodButton());
    expect(hood.read()).toBe(true);
    await openPage(first.user, 'clues');
    expect(page.read()).toBe('clues');
    first.unmount();

    const second = await openRoom({ notebookPage: page, underTheHood: hood });
    await openNotebook(second.user);
    expect(screen.getByRole('tab', { name: /^Clues \(/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await openWitness(second.user, 'belt');
    expect(hoodButton()).toHaveAttribute('aria-expanded', 'true');
    await second.user.click(hoodButton());
    expect(hood.read()).toBe(false);
  });

  it('writes nothing until the player changes something', async () => {
    const page = memoryPage();
    const hood = memoryPreferences();
    const writePage = vi.spyOn(page, 'write');
    const writeHood = vi.spyOn(hood, 'write');
    const { user } = await openRoom({ notebookPage: page, underTheHood: hood });
    await openNotebook(user);
    await scrubTo(user, 700);
    expect(writePage).not.toHaveBeenCalled();
    expect(writeHood).not.toHaveBeenCalled();
  });

  it('keeps the choices for the session when storage throws, with no error shown', async () => {
    const denied = (): Storage => {
      throw new Error('denied');
    };
    const page = createPageStore(denied);
    const hood = createUnderTheHoodStore(denied);
    const { user } = await openRoom({ notebookPage: page, underTheHood: hood });
    await openPage(user, 'accuse');
    await openWitness(user, 'belt');
    await user.click(hoodButton());
    expect(page.read()).toBe('accuse');
    expect(hood.read()).toBe(true);
    expect(screen.queryByText(copy.panelError)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
