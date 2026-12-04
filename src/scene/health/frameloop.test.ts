import { describe, expect, it } from 'vitest';
import { frameloopFor } from './frameloop';

describe('frameloopFor with Walk_Mode (night-atmosphere D3)', () => {
  it('runs continuously while the player walks or turns', () => {
    expect(
      frameloopFor({ visible: true, animating: false, busy: false, walking: true }),
    ).toBe('always');
  });

  it('drops to demand when nothing moves, with walking left out or false', () => {
    expect(frameloopFor({ visible: true, animating: false, busy: false })).toBe(
      'demand',
    );
    expect(
      frameloopFor({ visible: true, animating: false, busy: false, walking: false }),
    ).toBe('demand');
  });

  it('stops frames when the scene is hidden, even while walking', () => {
    expect(
      frameloopFor({ visible: false, animating: false, busy: false, walking: true }),
    ).toBe('never');
  });
});
