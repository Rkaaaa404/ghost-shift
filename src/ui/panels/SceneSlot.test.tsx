import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WITNESSES, WITNESS_NAMES } from '../../engine';
import { copy } from '../copy';
import { deriveSceneViewModel } from '../scene-model';
import type { SceneProps } from '../scene-model';
import { caseDataFor } from '../test-support/arbitraries';
import { defaultLedger } from '../test-support/ledgers';
import { openLayer, section } from '../test-support/layer';
import { renderApp } from '../test-support/render';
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

  it('renders nothing when the loader rejects, and the layer still works', async () => {
    stubWebgl2(true);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await openLayer({ sceneLoader: () => Promise.reject(new Error('no')) });
    await waitFor(() => expect(screen.queryByTestId('test-scene')).toBeNull());
    expect(
      screen.getByRole('slider', { name: copy.scrub.label }),
    ).toBeDefined();
    expect(section(copy.h.witnesses)).toBeDefined();
  });

  it('renders nothing when the module has no Scene export', async () => {
    stubWebgl2(true);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await openLayer({ sceneLoader: () => Promise.resolve({}) });
    await waitFor(() => expect(screen.queryByTestId('test-scene')).toBeNull());
    expect(section(copy.h.witnesses)).toBeDefined();
  });

  it('selecting The Belt from the scene asks observe and leaves focus where it was', async () => {
    stubWebgl2(true);
    const { user } = await openLayer({ sceneLoader: testSceneLoader });
    const part = await screen.findByRole('button', { name: 'scene belt' });
    act(() => part.focus());
    await user.keyboard('{Enter}');
    const belt = screen.getByRole('radio', { name: 'The Belt' });
    expect(belt.getAttribute('aria-checked')).toBe('true');
    expect(
      await within(section(copy.h.testimony)).findByText(
        copy.testimonyLabel('The Belt', '02:01:00'),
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

describe('Witness_Panel scene hook (11.3)', () => {
  it('marks each witness radio with data-gs-witness', async () => {
    await openLayer();
    const radios = within(section(copy.h.witnesses)).getAllByRole('radio');
    expect(radios.map((r) => r.getAttribute('data-gs-witness'))).toEqual([
      ...WITNESSES,
    ]);
    expect(radios.map((r) => r.textContent)).toEqual(
      WITNESSES.map((w) => `${WITNESS_NAMES[w]}${copy.source[w]}`),
    );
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
