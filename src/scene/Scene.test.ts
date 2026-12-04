// @vitest-environment jsdom
import { cleanup, render, fireEvent, act } from '@testing-library/react';
import { createElement } from 'react';
import type { ComponentType } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SceneProps, SceneViewModel } from './model';
import { makeModel } from './test-support/models';

type SceneComponent = ComponentType<SceneProps>;

const control = {
  throwInContent: false,
  /** The props the last CanvasContent mount received (the stub renders nothing). */
  lastProps: null as Record<string, unknown> | null,
};

/** Fresh module graph per case so the session flag cannot leak. */
async function load(webgl2: boolean): Promise<{
  Scene: SceneComponent;
  isSessionDisabled: () => boolean;
}> {
  vi.resetModules();
  vi.doMock('./health/webgl2', () => ({ probeWebGL2: () => webgl2 }));
  vi.doMock('@react-three/fiber', () => ({
    Canvas: (props: { children?: unknown }) =>
      createElement(
        'div',
        { 'data-testid': 'canvas-stub' },
        props.children as never,
      ),
  }));
  vi.doMock('./CanvasContent', () => ({
    CanvasContent: (props: Record<string, unknown>) => {
      control.lastProps = props;
      if (control.throwInContent) throw new Error('boom');
      return null;
    },
  }));
  const scene = await import('./Scene');
  const session = await import('./health/session');
  return {
    Scene: scene.Scene as SceneComponent,
    isSessionDisabled: session.isSessionDisabled,
  };
}

function props(model: SceneViewModel, onSelectWitness = vi.fn()): SceneProps {
  return { model, onSelectWitness };
}

beforeEach(() => {
  control.throwInContent = false;
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.doUnmock('./health/webgl2');
  vi.doUnmock('@react-three/fiber');
  vi.doUnmock('./CanvasContent');
});

describe('Scene without WebGL 2', () => {
  it('renders nothing, creates no canvas and disables the session', async () => {
    const { Scene, isSessionDisabled } = await load(false);
    const onSelect = vi.fn();
    const view = render(createElement(Scene, props(makeModel(), onSelect)));
    expect(view.container.innerHTML).toBe('');
    expect(document.querySelector('canvas')).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
    expect(isSessionDisabled()).toBe(true);
  });
});

describe('Scene with WebGL 2 (canvas stubbed)', () => {
  it('hides the canvas from assistive technology', async () => {
    const { Scene } = await load(true);
    const view = render(createElement(Scene, props(makeModel())));
    const stub = view.container.querySelector('[data-testid="canvas-stub"]');
    expect(stub?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('shows the Witness_List in the investigation phase only', async () => {
    const { Scene } = await load(true);
    const inv = render(createElement(Scene, props(makeModel())));
    expect(inv.container.querySelector('[role="toolbar"]')).not.toBeNull();
    inv.unmount();
    const cold = render(
      createElement(Scene, props(makeModel({ phase: 'cold-open' }))),
    );
    expect(cold.container.querySelector('[role="toolbar"]')).toBeNull();
  });

  it('puts the Witness_List after the canvas, as its sibling and never inside it', async () => {
    const { Scene } = await load(true);
    const view = render(createElement(Scene, props(makeModel())));
    const root = view.container.querySelector('.gs-scene');
    const canvas = root?.querySelector(':scope > .gs-scene-canvas');
    const list = root?.querySelector(':scope > .gs-scene-witnesses');
    expect(canvas).not.toBeNull();
    expect(list).not.toBeNull();
    expect(canvas?.contains(list ?? null)).toBe(false);
    expect(canvas?.nextElementSibling).toBe(list);
  });

  it('takes no focus on mount and adds no document or window keydown listener', async () => {
    const { Scene } = await load(true);
    const doc = vi.spyOn(document, 'addEventListener');
    const win = vi.spyOn(window, 'addEventListener');
    const before = document.activeElement;
    render(createElement(Scene, props(makeModel())));
    expect(document.activeElement).toBe(before);
    expect(doc.mock.calls.filter(([t]) => t === 'keydown')).toHaveLength(0);
    expect(win.mock.calls.filter(([t]) => t === 'keydown')).toHaveLength(0);
  });
});

describe('Scene ghost level (night-atmosphere 5.2)', () => {
  it('rebuilds the params when the alarm level changes', async () => {
    const { Scene } = await load(true);
    const view = render(createElement(Scene, props(makeModel({ lightsOn: true }))));
    const latestOf = () =>
      (control.lastProps?.latest as { current: { params: { flickerDepth: number } } })
        .current.params;
    expect(latestOf().flickerDepth).toBe(0.18);
    view.rerender(
      createElement(Scene, { ...props(makeModel({ lightsOn: true })), alarmLevel: 3 }),
    );
    expect(latestOf().flickerDepth).toBe(0.5);
  });
});

describe('Scene failure', () => {
  it('gives up for the session, moves focus to the 2D panel and leaves siblings alone', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { Scene, isSessionDisabled } = await load(true);
    const outside = document.createElement('div');
    outside.innerHTML =
      '<input data-gs-witness="stator"><input data-gs-witness="belt"><p id="sib">x</p>';
    document.body.appendChild(outside);
    const host = document.createElement('div');
    document.body.appendChild(host);

    const model = makeModel({ selectedWitness: 'stator' });
    const view = render(createElement(Scene, props(model)), {
      container: host,
    });
    const button = view.container.querySelector('button') as HTMLButtonElement;
    button.focus();
    expect(document.activeElement).toBe(button);

    control.throwInContent = true;
    view.rerender(createElement(Scene, props({ ...model, cursor: 101 })));

    expect(view.container.innerHTML).toBe('');
    expect(isSessionDisabled()).toBe(true);
    expect(document.activeElement?.getAttribute('data-gs-witness')).toBe(
      'stator',
    );
    expect(outside.querySelectorAll('input')).toHaveLength(2);
    expect(document.getElementById('sib')?.textContent).toBe('x');

    // A later mount stays empty.
    control.throwInContent = false;
    view.unmount();
    const again = render(createElement(Scene, props(makeModel())));
    expect(again.container.innerHTML).toBe('');
  });
});

describe('Scene onUnavailable (R11)', () => {
  function withCallback(
    model: SceneViewModel,
    onUnavailable: () => void,
  ): SceneProps {
    return { model, onSelectWitness: vi.fn(), onUnavailable };
  }

  it('is called once without WebGL 2, and not again on a rerender', async () => {
    const { Scene } = await load(false);
    const onUnavailable = vi.fn();
    const model = makeModel();
    const view = render(
      createElement(Scene, withCallback(model, onUnavailable)),
    );
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    view.rerender(
      createElement(
        Scene,
        withCallback({ ...model, cursor: 101 }, onUnavailable),
      ),
    );
    expect(onUnavailable).toHaveBeenCalledTimes(1);
  });

  it('is called once on a failure, before focus moves to the 2D panel', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { Scene } = await load(true);
    const outside = document.createElement('div');
    outside.innerHTML = '<input data-gs-witness="stator">';
    document.body.appendChild(outside);
    const host = document.createElement('div');
    document.body.appendChild(host);

    const focusAtCall: (Element | null)[] = [];
    const onUnavailable = vi.fn(() => {
      focusAtCall.push(document.activeElement);
    });
    const model = makeModel({ selectedWitness: 'stator' });
    const view = render(
      createElement(Scene, withCallback(model, onUnavailable)),
      {
        container: host,
      },
    );
    const button = view.container.querySelector('button') as HTMLButtonElement;
    button.focus();
    expect(onUnavailable).not.toHaveBeenCalled();

    control.throwInContent = true;
    view.rerender(
      createElement(
        Scene,
        withCallback({ ...model, cursor: 101 }, onUnavailable),
      ),
    );

    expect(onUnavailable).toHaveBeenCalledTimes(1);
    // The callback ran while focus was still on the scene's own button.
    expect(focusAtCall[0]).toBe(button);
    expect(document.activeElement?.getAttribute('data-gs-witness')).toBe(
      'stator',
    );
  });

  it('is never called on a healthy render, a rerender or a normal unmount', async () => {
    const { Scene } = await load(true);
    const onUnavailable = vi.fn();
    const model = makeModel();
    const view = render(
      createElement(Scene, withCallback(model, onUnavailable)),
    );
    view.rerender(
      createElement(
        Scene,
        withCallback({ ...model, cursor: 101 }, onUnavailable),
      ),
    );
    view.unmount();
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it('works without a callback', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const off = await load(false);
    expect(() =>
      render(createElement(off.Scene, props(makeModel()))),
    ).not.toThrow();
    cleanup();
    const on = await load(true);
    const view = render(createElement(on.Scene, props(makeModel())));
    control.throwInContent = true;
    expect(() =>
      view.rerender(createElement(on.Scene, props(makeModel({ cursor: 101 })))),
    ).not.toThrow();
  });
});

describe('Scene in Walk_Mode (night-atmosphere D1, D4, D5)', () => {
  it('turns the hit proxies off and keeps the seven buttons as one toolbar', async () => {
    const { Scene } = await load(true);
    const view = render(
      createElement(Scene, { ...props(makeModel()), walk: true }),
    );
    expect(control.lastProps?.proxiesActive).toBe(false);
    const bar = view.container.querySelector('[role="toolbar"]');
    expect(bar?.querySelectorAll('button')).toHaveLength(7);
    expect(bar?.classList.contains('gs-scene-witnesses--walk')).toBe(true);
  });

  it('keeps the proxies on outside Walk_Mode', async () => {
    const { Scene } = await load(true);
    render(createElement(Scene, props(makeModel())));
    expect(control.lastProps?.proxiesActive).toBe(true);
  });

  it('calls onWalkExit once on Escape', async () => {
    const { Scene } = await load(true);
    const onWalkExit = vi.fn();
    render(
      createElement(Scene, { ...props(makeModel()), walk: true, onWalkExit }),
    );
    fireEvent.keyDown(document.body, { code: 'Escape' });
    expect(onWalkExit).toHaveBeenCalledTimes(1);
  });

  it('shows the prompt for the witness the walk reports in reach, and E selects it', async () => {
    const { Scene } = await load(true);
    const model = makeModel();
    const onSelect = vi.fn();
    const view = render(
      createElement(Scene, { ...props(model, onSelect), walk: true }),
    );
    const onNearest = control.lastProps?.onNearest as (
      w: 'belt' | null,
    ) => void;
    const name = model.witnesses.find((w) => w.witness === 'belt')?.name;
    act(() => {
      onNearest('belt');
    });
    expect(view.container.querySelector('.gs-walk-prompt')?.textContent).toBe(
      `[E] Question ${name}`,
    );
    fireEvent.keyDown(document.body, { code: 'KeyE' });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('belt');
  });

  it('shows no prompt when no witness is in reach', async () => {
    const { Scene } = await load(true);
    const view = render(
      createElement(Scene, { ...props(makeModel()), walk: true }),
    );
    expect(view.container.querySelector('.gs-walk-prompt')).toBeNull();
  });
});
