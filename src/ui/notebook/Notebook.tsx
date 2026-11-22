import { useId, useLayoutEffect, useMemo, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { WITNESS_NAMES } from '../../engine';
import type { Witness } from '../../sim';
import { PanelBoundary } from '../components/PanelBoundary';
import { NOTEBOOK_ID } from '../constants';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import type { Ask } from '../narration/use-questions';
import { GuideTag } from '../onboarding/GuideTag';
import { highlightTargets } from '../onboarding/guide';
import { useDispatch } from '../state/context';
import { hiddenPinCount, visiblePins } from '../state/selectors';
import type { UiState } from '../state/state';
import { AccusePage } from './AccusePage';
import { CluesPage } from './CluesPage';
import { NotebookTabs, panelId, tabId } from './NotebookTabs';
import { MachinesPage } from './MachinesPage';
import { WitnessesPage } from './WitnessesPage';

interface NotebookProps {
  state: UiState;
  data: CaseData;
  ask: Ask;
  /** "Ask" on a Machine_Card (D17, D24). */
  onAskMachine: (witness: Witness) => void;
  /**
   * Move focus to the active tab when the Notebook opens, and back to the
   * opener when it closes (8.4). A room ask opens it with this off (D17).
   */
  moveFocus?: boolean;
  /**
   * Reports whether the Guide_Highlight wants the open Page's first Pin_Control
   * and the Page has none, so the room can move the tag to the Notebook button
   * (16.4).
   */
  onFirstPinMissing?: (missing: boolean) => void;
}

/**
 * The Notebook region (Requirement 8): tabs, one tab panel with only the
 * active Page, and a Close button. Nothing is rendered while it is closed
 * (8.6). Escape closes it when no inner layer handled the key (D20).
 */
export function Notebook({
  state,
  data,
  ask,
  onAskMachine,
  moveFocus = true,
  onFirstPinMissing,
}: NotebookProps): React.JSX.Element | null {
  const dispatch = useDispatch();
  const idPrefix = useId();
  const headingId = `${idPrefix}-heading`;
  const activeTab = useRef<HTMLButtonElement | null>(null);
  const { open, page, underTheHood } = state.notebook;

  // Focus goes to the active tab on open and back to the opener on close.
  useLayoutEffect(() => {
    if (!open || !moveFocus) return undefined;
    const active = document.activeElement;
    const opener = active instanceof HTMLElement ? active : null;
    activeTab.current?.focus();
    return () => {
      if (opener !== null && opener.isConnected) opener.focus();
    };
    // Only when the open state changes.
  }, [open]);

  const body = useRef<HTMLDivElement>(null);
  const wantsFirstPin =
    open && highlightTargets(state.guide, state.notebook).has('first-pin');

  // The open Page marks its first Pin_Control for the step 6 highlight (11.3).
  useLayoutEffect(() => {
    const root = body.current;
    if (!wantsFirstPin || root === null) {
      onFirstPinMissing?.(false);
      return undefined;
    }
    const first = root.querySelector('.gs-pin');
    first?.setAttribute('data-guide-active', '');
    onFirstPinMissing?.(first === null);
    return () => first?.removeAttribute('data-guide-active');
  });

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
      className="gs-notebook"
      onKeyDown={onKeyDown}
    >
      <h2 id={headingId} className="gs-visually-hidden">
        {copy.room.notebook}
      </h2>
      <div className="gs-notebook-bar">
        <NotebookTabs
          idPrefix={idPrefix}
          page={page}
          witnessName={WITNESS_NAMES[state.selectedWitness]}
          clueCount={pins.length}
          activeTabRef={activeTab}
        />
        <GuideTag target="witnesses-tab" />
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
        ref={body}
      >
        <PanelBoundary heading={copy.notebook.pageHeadings[page]} key={page}>
          <GuideTag target="first-pin" />
          <h2 className="gs-page-heading">
            {copy.notebook.pageHeadings[page]}
          </h2>
          {page === 'machines' ? (
            <MachinesPage
              cursor={state.cursor}
              index={data.index}
              worker={data.worker}
              underTheHood={underTheHood}
              onAsk={onAskMachine}
            />
          ) : null}
          {page === 'witnesses' ? (
            <WitnessesPage state={state} ask={ask} />
          ) : null}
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
