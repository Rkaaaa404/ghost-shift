import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { HYPOTHESIS_IDS } from '../../engine';
import type { HypothesisId } from '../../engine';
import { RadioGroup } from '../a11y/RadioGroup';
import type { RadioOption } from '../a11y/RadioGroup';
import { copy } from '../copy';
import { useDispatch } from '../state/context';

/**
 * The accusation controls (14.1, 14.2): the three hypotheses in fixed order
 * with identical styling, the Visible_Pins to attach, and "Accuse". Any pin
 * count is accepted with no warning. A new result moves focus to the Verdict
 * heading (18.4).
 */
export function AccusationPanel({
  selected,
  pins,
  resultSeq,
  verdictHeadingRef,
}: {
  selected: HypothesisId | null;
  /** Visible_Pins, sorted by time then ID. */
  pins: readonly string[];
  /** `current.seq`, or null before the first verdict. */
  resultSeq: number | null;
  verdictHeadingRef: RefObject<HTMLHeadingElement | null>;
}): React.JSX.Element {
  const dispatch = useDispatch();
  const options = useMemo<RadioOption<HypothesisId>[]>(
    () => HYPOTHESIS_IDS.map((h) => ({ value: h, label: copy.hyp[h] })),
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
          <ul className="gs-evidence-list gs-mono">
            {pins.map((id) => (
              <li key={id}>{id}</li>
            ))}
          </ul>
        )}
      </div>
      <button
        type="button"
        disabled={selected === null}
        onClick={() => dispatch({ type: 'accused' })}
      >
        {copy.accuse.button}
      </button>
    </div>
  );
}
