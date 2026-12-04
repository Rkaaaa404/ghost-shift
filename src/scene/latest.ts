import type { AlarmLevel, SceneViewModel } from './model';
import { toVisualParams, type VisualParams } from './mapping';

/**
 * What `Scene` hands to the frame callback through a ref (S11): the newest params and the cursor they
 * came from. `seq` changes on every Model update so the callback can tell a new Model from a repeat.
 */
export interface LatestModel {
  seq: number;
  params: VisualParams;
  cursor: number;
}

export function makeLatest(
  model: SceneViewModel,
  seq: number,
  alarmLevel: AlarmLevel = 0,
): LatestModel {
  return {
    seq,
    params: toVisualParams(model, alarmLevel),
    cursor: Number.isFinite(model.cursor) ? model.cursor : 0,
  };
}
