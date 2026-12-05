import { describe, expect, it } from 'vitest';
import { getEngineCase, registeredCaseIds } from '../case-registry';
import { ruleH1 } from './h1';
import { ruleH2 } from './h2';
import { ruleH3 } from './h3';

/** P5 rule table totality, for every registered case. */

const CONDITIONS = ['H3-a', 'H3-b', 'H3-c'];

describe.each(registeredCaseIds())('P5 rule table of %s', (id) => {
  const { hypotheses, rules } = getEngineCase(id);

  it('lists each hypothesis once and includes the answer', () => {
    expect(new Set(hypotheses).size).toBe(hypotheses.length);
    expect(hypotheses).toContain(rules.answer.id);
  });

  it('has a refutation rule for exactly the other listed hypotheses', () => {
    const others = hypotheses.filter((h) => h !== rules.answer.id);
    expect(Object.keys(rules.refutations).sort()).toEqual([...others].sort());
  });

  it('has coroner rows with unique ids and n equal to 1..k in order', () => {
    const rows = rules.coroner;
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    expect(rows.map((r) => r.n)).toEqual(rows.map((_, i) => i + 1));
  });

  it('keys pinned rows by a condition the answer rule reports', () => {
    for (const row of rules.coroner) {
      if (row.pinnedKey !== undefined) {
        expect(CONDITIONS).toContain(row.pinnedKey);
      }
    }
  });
});

describe('Case 1 rule table', () => {
  const { hypotheses, rules } = getEngineCase('case-1');

  it('lists the three hypotheses in accusation order', () => {
    expect(hypotheses).toEqual(['H1-motor-thermal', 'H2-bearing', 'H3-jam']);
  });

  it('reuses the existing rule functions', () => {
    expect(rules.refutations['H1-motor-thermal']).toBe(ruleH1);
    expect(rules.refutations['H2-bearing']).toBe(ruleH2);
    expect(rules.answer.id).toBe('H3-jam');
    expect(rules.answer.rule).toBe(ruleH3);
  });

  it('keeps the six coroner rows, ids and labels', () => {
    expect(rules.coroner.map((r) => [r.n, r.id, r.label])).toEqual([
      [1, 'precursor', 'Precursor: a rattle near the guide rail'],
      [2, 'normal-before-drop', 'The belt still runs at normal speed'],
      [3, 'belt-slows', 'The belt slows: the jam begins'],
      [
        4,
        'drive-strains',
        'The drive strains; the torque warning latches and is never acknowledged',
      ],
      [5, 'winding-heats', 'The winding heats under stall current'],
      [6, 'trip', 'Thermal trip and E-stop stop the line'],
    ]);
  });

  it('pins steps 2, 3 and 4 to H3-c, H3-a and H3-b only', () => {
    expect(rules.coroner.map((r) => r.pinnedKey)).toEqual([
      undefined,
      'H3-c',
      'H3-a',
      'H3-b',
      undefined,
      undefined,
    ]);
  });
});
