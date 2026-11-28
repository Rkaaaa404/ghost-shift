import { memo } from 'react';
import type { Ref } from 'react';
import { GUIDE_STEP_COUNT } from '../constants';
import { copy } from '../copy';
import { useDispatch } from '../state/context';
import type { GuideState } from '../state/state';
import { useGuideTarget } from './GuideContext';
import { GuideTag } from './GuideTag';

interface ForemanNoteProps {
  /** A running step or the closing note; the room renders nothing for `off`. */
  guide: Exclude<GuideState, { status: 'off' }>;
  title: string;
  text: string;
  /** "Got it" (step 1) or "Close guide" (closing note), so the room can focus it (16.2). */
  primaryRef?: Ref<HTMLButtonElement>;
  /** "Skip guide", so the room can focus it (16.2). */
  skipRef?: Ref<HTMLButtonElement>;
}

/**
 * The Night_Foreman's note in the guide row (Requirement 16). It is a guide
 * voice, not evidence: it has the label, a dashed square border, no Pin_Control,
 * and its text enters no action other than its own two buttons (16.12, R8). It
 * sits in its own grid row, so it covers neither the deck nor a target (16.9).
 */
export const ForemanNote = memo(function ForemanNote({
  guide,
  title,
  text,
  primaryRef,
  skipRef,
}: ForemanNoteProps): React.JSX.Element {
  const dispatch = useDispatch();
  const gotIt = useGuideTarget('got-it');
  const closing = guide.status === 'closing';
  const step = guide.status === 'running' ? guide.step : GUIDE_STEP_COUNT;
  const showPrimary = closing || step === 1;
  return (
    <aside aria-label={copy.foreman.region} className="gs-guide-row gs-foreman">
      <p className="gs-foreman-label">{copy.foreman.label}</p>
      <p className="gs-foreman-step gs-muted">{copy.foreman.counter(step)}</p>
      <h2 className="gs-foreman-title">{title}</h2>
      <p className="gs-foreman-text">{text}</p>
      <div className="gs-foreman-actions">
        {showPrimary ? (
          <>
            <button
              ref={primaryRef}
              type="button"
              className="gs-primary"
              {...(closing ? {} : gotIt)}
              onClick={() => dispatch({ type: 'guideAcknowledged' })}
            >
              {closing ? copy.foreman.close : copy.foreman.gotIt}
            </button>{' '}
            <GuideTag target="got-it" />{' '}
          </>
        ) : null}
        <button
          ref={skipRef}
          type="button"
          onClick={() => dispatch({ type: 'guideSkipped' })}
        >
          {copy.foreman.skip}
        </button>
      </div>
    </aside>
  );
});
