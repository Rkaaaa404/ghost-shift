import { memo, useMemo, useState } from 'react';
import { QUESTION_INTENTS, WITNESSES, WITNESS_NAMES } from '../../engine';
import type { QuestionIntent } from '../../engine';
import type { Witness } from '../../sim';
import { RadioGroup } from '../a11y/RadioGroup';
import type { RadioOption } from '../a11y/RadioGroup';
import { MAX_QUESTION_CHARS } from '../constants';
import { copy } from '../copy';
import type { Ask } from '../narration/use-questions';
import { useDispatch } from '../state/context';

type ButtonIntent = Exclude<QuestionIntent, 'other'>;

const BUTTON_INTENTS = QUESTION_INTENTS.filter(
  (i): i is ButtonIntent => i !== 'other',
);

/**
 * The witness list, one button per question intent and the free-text field
 * (9.1 to 9.4). It receives no cursor, so scrubbing never re-renders it. The
 * question text lives in this component's state only and is cleared on send
 * (9.11).
 */
export const WitnessPanel = memo(function WitnessPanel({
  selected,
  ask,
}: {
  selected: Witness;
  ask: Ask;
}): React.JSX.Element {
  const dispatch = useDispatch();
  const [text, setText] = useState('');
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
  const canAsk = text.trim() !== '';

  function submit(): void {
    if (!canAsk) return;
    ask({ text });
    setText('');
  }

  return (
    <div>
      <RadioGroup
        label={copy.h.witnesses}
        options={options}
        value={selected}
        onChange={(witness) => dispatch({ type: 'witnessSelected', witness })}
      />
      <div className="gs-intents">
        {BUTTON_INTENTS.map((intent) => (
          <button key={intent} type="button" onClick={() => ask({ intent })}>
            {copy.intent[intent]}
          </button>
        ))}
      </div>
      <form
        className="gs-ask"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label htmlFor="gs-ask-text">{copy.ask.label}</label>
        <textarea
          id="gs-ask-text"
          rows={2}
          maxLength={MAX_QUESTION_CHARS}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="gs-ask-row">
          <span className="gs-muted" aria-live="off">
            {copy.askCount(text.length)}
          </span>
          <button type="submit" disabled={!canAsk}>
            {copy.ask.button}
          </button>
        </div>
      </form>
    </div>
  );
});
