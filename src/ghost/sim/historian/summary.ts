import type { SignalCode } from './evidence';

/** Fixed-format engineering-unit summaries. No Date or locale APIs. */

const STATUS_BIT_NAMES = [
  'Run',
  'Torque warning',
  'Thermal trip',
  'E-stop',
] as const;

const DEGREE_C = '\u00b0C';

function tenths(raw: number): string {
  return (raw / 10).toFixed(1);
}

function hundredths(raw: number): string {
  return (raw / 100).toFixed(2);
}

function hex4(n: number): string {
  return `0x${n.toString(16).toUpperCase().padStart(4, '0')}`;
}

export function statusWordSummary(word: number): string {
  const names = STATUS_BIT_NAMES.filter((_, bit) => (word & (1 << bit)) !== 0);
  return `Status ${hex4(word)}: ${names.length > 0 ? names.join(', ') : 'none'}`;
}

export function sampleSummary(code: SignalCode, raw: number): string {
  switch (code) {
    case 'CUR':
      return `Current ${tenths(raw)} A`;
    case 'TMP':
      return `Winding temperature ${tenths(raw)} ${DEGREE_C}`;
    case 'SPD':
      return `Speed ${raw} rpm`;
    case 'STS':
      return statusWordSummary(raw);
    case 'VIB':
      return `Vibration ${hundredths(raw)} mm/s RMS`;
  }
}

export function trendSummary(code: 'VIB' | 'TMP', raw: number): string {
  return code === 'VIB'
    ? `Vibration trend ${hundredths(raw)} mm/s RMS`
    : `Winding temperature trend ${tenths(raw)} ${DEGREE_C}`;
}

export function statusChangeSummary(bit: 0 | 1 | 2 | 3, value: 0 | 1): string {
  return `${STATUS_BIT_NAMES[bit]} bit (${bit}) ${value === 1 ? 'set' : 'cleared'}`;
}

export function alarmSummary(n: number, text: string): string {
  return `Alarm ${n}: ${text}`;
}

export function noteSummary(n: number, text: string): string {
  return `Note ${n}: "${text}"`;
}
