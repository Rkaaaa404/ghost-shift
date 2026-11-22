import { memo, useEffect, useRef, useState } from 'react';
import type { Announcement as StateAnnouncement } from '../state/state';

/** What a live region needs of an announcement. */
type Announcement = Pick<StateAnnouncement, 'seq' | 'text' | 'playerTimes'>;

interface Shown {
  text: string;
  playerTimes?: readonly string[] | undefined;
}

const EMPTY: Shown = { text: '' };

/** The text, with each time the player chose wrapped in <time data-player-time> (20.4, D5). */
function ShownText({ shown }: { shown: Shown }): React.JSX.Element {
  const { text, playerTimes } = shown;
  if (playerTimes === undefined || playerTimes.length === 0) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let from = 0;
  for (const time of playerTimes) {
    const at = text.indexOf(time, from);
    if (at < 0) continue;
    parts.push(text.slice(from, at));
    parts.push(
      <time key={String(at)} data-player-time="">
        {time}
      </time>,
    );
    from = at + time.length;
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}

/**
 * Writes an announcement to a live region once per event. The text changes
 * only when `seq` changes. A region that already shows text is cleared for
 * one frame first, so a repeated identical sentence is announced again as a
 * new event and never twice for the same event.
 */
function useAnnouncedText(announcement: Announcement | null): Shown {
  const [text, setText] = useState<Shown>(EMPTY);
  const shown = useRef('');
  const seq = announcement?.seq ?? null;

  useEffect(() => {
    if (announcement === null) {
      // Cleared by the state (for example the cursor moved before it): the
      // old text must leave the DOM too.
      shown.current = '';
      setText(EMPTY);
      return;
    }
    const next = announcement.text;
    const write = (value: string): void => {
      shown.current = value;
      setText(
        value === ''
          ? EMPTY
          : { text: value, playerTimes: announcement.playerTimes },
      );
    };
    if (shown.current === '') {
      write(next);
      return;
    }
    write('');
    const frame = requestAnimationFrame(() => write(next));
    return () => cancelAnimationFrame(frame);
    // `announcement` is read only when `seq` changes: a new object with the same seq is not a new event.
  }, [seq]);

  return text;
}

interface RegionProps {
  announcement: Announcement | null;
}

const PoliteRegion = memo(
  function PoliteRegion({ announcement }: RegionProps): React.JSX.Element {
    const text = useAnnouncedText(announcement);
    return (
      <div
        className="gs-visually-hidden"
        aria-live="polite"
        aria-atomic="true"
        data-live="polite"
      >
        <ShownText shown={text} />
      </div>
    );
  },
  (a, b) => a.announcement?.seq === b.announcement?.seq,
);

const VerdictRegion = memo(
  function VerdictRegion({ announcement }: RegionProps): React.JSX.Element {
    const text = useAnnouncedText(announcement);
    return (
      <div
        className="gs-visually-hidden"
        role="status"
        aria-atomic="true"
        data-live="verdict"
      >
        <ShownText shown={text} />
      </div>
    );
  },
  (a, b) => a.announcement?.seq === b.announcement?.seq,
);

/** The two live regions: testimony and notices (polite), and verdicts (status). */
export function LiveRegions({
  polite,
  verdict,
}: {
  polite: Announcement | null;
  verdict: Announcement | null;
}): React.JSX.Element {
  return (
    <>
      <PoliteRegion announcement={polite} />
      <VerdictRegion announcement={verdict} />
    </>
  );
}
