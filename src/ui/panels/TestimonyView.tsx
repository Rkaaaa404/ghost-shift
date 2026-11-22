import { useEffect, useRef } from 'react';
import { WITNESS_NAMES, wallClock } from '../../engine';
import type { Narration } from '../../engine';
import { VisuallyHidden } from '../a11y/VisuallyHidden';
import { EvidenceChip } from '../components/EvidenceChip';
import { EvidenceLink } from '../components/EvidenceLink';
import { copy } from '../copy';
import { shownConversation, shownTestimony } from '../state/selectors';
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

function Body({
  record,
  conversation = false,
}: {
  record: TestimonyRecord;
  /** In the Conversation_Log the question line carries the time, and IDs are Evidence_Chips. */
  conversation?: boolean;
}): React.JSX.Element {
  const name = WITNESS_NAMES[record.witness];
  const time = wallClock(record.cursor);
  const body = record.body;
  if (body.kind === 'no-answer') {
    return (
      <>
        {conversation ? null : (
          <p className="gs-testimony-label">
            <strong>{copy.testimonyLabel(name, time)}</strong>
          </p>
        )}
        <p>{copy.noAnswer}</p>
      </>
    );
  }
  if (body.kind === 'silent') {
    return <p>{copy.silent(name, time)}</p>;
  }
  return (
    <>
      {conversation ? null : (
        <p className="gs-testimony-label">
          <strong>{copy.testimonyLabel(name, time)}</strong>
        </p>
      )}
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
                {conversation ? (
                  <EvidenceChip id={id} />
                ) : (
                  <EvidenceLink id={id} />
                )}{' '}
              </span>
            ))}
          </li>
        ))}
      </ul>
      <SourceLine source={body.source} />
    </>
  );
}

/** The question line of an exchange: the intent's label or the player's own words (plain text). */
function questionText(record: TestimonyRecord): string {
  return record.question.kind === 'intent'
    ? copy.intent[record.question.intent]
    : record.question.text;
}

/**
 * The Conversation_Log (11.2, 11.6, 11.7): the selected witness's exchanges,
 * oldest first. Each shows the question, "asked at {time}" and the reply. A
 * record from a later time than the Cursor is replaced by one marker. The
 * exchange named by `revealSeq` is scrolled into view and tagged, and focus
 * stays where it was (D24).
 */
function Conversation({
  state,
  revealSeq,
}: {
  state: UiState;
  revealSeq: number | null;
}): React.JSX.Element {
  const witness = state.selectedWitness;
  const name = WITNESS_NAMES[witness];
  const waiting = state.pending !== null && state.pending.witness === witness;
  const exchanges = shownConversation(state, witness);
  const items = useRef(new Map<number, HTMLLIElement>());

  // Each room ask that shows the exchange again scrolls to it again, even when the player has scrolled away since:
  // the announcement of that ask has a new `seq` each time, while `revealSeq` stays the same.
  const polite = state.announce.polite;
  const askSeq = polite?.kind === 'shownAgain' ? polite.seq : null;
  useEffect(() => {
    if (revealSeq === null) return;
    const el = items.current.get(revealSeq);
    if (el !== undefined && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [revealSeq, askSeq]);

  if (exchanges.length === 0 && !waiting) {
    return <p className="gs-muted">{copy.conversation.empty}</p>;
  }
  return (
    <div>
      <ol className="gs-history gs-conversation">
        {exchanges.map((shown) =>
          shown.hidden ? (
            <li key="hidden">
              <p className="gs-muted">{copy.conversation.hidden}</p>
            </li>
          ) : (
            <li
              key={shown.record.seq}
              ref={(el) => {
                if (el === null) items.current.delete(shown.record.seq);
                else items.current.set(shown.record.seq, el);
              }}
            >
              {questionText(shown.record) === '' ? null : (
                <p className="gs-question">
                  <strong>{questionText(shown.record)}</strong>
                </p>
              )}
              <p className="gs-muted">
                {copy.conversation.askedAt(wallClock(shown.record.cursor))}
                {shown.record.seq === revealSeq ? (
                  <>
                    {' '}
                    <span className="gs-shown-again">
                      {copy.conversation.shownAgainTag}
                    </span>
                  </>
                ) : null}
              </p>
              <Body record={shown.record} conversation />
            </li>
          ),
        )}
      </ol>
      {waiting ? <p>{copy.pending(name)}</p> : null}
    </div>
  );
}

/**
 * `latest` (default): the selected witness's last testimonies, newest first,
 * at most LATEST_SHOWN (9.4 to 9.10, Should 24.3). `conversation`: the
 * Conversation_Log of the Witnesses page. In both, a record from a later time
 * than the cursor is replaced by a placeholder that carries nothing from it.
 */
export function TestimonyView({
  state,
  mode = 'latest',
  revealSeq = null,
}: {
  state: UiState;
  mode?: 'latest' | 'conversation';
  /** Seq of the exchange shown again by a room ask (conversation mode only). */
  revealSeq?: number | null;
}): React.JSX.Element {
  if (mode === 'conversation') {
    return <Conversation state={state} revealSeq={revealSeq} />;
  }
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
