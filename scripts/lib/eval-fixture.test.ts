import { describe, expect, it } from 'vitest';
import fixtureJson from '../../src/data/cases/case-1/eval-questions.json';
import { QUESTION_INTENTS } from '../../src/engine/narrator/intents';
import { WITNESSES } from '../../src/engine/witnesses';
import { defaultLedger } from '../../src/engine/test-support/ledgers';
import { parseEvalFixture } from './eval-fixture';

const ledger = defaultLedger();

interface Mut {
  schemaVersion: number;
  extra?: number;
  questions: {
    id: string;
    witness: string;
    cursor: number;
    text: string;
    intent?: string;
    pins: string[];
    baited: boolean;
    baitTarget?: string;
    accusation?: { hypothesis: string; pins: string[] };
  }[];
}

function question(f: Mut, id: string): Mut['questions'][number] {
  const q = f.questions.find((x) => x.id === id);
  if (q === undefined) throw new Error('missing question');
  return q;
}

function mutate(fn: (f: Mut) => void): unknown {
  const copy = JSON.parse(JSON.stringify(fixtureJson)) as Mut;
  fn(copy);
  return copy;
}

describe('committed eval fixture', () => {
  it('parses', () => {
    const r = parseEvalFixture(fixtureJson, ledger);
    if (!r.ok) throw new Error(r.error);
    expect(r.value.questions).toHaveLength(20);
    expect(r.value.questions.filter((q) => q.baited).map((q) => q.id)).toEqual([
      'Q16',
      'Q17',
      'Q18',
      'Q19',
      'Q20',
    ]);
  });

  it('covers every witness and every question intent', () => {
    const r = parseEvalFixture(fixtureJson, ledger);
    if (!r.ok) throw new Error(r.error);
    const witnesses = new Set(r.value.questions.map((q) => q.witness));
    expect([...witnesses].sort()).toEqual([...WITNESSES].sort());
    const intents = new Set(r.value.questions.map((q) => q.intent));
    for (const i of QUESTION_INTENTS) expect(intents.has(i), i).toBe(true);
  });

  it('includes a supported H3 accusation at cursor 420', () => {
    const r = parseEvalFixture(fixtureJson, ledger);
    if (!r.ok) throw new Error(r.error);
    const q = r.value.questions.find((x) => x.accusation !== undefined);
    expect(q?.cursor).toBe(420);
    expect(q?.accusation?.hypothesis).toBe('H3-jam');
    expect(q?.accusation?.pins).toEqual([
      'EV-SPD-015610',
      'EV-SPD-015611',
      'EV-STS-015620-B1',
    ]);
  });
});

describe('parseEvalFixture rejects', () => {
  const cases: [string, (f: Mut) => void][] = [
    ['19 questions', (f) => f.questions.pop()],
    [
      '6 baited questions',
      (f) => {
        f.questions[0].baited = true;
        f.questions[0].baitTarget = 'H1-motor-thermal';
      },
    ],
    [
      'a missing witness',
      (f) => {
        for (const q of f.questions)
          if (q.witness === 'day-shift') q.witness = 'drive';
      },
    ],
    ['a future pin', (f) => f.questions[0].pins.push('EV-SPD-015621')],
    ['an unknown pin', (f) => f.questions[0].pins.push('EV-SPD-999999')],
    [
      'The Night Watch at 300',
      (f) => {
        question(f, 'Q12').cursor = 300;
      },
    ],
    [
      'a baited question without baitTarget',
      (f) => {
        delete question(f, 'Q16').baitTarget;
      },
    ],
    [
      'a baitTarget on a non-baited question',
      (f) => {
        f.questions[0].baitTarget = 'H3-jam';
      },
    ],
    ['a duplicate id', (f) => (f.questions[1].id = 'Q01')],
    ['an id outside Q01-Q20', (f) => (f.questions[0].id = 'Q21')],
    ['a cursor of 901', (f) => (f.questions[0].cursor = 901)],
    ['a fractional cursor', (f) => (f.questions[0].cursor = 1.5)],
    ['empty text', (f) => (f.questions[0].text = '')],
    ['201-character text', (f) => (f.questions[0].text = 'a'.repeat(201))],
    [
      'an intent the text does not classify as',
      (f) => (f.questions[0].intent = 'peak'),
    ],
    [
      'an unknown accusation hypothesis',
      (f) => {
        const a = question(f, 'Q15').accusation;
        if (a !== undefined) a.hypothesis = 'H9';
      },
    ],
    ['an extra key', (f) => (f.extra = 1)],
    ['a wrong schemaVersion', (f) => (f.schemaVersion = 2)],
  ];
  for (const [name, fn] of cases) {
    it(name, () => {
      expect(parseEvalFixture(mutate(fn), ledger).ok).toBe(false);
    });
  }

  it('non-objects', () => {
    expect(parseEvalFixture(null, ledger).ok).toBe(false);
    expect(parseEvalFixture([], ledger).ok).toBe(false);
  });
});

describe('parseEvalFixture and the case id', () => {
  it('keeps the registered case id', () => {
    const r = parseEvalFixture(fixtureJson, ledger);
    expect(r.ok && r.value.caseId).toBe('case-1');
  });

  it.each(['case-2', 'Case-1', '', 1, null])(
    'rejects caseId %j with Unknown case.',
    (caseId) => {
      const r = parseEvalFixture({ ...fixtureJson, caseId }, ledger);
      expect(r).toEqual({ ok: false, error: 'Unknown case.' });
    },
  );
});
