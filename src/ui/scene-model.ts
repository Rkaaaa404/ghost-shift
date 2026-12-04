import { WITNESSES, WITNESS_NAMES, wallClock } from '../engine';
import type { EvidenceEntry, EvidenceLedger, Witness } from '../sim';
import { statusWordFromEntries } from './panels/status-word';

/** Pure TypeScript: no React, DOM or network (16.1). */

export interface SceneFlags {
  phase: 'cold-open' | 'investigation';
  reducedMotion: boolean;
  selectedWitness: Witness | null;
  /** Witnesses with a reply at or before the Cursor. Missing means none. */
  checkedWitnesses?: readonly Witness[];
}

/** One Witness_Marker: whether the player has a reply from the witness at the Cursor. */
export interface SceneWitness {
  witness: Witness;
  name: string;
  silent: boolean;
  checked: boolean;
}

export interface SceneViewModel {
  phase: SceneFlags['phase'];
  cursor: number;
  /** `wallClock(cursor)`. */
  clock: string;
  raw: {
    CUR: number | null;
    TMP: number | null;
    SPD: number | null;
    VIB: number | null;
  };
  status: {
    run: boolean;
    torqueWarning: boolean;
    thermalTrip: boolean;
    eStop: boolean;
  };
  /** `status.torqueWarning`. */
  beaconOn: boolean;
  /** `!thermalTrip && !eStop`. */
  lightsOn: boolean;
  /** In `WITNESSES` order. */
  witnesses: readonly SceneWitness[];
  selectedWitness: Witness | null;
  reducedMotion: boolean;
}

/** The ghost level: 0 quiet, 3 loudest (night-atmosphere D10). */
export type AlarmLevel = 0 | 1 | 2 | 3;

export interface SceneProps {
  model: SceneViewModel;
  onSelectWitness(witness: Witness): void;
  /** Called at most once per mount when the scene cannot render or applies its Fallback. */
  onUnavailable?(): void;
  /** Ghost level from the counter hook; missing means 0. */
  alarmLevel?: AlarmLevel;
  /** Walk_Mode is on: the player moves with the keys and the proxies are off. */
  walk?: boolean;
  /** Called when Walk_Mode should end (Escape or the pointer lock is lost). */
  onWalkExit?(): void;
}

type RawCode = keyof SceneViewModel['raw'];

/** The poll samples at exactly the cursor, read from the end of the visible slice. */
function samplesAt(
  visible: readonly EvidenceEntry[],
  cursor: number,
): SceneViewModel['raw'] {
  const raw: SceneViewModel['raw'] = {
    CUR: null,
    TMP: null,
    SPD: null,
    VIB: null,
  };
  for (let i = visible.length - 1; i >= 0; i -= 1) {
    const e = visible[i];
    if (e === undefined || e.t < cursor) break;
    if (e.kind === 'sample' && e.code !== 'STS') {
      const code: RawCode = e.code;
      if (raw[code] === null) raw[code] = e.raw;
    }
  }
  return raw;
}

/**
 * The scene's view of the case at the cursor (16.1 to 16.5). It reads only
 * `ledger.visibleAt(cursor)` and returns numbers, flags and names: no evidence
 * IDs and no summaries. The status bits follow the status-word rule, so the
 * beacon is on at the second the torque warning latches.
 */
export function deriveSceneViewModel(
  ledger: EvidenceLedger,
  cursor: number,
  flags: SceneFlags,
): SceneViewModel {
  const visible = ledger.visibleAt(cursor);
  const word = statusWordFromEntries(visible, cursor)?.raw ?? 0;
  const status = {
    run: (word & (1 << 0)) !== 0,
    torqueWarning: (word & (1 << 1)) !== 0,
    thermalTrip: (word & (1 << 2)) !== 0,
    eStop: (word & (1 << 3)) !== 0,
  };
  const heard = new Set<Witness>();
  for (const e of visible) heard.add(e.witness);
  const checked = new Set<Witness>(flags.checkedWitnesses ?? []);
  return {
    phase: flags.phase,
    cursor,
    clock: wallClock(cursor),
    raw: samplesAt(visible, cursor),
    status,
    beaconOn: status.torqueWarning,
    lightsOn: !status.thermalTrip && !status.eStop,
    witnesses: WITNESSES.map((witness) => ({
      witness,
      name: WITNESS_NAMES[witness],
      silent: !heard.has(witness),
      checked: checked.has(witness),
    })),
    selectedWitness: flags.selectedWitness,
    reducedMotion: flags.reducedMotion,
  };
}
