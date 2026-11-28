import { useState } from 'react';
import type { QuestionIntent } from '../../../engine';
import { MAX_QUESTION_CHARS } from '../../constants';
import { copy } from '../../copy';
import type { Ask } from '../../narration/use-questions';

type ButtonIntent = Exclude<QuestionIntent, 'other'>;

/** The three quick questions, in order (9.1). Baseline and accuse are not quick questions. */
const BUTTON_INTENTS: readonly ButtonIntent[] = ['timeline', 'peak', 'cause'];

/**
 * The ask form of a witness: one button per question intent, then the
 * free-text field (9.1 to 9.4). The question text lives in this component's
 * state only and is cleared on send (9.11).
 */
export function AskBox({ ask }: { ask: Ask }): React.JSX.Element {
  const [text, setText] = useState('');
  const canAsk = text.trim() !== '';

  function submit(): void {
    if (!canAsk) return;
    ask({ text });
    setText('');
  }

  return (
    <div>
      <div className="gs-intents" role="group" aria-label={copy.witness.quick}>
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
          rows={1}
          maxLength={MAX_QUESTION_CHARS}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="gs-ask-row">
          <span className="gs-muted" aria-live="off">
            {copy.askCount(text.length)}
          </span>
          <button type="submit" className="gs-primary" disabled={!canAsk}>
            {copy.ask.button}
          </button>
        </div>
      </form>
    </div>
  );
}
