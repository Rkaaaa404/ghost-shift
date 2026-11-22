import { WITNESS_NAMES, wallClock } from '../../engine';
import type { Narration } from '../../engine';
import { VisuallyHidden } from '../a11y/VisuallyHidden';
import { EvidenceLink } from '../components/EvidenceLink';
import { copy } from '../copy';
import { shownTestimony } from '../state/selectors';
import type { TestimonyRecord, UiState } from '../state/state';

/** The old layer shows the newest three records per witness (D12). */
const LATEST_SHOWN = 3;

type Testimony = Extract<Narration, { kind: 'testimony' }>;

function SourceLine({
  source,
}: {
  source: Testimony['source'];
}): React.JSX.Element {
  const short = {
    live: copy.sourceLine.live,
    cache: copy.sourceLine.cache,
    template: copy.sourceLine.template,
  }[source];
  const long = {
    live: copy.sourceLine.liveLong,
    cache: copy.sourceLine.cacheLong,
    template: copy.sourceLine.templateLong,
  }[source];
  return (
    <p className="gs-source gs-muted">
      {copy.sourceLine.prefix}
      {short}
      <VisuallyHidden> ({long})</VisuallyHidden>
    </p>
  );
}

function Body({ record }: { record: TestimonyRecord }): React.JSX.Element {
  const name = WITNESS_NAMES[record.witness];
  const time = wallClock(record.cursor);
  const body = record.body;
  if (body.kind === 'no-answer') {
    return (
      <>
        <p className="gs-testimony-label">
          <strong>{copy.testimonyLabel(name, time)}</strong>
        </p>
        <p>{copy.noAnswer}</p>
      </>
    );
  }
  if (body.kind === 'silent') {
    return <p>{copy.silent(name, time)}</p>;
  }
  return (
    <>
      <p className="gs-testimony-label">
        <strong>{copy.testimonyLabel(name, time)}</strong>
      </p>
      {body.unsupported ? (
        <p>
          <span className="gs-stamp">
            <span aria-hidden="true">{copy.glyph.cross}</span>{' '}
            {copy.unsupported.stamp}
          </span>{' '}
          {copy.unsupported.text}
        </p>
      ) : null}
      <ul className="gs-claims">
        {body.claims.map((claim, i) => (
          <li key={i}>
            {claim.text}{' '}
            {claim.evidence_ids.map((id) => (
              <span key={id}>
                <EvidenceLink id={id} />{' '}
              </span>
            ))}
          </li>
        ))}
      </ul>
      <SourceLine source={body.source} />
    </>
  );
}

/**
 * The selected witness's last testimonies, newest first, at most
 * LATEST_SHOWN (9.4 to 9.10, Should 24.3). Each record is labelled
 * with the cursor it was asked at. A record from a later time than the cursor
 * is replaced by a placeholder that carries nothing from it.
 */
export function TestimonyView({
  state,
}: {
  state: UiState;
}): React.JSX.Element {
  const witness = state.selectedWitness;
  const name = WITNESS_NAMES[witness];
  const waiting = state.pending !== null && state.pending.witness === witness;
  const records = shownTestimony(state, witness).slice(0, LATEST_SHOWN);
  if (records.length === 0) {
    return waiting ? (
      <p>{copy.pending(name)}</p>
    ) : (
      <p className="gs-muted">{copy.testimony.empty}</p>
    );
  }
  return (
    <div>
      {waiting ? <p>{copy.pending(name)}</p> : null}
      <ol className="gs-history">
        {records.map((shown) => (
          <li key={shown.hidden ? shown.seq : shown.record.seq}>
            {shown.hidden ? (
              <p className="gs-muted">{copy.testimony.hidden}</p>
            ) : (
              <Body record={shown.record} />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
