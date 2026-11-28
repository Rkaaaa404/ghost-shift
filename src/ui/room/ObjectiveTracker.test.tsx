import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { GuideStep } from '../state/state';
import { objectiveText } from './objective';
import type { ObjectiveInput } from './objective';
import { ObjectiveTracker } from './ObjectiveTracker';

const DOT = '\u00b7';

const base: ObjectiveInput = {
  leadsDone: [],
  solved: false,
  hintRecord: [],
};

describe('ObjectiveTracker (8.6)', () => {
  it('shows the open Lead as its accessible name', () => {
    render(<ObjectiveTracker text={objectiveText(base)} />);
    expect(
      screen.getByRole('group', { name: 'Lead 1/4: Check the cover story' }),
    ).toBeInTheDocument();
  });

  it('shows "Case solved" with the Hint_Record line', () => {
    render(
      <ObjectiveTracker
        text={objectiveText({ ...base, solved: true, hintRecord: [1, 2] })}
      />,
    );
    expect(
      screen.getByRole('group', { name: `Case solved ${DOT} Hints used: 1, 2` }),
    ).toBeInTheDocument();
  });

  it('moves to the next Lead as Leads are done', () => {
    const leads: GuideStep[][] = [[], [1], [1, 2], [1, 2, 3], [1, 2, 3, 4]];
    const names: string[] = [];
    const { rerender } = render(<ObjectiveTracker text="" />);
    for (const leadsDone of leads) {
      rerender(
        <ObjectiveTracker text={objectiveText({ ...base, leadsDone })} />,
      );
      names.push(screen.getByRole('group').getAttribute('aria-label') ?? '');
    }
    expect(names).toEqual([
      'Lead 1/4: Check the cover story',
      'Lead 2/4: Rewind before the warning',
      'Lead 3/4: Fill the three proof slots',
      'Lead 4/4: File the report',
      'Report filed. Read the verdict, then try again.',
    ]);
  });

  it('keeps the whole line as the accessible name and the tooltip', () => {
    const text = objectiveText({ ...base, leadsDone: [1, 2] });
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
