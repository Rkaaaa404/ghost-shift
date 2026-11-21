import { useEffect, useMemo, useRef } from 'react';
import { LiveRegions } from '../a11y/LiveRegions';
import { Panel } from '../components/Panel';
import { PanelBoundary } from '../components/PanelBoundary';
import { SimulatedLabel } from '../components/SimulatedLabel';
import { MAX_PINS } from '../constants';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import { PinStateContext } from '../state/context';
import type { PinState } from '../state/context';
import { visiblePins } from '../state/selectors';
import type { UiState } from '../state/state';

interface InvestigationLayerProps {
  state: UiState;
  data: CaseData;
}

/**
 * The investigation layer: one named region per panel, each in its own error
 * boundary (1.1, 1.5). Later tasks fill the panel bodies.
 */
export function InvestigationLayer({
  state,
  data,
}: InvestigationLayerProps): React.JSX.Element {
  const timelineHeading = useRef<HTMLHeadingElement>(null);

  // After the cold open the Scrubber takes focus; until it exists, the timeline heading does (3.3).
  useEffect(() => {
    timelineHeading.current?.focus();
  }, []);

  const pins = useMemo(
    () => visiblePins(state, data.index),
    [state.pinSet, state.cursor, data.index],
  );
  const pinState = useMemo<PinState>(
    () => ({ pinned: new Set(pins), full: state.pinSet.length >= MAX_PINS }),
    [pins, state.pinSet.length],
  );

  return (
    <PinStateContext.Provider value={pinState}>
      <div className="gs-layer">
        <header className="gs-header">
          <h1>{copy.appTitle}</h1>
          <SimulatedLabel />
        </header>
        <main className="gs-main">
          <div className="gs-top">
            <PanelBoundary heading={copy.h.timeline}>
              <Panel heading={copy.h.timeline} headingRef={timelineHeading} />
            </PanelBoundary>
            <PanelBoundary heading={copy.h.events}>
              <Panel heading={copy.h.events} />
            </PanelBoundary>
          </div>
          <div className="gs-col gs-col-a">
            <PanelBoundary heading={copy.h.signals}>
              <Panel heading={copy.h.signals} />
            </PanelBoundary>
            <PanelBoundary heading={copy.h.trend}>
              <Panel heading={copy.h.trend} />
            </PanelBoundary>
          </div>
          <div className="gs-col gs-col-b">
            <PanelBoundary heading={copy.h.wireTap}>
              <Panel heading={copy.h.wireTap} />
            </PanelBoundary>
            <PanelBoundary heading={copy.h.alarmLog}>
              <Panel heading={copy.h.alarmLog} />
            </PanelBoundary>
            <PanelBoundary heading={copy.h.status}>
              <Panel heading={copy.h.status} />
            </PanelBoundary>
            <PanelBoundary heading={copy.h.notes}>
              <Panel heading={copy.h.notes} />
            </PanelBoundary>
          </div>
          <div className="gs-col gs-col-c">
            <PanelBoundary heading={copy.h.witnesses}>
              <Panel heading={copy.h.witnesses} />
            </PanelBoundary>
            <PanelBoundary heading={copy.h.testimony}>
              <Panel heading={copy.h.testimony} />
            </PanelBoundary>
            <PanelBoundary heading={copy.h.board}>
              <Panel heading={copy.h.board} />
            </PanelBoundary>
            <PanelBoundary heading={copy.h.accuse}>
              <Panel heading={copy.h.accuse} />
            </PanelBoundary>
            <PanelBoundary heading={copy.h.verdict}>
              <Panel
                heading={copy.h.verdict}
                headingExtra={<SimulatedLabel />}
              />
            </PanelBoundary>
            <PanelBoundary heading={copy.h.coroner}>
              <Panel
                heading={copy.h.coroner}
                headingExtra={<SimulatedLabel />}
              />
            </PanelBoundary>
          </div>
        </main>
        <LiveRegions
          polite={state.announce.polite}
          verdict={state.announce.verdict}
        />
      </div>
    </PinStateContext.Provider>
  );
}
