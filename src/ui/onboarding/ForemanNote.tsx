import { memo } from 'react';
import type { Ref } from 'react';
import { GUIDE_STEP_COUNT } from '../constants';
import { copy } from '../copy';
import { useDispatch } from '../state/context';
import type { GuideState } from '../state/state';

interface ForemanNoteProps {
  /** A running Lead or the closing note; the room renders nothing for `off`. */
  guide: Exclude<GuideState, { status: 'off' }>;
  title: string;
  text: string;
  /** "Skip guide", so the room can focus it when a Lead starts. */
  skipRef?: Ref<HTMLButtonElement>;
}

/**
 * The Night_Foreman's note in the guide row (Requirement 8). It is a guide
 * voice, not evidence: it has the label, the counter, the title and the text,
 * no Pin_Control, and its text enters no action other than its own buttons
 * (8.7). "Close guide" shows only on the closing note, so no Lead shows a
 * primary button (10.3). It sits in its own grid row, so it covers neither the
 * deck nor a target.
 */
export const ForemanNote = memo(function ForemanNote({
  guide,
  title,
  text,
  skipRef,
}: ForemanNoteProps): React.JSX.Element {
  const dispatch = useDispatch();
  const closing = guide.status === 'closing';
  const step = guide.status === 'running' ? guide.step : GUIDE_STEP_COUNT;
  return (
    <aside aria-label={copy.foreman.region} className="gs-guide-row gs-foreman">
      <p className="gs-foreman-label">{copy.foreman.label}</p>
      <p className="gs-foreman-step gs-muted">{copy.foreman.counter(step)}</p>
      <h2 className="gs-foreman-title">{title}</h2>
      <p className="gs-foreman-text">{text}</p>
      <div className="gs-foreman-actions">
        {closing ? (
          <>
            <button
              type="button"
              className="gs-primary"
              onClick={() => dispatch({ type: 'guideAcknowledged' })}
            >
              {copy.foreman.close}
            </button>{' '}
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
