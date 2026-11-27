import { memo, useMemo } from 'react';
import { WITNESSES, WITNESS_NAMES } from '../../engine';
import type { Witness } from '../../sim';
import { RadioGroup } from '../a11y/RadioGroup';
import type { RadioOption } from '../a11y/RadioGroup';
import { copy } from '../copy';
import type { Ask } from '../narration/use-questions';
import { AskBox } from '../room/witness/AskBox';
import { useDispatch } from '../state/context';

/**
 * The witness list and the ask form (9.1 to 9.4). It receives no cursor, so
 * scrubbing never re-renders it.
 */
export const WitnessPanel = memo(function WitnessPanel({
  selected,
  ask,
}: {
  selected: Witness;
  ask: Ask;
}): React.JSX.Element {
  const dispatch = useDispatch();
  const options = useMemo<RadioOption<Witness>[]>(
    () =>
      WITNESSES.map((w) => ({
        value: w,
        label: WITNESS_NAMES[w],
        description: copy.source[w],
        data: { 'data-gs-witness': w },
      })),
    [],
  );

  return (
    <div>
      <RadioGroup
        label={copy.h.witnesses}
        options={options}
        value={selected}
        onChange={(witness) => dispatch({ type: 'witnessSelected', witness })}
      />
      <AskBox ask={ask} />
    </div>
  );
});
