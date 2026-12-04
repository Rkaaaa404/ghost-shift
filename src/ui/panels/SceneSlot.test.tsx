import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WITNESSES, WITNESS_NAMES } from '../../engine';
import { copy } from '../copy';
import { deriveSceneViewModel } from '../scene-model';
import type { SceneProps } from '../scene-model';
import { caseDataFor } from '../test-support/arbitraries';
import { defaultLedger } from '../test-support/ledgers';
import { renderApp } from '../test-support/render';
import { openRoom, openWitness, sheet } from '../test-support/room';
import { ColdOpenScene, DEFAULT_SCENE_LOADER, SceneSlot } from './SceneSlot';

const MODEL = deriveSceneViewModel(defaultLedger(), 660, {
  phase: 'investigation',
  reducedMotion: false,
  selectedWitness: 'drive',
});

/** A scene stand-in: shows the model it was given and one selectable part. */
function TestScene({ model, onSelectWitness }: SceneProps): React.JSX.Element {
  return (
    <div data-testid="test-scene" data-phase={model.phase}>
      <span>scene {model.clock}</span>
      <button type="button" onClick={() => onSelectWitness('belt')}>
        scene belt
      </button>
    </div>
  );
}

const testSceneLoader = () => Promise.resolve({ Scene: TestScene });

describe('SceneSlot walk props (night-atmosphere 1.3, 7.5)', () => {
  it('passes the walk flag, the exit callback and the alarm level to the scene', async () => {
    stubWebgl2(true);
    const seen: SceneProps[] = [];
    function Capture(props: SceneProps): React.JSX.Element {
      seen.push(props);
      return <div data-testid="capture" />;
    }
    const onWalkExit = vi.fn();
    render(
      <SceneSlot
        model={MODEL}
        onSelectWitness={vi.fn()}
        loader={() => Promise.resolve({ Scene: Capture })}
        walk
        onWalkExit={onWalkExit}
        alarmLevel={2}
      />,
    );
    await screen.findByTestId('capture');
    const last = seen[seen.length - 1];
    expect(last?.walk).toBe(true);
    expect(last?.alarmLevel).toBe(2);
    last?.onWalkExit?.();
    expect(onWalkExit).toHaveBeenCalledTimes(1);
  });
});

function stubWebgl2(available: boolean): void {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
    kind: string,
  ) => (available && kind === 'webgl2' ? {} : null)) as never);
}

beforeEach(() => {
  stubWebgl2(false);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SceneSlot (16.7, 16.8)', () => {
  // This case used to assert that the production glob found no scene file. That
  // was only true because the glob path was wrong ('../scene' from
  // src/ui/panels/). Now that src/scene/index.tsx exists, the default loader
  // must find it; SceneSlot.loader.test.ts checks the path against the disk.
  it('uses the production glob loader by default, now that the scene exists', () => {
    expect(DEFAULT_SCENE_LOADER).toBeTypeOf('function');
  });

  it('renders nothing with a loader but no WebGL 2 context', async () => {
    const loader = vi.fn(testSceneLoader);
    const { container } = render(
      <SceneSlot
        model={MODEL}
        onSelectWitness={() => undefined}
        loader={loader}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(container).toBeEmptyDOMElement();
    expect(loader).not.toHaveBeenCalled();
  });

  it('gives the scene the model and the callback when WebGL 2 exists', async () => {
    stubWebgl2(true);
    const onSelect = vi.fn();
    const { user } = renderPanelLike(onSelect);
    expect(await screen.findByText('scene 02:01:00')).toBeDefined();
    expect(screen.getByTestId('test-scene').dataset['phase']).toBe(
      'investigation',
    );
    await user.click(screen.getByRole('button', { name: 'scene belt' }));
    expect(onSelect).toHaveBeenCalledWith('belt');
  });

  it('renders nothing when the loader rejects, and the room still works with the Backdrop', async () => {
    stubWebgl2(true);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openRoom({
      sceneLoader: () => Promise.reject(new Error('no')),
    });
    await waitFor(() => expect(screen.queryByTestId('test-scene')).toBeNull());
    expect(
      screen.getByRole('slider', { name: copy.scrub.label }),
    ).toBeDefined();
    await waitFor(() =>
      expect(
        screen.getByRole('group', { name: copy.room.witnessGroup }),
      ).toBeDefined(),
    );
    await openWitness(user, 'belt');
    expect(sheet('belt')).toBeDefined();
  });

  it('renders nothing when the module has no Scene export', async () => {
    stubWebgl2(true);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openRoom({
      sceneLoader: () => Promise.resolve({}),
    });
    await waitFor(() => expect(screen.queryByTestId('test-scene')).toBeNull());
    await waitFor(() =>
      expect(
        screen.getByRole('group', { name: copy.room.witnessGroup }),
      ).toBeDefined(),
    );
    await openWitness(user, 'belt');
    expect(sheet('belt')).toBeDefined();
  });

  it('selecting The Belt from the scene asks observe and leaves focus where it was', async () => {
    stubWebgl2(true);
    const { user } = await openRoom({ sceneLoader: testSceneLoader });
    const part = await screen.findByRole('button', { name: 'scene belt' });
    act(() => part.focus());
    await user.keyboard('{Enter}');
    // The room ask opens The Belt's Witness_Sheet, with the answer in it (2.2, 3.1).
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(
      await within(sheet('belt')).findByText(
        copy.conversation.askedAt('02:01:00'),
      ),
    ).toBeDefined();
    expect(document.activeElement).toBe(part);
  });

  it('keeps the cold open 2D when the case loads after the screen first rendered', async () => {
    stubWebgl2(true);
    renderApp({ sceneLoader: testSceneLoader });
    expect(
      screen.getByRole('button', { name: copy.coldOpen.open }),
    ).toBeDefined();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByTestId('test-scene')).toBeNull();
  });
});

describe('ColdOpenScene (3.8, 16.7)', () => {
  it('shows the scene in the cold-open phase when the case was ready at first render', async () => {
    stubWebgl2(true);
    render(
      <ColdOpenScene
        data={caseDataFor()}
        reducedMotion
        loader={testSceneLoader}
      />,
    );
    expect(await screen.findByText('scene 02:01:00')).toBeDefined();
    expect(screen.getByTestId('test-scene').dataset['phase']).toBe('cold-open');
  });

  it('never shows the scene when the case arrives later (latched)', async () => {
    stubWebgl2(true);
    const { rerender, container } = render(
      <ColdOpenScene
        data={null}
        reducedMotion={false}
        loader={testSceneLoader}
      />,
    );
    rerender(
      <ColdOpenScene
        data={caseDataFor()}
        reducedMotion={false}
        loader={testSceneLoader}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Room_Witness_Control scene hook (11.3)', () => {
  it('marks each Backdrop Hotspot with data-gs-witness and its name', async () => {
    await openRoom();
    const group = screen.getByRole('group', { name: copy.room.witnessGroup });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('data-gs-witness'))).toEqual([
      ...WITNESSES,
    ]);
    WITNESSES.forEach((w, i) => {
      expect(buttons[i]).toHaveAccessibleName(
        copy.room.hotspotName(WITNESS_NAMES[w], copy.backdrop[w]),
      );
    });
  });
});

function renderPanelLike(onSelect: (w: string) => void) {
  const user = userEvent.setup();
  const utils = render(
    <SceneSlot
      model={MODEL}
      onSelectWitness={onSelect}
      loader={testSceneLoader}
    />,
  );
  return { ...utils, user };
}

describe('SceneSlot onUnavailable and placeholder (4.1, 4.2, R11)', () => {
  const noop = (): undefined => undefined;

  it('reports once when WebGL 2 is missing, and not again on a rerender', async () => {
    const onUnavailable = vi.fn();
    const loader = vi.fn(testSceneLoader);
    const view = render(
      <SceneSlot
        model={MODEL}
        onSelectWitness={noop}
        loader={loader}
        onUnavailable={onUnavailable}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    view.rerender(
      <SceneSlot
        model={{ ...MODEL, cursor: 661 }}
        onSelectWitness={noop}
        loader={loader}
        onUnavailable={onUnavailable}
      />,
    );
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    expect(loader).not.toHaveBeenCalled();
  });

  it('reports once when the model is undefined', async () => {
    stubWebgl2(true);
    const onUnavailable = vi.fn();
    render(
      <SceneSlot
        onSelectWitness={noop}
        loader={testSceneLoader}
        onUnavailable={onUnavailable}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(onUnavailable).toHaveBeenCalledTimes(1);
  });

  it('reports once when the loader rejects', async () => {
    stubWebgl2(true);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onUnavailable = vi.fn();
    const { container } = render(
      <SceneSlot
        model={MODEL}
        onSelectWitness={noop}
        loader={() => Promise.reject(new Error('chunk'))}
        onUnavailable={onUnavailable}
      />,
    );
    await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
    expect(container.querySelector('[data-testid="test-scene"]')).toBeNull();
  });

  it('reports once when the module has no Scene export', async () => {
    stubWebgl2(true);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onUnavailable = vi.fn();
    render(
      <SceneSlot
        model={MODEL}
        onSelectWitness={noop}
        loader={() => Promise.resolve({})}
        onUnavailable={onUnavailable}
      />,
    );
    await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
  });

  it('reports once when the scene itself calls back, and not twice with the boundary', async () => {
    stubWebgl2(true);
    const onUnavailable = vi.fn();
    function GivesUp({ onUnavailable: giveUp }: SceneProps): null {
      giveUp?.();
      giveUp?.();
      return null;
    }
    render(
      <SceneSlot
        model={MODEL}
        onSelectWitness={noop}
        loader={() => Promise.resolve({ Scene: GivesUp })}
        onUnavailable={onUnavailable}
      />,
    );
    await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
  });

  it('never reports when the scene loads and renders', async () => {
    stubWebgl2(true);
    const onUnavailable = vi.fn();
    const view = render(
      <SceneSlot
        model={MODEL}
        onSelectWitness={noop}
        loader={testSceneLoader}
        onUnavailable={onUnavailable}
      />,
    );
    expect(await screen.findByText('scene 02:01:00')).toBeDefined();
    view.rerender(
      <SceneSlot
        model={{ ...MODEL, cursor: 661 }}
        onSelectWitness={noop}
        loader={testSceneLoader}
        onUnavailable={onUnavailable}
      />,
    );
    view.unmount();
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it('shows the placeholder while the scene chunk loads, and not after', async () => {
    stubWebgl2(true);
    let finish: (m: unknown) => void = () => undefined;
    const loader = () =>
      new Promise<unknown>((resolve) => {
        finish = resolve;
      });
    render(
      <SceneSlot
        model={MODEL}
        onSelectWitness={noop}
        loader={loader}
        placeholder={<p data-testid="holding">holding</p>}
      />,
    );
    expect(screen.getByTestId('holding')).toBeDefined();
    await act(async () => {
      finish({ Scene: TestScene });
      await Promise.resolve();
    });
    expect(await screen.findByText('scene 02:01:00')).toBeDefined();
    expect(screen.queryByTestId('holding')).toBeNull();
  });

  it('works without a callback or a placeholder', async () => {
    stubWebgl2(false);
    const { container } = render(
      <SceneSlot
        model={MODEL}
        onSelectWitness={noop}
        loader={testSceneLoader}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(container).toBeEmptyDOMElement();
  });
});
