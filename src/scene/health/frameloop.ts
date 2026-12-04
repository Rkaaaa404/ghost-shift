export type Frameloop = 'always' | 'demand' | 'never';

export interface FrameloopInput {
  /** Tab visible and the scene on screen. */
  visible: boolean;
  /** `VisualParams.animating`. */
  animating: boolean;
  /** A governor ramp or a camera move is running. */
  busy: boolean;
  /** Walk_Mode: the player is moving or turning (night-atmosphere D3). Missing means false. */
  walking?: boolean;
}

/**
 * Hidden or off-screen stops frames; otherwise frames run only while something animates (10.3, 10.4).
 * A walking player keeps frames running too, so the view follows the keys.
 */
export function frameloopFor({
  visible,
  animating,
  busy,
  walking = false,
}: FrameloopInput): Frameloop {
  if (!visible) return 'never';
  return animating || busy || walking ? 'always' : 'demand';
}
