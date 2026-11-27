import { describe, expect, it } from 'vitest';
import type { GeometryGroup } from './assets/groups';
import {
  AMBIENT_BASE,
  CAMERA_PRESETS,
  COLORS,
  FOG,
  SELECTABLE_EMISSIVE_FLOOR,
} from './look';
import type { Witness } from './model';
import { loadLine3FromDisk } from './test-support/line3-disk';
import { albedoStats } from './test-support/line3-stats';
import { PART_ORDER, WITNESS_PARTS } from './witness-parts';

const parts = await loadLine3FromDisk();

/**
 * Lights-out readability (3.4, R12, R13). With the overhead lights dead the
 * scene keeps only the ambient base and the selectable emissive floor, so each
 * witness part must still stand out from the brightest surface next to it.
 *
 *   L_part = (1 - f)(rho_part * A / pi + e) + f * L_fog
 *   L_bg   = (1 - f)(rho_bg * A / pi)       + f * L_fog
 *
 * rho is the WCAG relative luminance of the albedo hex, A the ambient base, e
 * the emissive floor and f the fog share at the distance to the part.
 */

type Group = GeometryGroup;

/** WCAG relative luminance of an sRGB hex colour. */
function luminance(hex: number): number {
  const channel = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const r = channel((hex >> 16) & 0xff);
  const g = channel((hex >> 8) & 0xff);
  const b = channel(hex & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Background surfaces next to each part (the design's adjacency table). */
const ADJACENT: Readonly<Record<Witness, readonly Group[]>> = {
  drive: ['floor', 'walls', 'conveyor'],
  stator: ['floor', 'conveyor'],
  bearing: ['floor', 'conveyor'],
  belt: ['floor', 'conveyor'],
  logbook: ['booth', 'walls'],
  'day-shift': ['booth', 'walls'],
  'night-watch': ['desk', 'booth'],
};

/** The Group whose mean albedo stands for each witness part (belt is handled from its stripes). */
const PART_GROUP: Record<Exclude<Witness, 'belt'>, Group> = {
  drive: 'drive',
  stator: 'motor',
  logbook: 'plc',
  bearing: 'bearing',
  'day-shift': 'wallNote',
  'night-watch': 'clipboard',
};

/** The albedo luminance of a part; the belt is the mean of its two stripe colours. */
function partRho(witness: Witness): number {
  if (witness === 'belt') {
    return (luminance(COLORS.beltLight) + luminance(COLORS.beltDark)) / 2;
  }
  return albedoStats(parts[PART_GROUP[witness]].geometry).mean;
}

interface Look {
  emissive: number;
  fogNear: number;
  fogFar: number;
}

const NOW: Look = {
  emissive: SELECTABLE_EMISSIVE_FLOOR,
  fogNear: FOG.near,
  fogFar: FOG.far,
};
/** The values before investigation-room (design, Camera framing). */
const OLD: Look = { emissive: 0.04, fogNear: 6, fogFar: 24 };

function distanceToPart(witness: Witness): number {
  const [cx, cy, cz] = WITNESS_PARTS[witness].hitBox.center;
  const [x, y, z] = CAMERA_PRESETS.investigation.position;
  return Math.hypot(cx - x, cy - y, cz - z);
}

/** The contrast ratio of a part against the brightest background in its adjacency set. */
function ratio(witness: Witness, look: Look): number {
  const d = distanceToPart(witness);
  const f = Math.min(
    1,
    Math.max(0, (d - look.fogNear) / (look.fogFar - look.fogNear)),
  );
  const fog = luminance(FOG.color);
  const part =
    (1 - f) * ((partRho(witness) * AMBIENT_BASE) / Math.PI + look.emissive) +
    f * fog;
  let brightest = 0;
  for (const bg of ADJACENT[witness]) {
    const l =
      (1 - f) * ((albedoStats(parts[bg].geometry).max * AMBIENT_BASE) / Math.PI) + f * fog;
    brightest = Math.max(brightest, l);
  }
  return (part + 0.05) / (brightest + 0.05);
}

describe('lights-out contrast of the witness parts (3.4)', () => {
  it('has an adjacency set for every part', () => {
    for (const w of PART_ORDER) expect(ADJACENT[w].length).toBeGreaterThan(0);
  });

  it.each(PART_ORDER.map((w) => [w] as const))(
    '%s reads at 3:1 or more against its brightest neighbour',
    (witness) => {
      expect(ratio(witness, NOW), `${witness} ratio`).toBeGreaterThanOrEqual(3);
    },
  );

  it('computes the luminance of black and white (self-check)', () => {
    expect(luminance(0x000000)).toBe(0);
    expect(luminance(0xffffff)).toBeCloseTo(1, 6);
  });

  it('fails for the old emissive floor and fog, so the test can fail (self-check)', () => {
    const lowest = Math.min(...PART_ORDER.map((w) => ratio(w, OLD)));
    expect(lowest).toBeLessThan(3);
  });
});
