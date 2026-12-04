import { useEffect, useLayoutEffect, useRef } from 'react';
import { WITNESS_NAMES } from '../../../engine';
import { useWitnessSpeech } from '../../audio/use-witness-speech';
import { WITNESS_SHEET_ID } from '../../constants';
import { copy } from '../../copy';
import type { CaseData } from '../../data/load-case';
import type { Ask } from '../../narration/use-questions';
import { GuideTag } from '../../onboarding/GuideTag';
import { highlightTargets } from '../../onboarding/guide';
import { TestimonyView } from '../../panels/TestimonyView';
import { useDispatch } from '../../state/context';
import type { UiState } from '../../state/state';
import { AskBox } from './AskBox';
import { UnderTheHood } from './UnderTheHood';
import { WitnessReadings } from './WitnessReadings';

/**
 * The Witness_Sheet (Requirements 3.2, 3.5 to 3.9): one witness's readings,
 * its conversation, the ask form and the raw disclosure, in the side column.
 * It shows what the Cursor allows and announces nothing when the Cursor moves.
 * While step 5 of the guide waits for a pin, its first Pin_Control is marked;
 * `onFirstPinMissing` tells the room when there is no Pin_Control to mark (16.4).
 */
export function WitnessSheet({
  state,
  data,
  ask,
  onClose,
  onFirstPinMissing,
}: {
  state: UiState;
  data: CaseData;
  ask: Ask;
  onClose: () => void;
  onFirstPinMissing?: (missing: boolean) => void;
}): React.JSX.Element {
  const dispatch = useDispatch();
  const witness = state.selectedWitness;
  const name = WITNESS_NAMES[witness];
  const section = useRef<HTMLElement>(null);
  const wantsFirstPin = highlightTargets(state.guide, {
    notebookOpen: state.notebook.open,
    sheetOpen: true,
  }).has('first-pin');

  // The first Pin_Control of the sheet is marked for step 5 (11.3).
  useLayoutEffect(() => {
    const root = section.current;
    if (!wantsFirstPin || root === null) {
      onFirstPinMissing?.(false);
      return undefined;
    }
    const first = root.querySelector('.gs-pin');
    first?.setAttribute('data-guide-active', '');
    onFirstPinMissing?.(first === null);
    return () => first?.removeAttribute('data-guide-active');
  });

  // A reply stored now is spoken once (5.6). Replies that were already stored
  // when the sheet mounted, and replies shown again, are not new.
  const speech = useWitnessSpeech({
    cursor: state.cursor,
    pending: state.pending,
  });
  const newest = state.testimony[0] ?? null;
  const newestSeq = newest?.seq ?? null;
  const seenSeq = useRef<{ seq: number | null } | null>(null);
  useEffect(() => {
    const prev = seenSeq.current;
    seenSeq.current = { seq: newestSeq };
    if (prev === null || newest === null || newest.witness !== witness) return;
    if (prev.seq !== null && newest.seq <= prev.seq) return;
    speech.speak(newest.witness, newest.body, newest.cursor);
    // Only a new reply (a new seq) triggers speech.
  }, [newestSeq]);

  return (
    <section
      ref={section}
      id={WITNESS_SHEET_ID}
      className="gs-side gs-sheet"
      aria-label={copy.witness.region(name)}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onClose();
      }}
    >
      <header className="gs-side-head">
        <div>
          <h2>{name}</h2>
          <p className="gs-muted">{copy.source[witness]}</p>
        </div>
        <button type="button" onClick={onClose}>
          {copy.witness.close}
        </button>
      </header>
      <div className="gs-side-body">
        <GuideTag target="first-pin" />
        <WitnessReadings
          witness={witness}
          cursor={state.cursor}
          index={data.index}
        />
        <h3>{copy.witness.conversation}</h3>
        <TestimonyView
          state={state}
          mode="conversation"
          revealSeq={state.witnessPanel.revealSeq}
        />
        <AskBox ask={ask} />
        <UnderTheHood
          expanded={state.witnessPanel.underTheHood}
          cursor={state.cursor}
          index={data.index}
          worker={data.worker}
          onToggle={() => dispatch({ type: 'witnessHoodToggled' })}
        />
      </div>
    </section>
  );
}
