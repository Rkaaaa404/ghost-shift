import type { JSX } from 'react';
import { promptFor } from './walk-copy';

/**
 * The prompt for the witness within reach (requirement 4.2). Not a live region: the
 * prompt changes as the player walks, and announcing each change would be noise.
 */
export function WalkPrompt({ name }: { name: string | null }): JSX.Element | null {
  if (name === null) return null;
  return <div className="gs-walk-prompt">{promptFor(name)}</div>;
}
