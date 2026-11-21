import type { ReactNode } from 'react';

/** Text for assistive technology only. It stays in the accessibility tree and out of the layout. */
export function VisuallyHidden({
  children,
  id,
}: {
  children: ReactNode;
  id?: string;
}): React.JSX.Element {
  return (
    <span id={id} className="gs-visually-hidden">
      {children}
    </span>
  );
}
