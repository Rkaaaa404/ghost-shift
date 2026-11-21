let cached: boolean | null = null;

/**
 * True when a WebGL 2 context can be created without a major performance caveat.
 * Probes on a detached canvas, frees the context, and caches the answer for the session (11.1).
 */
export function probeWebGL2(): boolean {
  if (cached !== null) return cached;
  let ok = false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', {
      failIfMajorPerformanceCaveat: true,
    });
    if (gl !== null) {
      ok = true;
      try {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // The probe already succeeded; freeing the context is best effort.
      }
    }
  } catch {
    ok = false;
  }
  cached = ok;
  return ok;
}
