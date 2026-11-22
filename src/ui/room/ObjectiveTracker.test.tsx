import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { GuideStep } from '../state/state';
import { objectiveText } from './objective';
import type { ObjectiveInput } from './objective';
import { ObjectiveTracker } from './ObjectiveTracker';

const base: ObjectiveInput = {
  guide: { status: 'off' },
  visiblePinCount: 0,
  accusationCount: 0,
  solved: false,
  hintRecord: [],
};

const STEPS: readonly GuideStep[] = [1, 2, 3, 4, 5, 6, 7];

describe('ObjectiveTracker (14.1 to 14.7)', () => {
  it('shows the find line with the counts', () => {
    render(
      <ObjectiveTracker
        text={objectiveText({
          ...base,
          visiblePinCount: 2,
          accusationCount: 1,
        })}
      />,
    );
    expect(
      screen.getByRole('group', {
        name: 'Find what stopped Line 3 · Clues: 2 · Reports filed: 1',
      }),
    ).toBeInTheDocument();
  });

  it('shows "Case solved" with the Hint_Record line', () => {
    render(
      <ObjectiveTracker
        text={objectiveText({ ...base, solved: true, hintRecord: [1, 2] })}
      />,
    );
    expect(
      screen.getByRole('group', {
        name: 'Case solved · Hints used: 1, 2',
      }),
    ).toBeInTheDocument();
  });

  it('shows the seven guide texts in the step order', () => {
    const names: string[] = [];
    const { rerender } = render(<ObjectiveTracker text="" />);
    for (const step of STEPS) {
      rerender(
        <ObjectiveTracker
          text={objectiveText({
            ...base,
            guide: { status: 'running', step, baselineT: null },
          })}
        />,
      );
      names.push(screen.getByRole('group').getAttribute('aria-label') ?? '');
    }
    expect(names).toEqual([
      'Guide 1/7: What happened',
      'Guide 2/7: Play the replay',
      'Guide 3/7: Open the notebook',
      'Guide 4/7: The loudest alarm is not always the cause',
      'Guide 5/7: Ask a machine',
      'Guide 6/7: Pin a clue',
      'Guide 7/7: Accuse',
    ]);
  });

  it('keeps the whole step 4 text as the accessible name and the tooltip', () => {
    const text = objectiveText({
      ...base,
      guide: { status: 'running', step: 4, baselineT: null },
    });
    expect(text).toBe('Guide 4/7: The loudest alarm is not always the cause');
    render(<ObjectiveTracker text={text} />);
    const line = screen.getByRole('group', { name: text });
    expect(line).toHaveAttribute('title', text);
    expect(line).toHaveTextContent(text);
  });

  it('is not a live region', () => {
    const { container } = render(
      <ObjectiveTracker text={objectiveText(base)} />,
    );
    expect(container.querySelector('[aria-live]')).toBeNull();
    for (const role of ['status', 'alert', 'log']) {
      expect(screen.queryByRole(role)).toBeNull();
    }
  });
});
