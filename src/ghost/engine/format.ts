import type { SignalCode } from '../sim';

/** Decimal places shown per signal; the raw scale is 10^p. */
export const DISPLAY_PRECISION: Readonly<Record<SignalCode, number>> = {
  CUR: 1,
  TMP: 1,
  SPD: 0,
  VIB: 2,
  STS: 0,
};

/** Raw register value as display text, using integer arithmetic only. */
export function formatValue(code: SignalCode, raw: number): string {
  const p = DISPLAY_PRECISION[code];
  if (p === 0) return String(raw);
  const scale = 10 ** p;
  const whole = Math.floor(raw / scale);
  const frac = String(raw - whole * scale).padStart(p, '0');
  return `${whole}.${frac}`;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Simulated wall clock 'HH:MM:SS'. t = 0 is 01:50:00. */
export function wallClock(t: number): string {
  const s = (((6600 + t) % 86400) + 86400) % 86400;
  return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`;
}
