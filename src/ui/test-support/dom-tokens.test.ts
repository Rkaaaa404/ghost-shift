// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { formatValue, wallClock } from '../../engine';
import { collectDomTokens, futureOnlyTokens, staticTokens } from './dom-tokens';
import { defaultLedger } from './ledgers';

const C = 370;

function domOf(html: string): HTMLElement {
  const root = document.createElement('div');
  root.insertAdjacentHTML('beforeend', html);
  return root;
}

/** A sample value of a later entry that no visible entry or static text shows. */
function futureOnlyValue(): string {
  const ledger = defaultLedger();
  const seen = new Set<string>(staticTokens(C).numbers);
  for (const e of ledger.visibleAt(C)) {
    if (e.kind === 'sample' || e.kind === 'trend') {
      seen.add(formatValue(e.code, e.raw));
    }
    if (e.kind === 'status-change') seen.add(formatValue('STS', e.raw));
  }
  for (const e of ledger.entries) {
    if (e.t > C && e.kind === 'sample' && e.code === 'TMP') {
      const v = formatValue('TMP', e.raw);
      if (!seen.has(v)) return v;
    }
  }
  throw new Error('no future-only value in the default ledger');
}

describe('dom-tokens (20.1, 20.4)', () => {
  it('reports exactly a future ID, a future-only value and a future time', () => {
    const value = futureOnlyValue();
    const dom = domOf(
      `<p title="${value} C">Temperature</p>` +
        `<button aria-label="Pin EV-STS-015620-B1">Pin</button>` +
        `<span data-x="${wallClock(660)}">late</span>`,
    );
    const findings = futureOnlyTokens(
      collectDomTokens(dom),
      defaultLedger(),
      C,
    );
    expect(findings).toEqual(
      expect.arrayContaining([
        { kind: 'id', token: 'EV-STS-015620-B1' },
        { kind: 'value', token: value },
        { kind: 'time', token: wallClock(660) },
      ]),
    );
    expect(findings).toHaveLength(3);
  });

  it('ignores static tokens, visible entries and the cursor clock', () => {
    const dom = domOf(
      `<span>1500 rpm</span>` +
        `<span>${wallClock(C)}</span>` +
        `<span>EV-SPD-015610</span>` +
        `<span>${formatValue('SPD', 1197)}</span>`,
    );
    expect(futureOnlyTokens(collectDomTokens(dom), defaultLedger(), C)).toEqual(
      [],
    );
  });

  it('skips a player-chosen time but still scans it for IDs and values', () => {
    const value = futureOnlyValue();
    const clean = domOf(
      `<p>Verdict recorded at <time data-player-time>${wallClock(660)}</time>.</p>`,
    );
    expect(
      futureOnlyTokens(collectDomTokens(clean), defaultLedger(), C),
    ).toEqual([]);
    const leaky = domOf(
      `<time data-player-time>${wallClock(660)} EV-STS-015620-B1 ${value}</time>`,
    );
    const findings = futureOnlyTokens(
      collectDomTokens(leaky),
      defaultLedger(),
      C,
    );
    expect(findings.map((f) => f.kind).sort()).toEqual(['id', 'value']);
  });

  it('ignores hex bytes, style text and words that contain digits', () => {
    const value = futureOnlyValue();
    const dom = domOf(
      `<style>.x{width:${value}px}</style><code>A${value} 0x${value}</code>`,
    );
    expect(collectDomTokens(dom).numbers.has(value)).toBe(false);
  });

  it('reads a comma-grouped number as one normalised token (D19)', () => {
    const dom = domOf('<p>Belt: 1,197 rpm, normal</p>');
    const { numbers } = collectDomTokens(dom);
    expect(numbers.has('1197')).toBe(true);
    expect(numbers.has('1')).toBe(false);
    expect(numbers.has('197')).toBe(false);
  });

  it('still separates numbers joined by a comma and a space', () => {
    const dom = domOf('<p>2, 3</p>');
    const { numbers } = collectDomTokens(dom);
    expect([...numbers].sort()).toEqual(['2', '3']);
  });

  it('keeps a comma followed by fewer than three digits as two tokens', () => {
    const dom = domOf('<p>1,19</p>');
    const { numbers } = collectDomTokens(dom);
    expect([...numbers].sort()).toEqual(['1', '19']);
  });
});
