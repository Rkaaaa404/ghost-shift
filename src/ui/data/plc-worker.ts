/** Creates the PLC worker, or null when workers are unavailable or construction fails. */
export function createPlcWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  try {
    return new Worker(new URL('../../sim/plc/plc.worker.ts', import.meta.url), {
      type: 'module',
    });
  } catch {
    return null;
  }
}
