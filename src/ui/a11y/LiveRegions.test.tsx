import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveRegions } from './LiveRegions';

let frames: (() => void)[];

beforeEach(() => {
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => {
    frames.push(cb);
    return frames.length;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    frames[id - 1] = () => undefined;
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function nextFrame(): void {
  const pending = frames;
  frames = [];
  act(() => {
    for (const cb of pending) cb();
  });
}

const polite = (c: HTMLElement): HTMLElement =>
  c.querySelector('[data-live="polite"]') as HTMLElement;
const verdict = (c: HTMLElement): HTMLElement =>
  c.querySelector('[data-live="verdict"]') as HTMLElement;

describe('LiveRegions', () => {
  it('exposes a polite region and a status region', () => {
    const { container } = render(<LiveRegions polite={null} verdict={null} />);
    expect(polite(container)).toHaveAttribute('aria-live', 'polite');
    expect(verdict(container)).toHaveAttribute('role', 'status');
    expect(polite(container)).toHaveTextContent('');
  });

  it('writes the first announcement at once', () => {
    const { container } = render(
      <LiveRegions polite={{ seq: 1, text: 'Hello' }} verdict={null} />,
    );
    expect(polite(container)).toHaveTextContent('Hello');
    expect(frames).toHaveLength(0);
  });

  it('wraps a time the player chose in <time data-player-time> without changing the text', () => {
    const { container } = render(
      <LiveRegions
        polite={{
          seq: 1,
          text: '1 pin(s) hidden: later than 01:56:10',
          playerTimes: ['01:56:10'],
        }}
        verdict={null}
      />,
    );
    expect(polite(container)).toHaveTextContent(
      '1 pin(s) hidden: later than 01:56:10',
    );
    expect(
      polite(container).querySelector('time[data-player-time]'),
    ).toHaveTextContent('01:56:10');
  });
  it('wraps each of two times the player chose, in order', () => {
    const { container } = render(
      <LiveRegions
        polite={{
          seq: 1,
          text: 'Paused at 01:56:10. 1 pin(s) hidden: later than 01:56:10',
          playerTimes: ['01:56:10', '01:56:10'],
        }}
        verdict={null}
      />,
    );
    expect(polite(container)).toHaveTextContent(
      'Paused at 01:56:10. 1 pin(s) hidden: later than 01:56:10',
    );
    const times = polite(container).querySelectorAll('time[data-player-time]');
    expect(times).toHaveLength(2);
    expect(times[0]).toHaveTextContent('01:56:10');
    expect(times[1]).toHaveTextContent('01:56:10');
  });

  it('removes the text when the announcement is cleared', () => {
    const { container, rerender } = render(
      <LiveRegions polite={{ seq: 1, text: 'Old' }} verdict={null} />,
    );
    expect(polite(container)).toHaveTextContent('Old');
    rerender(<LiveRegions polite={null} verdict={null} />);
    expect(polite(container)).toHaveTextContent('');
    expect(polite(container).textContent).toBe('');
  });
  it('announces identical text again for a new event, after clearing the region for one frame', () => {
    const { container, rerender } = render(
      <LiveRegions polite={{ seq: 1, text: 'Same' }} verdict={null} />,
    );
    rerender(<LiveRegions polite={{ seq: 2, text: 'Same' }} verdict={null} />);
    expect(polite(container)).toHaveTextContent('');
    nextFrame();
    expect(polite(container)).toHaveTextContent('Same');
  });

  it('does not announce again for the same seq', () => {
    const { container, rerender } = render(
      <LiveRegions polite={{ seq: 1, text: 'First' }} verdict={null} />,
    );
    rerender(
      <LiveRegions polite={{ seq: 1, text: 'Changed' }} verdict={null} />,
    );
    expect(polite(container)).toHaveTextContent('First');
    expect(frames).toHaveLength(0);
  });

  it('keeps the verdict region separate', () => {
    const { container } = render(
      <LiveRegions
        polite={{ seq: 1, text: 'Note' }}
        verdict={{ seq: 1, text: 'Verdict: SUPPORTED. Conveyor jammed.' }}
      />,
    );
    expect(polite(container)).toHaveTextContent('Note');
    expect(verdict(container)).toHaveTextContent(
      'Verdict: SUPPORTED. Conveyor jammed.',
    );
  });
});
