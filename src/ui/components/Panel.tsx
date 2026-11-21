import { useId } from 'react';
import type { ReactNode, Ref } from 'react';

interface PanelProps {
  heading: string;
  /** Extra content beside the heading, for example the Simulated label. */
  headingExtra?: ReactNode;
  /** The heading is focusable (`tabIndex -1`) so focus can move to it. */
  headingRef?: Ref<HTMLHeadingElement>;
  className?: string;
  children?: ReactNode;
}

/** A named region: `<section aria-labelledby>` with an `h2` (1.1). */
export function Panel({
  heading,
  headingExtra,
  headingRef,
  className,
  children,
}: PanelProps): React.JSX.Element {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={className === undefined ? 'gs-panel' : `gs-panel ${className}`}
    >
      <div className="gs-panel-head">
        <h2 id={headingId} ref={headingRef} tabIndex={-1}>
          {heading}
        </h2>
        {headingExtra}
      </div>
      {children}
    </section>
  );
}
