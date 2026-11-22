import { useId, useLayoutEffect, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

interface PopoverProps {
  title: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}

/**
 * A non-modal popover (17.4, 22.3, 22.4). Mounting it moves focus to its
 * heading; unmounting returns focus to the element that had it when it opened;
 * Escape closes it and stops there (D20), so an outer layer stays open. There
 * is no focus trap: Tab can leave the popover.
 */
export function Popover({
  title,
  onClose,
  className,
  children,
}: PopoverProps): React.JSX.Element {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const active = document.activeElement;
    const opener = active instanceof HTMLElement ? active : null;
    headingRef.current?.focus();
    return () => {
      if (opener !== null && opener.isConnected) opener.focus();
    };
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      className={
        className === undefined ? 'gs-popover' : `gs-popover ${className}`
      }
      onKeyDown={onKeyDown}
    >
      <h2
        id={titleId}
        ref={headingRef}
        tabIndex={-1}
        className="gs-popover-title"
      >
        {title}
      </h2>
      {children}
    </div>
  );
}
