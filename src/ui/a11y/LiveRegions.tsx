import { memo, useEffect, useRef, useState } from 'react';
import type { Announcement } from '../state/state';

/**
 * Writes an announcement to a live region once per event. The text changes
 * only when `seq` changes. A region that already shows text is cleared for
 * one frame first, so a repeated identical sentence is announced again as a
 * new event and never twice for the same event.
 */
function useAnnouncedText(announcement: Announcement | null): string {
  const [text, setText] = useState('');
  const shown = useRef('');
  const seq = announcement?.seq ?? null;

  useEffect(() => {
    if (announcement === null) return;
    const next = announcement.text;
    const write = (value: string): void => {
      shown.current = value;
      setText(value);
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
        {text}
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
        {text}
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
