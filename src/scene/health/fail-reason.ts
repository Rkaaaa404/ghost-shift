/** Why the scene gave up; reason codes only, never Model contents. */
export type FailReason =
  'no-webgl2' | 'render-error' | 'frame-error' | 'context-lost' | 'too-slow' | 'asset-error';
