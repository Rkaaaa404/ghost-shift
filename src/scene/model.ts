/**
 * Type gateway: every scene file takes the Model types from here.
 * `src/ui/scene-model.ts` exists, so this re-exports its types (type-only, no runtime export).
 */
export type {
  AlarmLevel,
  SceneFlags,
  SceneProps,
  SceneViewModel,
  SceneWitness,
} from '../ui/scene-model';
export type { Witness } from '../sim';
