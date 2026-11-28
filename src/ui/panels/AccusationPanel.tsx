import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { HYPOTHESIS_IDS, WITNESS_NAMES, wallClock } from '../../engine';
import type { HypothesisId } from '../../engine';
import { RadioGroup } from '../a11y/RadioGroup';
import type { RadioOption } from '../a11y/RadioGroup';
import { copy } from '../copy';
import { useCaseData, useDispatch } from '../state/context';

/**
 * The accusation controls (14.1, 14.2; investigation-room 13.1, 13.7): the
 * three hypotheses in fixed order with identical styling, each with its
 * Cause_Line under "What you would expect to see" (D25), the Visible_Pins to
 * attach with witness name and time, the Hint_Record, and "Accuse". Any pin
 * count is accepted with no warning. A new result moves focus to the Verdict
 * heading (18.4, 13.4).
 */
export function AccusationPanel({
  selected,
  pins,
  resultSeq,
  verdictHeadingRef,
  hintRecord = [],
}: {
  selected: HypothesisId | null;
  /** Visible_Pins, sorted by time then ID. */
  pins: readonly string[];
  /** `current.seq`, or null before the first verdict. */
  resultSeq: number | null;
  verdictHeadingRef: RefObject<HTMLHeadingElement | null>;
  /** The hint tiers opened so far (18.8). */
  hintRecord?: readonly number[];
}): React.JSX.Element {
  const dispatch = useDispatch();
  const { ledger } = useCaseData();
  const options = useMemo<RadioOption<HypothesisId>[]>(
    () =>
      HYPOTHESIS_IDS.map((h) => ({
        value: h,
        label: copy.hyp[h],
        description: copy.causeLine[h],
        descriptionLabel: copy.accuse.expectLabel,
      })),
    [],
  );

  const seenSeq = useRef(resultSeq);
  useEffect(() => {
    if (resultSeq === null || resultSeq === seenSeq.current) return;
    seenSeq.current = resultSeq;
    verdictHeadingRef.current?.focus();
  }, [resultSeq, verdictHeadingRef]);

  return (
    <div>
      <RadioGroup
        label={copy.accuse.legend}
        options={options}
        value={selected}
        onChange={(hypothesis) =>
          dispatch({ type: 'hypothesisSelected', hypothesis })
        }
      />
      <div className="gs-accuse-pins">
        <p>{copy.attached(pins.length)}</p>
        {pins.length === 0 ? null : (
          <ul className="gs-evidence-list">
            {pins.map((id) => {
              const entry = ledger.byId(id);
              return (
                <li key={id}>
                  {entry === undefined ? null : (
                    <>
                      <span>{WITNESS_NAMES[entry.witness]}</span>{' '}
                      <span className="gs-mono">{wallClock(entry.t)}</span>{' '}
                    </>
                  )}
                  <span className="gs-mono">{id}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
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
