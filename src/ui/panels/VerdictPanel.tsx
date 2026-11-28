import { WITNESS_NAMES, wallClock } from '../../engine';
import type { CheckerResult, MissingEvidenceItem, Verdict } from '../../engine';
import { useState } from 'react';
import { Dialog } from '../a11y/Dialog';
import { EvidenceLink } from '../components/EvidenceLink';
import { PlayerTimeText } from '../components/PlayerTime';
import { copy } from '../copy';
import { useCaseData, useDispatch } from '../state/context';
import type { UiState } from '../state/state';
import { HINT_TEXT, verdictLines } from './verdict-copy';

const ICON: Readonly<Record<Verdict, string>> = {
  supported: copy.glyph.check,
  contradicted: copy.glyph.cross,
  insufficient: copy.glyph.question,
};

function EvidenceItem({
  id,
  extra,
}: {
  id: string;
  extra?: React.ReactNode;
}): React.JSX.Element | null {
  const { ledger } = useCaseData();
  const entry = ledger.byId(id);
  if (entry === undefined) return null;
  return (
    <li>
      <EvidenceLink id={id} />{' '}
      <span className="gs-mono">{wallClock(entry.t)}</span>{' '}
      <span>{WITNESS_NAMES[entry.witness]}</span> <span>{entry.summary}</span>
      {extra}
    </li>
  );
}

function Hint({
  item,
  shown,
}: {
  item: MissingEvidenceItem;
  shown: boolean;
}): React.JSX.Element {
  const dispatch = useDispatch();
  return (
    <li>
      <p>{HINT_TEXT[item.condition]}</p>
      {shown ? (
        item.candidateIds.length === 0 ? (
          <p className="gs-muted">{copy.hint.none}</p>
        ) : (
          <ul className="gs-evidence-list">
            {item.candidateIds.map((id) => (
              <EvidenceItem key={id} id={id} />
            ))}
          </ul>
        )
      ) : (
        <button
          type="button"
          onClick={() =>
            dispatch({ type: 'hintShown', condition: item.condition })
          }
        >
          {copy.hint.showMe}
        </button>
      )}
    </li>
  );
}

function Details({
  result,
  pins,
  hintsShown,
  hintRecord,
}: {
  result: CheckerResult;
  pins: ReadonlySet<string>;
  hintsShown: UiState['hintsShown'];
  /** The Hint_Record when the player accused (18.8). */
  hintRecord: readonly number[];
}): React.JSX.Element {
  const { index } = useCaseData();
  const dispatch = useDispatch();
  const [confirming, setConfirming] = useState(false);
  const word = copy.verdict.word[result.verdict];
  return (
    <div>
      <p>
        <span className={`gs-verdict-word gs-verdict-${result.verdict}`}>
          <span aria-hidden="true">{ICON[result.verdict]}</span> {word}
        </span>{' '}
        <span className="gs-verdict-plain">
          {copy.verdictPlain[result.verdict]}
        </span>
      </p>
      {copy.verdictNext[result.verdict] === undefined ? null : (
        <p>{copy.verdictNext[result.verdict]}</p>
      )}
      <p>
        {copy.verdictAccused(
          copy.hyp[result.hypothesis],
          wallClock(result.cursor),
        )}
      </p>
      <p className="gs-muted">{copy.hintsUsed(hintRecord)}</p>
      {verdictLines(result, index).map((line) => (
        <p key={line}>{line}</p>
      ))}
      {result.verdict === 'contradicted' &&
      result.contradictingIds.length > 0 ? (
        <>
          <h3>{copy.verdict.contradicting}</h3>
          <ul className="gs-evidence-list">
            {result.contradictingIds.map((id) => (
              <EvidenceItem
                key={id}
                id={id}
                extra={
                  <strong>
                    {' '}
                    {pins.has(id)
                      ? copy.verdict.pinned
                      : copy.verdict.notPinned}
                  </strong>
                }
              />
            ))}
          </ul>
        </>
      ) : null}
      {result.verdict === 'insufficient' &&
      result.hypothesis === 'H3-jam' &&
      result.missingEvidence.length > 0 ? (
        <>
          <h3>{copy.hint.heading}</h3>
          <ul className="gs-hints">
            {result.missingEvidence.map((item) => (
              <Hint
                key={item.condition}
                item={item}
                shown={hintsShown.includes(item.condition)}
              />
            ))}
          </ul>
        </>
      ) : null}
      <button type="button" onClick={() => setConfirming(true)}>
        {copy.reveal}
      </button>
      {confirming ? (
        <Dialog title={copy.reveal} onClose={() => setConfirming(false)}>
          <p>{copy.revealConfirm}</p>
          <div className="gs-dialog-actions">
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                dispatch({ type: 'revealRequested' });
              }}
            >
              {copy.revealConfirmButton}
            </button>
            <button type="button" onClick={() => setConfirming(false)}>
              {copy.cancel}
            </button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

/**
 * The verdict at the cursor (14.3 to 14.9). Every word, ID and condition comes
 * straight from the stored CheckerResult; this panel decides nothing (14.11).
 * While the cursor is earlier than the Accusation_Cursor only the hidden
 * message is rendered, with no detail and no Reveal (U11).
 */
export function VerdictPanel({
  state,
  pins,
}: {
  state: UiState;
  /** Visible_Pins. */
  pins: readonly string[];
}): React.JSX.Element {
  const current = state.current;
  const error =
    state.checkerError === null ? null : (
      <p className="gs-panel-error">{state.checkerError}</p>
    );
  if (current === null) {
    return (
      <div>
        <p className="gs-muted">{copy.verdict.none}</p>
        {error}
      </div>
    );
  }
  if (current.result.cursor > state.cursor) {
    return (
      <div>
        <p>
          <PlayerTimeText
            template={copy.verdictHidden}
            time={wallClock(current.result.cursor)}
          />
        </p>
        {error}
      </div>
    );
  }
  return (
    <div>
      <Details
        result={current.result}
        pins={new Set(pins)}
        hintsShown={state.hintsShown}
        hintRecord={current.hintRecord}
      />
      {error}
    </div>
  );
}
