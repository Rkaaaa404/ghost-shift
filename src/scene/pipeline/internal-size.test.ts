import { describe, expect, it } from 'vitest';
import { internalSize } from './internal-size';

describe('internalSize', () => {
  it('gives 320x240 for 640x480', () => {
    expect(internalSize(640, 480)).toEqual({ w: 320, h: 240 });
  });

  it('gives 427x240 for 1920x1080', () => {
    expect(internalSize(1920, 1080)).toEqual({ w: 427, h: 240 });
  });

  it('renders at its own size when the container is under 240 high', () => {
    expect(internalSize(300, 150)).toEqual({ w: 300, h: 150 });
  });

  it('caps the width at 640', () => {
    expect(internalSize(4000, 300)).toEqual({ w: 640, h: 240 });
  });

  it('returns 1x1 for zero, negative and NaN sizes', () => {
    expect(internalSize(0, 0)).toEqual({ w: 1, h: 1 });
    expect(internalSize(-5, 100)).toEqual({ w: 1, h: 1 });
    expect(internalSize(100, -5)).toEqual({ w: 1, h: 1 });
    expect(internalSize(Number.NaN, 100)).toEqual({ w: 1, h: 1 });
    expect(internalSize(100, Number.NaN)).toEqual({ w: 1, h: 1 });
  });
});
