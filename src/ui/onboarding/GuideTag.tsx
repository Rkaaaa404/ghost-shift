import { useContext } from 'react';
import { copy } from '../copy';
import { GuideContext } from './GuideContext';
import type { GuideTarget } from './guide';

/** Index into `copy.foreman.tags` for each target: the words the tag names. */
const TAG_INDEX: Readonly<Record<GuideTarget, number>> = {
  rewind: 0,
  track: 1,
  'room-witness': 2,
  'first-pin': 3,
  'notebook-button': 4,
  'accuse-tab': 5,
};

/**
 * The text label of the Guide_Highlight ("Next: Rewind"), so the highlight is
 * never colour alone (8.8). It renders only while its target is active, and
 * it is a sibling of the control, never inside it, so the control's accessible
 * name stays unchanged.
 */
export function GuideTag({
  target,
}: {
  target: GuideTarget;
}): React.JSX.Element | null {
  const active = useContext(GuideContext).has(target);
  if (!active) return null;
  return (
    <span className="gs-guide-tag">
      {copy.foreman.tag(copy.foreman.tags[TAG_INDEX[target]] ?? '')}
    </span>
  );
}
