import { useEffect, useRef, useState } from 'react';
import { Dialog } from '../a11y/Dialog';
import { Popover } from '../a11y/Popover';
import { EvidenceChip } from '../components/EvidenceChip';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import { useDispatch } from '../state/context';
import type { UiState } from '../state/state';
import { chooseHint, hintInputFor, nextTier, openedTiers } from './hints';
import type { HintTierView } from './hints';

/** The tier text, with the Player_Time (when it holds one) inside `<time data-player-time>` (18.6). */
function TierText({ tier }: { tier: HintTierView }): React.JSX.Element {
  const time = tier.playerTime;
  const at = time === undefined ? -1 : tier.text.indexOf(time);
  if (time === undefined || at < 0) return <>{tier.text}</>;
  return (
    <>
      {tier.text.slice(0, at)}
      <time data-player-time="">{time}</time>
      {tier.text.slice(at + time.length)}
    </>
  );
}

interface HintPopoverProps {
  state: UiState;
  data: CaseData;
  onClose: () => void;
}

/**
 * The hint popover (Requirement 18). The room renders it only while it is
 * open, so it reads the state only then. It shows the tiers opened so far for
 * the current Hint_State, offers the next one, and puts tier 3 (the answer)
 * behind a confirmation dialog. Only confirming dispatches
 * `hintAnswerConfirmed`; nothing here dispatches `revealRequested` (R10), and
 * nothing calls the network or the narrator (R14).
 */
export function HintPopover({
  state,
  data,
  onClose,
}: HintPopoverProps): React.JSX.Element {
  const dispatch = useDispatch();
  const [confirming, setConfirming] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const view = chooseHint(hintInputFor(state, data));
  const opened = openedTiers(view, state.hints.opened);
  const next = nextTier(view, state.hints.opened);

  // A button that goes away (the last tier opened) must not leave focus on the page.
  useEffect(() => {
    if (document.activeElement === document.body) closeRef.current?.focus();
  });

  return (
    <Popover title={copy.hints.heading} onClose={onClose} className="gs-hint">
      <ol className="gs-hint-tiers">
        {opened.map((tier) => (
          <li key={tier.tier}>
            <TierText tier={tier} />
            {tier.chips.length === 0 ? null : (
              <ul className="gs-hint-chips">
                {tier.chips.map((row) => (
                  <li key={row.label}>
                    {row.label}
                    {row.ids.map((id) => (
                      <span key={id}>
                        {' '}
                        <EvidenceChip id={id} />
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      {next === null ? null : (
        <button
          type="button"
          onClick={() => {
            if (next === 3) setConfirming(true);
            else dispatch({ type: 'hintTierOpened', tier: next });
          }}
        >
          {copy.hints.another}
        </button>
      )}{' '}
      <button ref={closeRef} type="button" onClick={onClose}>
        {copy.hints.close}
      </button>
      {confirming ? (
        <Dialog title={copy.hints.confirm} onClose={() => setConfirming(false)}>
          <button
            type="button"
            onClick={() => {
              setConfirming(false);
              dispatch({ type: 'hintAnswerConfirmed' });
            }}
          >
            {copy.hints.showAnswer}
          </button>{' '}
          <button type="button" onClick={() => setConfirming(false)}>
            {copy.hints.cancel}
          </button>
        </Dialog>
      ) : null}
    </Popover>
  );
}
