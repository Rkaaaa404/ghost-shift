import { Dialog } from '../a11y/Dialog';
import { copy } from '../copy';

/** The full key list (Menu "Keys"). A modal Dialog: Escape closes it and focus returns to the opener. */
export function KeysDialog({
  onClose,
}: {
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Dialog title={copy.menu.keys} onClose={onClose}>
      <ul className="gs-keys-list">
        {copy.deck.keysFull.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className="gs-dialog-actions">
        <button type="button" onClick={onClose}>
          {copy.close}
        </button>
      </div>
    </Dialog>
  );
}
