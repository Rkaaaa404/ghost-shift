import { useContext } from 'react';
import { copy } from '../copy';
import { GuideContext } from './GuideContext';
import type { GuideTarget } from './guide';

/** Index into `copy.foreman.tags` for each target: the words the tag names. */
const TAG_INDEX: Readonly<Record<GuideTarget, number>> = {
  'got-it': 0,
  rewind: 1,
  'speed-16': 1,
  play: 1,
  'notebook-button': 2,
  'step-back': 3,
  track: 3,
  'room-witness': 4,
  'witnesses-tab': 4,
  'first-pin': 5,
  'accuse-tab': 6,
};

/**
 * The text label of the Guide_Highlight ("Next: Play"), so the highlight is
 * never colour alone (16.4). It renders only while its target is active, and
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
