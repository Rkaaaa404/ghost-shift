/**
 * Static_Text of Walk_Mode (requirement 8.5, decision D15). The scene never imports the
 * copy module, so its strings live here.
 */

/** The prompt shown while a witness is within Reach. */
export function promptFor(name: string): string {
  return `[E] Question ${name}`;
}
