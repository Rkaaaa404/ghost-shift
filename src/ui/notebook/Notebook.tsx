import { useId, useLayoutEffect, useMemo, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { PanelBoundary } from '../components/PanelBoundary';
import { NOTEBOOK_ID } from '../constants';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import { GuideTag } from '../onboarding/GuideTag';
import { useDispatch } from '../state/context';
import { hiddenPinCount, visiblePins } from '../state/selectors';
import type { UiState } from '../state/state';
import { AccusePage } from './AccusePage';
import { CluesPage } from './CluesPage';
import { NotebookTabs, panelId, tabId } from './NotebookTabs';

interface NotebookProps {
  state: UiState;
  data: CaseData;
}

/**
 * The Notebook region (Requirement 8): tabs, one tab panel with only the
 * active Page, and a Close button. Nothing is rendered while it is closed
 * (8.6). Escape closes it when no inner layer handled the key (D20).
 */
export function Notebook({
  state,
  data,
}: NotebookProps): React.JSX.Element | null {
  const dispatch = useDispatch();
  const idPrefix = useId();
  const headingId = `${idPrefix}-heading`;
  const activeTab = useRef<HTMLButtonElement | null>(null);
  const { open, page } = state.notebook;

  // Focus goes to the active tab on open and back to the opener on close.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const active = document.activeElement;
    const opener = active instanceof HTMLElement ? active : null;
    activeTab.current?.focus();
    return () => {
      if (opener !== null && opener.isConnected) opener.focus();
    };
    // Only when the open state changes.
  }, [open]);

  const pins = useMemo(
    () => visiblePins(state, data.index),
    [state.pinSet, state.cursor, data.index],
  );
  if (!open) return null;

  const close = (): void => dispatch({ type: 'notebookClosed' });
  const onKeyDown = (e: KeyboardEvent<HTMLElement>): void => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    close();
  };

  return (
    <section
      id={NOTEBOOK_ID}
      aria-labelledby={headingId}
      className="gs-side gs-notebook"
      onKeyDown={onKeyDown}
    >
      <h2 id={headingId} className="gs-visually-hidden">
        {copy.room.notebook}
      </h2>
      <div className="gs-notebook-bar">
        <NotebookTabs
          idPrefix={idPrefix}
          page={page}
          clueCount={pins.length}
          activeTabRef={activeTab}
        />
        <GuideTag target="accuse-tab" />
        <button type="button" onClick={close}>
          {copy.notebook.close}
        </button>
      </div>
      <div
        role="tabpanel"
        id={panelId(idPrefix)}
        aria-labelledby={tabId(idPrefix, page)}
        className="gs-notebook-page"
      >
        <PanelBoundary heading={copy.notebook.pageHeadings[page]} key={page}>
          <h2 className="gs-page-heading">
            {copy.notebook.pageHeadings[page]}
          </h2>
          {page === 'clues' ? (
            <CluesPage
              cursor={state.cursor}
              index={data.index}
              pins={pins}
              hiddenCount={hiddenPinCount(state, data.index)}
            />
          ) : null}
          {page === 'accuse' ? <AccusePage state={state} pins={pins} /> : null}
        </PanelBoundary>
      </div>
    </section>
  );
}
