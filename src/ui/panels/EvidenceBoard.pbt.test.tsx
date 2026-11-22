import { render } from '@testing-library/react';
import fc from 'fast-check';
import { useRef } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';
import { WITNESS_NAMES, wallClock } from '../../engine';
import type { Narration } from '../../engine';
import { LiveRegions } from '../a11y/LiveRegions';
import { Panel } from '../components/Panel';
import { copy } from '../copy';
import { CaseDataContext, DispatchContext } from '../state/context';
import { PinStateContext } from '../state/context';
import { hiddenPinCount, visiblePins } from '../state/selectors';
import type { UiState } from '../state/state';
import {
  caseDataFor,
  narrationPool,
  runSteps,
  stepsArb,
} from '../test-support/arbitraries';
import type { StepContext } from '../test-support/arbitraries';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { EvidenceBoard } from './EvidenceBoard';

const full = caseDataFor();
let ctx: StepContext;

beforeAll(async () => {
  const pool: readonly Narration[] = await narrationPool(full);
  ctx = { data: full, pool };
});

function Board({
  s,
  data,
}: {
  s: UiState;
  data: typeof full;
}): React.JSX.Element {
  const heading = useRef<HTMLHeadingElement>(null);
  const pins = visiblePins(s, data.index);
  return (
    <>
      <Panel heading={copy.h.board} headingRef={heading}>
        <EvidenceBoard
          pins={pins}
          hiddenCount={hiddenPinCount(s, data.index)}
          cursor={s.cursor}
          headingRef={heading}
        />
      </Panel>
      <LiveRegions polite={s.announce.polite} verdict={s.announce.verdict} />
    </>
  );
}

function renderBoard(s: UiState, data: typeof full) {
  const pinned = new Set<string>(visiblePins(s, data.index));
  const out = render(
    <DispatchContext.Provider value={() => undefined}>
      <CaseDataContext.Provider value={data}>
        <PinStateContext.Provider value={{ pinned, full: false }}>
          <Board s={s} data={data} />
        </PinStateContext.Provider>
      </CaseDataContext.Provider>
    </DispatchContext.Provider>,
  );
  // useId values differ between renders; they are not part of the content.
  const html = out.container.outerHTML.replace(/_r_[0-9a-z]+_/g, 'ID');
  const board = out.container.querySelector('section')?.outerHTML ?? '';
  return { html, board, unmount: out.unmount };
}

const hiddenIds = (s: UiState): string[] =>
  s.pinSet.filter((id) => !full.index.isVisible(id, s.cursor));

describe('P13: hidden-pin privacy and board no-future', () => {
  it('shows no Hidden_Pin ID and a notice that carries only a count and the cursor time', () => {
    fc.assert(
      fc.property(stepsArb(), (steps) => {
        const trace = runSteps(steps, ctx);
        // Announcements at every state, not only the last.
        for (const { after } of trace) {
          const text = after.announce.polite?.text ?? '';
          for (const id of hiddenIds(after)) expect(text).not.toContain(id);
          if (/pin\(s\) hidden/.test(text)) {
            expect(text).not.toMatch(/EV-/);
            // The hidden-pin sentence carries exactly one time (the cursor). A
            // manual move during playback joins it with "Paused at <time>" (D5),
            // so every time in the whole announcement must be a Player_Time.
            const notice = text.slice(text.search(/\d+ pin\(s\) hidden/));
            expect(notice.match(/\d\d:\d\d:\d\d/g) ?? []).toHaveLength(1);
            const times = text.match(/\d\d:\d\d:\d\d/g) ?? [];
            const marked = after.announce.polite?.playerTimes ?? [];
            for (const time of times) expect(marked).toContain(time);
          }
        }
        const last = trace[trace.length - 1]?.after;
        if (last === undefined) return;
        const c = last.cursor;
        const hidden = hiddenIds(last);

        const cut = caseDataFor(truncated(defaultLedger(), c));
        const a = renderBoard(last, full);
        const b = renderBoard(last, cut);
        try {
          for (const id of hidden) expect(a.html).not.toContain(id);
          expect(b.html).toBe(a.html);
          // Heading and item order (12.2): witness name, time, summary, ID.
          expect(a.board).toContain(`>${copy.h.board}<`);
          for (const id of visiblePins(last, full.index)) {
            const entry = full.ledger.byId(id);
            if (entry === undefined) continue;
            const item = Array.from(
              document.querySelectorAll<HTMLElement>('.gs-board-item'),
            ).find((li) => li.textContent?.includes(id) === true);
            const text = item?.textContent ?? '';
            const at = [
              WITNESS_NAMES[entry.witness],
              wallClock(entry.t),
              entry.summary,
              id,
            ].map((part) => text.indexOf(part));
            expect(at.every((i) => i >= 0)).toBe(true);
            expect([...at].sort((x, y) => x - y)).toEqual(at);
          }
          const n = hiddenPinCount(last, full.index);
          expect(n).toBe(hidden.length);
          const notice = copy.hiddenPins(n, wallClock(c));
          if (n > 0) {
            expect(a.board).toContain(notice);
            expect(notice).not.toMatch(/EV-/);
            const times = notice.match(/\d\d:\d\d:\d\d/g) ?? [];
            expect(times).toEqual([wallClock(c)]);
          } else {
            // The live region may still hold an earlier notice; the board must not.
            expect(a.board).not.toContain('pin(s) hidden');
          }
        } finally {
          a.unmount();
          b.unmount();
        }
      }),
      { numRuns: 100 },
    );
  }, 60_000);
});
