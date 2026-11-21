export type Frameloop = 'always' | 'demand' | 'never';

export interface FrameloopInput {
  /** Tab visible and the scene on screen. */
  visible: boolean;
  /** `VisualParams.animating`. */
  animating: boolean;
  /** A governor ramp or a camera move is running. */
  busy: boolean;
}

/** Hidden or off-screen stops frames; otherwise frames run only while something animates (10.3, 10.4). */
export function frameloopFor({
  visible,
  animating,
  busy,
}: FrameloopInput): Frameloop {
  if (!visible) return 'never';
  return animating || busy ? 'always' : 'demand';
}
