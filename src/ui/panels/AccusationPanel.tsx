import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { HYPOTHESIS_IDS } from '../../engine';
import type { HypothesisId } from '../../engine';
import { RadioGroup } from '../a11y/RadioGroup';
import type { RadioOption } from '../a11y/RadioGroup';
import { copy } from '../copy';
import { buildProofBoard } from '../notebook/proof-slots';
import { ProofBoard } from '../notebook/ProofBoard';
import { useCaseData, useDispatch } from '../state/context';

/** The cause the night shift claims. It carries the Cover_Story_Tag (gameplay-clarity 7.3). */
const COVER_STORY: HypothesisId = 'H1-motor-thermal';

/**
 * The accusation in two acts (14.1, 14.2; investigation-room 13.1, 13.7;
 * gameplay-clarity 7.2). Act 1 picks the cause, each with its expectation line.
 * Act 2 shows the Proof_Board, read-only, then the attached pins, the
 * Hint_Record and "Accuse". Any pin count is accepted with no warning. A new
 * result moves focus to the Verdict heading (18.4, 13.4).
 */
export function AccusationPanel({
  selected,
  pins,
  resultSeq,
  verdictHeadingRef,
  hintRecord = [],
  disproved,
}: {
  selected: HypothesisId | null;
  /** Visible_Pins, sorted by time then ID. */
  pins: readonly string[];
  /** `current.seq`, or null before the first verdict. */
  resultSeq: number | null;
  verdictHeadingRef: RefObject<HTMLHeadingElement | null>;
  /** The hint tiers opened so far (18.8). */
  hintRecord?: readonly number[];
  /** True once the motor-heat cause has its contradicted verdict at the Cursor. */
  disproved: boolean;
}): React.JSX.Element {
  const dispatch = useDispatch();
  const { index } = useCaseData();
  const board = useMemo(() => buildProofBoard(pins, index), [pins, index]);
  const options = useMemo<RadioOption<HypothesisId>[]>(
    () =>
      HYPOTHESIS_IDS.map((h) => ({
        value: h,
        label: copy.hyp[h],
        description: copy.causeLine[h],
        descriptionLabel: copy.accuse.expectLabel,
        tag:
          h === COVER_STORY
            ? disproved
              ? copy.accuse.disproved
              : copy.accuse.coverStory
            : undefined,
      })),
    [disproved],
  );

  const seenSeq = useRef(resultSeq);
  useEffect(() => {
    if (resultSeq === null || resultSeq === seenSeq.current) return;
    seenSeq.current = resultSeq;
    verdictHeadingRef.current?.focus();
  }, [resultSeq, verdictHeadingRef]);

  return (
    <div>
      <h3>{copy.accuse.act1}</h3>
      <RadioGroup
        label={copy.accuse.legend}
        options={options}
        value={selected}
        onChange={(hypothesis) =>
          dispatch({ type: 'hypothesisSelected', hypothesis })
        }
      />
      <h3>{copy.accuse.act2}</h3>
      <ProofBoard board={board} />
      <p>{copy.attached(pins.length)}</p>
      <p className="gs-muted">{copy.hintsUsed(hintRecord)}</p>
      <button
        type="button"
        className="gs-primary"
        disabled={selected === null}
        onClick={() => dispatch({ type: 'accused' })}
      >
        {copy.accuse.button}
      </button>
    </div>
  );
}
