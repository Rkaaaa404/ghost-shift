import { useRef } from 'react';
import { Panel } from '../components/Panel';
import { copy } from '../copy';
import { AccusationPanel } from '../panels/AccusationPanel';
import { CoronerView } from '../panels/CoronerView';
import { VerdictPanel } from '../panels/VerdictPanel';
import { effectiveResult } from '../state/selectors';
import type { UiState } from '../state/state';

/**
 * The Accuse page (13.1 to 13.7): the Incident_Report, the verdict and the
 * coroner's report. Its "Accuse" button is the only one in the room (13.6).
 */
export function AccusePage({
  state,
  pins,
}: {
  state: UiState;
  /** Visible_Pins, sorted by time then ID. */
  pins: readonly string[];
}): React.JSX.Element {
  const verdictHeading = useRef<HTMLHeadingElement>(null);
  const coronerHeading = useRef<HTMLHeadingElement>(null);
  const effective = effectiveResult(state);
  const disproved =
    effective !== null &&
    effective.result.hypothesis === 'H1-motor-thermal' &&
    effective.result.verdict === 'contradicted';
  return (
    <>
      <Panel heading={copy.notebook.pageHeadings.accuse} level={3}>
        <AccusationPanel
          selected={state.selectedHypothesis}
          pins={pins}
          resultSeq={state.current?.seq ?? null}
          verdictHeadingRef={verdictHeading}
          hintRecord={state.hints.record}
          disproved={disproved}
        />
      </Panel>
      <Panel heading={copy.h.verdict} headingRef={verdictHeading} level={3}>
        <VerdictPanel state={state} pins={pins} />
      </Panel>
      <Panel heading={copy.h.coroner} headingRef={coronerHeading} level={3}>
        <CoronerView state={state} headingRef={coronerHeading} />
      </Panel>
    </>
  );
}
