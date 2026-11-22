import { useRef } from 'react';
import { Panel } from '../components/Panel';
import { SimulatedLabel } from '../components/SimulatedLabel';
import { copy } from '../copy';
import { AccusationPanel } from '../panels/AccusationPanel';
import { CoronerView } from '../panels/CoronerView';
import { VerdictPanel } from '../panels/VerdictPanel';
import type { UiState } from '../state/state';

/** The Accuse page: the incident report, the verdict and the coroner's report. */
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
  return (
    <>
      <Panel heading={copy.h.accuse} level={3}>
        <AccusationPanel
          selected={state.selectedHypothesis}
          pins={pins}
          resultSeq={state.current?.seq ?? null}
          verdictHeadingRef={verdictHeading}
        />
      </Panel>
      <Panel
        heading={copy.h.verdict}
        headingExtra={<SimulatedLabel />}
        headingRef={verdictHeading}
        level={3}
      >
        <VerdictPanel state={state} pins={pins} />
      </Panel>
      <Panel
        heading={copy.h.coroner}
        headingExtra={<SimulatedLabel />}
        headingRef={coronerHeading}
        level={3}
      >
        <CoronerView state={state} headingRef={coronerHeading} />
      </Panel>
    </>
  );
}
