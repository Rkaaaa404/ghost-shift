import { useRef } from 'react';
import type { KeyboardEvent, Ref } from 'react';
import { copy } from '../copy';
import { useGuideTarget } from '../onboarding/GuideContext';
import { useDispatch } from '../state/context';
import type { NotebookPage } from '../state/state';

export const NOTEBOOK_PAGES: readonly NotebookPage[] = [
  'machines',
  'witnesses',
  'clues',
  'accuse',
];

/** Element ids of a tab and its panel, from the notebook's id prefix. */
export const tabId = (prefix: string, page: NotebookPage): string =>
  `${prefix}-tab-${page}`;
export const panelId = (prefix: string): string => `${prefix}-panel`;

/**
 * The four Page tabs (8.3, 8.9): a roving tabindex, arrows, Home and End, and
 * selection that follows focus. The selected tab is marked by `aria-selected`,
 * a solid underline and bold text, never colour alone (22.8).
 */
export function NotebookTabs({
  idPrefix,
  page,
  witnessName,
  clueCount,
  activeTabRef,
}: {
  idPrefix: string;
  page: NotebookPage;
  witnessName: string;
  clueCount: number;
  /** The selected tab, so the Notebook can move focus to it on open. */
  activeTabRef?: Ref<HTMLButtonElement>;
}): React.JSX.Element {
  const dispatch = useDispatch();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const witnessesGuide = useGuideTarget('witnesses-tab');
  const accuseGuide = useGuideTarget('accuse-tab');
  const tabGuide: Readonly<
    Partial<Record<NotebookPage, { 'data-guide-active'?: '' }>>
  > = {
    witnesses: witnessesGuide,
    accuse: accuseGuide,
  };
  const labels: Readonly<Record<NotebookPage, string>> = {
    machines: copy.notebook.machines,
    witnesses: copy.notebook.witnessesTab(witnessName),
    clues: copy.notebook.cluesTab(clueCount),
    accuse: copy.notebook.accuse,
  };

  function select(to: number): void {
    const count = NOTEBOOK_PAGES.length;
    const index = ((to % count) + count) % count;
    const target = NOTEBOOK_PAGES[index];
    if (target === undefined) return;
    buttons.current[index]?.focus();
    dispatch({ type: 'pageSelected', page: target });
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, i: number): void {
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        select(i + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        select(i - 1);
        break;
      case 'Home':
        select(0);
        break;
      case 'End':
        select(NOTEBOOK_PAGES.length - 1);
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  return (
    <div role="tablist" aria-label={copy.room.notebook} className="gs-tabs">
      {NOTEBOOK_PAGES.map((p, i) => {
        const selected = p === page;
        return (
          <button
            key={p}
            ref={(el) => {
              buttons.current[i] = el;
              if (selected && activeTabRef !== undefined) {
                if (typeof activeTabRef === 'function') activeTabRef(el);
                else
                  (
                    activeTabRef as { current: HTMLButtonElement | null }
                  ).current = el;
              }
            }}
            id={tabId(idPrefix, p)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId(idPrefix)}
            tabIndex={selected ? 0 : -1}
            className={selected ? 'gs-tab gs-tab-selected' : 'gs-tab'}
            onClick={() => dispatch({ type: 'pageSelected', page: p })}
            onKeyDown={(e) => onKeyDown(e, i)}
            {...tabGuide[p]}
          >
            {labels[p]}
          </button>
        );
      })}
    </div>
  );
}
