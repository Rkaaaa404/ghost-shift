import type { ReactNode } from 'react';
import { useDispatch } from '../state/context';

/** A button that opens the Evidence_Detail for a visible entry. */
export function EvidenceLink({
  id,
  children,
}: {
  id: string;
  children?: ReactNode;
}): React.JSX.Element {
  const dispatch = useDispatch();
  return (
    <button
      type="button"
      className="gs-link gs-mono gs-evidence-link"
      onClick={() => dispatch({ type: 'detailOpened', id })}
    >
      {children ?? id}
    </button>
  );
}
