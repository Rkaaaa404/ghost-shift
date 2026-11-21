import { describe, expect, it } from 'vitest';
import {
  alarmSummary,
  noteSummary,
  sampleSummary,
  statusChangeSummary,
  statusWordSummary,
  trendSummary,
} from './summary';

describe('summaries', () => {
  it('matches the design examples', () => {
    expect(sampleSummary('SPD', 1103)).toBe('Speed 1103 rpm');
    expect(sampleSummary('CUR', 390)).toBe('Current 39.0 A');
    expect(sampleSummary('STS', 3)).toBe('Status 0x0003: Run, Torque warning');
    expect(statusChangeSummary(1, 1)).toBe('Torque warning bit (1) set');
  });

  it('formats temperature and vibration with fixed decimals', () => {
    expect(sampleSummary('TMP', 1176)).toBe(
      'Winding temperature 117.6 \u00b0C',
    );
    expect(sampleSummary('VIB', 210)).toBe('Vibration 2.10 mm/s RMS');
    expect(sampleSummary('VIB', 30)).toBe('Vibration 0.30 mm/s RMS');
    expect(trendSummary('VIB', 210)).toBe('Vibration trend 2.10 mm/s RMS');
    expect(trendSummary('TMP', 650)).toBe(
      'Winding temperature trend 65.0 \u00b0C',
    );
  });

  it('names every status bit and clears', () => {
    expect(statusWordSummary(14)).toBe(
      'Status 0x000E: Torque warning, Thermal trip, E-stop',
    );
    expect(statusWordSummary(0)).toBe('Status 0x0000: none');
    expect(statusChangeSummary(2, 1)).toBe('Thermal trip bit (2) set');
    expect(statusChangeSummary(3, 1)).toBe('E-stop bit (3) set');
    expect(statusChangeSummary(0, 0)).toBe('Run bit (0) cleared');
  });

  it('quotes alarm and note text verbatim', () => {
    expect(alarmSummary(2, 'MOTOR OVERTEMP TRIP')).toBe(
      'Alarm 2: MOTOR OVERTEMP TRIP',
    );
    expect(noteSummary(2, 'rattle near line 3 guide rail.')).toBe(
      'Note 2: "rattle near line 3 guide rail."',
    );
  });
});
