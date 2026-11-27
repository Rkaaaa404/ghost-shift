import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../../copy';
import { useDispatch } from '../../state/context';
import type { UiState } from '../../state/state';
import { caseDataFor, readyState } from '../../test-support/arbitraries';
import { createFakeWorker } from '../../test-support/fake-worker';
import { renderWithReducer } from '../../test-support/render';
import { UnderTheHood } from './UnderTheHood';

const data = caseDataFor();

/** The disclosure as the Witness_Sheet renders it: its toggle dispatches `witnessHoodToggled`. */
function Hood({
  s,
  worker,
}: {
  s: UiState;
  worker?: Worker | undefined;
}): React.JSX.Element {
  const dispatch = useDispatch();
  return (
    <UnderTheHood
      expanded={s.witnessPanel.underTheHood}
      cursor={s.cursor}
      index={data.index}
      worker={worker}
      onToggle={() => dispatch({ type: 'witnessHoodToggled' })}
    />
  );
}

function setup(options: { worker?: Worker; open?: boolean } = {}) {
  const state = readyState(data, {
    cursor: 380,
    maxVisited: 660,
    witnessPanel: {
      open: true,
      underTheHood: options.open ?? false,
      revealSeq: null,
    },
  });
  return renderWithReducer(
    (s: UiState) => <Hood s={s} worker={options.worker} />,
    { state, data },
  );
}

const toggle = (): HTMLElement =>
  screen.getByRole('button', { name: copy.machines.underTheHood });

describe('UnderTheHood (10.1 to 10.4)', () => {
  it('is collapsed by default and shows no wire tap', () => {
    setup();
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(copy.machines.underTheHoodLine)).toBeNull();
    expect(screen.queryByText(copy.tap.request)).toBeNull();
  });

  it('opens on click and closes again, with aria-expanded following', async () => {
    const { user } = setup();
    await user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(copy.tap.request)).toBeInTheDocument();
    await user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(copy.tap.request)).toBeNull();
  });

  it('shows the plain sentence with three Term_Buttons when open', () => {
    setup({ open: true });
    expect(
      screen.getByText(copy.machines.underTheHoodLine, { exact: false }),
    ).toBeInTheDocument();
    for (const term of ['historian', 'PLC', 'Modbus register']) {
      expect(
        screen.getByRole('button', { name: `What is ${term}?` }),
      ).toBeInTheDocument();
    }
  });

  it('shows the poll at the Cursor with the five addresses', () => {
    setup({ open: true });
    const table = screen.getByRole('table');
    for (const address of ['40001', '40002', '40003', '40004', '40005']) {
      expect(table.textContent).toContain(address);
    }
  });

  it('has no probe without a worker', () => {
    setup({ open: true });
    expect(document.querySelector('form.gs-probe')).toBeNull();
  });

  it('has the Modbus probe inside when a worker exists', () => {
    setup({ open: true, worker: createFakeWorker('ok') });
    expect(document.querySelector('form.gs-probe')).not.toBeNull();
  });

  it('keeps the CRT look class on the open body', () => {
    setup({ open: true });
    expect(document.querySelector('.gs-hood-body.gs-crt')).not.toBeNull();
  });
});
