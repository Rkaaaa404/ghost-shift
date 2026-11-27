import { WITNESS_NAMES } from '../../../engine';
import { WITNESS_SHEET_ID } from '../../constants';
import { copy } from '../../copy';
import type { CaseData } from '../../data/load-case';
import type { Ask } from '../../narration/use-questions';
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
 */
export function WitnessSheet({
  state,
  data,
  ask,
  onClose,
}: {
  state: UiState;
  data: CaseData;
  ask: Ask;
  onClose: () => void;
}): React.JSX.Element {
  const dispatch = useDispatch();
  const witness = state.selectedWitness;
  const name = WITNESS_NAMES[witness];
  return (
    <section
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
