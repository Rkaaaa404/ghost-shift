import type { FailReason } from './fail-reason';

/** Logs the reason code only, and only in a dev build; never Model contents (11.7). */
export function devLog(reason: FailReason): void {
  if (import.meta.env.DEV) {
    console.warn(`[scene] disabled: ${reason}`);
  }
}
