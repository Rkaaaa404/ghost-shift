import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../copy';
import { caseDataFor } from '../test-support/arbitraries';
import { accuse, openRoom, pin, scrubTo, section } from '../test-support/room';
import type { RoomUser } from '../test-support/room';

const data = caseDataFor();
const coroner = (): HTMLElement => section(copy.h.coroner);
const verdict = (): HTMLElement => section(copy.h.verdict);

function bodyText(s: HTMLElement): string {
  const head = s.querySelector('.gs-panel-head')?.textContent ?? '';
  return (s.textContent ?? '').replace(head, '');
}

/** The step headings of the report. The panel's own heading is an h3 too since it sits on a Notebook page (D23). */
function stepHeadings(c: HTMLElement): HTMLElement[] {
  return within(c)
    .getAllByRole('heading', { level: 3 })
    .filter((h) => /^Step \d/.test(h.textContent ?? ''));
}

async function solveAt380(user: RoomUser): Promise<void> {
  await scrubTo(user, 370);
  await pin(user, 'EV-SPD-015610');
  await scrubTo(user, 371);
  await pin(user, 'EV-SPD-015611');
  await scrubTo(user, 380);
  await pin(user, 'EV-STS-015620-B1');
  await accuse(user, 'Conveyor jammed');
}

describe('CoronerView (15.1 to 15.8)', () => {
  it('H3 at 01:56:20 with three pins is SUPPORTED with a report citing only t <= 380 (15.8)', async () => {
    const { user } = await openRoom();
    await solveAt380(user);
    expect(within(verdict()).getByText(/SUPPORTED/)).toBeDefined();
    const c = coroner();
    const steps = stepHeadings(c);
    expect(steps.length).toBeGreaterThan(0);
    expect(steps[0]?.textContent).toMatch(/^Step 1 /);
    expect(
      within(c).getByText('The belt still runs at normal speed'),
    ).toBeDefined();
    expect(within(c).getByText('The belt slows: the jam begins')).toBeDefined();
    expect(
      within(c).getByText(
        'The drive strains; the torque warning latches and is never acknowledged',
      ),
    ).toBeDefined();
    expect(within(c).queryByText(copy.coroner.reference)).toBeNull();

    const ids = (c.textContent ?? '').match(/EV-[A-Z]+(?:-[A-Z0-9]+)+/g) ?? [];
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const t = data.ledger.byId(id)?.t;
      expect(t).toBeDefined();
      expect(t).toBeLessThanOrEqual(380);
    }
    const yours = within(c).getAllByText(copy.coroner.yourPin);
    expect(yours).toHaveLength(3);
    for (const id of ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1']) {
      const item = within(c)
        .getAllByRole('listitem')
        .find(
          (li) =>
            li.querySelector('button')?.textContent === id &&
            li.textContent?.includes(copy.coroner.yourPin),
        );
      expect(item, id).toBeDefined();
    }
  });

  it('Reveal after a contradicted verdict shows the report "For reference" and moves focus to its heading', async () => {
    const { user } = await openRoom();
    await accuse(user, 'Motor overheated');
    expect(bodyText(coroner())).toBe('');
    await user.click(
      within(verdict()).getByRole('button', { name: copy.reveal }),
    );
    await user.click(
      screen.getByRole('button', { name: copy.revealConfirmButton }),
    );
    const c = coroner();
    expect(within(c).getByText(copy.coroner.reference)).toBeDefined();
    expect(stepHeadings(c).length).toBeGreaterThan(0);
    expect(within(c).queryByText(copy.coroner.yourPin)).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: copy.h.coroner }),
    );
  });

  it('a new non-supported accusation removes the revealed report', async () => {
    const { user } = await openRoom();
    await accuse(user, 'Motor overheated');
    await user.click(
      within(verdict()).getByRole('button', { name: copy.reveal }),
    );
    await user.click(
      screen.getByRole('button', { name: copy.revealConfirmButton }),
    );
    expect(bodyText(coroner())).not.toBe('');
    await accuse(user, 'Bearing seized');
    expect(within(verdict()).getByText(/CONTRADICTED/)).toBeDefined();
    expect(bodyText(coroner())).toBe('');
    expect(coroner().querySelector('ol')).toBeNull();
  });

  it('hides the report after scrubbing earlier and shows it after scrubbing back', async () => {
    const { user } = await openRoom();
    await solveAt380(user);
    await scrubTo(user, 370);
    const c = coroner();
    expect(c.textContent).toContain(copy.reportHidden('01:56:20'));
    expect(c.querySelector('time[data-player-time]')?.textContent).toBe(
      '01:56:20',
    );
    expect(c.querySelector('ol')).toBeNull();
    expect(c.textContent).not.toContain('EV-');
    await scrubTo(user, 380);
    expect(coroner().querySelector('ol')).not.toBeNull();
  });

  it('shows no "Simulated incident" text in the Verdict_Panel and the Coroner_View', async () => {
    const { user } = await openRoom();
    await solveAt380(user);
    expect(within(verdict()).queryByText(/Simulated incident/)).toBeNull();
    expect(within(coroner()).queryByText(/Simulated incident/)).toBeNull();
  });
});
