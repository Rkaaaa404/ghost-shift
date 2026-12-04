import { act, screen, waitFor, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CASE_1_DEFAULT_SEED } from '../../data/cases/case-1/scenario';
import { buildCoronerMarkdown } from '../report/coroner-markdown';
import type { ExportMeta } from '../report/coroner-markdown';
import { copy } from '../copy';
import { currentReport } from '../state/selectors';
import type { UiState } from '../state/state';
import { applyActions, caseDataFor, readyState } from '../test-support/arbitraries';
import { accuse, openRoom, pin, scrubTo, section } from '../test-support/room';
import { renderPanel } from '../test-support/render';
import { CoronerView } from './CoronerView';

const DOWNLOAD = 'Download report (.md)';
const PRINT = 'Print';
const FILE = 'ghost-shift-case-1-report.md';
const MARKDOWN = 'text/markdown;charset=utf-8';
const PINS = ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'];

const data = caseDataFor();

/** A state at cursor 380 with the supported H3 accusation (the three pins), built through the reducer. */
function supportedState(): UiState {
  return applyActions(
    readyState(data, { cursor: 380 }),
    ...PINS.map((id) => ({ type: 'pin' as const, id })),
    { type: 'hypothesisSelected', hypothesis: 'H3-jam' },
    { type: 'accused' },
  );
}

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

function expectedMarkdown(state: UiState): string {
  const report = currentReport(state);
  if (report === null) throw new Error('no report');
  const meta: ExportMeta = {
    caseTitle: copy.coronerExport.caseTitle,
    caseId: 'case-1',
    seed: CASE_1_DEFAULT_SEED,
    generatedFrom: report.path,
  };
  return buildCoronerMarkdown(report, data.ledger, meta);
}

describe('CoronerView export buttons (coroner-export 2.1)', () => {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  const originalPrint = window.print;
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  let clicked: string[];

  beforeEach(() => {
    createObjectURL = vi.fn(() => 'blob:fake');
    revokeObjectURL = vi.fn();
    URL.createObjectURL = createObjectURL as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = revokeObjectURL as unknown as typeof URL.revokeObjectURL;
    window.print = vi.fn();
    clicked = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
      function (this: HTMLAnchorElement) {
        clicked.push(this.download);
      },
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    window.print = originalPrint;
  });

  const button = (name: string): HTMLElement =>
    screen.getByRole('button', { name });

  it('shows both buttons under a report, and neither when there is no report', () => {
    renderPanel(
      <CoronerView state={supportedState()} headingRef={createRef()} />,
      { state: supportedState(), data },
    );
    expect(button(DOWNLOAD)).toBeDefined();
    expect(button(PRINT)).toBeDefined();
  });

  it('shows neither button when no accusation has a report', () => {
    const state = readyState(data, { cursor: 380 });
    renderPanel(<CoronerView state={state} headingRef={createRef()} />, {
      state,
      data,
    });
    expect(screen.queryByRole('button', { name: DOWNLOAD })).toBeNull();
    expect(screen.queryByRole('button', { name: PRINT })).toBeNull();
  });

  it('shows neither button when the report is later than the cursor', () => {
    const state = applyActions(supportedState(), { type: 'cursorSet', t: 370 });
    renderPanel(<CoronerView state={state} headingRef={createRef()} />, {
      state,
      data,
    });
    expect(screen.queryByRole('button', { name: DOWNLOAD })).toBeNull();
    expect(screen.queryByRole('button', { name: PRINT })).toBeNull();
  });

  it('downloads the Markdown of the same report as a text/markdown Blob and revokes its URL', async () => {
    const state = supportedState();
    const { user, dispatch } = renderPanel(
      <CoronerView state={state} headingRef={createRef()} />,
      { state, data },
    );
    await user.click(button(DOWNLOAD));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0]?.[0] as Blob;
    expect(blob.type).toBe(MARKDOWN);
    expect(await readBlob(blob)).toBe(expectedMarkdown(state));
    expect(clicked).toEqual([FILE]);
    await waitFor(() =>
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:fake'),
    );
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('calls window.print once and dispatches nothing', async () => {
    const state = supportedState();
    const { user, dispatch } = renderPanel(
      <CoronerView state={state} headingRef={createRef()} />,
      { state, data },
    );
    await user.click(button(PRINT));
    expect(window.print).toHaveBeenCalledTimes(1);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('works from the keyboard: Enter and Space on each button', async () => {
    const state = supportedState();
    const { user } = renderPanel(
      <CoronerView state={state} headingRef={createRef()} />,
      { state, data },
    );
    act(() => button(DOWNLOAD).focus());
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(createObjectURL).toHaveBeenCalledTimes(2);

    act(() => button(PRINT).focus());
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(window.print).toHaveBeenCalledTimes(2);
  });
});

describe('CoronerView export buttons in the Notebook (coroner-export 2.1)', () => {
  it('shows both buttons inside the Accuse page after a supported verdict', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 370);
    await pin(user, 'EV-SPD-015610');
    await scrubTo(user, 371);
    await pin(user, 'EV-SPD-015611');
    await scrubTo(user, 380);
    await pin(user, 'EV-STS-015620-B1');
    await accuse(user, 'Conveyor jammed');

    const page = screen.getByRole('tabpanel');
    for (const name of [DOWNLOAD, PRINT]) {
      const control = within(page).getByRole('button', { name });
      expect(control.tabIndex).toBeGreaterThanOrEqual(0);
      expect(control.hasAttribute('disabled')).toBe(false);
    }
    expect(
      section(copy.h.coroner).contains(
        within(page).getByRole('button', { name: DOWNLOAD }),
      ),
    ).toBe(true);
  });

  it('hides both buttons again after the cursor moves before the report', async () => {
    const { user } = await openRoom();
    await accuse(user, 'Motor overheated');
    await user.click(
      within(section(copy.h.verdict)).getByRole('button', {
        name: copy.reveal,
      }),
    );
    await user.click(
      screen.getByRole('button', { name: copy.revealConfirmButton }),
    );
    expect(screen.getByRole('button', { name: DOWNLOAD })).toBeDefined();
    await scrubTo(user, 0);
    expect(screen.queryByRole('button', { name: DOWNLOAD })).toBeNull();
    expect(screen.queryByRole('button', { name: PRINT })).toBeNull();
  });
});
