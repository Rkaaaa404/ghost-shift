import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { beaconLampLevel, flickerFactor } from './animation';
import { BEACON_PERIOD_MS } from './constants';
import { toVisualParams } from './mapping';
import { arbModel } from './test-support/arbitraries';
import { countFlashes } from './test-support/flash-count';

const HZ = 60;
const SECONDS = 10;

describe('P6 flash safety for a fixed Model', () => {
  it('keeps the beacon period at or above one second', () => {
    expect(BEACON_PERIOD_MS).toBeGreaterThanOrEqual(1000);
  });

  it('has at most 3 flashes in any one-second window of the beacon and the overhead lights', () => {
    fc.assert(
      fc.property(
        arbModel(),
        fc.double({ min: 0, max: 1e7, noNaN: true }),
        (m, start) => {
          const p = toVisualParams(m);
          const beacon: number[] = [];
          const overhead: number[] = [];
          for (let i = 0; i < HZ * SECONDS; i += 1) {
            const a = start + (i * 1000) / HZ;
            beacon.push(
              !p.beaconLit ? 0 : p.beaconSpin > 0 ? beaconLampLevel(a, 1) : 1,
            );
            overhead.push(!p.lightsOn ? 0 : flickerFactor(a, p.flickerDepth));
          }
          const total = countFlashes(beacon, HZ) + countFlashes(overhead, HZ);
          expect(total).toBeLessThanOrEqual(3);
          // Expected: the lit lamp stays at or above 0.85 and a flicker dip is 0.82, so none count.
          expect(total).toBe(0);
        },
      ),
      { numRuns: 200 },
    );
  }, 60_000);
});
