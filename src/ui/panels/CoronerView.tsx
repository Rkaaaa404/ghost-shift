import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { WITNESS_NAMES, wallClock } from '../../engine';
import type { CoronerReport } from '../../engine';
import { EvidenceLink } from '../components/EvidenceLink';
import { PlayerTimeText } from '../components/PlayerTime';
import { copy } from '../copy';
import { useCaseData } from '../state/context';
import { currentReport } from '../state/selectors';
import type { UiState } from '../state/state';

function Report({ report }: { report: CoronerReport }): React.JSX.Element {
  const { ledger } = useCaseData();
  const supported = report.path === 'supported';
  return (
    <div>
      {supported ? null : (
        <p className="gs-reference">{copy.coroner.reference}</p>
      )}
      <ol className="gs-coroner-steps">
        {report.steps.map((step) => {
          const pinned = new Set<string>(
            supported ? (step.pinnedIds ?? []) : [],
          );
          return (
            <li key={step.id}>
              <h3>
                <span className="gs-muted">{copy.coronerStep(step.n)}</span>{' '}
                <span>{step.label}</span>
              </h3>
              <ul className="gs-evidence-list">
                {step.evidenceIds.map((id) => {
                  const entry = ledger.byId(id);
                  if (entry === undefined) return null;
                  return (
                    <li key={id}>
                      <EvidenceLink id={id} />{' '}
                      <span className="gs-mono">{wallClock(entry.t)}</span>{' '}
                      <span>{WITNESS_NAMES[entry.witness]}</span>{' '}
                      <span>{entry.summary}</span>
                      {pinned.has(id) ? (
                        <strong className="gs-your-pin">
                          {' '}
                          {copy.coroner.yourPin}
                        </strong>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {step.flavor === undefined ? null : <p>{step.flavor.text}</p>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * The coroner's report (15.1 to 15.5). Nothing is rendered while no report
 * belongs to the current result, so after a contradicted or insufficient
 * verdict no step text exists in the DOM until Reveal (15.3). A Reveal moves
 * focus to the panel heading (18.4).
 */
export function CoronerView({
  state,
  headingRef,
}: {
  state: UiState;
  headingRef: RefObject<HTMLHeadingElement | null>;
}): React.JSX.Element | null {
  const revealedFor = state.revealed?.forSeq ?? null;
  const seen = useRef(revealedFor);
  useEffect(() => {
    if (revealedFor === null || revealedFor === seen.current) return;
    seen.current = revealedFor;
    headingRef.current?.focus();
  }, [revealedFor, headingRef]);

  const report = currentReport(state);
  if (report === null) return null;
  if (report.cursor > state.cursor) {
    return (
      <p>
        <PlayerTimeText
          template={copy.reportHidden}
          time={wallClock(report.cursor)}
        />
      </p>
    );
  }
  return <Report report={report} />;
}
