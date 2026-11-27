import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Witness } from '../../../sim';
import { copy } from '../../copy';
import { caseDataFor } from '../../test-support/arbitraries';
import { renderPanel } from '../../test-support/render';
import { WitnessReadings } from './WitnessReadings';

const data = caseDataFor();

function readings(witness: Witness, cursor: number) {
  return renderPanel(
    <WitnessReadings witness={witness} cursor={cursor} index={data.index} />,
    { data },
  );
}

/** Pin controls in the rendered readings, by their accessible names. */
function pinNames(): string[] {
  return screen
    .queryAllByRole('button', { name: /^(Pin|Unpin) / })
    .map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
}

describe('WitnessReadings (3.3, 3.4, 3.11)', () => {
  it('at 370 The Belt reads "Belt: 1,197 rpm, normal" with one Pin for EV-SPD-015610', () => {
    readings('belt', 370);
    expect(screen.getByText('Belt: 1,197 rpm, normal')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Pin EV-SPD-015610' }),
    ).toBeInTheDocument();
  });

  it('at 371 The Belt reads below normal with one Pin for EV-SPD-015611', () => {
    readings('belt', 371);
    expect(screen.getByText(/below normal$/)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Pin EV-SPD-015611' }),
    ).toBeInTheDocument();
  });

  it('at 380 The Logbook shows the torque warning on and the latched tag', () => {
    readings('logbook', 380);
    expect(screen.getByText('Torque warning: on')).toBeInTheDocument();
    expect(
      screen.getByText(copy.latched, { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.machines.nobodyAck)).toBeInTheDocument();
  });

  it('The Night Watch shows "No note from this witness yet." at 300', () => {
    readings('night-watch', 300);
    expect(screen.getByText(copy.witness.noNote)).toBeInTheDocument();
  });

  it('The Night Watch shows EV-NOTE-2 at 340', () => {
    readings('night-watch', 340);
    expect(
      screen.getByText('rattle near line 3 guide rail.'),
    ).toBeInTheDocument();
  });

  it('The Day Shift shows EV-NOTE-1 at 0 and at 900', () => {
    const first = readings('day-shift', 0);
    expect(
      screen.getByText(/^Motor running warm, replaced fan cover . monitor\.$/),
    ).toBeInTheDocument();
    first.unmount();
    readings('day-shift', 900);
    expect(
      screen.getByText(/^Motor running warm, replaced fan cover . monitor\.$/),
    ).toBeInTheDocument();
  });

  it.each<Witness>([
    'drive',
    'stator',
    'belt',
    'bearing',
    'logbook',
    'day-shift',
    'night-watch',
  ])('at 370 %s shows exactly one Pin control', (witness) => {
    readings(witness, 370);
    expect(pinNames()).toHaveLength(1);
  });

  it('at 370 The Night Watch pins its note EV-NOTE-2', () => {
    readings('night-watch', 370);
    expect(pinNames()).toEqual(['Pin EV-NOTE-2']);
  });
});
