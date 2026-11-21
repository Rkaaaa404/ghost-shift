import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

describe('test harness', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2);
  });

  it('reports the failing seed so a property failure can be replayed', () => {
    let message = '';
    try {
      fc.assert(
        fc.property(fc.integer({ min: 0, max: 0xffffffff }), () => false),
      );
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain('seed');
  });
});
