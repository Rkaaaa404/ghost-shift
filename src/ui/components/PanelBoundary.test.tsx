import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../copy';
import { Panel } from './Panel';
import { PanelBoundary } from './PanelBoundary';

function Boom(): React.JSX.Element {
  throw new Error('panel exploded');
}

function Counter(): React.JSX.Element {
  const [n, setN] = useState(0);
  return <button onClick={() => setN(n + 1)}>Count {n}</button>;
}

beforeEach(() => {
  // React logs the caught error; keep the test output readable.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PanelBoundary', () => {
  it('shows the error text under the panel heading when a child throws', () => {
    render(
      <PanelBoundary heading="Alarm log">
        <Panel heading="Alarm log">
          <Boom />
        </Panel>
      </PanelBoundary>,
    );
    expect(screen.getByText(copy.panelError)).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Alarm log' }),
    ).toBeInTheDocument();
  });

  it('keeps a sibling panel usable', async () => {
    const user = userEvent.setup();
    render(
      <>
        <PanelBoundary heading="Broken">
          <Boom />
        </PanelBoundary>
        <PanelBoundary heading="Working">
          <Panel heading="Working">
            <Counter />
          </Panel>
        </PanelBoundary>
      </>,
    );
    expect(screen.getAllByText(copy.panelError)).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Count 0' }));
    expect(screen.getByRole('button', { name: 'Count 1' })).toBeInTheDocument();
  });

  it('renders its children when nothing throws', () => {
    render(
      <PanelBoundary heading="Fine">
        <Panel heading="Fine">
          <p>All good</p>
        </Panel>
      </PanelBoundary>,
    );
    expect(screen.getByText('All good')).toBeInTheDocument();
    expect(screen.queryByText(copy.panelError)).not.toBeInTheDocument();
  });
});
