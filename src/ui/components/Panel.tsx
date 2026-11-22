import { useId } from 'react';
import type { ReactNode, Ref } from 'react';

interface PanelProps {
  heading: string;
  /** Extra content beside the heading, for example the Simulated label. */
  headingExtra?: ReactNode;
  /** The heading is focusable (`tabIndex -1`) so focus can move to it. */
  headingRef?: Ref<HTMLHeadingElement>;
  className?: string;
  /** Heading level: 2 by default, 3 for a panel inside a Notebook Page (D23). */
  level?: 2 | 3;
  children?: ReactNode;
}

/** A named region: `<section aria-labelledby>` with an `h2` (1.1). */
export function Panel({
  heading,
  headingExtra,
  headingRef,
  className,
  level = 2,
  children,
}: PanelProps): React.JSX.Element {
  const headingId = useId();
  const Heading = level === 3 ? 'h3' : 'h2';
  return (
    <section
      aria-labelledby={headingId}
      className={className === undefined ? 'gs-panel' : `gs-panel ${className}`}
    >
      <div className="gs-panel-head">
        <Heading id={headingId} ref={headingRef} tabIndex={-1}>
          {heading}
        </Heading>
        {headingExtra}
      </div>
      {children}
    </section>
  );
}
