import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { wallClock } from '../../engine';
import { copy } from '../copy';
import type { Ask } from '../narration/use-questions';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { renderWithReducer } from '../test-support/render';
import type { UiState } from '../state/state';
import { RoomView } from './RoomView';

const data = caseDataFor();

beforeEach(() => {
  // No WebGL 2: the Room_View shows the Backdrop and no scene is loaded.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    (() => null) as never,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

function mountAt(cursor: number): HTMLElement {
  const ask = vi.fn() as unknown as Ask;
  const view = renderWithReducer(
    (s: UiState) => (
      <RoomView state={s} data={data} ask={ask} sceneLoader={undefined} />
    ),
    { state: readyState(data, { cursor }), data },
  );
  return view.container;
}

describe('the VHS overlay (night-atmosphere 6.2, P-N4)', () => {
  it('is hidden from assistive technology and reads REC', () => {
    const container = mountAt(660);
    const vhs = container.querySelector<HTMLElement>('.gs-vhs');
    expect(vhs).not.toBeNull();
    expect(vhs?.getAttribute('aria-hidden')).toBe('true');
    expect(vhs?.textContent).toContain(copy.vhs.rec);
  });

  it('shows the Model clock at every cursor, never a later time', () => {
    for (const cursor of [0, 340, 380, 605, 660]) {
      const container = mountAt(cursor);
      const rec = container.querySelector('.gs-vhs-rec');
      expect(rec?.textContent, `cursor ${cursor}`).toBe(
        copy.vhs.rec + wallClock(cursor),
      );
    }
  });

  it('places the overlay last inside the main landmark', () => {
    const container = mountAt(660);
    const main = container.querySelector('main');
    expect(main?.lastElementChild?.classList.contains('gs-vhs')).toBe(true);
  });
});
