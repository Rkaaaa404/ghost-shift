import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../copy';
import type { Ask } from '../narration/use-questions';
import type { UiState } from '../state/state';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { renderWithReducer } from '../test-support/render';
import { createSceneStub } from '../test-support/scene-stub';
import type { SceneStub } from '../test-support/scene-stub';
import { RoomView } from './RoomView';

const data = caseDataFor();

function stubWebgl2(available: boolean): void {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
    kind: string,
  ) => (available && kind === 'webgl2' ? {} : null)) as never);
}

afterEach(() => {
  vi.restoreAllMocks();
});

function setup(stub: SceneStub): void {
  const ask = vi.fn() as unknown as Ask;
  renderWithReducer(
    (s: UiState) => (
      <RoomView state={s} data={data} ask={ask} sceneLoader={stub.loader} />
    ),
    { state: readyState(data), data },
  );
}

const TOGGLE = { name: copy.walk.toggle };

describe('the Walk_Toggle in the Room_View (night-atmosphere 1.1 to 1.4)', () => {
  it('is not shown on the Backdrop when WebGL 2 is missing', async () => {
    stubWebgl2(false);
    setup(createSceneStub());
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /,/ })).toHaveLength(7),
    );
    expect(screen.queryByRole('button', TOGGLE)).toBeNull();
  });

  it('is shown with the scene, starts off, and turns Walk_Mode on for the scene', async () => {
    stubWebgl2(true);
    const stub = createSceneStub();
    setup(stub);
    const toggle = await screen.findByRole('button', TOGGLE);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(stub.props()?.walk ?? false).toBe(false);
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(stub.props()?.walk).toBe(true);
  });

  it('describes itself with the walk hint', async () => {
    stubWebgl2(true);
    setup(createSceneStub());
    const toggle = await screen.findByRole('button', TOGGLE);
    const hint = toggle.getAttribute('aria-describedby');
    expect(hint).not.toBeNull();
    expect(document.getElementById(hint ?? '')?.textContent).toBe(
      copy.walk.hint,
    );
  });

  it('turns off when the scene reports that Walk_Mode should end', async () => {
    stubWebgl2(true);
    const stub = createSceneStub();
    setup(stub);
    const toggle = await screen.findByRole('button', TOGGLE);
    fireEvent.click(toggle);
    act(() => {
      stub.props()?.onWalkExit?.();
    });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(stub.props()?.walk).toBe(false);
  });

  it('turns off and hides when the scene becomes unavailable', async () => {
    stubWebgl2(true);
    const stub = createSceneStub();
    setup(stub);
    fireEvent.click(await screen.findByRole('button', TOGGLE));
    act(() => {
      stub.fail();
    });
    await waitFor(() =>
      expect(screen.queryByRole('button', TOGGLE)).toBeNull(),
    );
    expect(screen.getAllByRole('button', { name: /,/ })).toHaveLength(7);
  });
});
