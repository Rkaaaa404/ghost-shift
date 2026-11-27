import { describe, expect, it } from 'vitest';
import {
  AMBIENT_BASE,
  BACKGROUND_MAX_ALBEDO,
  CAMERA_PRESETS,
  COLORS,
  FOG,
  SELECTABLE_EMISSIVE_FLOOR,
  SELECTABLE_MIN_ALBEDO,
} from '../look';
import type { Witness } from '../model';
import { loadLine3FromDisk, readManifest } from '../test-support/line3-disk';
import { albedoStats } from '../test-support/line3-stats';
import { PART_ORDER, WITNESS_PARTS } from '../witness-parts';
import { GEOMETRY_GROUPS, WITNESS_GROUPS, type GeometryGroup } from './groups';

/** Tolerance for comparing recomputed albedo with the manifest (linear luminance). */
const TOL = 0.001;
const MIN_CONTRAST = 3;
const SELECTABLE_GROUPS: readonly GeometryGroup[] = [
  'drive',
  'motor',
  'bearing',
  'plc',
  'clipboard',
  'wallNote',
  'encoder',
];
const BACKGROUND_GROUPS: readonly GeometryGroup[] = ['floor', 'walls', 'ceiling'];
/** Surfaces next to each witness part (the same adjacency table as lights-out.test.ts). */
const ADJACENT: Readonly<Record<Witness, readonly GeometryGroup[]>> = {
  drive: ['floor', 'walls', 'conveyor'],
  stator: ['floor', 'conveyor'],
  bearing: ['floor', 'conveyor'],
  belt: ['floor', 'conveyor'],
  logbook: ['booth', 'walls'],
  'day-shift': ['booth', 'walls'],
  'night-watch': ['desk', 'booth'],
};

const parts = await loadLine3FromDisk();
const manifest = readManifest();

/** WCAG relative luminance of an sRGB hex colour (linear, the same as the GLB values). */
function luminance(hex: number): number {
  const channel = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * channel((hex >> 16) & 0xff) +
    0.7152 * channel((hex >> 8) & 0xff) +
    0.0722 * channel(hex & 0xff)
  );
}

/** Albedo of a witness part: the belt is the mean of its two stripe colours, others use their group mean. */
function partAlbedo(witness: Witness): number {
  if (witness === 'belt') {
    return (luminance(COLORS.beltLight) + luminance(COLORS.beltDark)) / 2;
  }
  const primary = WITNESS_GROUPS[witness][0];
  if (primary === undefined) throw new Error(`no group for ${witness}`);
  return albedoStats(parts[primary].geometry).mean;
}

/** Contrast of a part against its brightest neighbour, with the lights out (lights-out.test.ts formula). */
function contrast(witness: Witness): number {
  const { center } = WITNESS_PARTS[witness].hitBox;
  const [x, y, z] = CAMERA_PRESETS.investigation.position;
  const distance = Math.hypot(center[0] - x, center[1] - y, center[2] - z);
  const f = Math.min(1, Math.max(0, (distance - FOG.near) / (FOG.far - FOG.near)));
  const fog = luminance(FOG.color);

  const part =
    (1 - f) * ((partAlbedo(witness) * AMBIENT_BASE) / Math.PI + SELECTABLE_EMISSIVE_FLOOR) +
    f * fog;
  let brightest = 0;
  for (const neighbour of ADJACENT[witness]) {
    const max = albedoStats(parts[neighbour].geometry).max;
    brightest = Math.max(brightest, (1 - f) * ((max * AMBIENT_BASE) / Math.PI) + f * fog);
  }
  return (part + 0.05) / (brightest + 0.05);
}

describe('line3 look (4.3, 4.4, 4.7, 9.2)', () => {
  it('recomputes the albedo of every group from the GLB and matches the manifest within 0.001', () => {
    const withoutColour: string[] = [];
    for (const name of GEOMETRY_GROUPS) {
      const entry = manifest.groups[name];
      expect(entry, name).toBeDefined();
      if (entry?.albedo === null || entry?.albedo === undefined) {
        withoutColour.push(name);
        continue;
      }
      const stats = albedoStats(parts[name].geometry);
      expect(Math.abs(stats.mean - entry.albedo.mean), `${name} mean`).toBeLessThanOrEqual(TOL);
      expect(Math.abs(stats.max - entry.albedo.max), `${name} max`).toBeLessThanOrEqual(TOL);
    }
    expect(withoutColour.sort()).toEqual(['beaconCones', 'belt']);
  });

  it.each(SELECTABLE_GROUPS.map((g) => [g] as const))(
    '%s is a selectable group: mean albedo at least SELECTABLE_MIN_ALBEDO',
    (name) => {
      expect(albedoStats(parts[name].geometry).mean).toBeGreaterThanOrEqual(SELECTABLE_MIN_ALBEDO);
    },
  );

  it.each(BACKGROUND_GROUPS.map((g) => [g] as const))(
    '%s is background: mean albedo at most BACKGROUND_MAX_ALBEDO',
    (name) => {
      expect(albedoStats(parts[name].geometry).mean).toBeLessThanOrEqual(BACKGROUND_MAX_ALBEDO);
    },
  );

  it('keeps the belt stripe mean (light and dark stripes from look.ts) at least 0.35', () => {
    const stripeMean = (luminance(COLORS.beltLight) + luminance(COLORS.beltDark)) / 2;
    expect(stripeMean).toBeGreaterThanOrEqual(SELECTABLE_MIN_ALBEDO);
  });

  it.each(PART_ORDER.map((w) => [w] as const))(
    '%s stays at least 3:1 against its brightest neighbour with the lights out',
    (witness) => {
      expect(contrast(witness), `${witness} contrast`).toBeGreaterThanOrEqual(MIN_CONTRAST);
    },
  );
});
