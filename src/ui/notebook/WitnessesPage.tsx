import { Panel } from '../components/Panel';
import { copy } from '../copy';
import type { Ask } from '../narration/use-questions';
import { TestimonyView } from '../panels/TestimonyView';
import { WitnessPanel } from '../panels/WitnessPanel';
import type { UiState } from '../state/state';

/** The Witnesses page: pick a machine and ask, then read the answers (Requirement 11). */
export function WitnessesPage({
  state,
  ask,
}: {
  state: UiState;
  ask: Ask;
}): React.JSX.Element {
  return (
    <>
      <Panel heading={copy.h.witnesses} level={3}>
        <WitnessPanel selected={state.selectedWitness} ask={ask} />
      </Panel>
      <Panel heading={copy.h.testimony} level={3}>
        <TestimonyView
          state={state}
          mode="conversation"
          revealSeq={state.notebook.revealSeq}
        />
      </Panel>
    </>
  );
}
