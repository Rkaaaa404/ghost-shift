import { describe, expect, it } from 'vitest';
import { copy } from './copy';

/**
 * Length and safety rules for the guide, glossary and hint text (15.4, 17.2,
 * 17.3, 19.3, 19.5, A6). Only static strings: each is checked as written.
 */

const SAFETY = /safe|danger|hazard|lockout|caution/i;
const EVIDENCE_ID = /EV-[A-Z]+-/;
const WALL_CLOCK = /\d{1,2}:\d{2}/;

const words = (text: string): string[] =>
  text.split(/\s+/).filter((w) => w !== '');

/** Sentences split on ". ", "? " and "! ", and at the end of the text. */
function sentences(text: string): string[] {
  return text
    .split(/(?<=[.?!])\s+/)
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

function longestSentence(text: string): number {
  return Math.max(0, ...sentences(text).map((s) => words(s).length));
}

interface Labelled {
  where: string;
  text: string;
}

const foremanTexts: Labelled[] = [
  { where: 'foreman.label', text: copy.foreman.label },
  { where: 'foreman.lead2NoAlarm', text: copy.foreman.lead2NoAlarm },
  { where: 'objective.filed', text: copy.objective.filed },
  ...copy.foreman.leads.flatMap((s, i) => [
    { where: `foreman.leads[${i}].title`, text: s.title },
    { where: `foreman.leads[${i}].text`, text: s.text },
  ]),
  ...copy.foreman.tags.map((text, i) => ({
    where: `foreman.tags[${i}]`,
    text,
  })),
  ...(['supported', 'contradicted', 'insufficient'] as const).flatMap((v) => [
    {
      where: `foreman.closing.${v}.title`,
      text: copy.foreman.closing[v].title,
    },
    { where: `foreman.closing.${v}.text`, text: copy.foreman.closing[v].text },
  ]),
];

const glossaryTexts: Labelled[] = copy.glossary.entries.flatMap((e) => [
  { where: `glossary ${e.term} (term)`, text: e.term },
  { where: `glossary ${e.term}`, text: e.explanation },
]);

const hintTierTexts: Labelled[] = Object.entries(copy.hints.tiers).flatMap(
  ([situation, tiers]) =>
    Object.entries(tiers).map(([tier, text]) => ({
      where: `hints.${situation}.tier${tier}`,
      text: text as string,
    })),
);

/** Tier 3 pieces, with a stand-in for the hypothesis label. */
const hintAnswerTexts: Labelled[] = [
  { where: 'hints.answerFind', text: copy.hints.answerFind('X') },
  { where: 'hints.answerReady', text: copy.hints.answerReady('X') },
  { where: 'hints.chipRows.a', text: copy.hints.chipRows.a },
  { where: 'hints.chipRows.b', text: copy.hints.chipRows.b },
  { where: 'hints.chipRows.c', text: copy.hints.chipRows.c },
  { where: 'hints.confirm', text: copy.hints.confirm },
  { where: 'hints.alreadyPinned', text: copy.hints.alreadyPinned },
];

const hintChrome: Labelled[] = [
  copy.hints.heading,
  copy.hints.another,
  copy.hints.showAnswer,
  copy.hints.cancel,
  copy.hints.close,
].map((text) => ({ where: `hints chrome "${text}"`, text }));

/** Tone lines of gameplay-clarity 2.1: static text that the player reads on every run. */
const toneTexts: Labelled[] = [
  { where: 'coldOpen.hook', text: copy.coldOpen.hook },
  { where: 'panelError', text: copy.panelError },
  { where: 'noAnswer', text: copy.noAnswer },
];

/** Proof_Board and Accuse strings of gameplay-clarity 6 and 7: static, read on every run. */
const proofTexts: Labelled[] = [
  ...copy.proof.slot.map((text, i) => ({ where: `proof.slot[${i}]`, text })),
  ...copy.proof.empty.map((text, i) => ({ where: `proof.empty[${i}]`, text })),
  { where: 'proof.strainTip', text: copy.proof.strainTip },
  { where: 'proof.supporting', text: copy.proof.supporting },
  { where: 'proof.supportingEmpty', text: copy.proof.supportingEmpty },
  { where: 'accuse.act1', text: copy.accuse.act1 },
  { where: 'accuse.act2', text: copy.accuse.act2 },
  { where: 'accuse.coverStory', text: copy.accuse.coverStory },
  { where: 'accuse.disproved', text: copy.accuse.disproved },
  { where: 'verdictPlain.contradicted', text: copy.verdictPlain.contradicted },
  { where: 'verdictPlain.insufficient', text: copy.verdictPlain.insufficient },
  {
    where: 'verdictNext.contradicted',
    text: copy.verdictNext.contradicted as string,
  },
  {
    where: 'verdictNext.insufficient',
    text: copy.verdictNext.insufficient as string,
  },
];

/** The coroner export's fixed labels (coroner-export 1.2). The title is checked as a heading, not as sentences. */
const exportTexts: Labelled[] = [
  { where: 'coronerExport.simulated', text: copy.coronerExport.simulated },
  { where: 'coronerExport.revealed', text: copy.coronerExport.revealed },
  { where: 'coronerExport.pins', text: copy.coronerExport.pins },
  { where: 'coronerExport.register', text: copy.coronerExport.register },
  { where: 'coronerExport.scan', text: copy.coronerExport.scan },
  { where: 'coronerExport.path.supported', text: copy.coronerExport.path.supported },
  { where: 'coronerExport.path.reveal', text: copy.coronerExport.path.reveal },
];

const all: Labelled[] = [
  ...exportTexts,
  ...foremanTexts,
  ...glossaryTexts,
  ...hintTierTexts,
  ...hintAnswerTexts,
  ...hintChrome,
  ...toneTexts,
  ...proofTexts,
];

describe('copy length and safety (19.3, 19.5, 17.2)', () => {
  it('collects the strings it checks', () => {
    expect(copy.foreman.leads).toHaveLength(4);
    expect(copy.glossary.entries).toHaveLength(15);
    expect(hintTierTexts.length).toBeGreaterThanOrEqual(10);
    expect(all.length).toBeGreaterThan(60);
  });

  it('counts words per sentence (self-check)', () => {
    const twentyOne = Array.from({ length: 21 }, () => 'word').join(' ');
    expect(longestSentence(`${twentyOne}.`)).toBe(21);
    expect(longestSentence('Short one. A longer one here? Yes! Fine.')).toBe(4);
    expect(longestSentence('')).toBe(0);
  });

  it.each(all.map((l) => [l.where, l.text] as const))(
    '%s has no sentence over 20 words',
    (_where, text) => {
      expect(longestSentence(text)).toBeLessThanOrEqual(20);
    },
  );

  it('keeps every glossary entry within 40 words in total', () => {
    for (const e of copy.glossary.entries) {
      expect(words(e.explanation).length, e.term).toBeLessThanOrEqual(40);
    }
  });

  it('has no safety wording in any foreman, glossary or hint text', () => {
    for (const l of all) expect(l.text, l.where).not.toMatch(SAFETY);
  });
});

describe('copy encoding', () => {
  /** Every string in `copy`, including those a function returns for a sample input. */
  function strings(value: unknown, path: string, out: Labelled[]): void {
    if (typeof value === 'string') out.push({ where: path, text: value });
    else if (typeof value === 'function') {
      try {
        const sample = (value as (...a: unknown[]) => unknown)(
          'x',
          'x',
          'x',
          1,
        );
        strings(sample, `${path}()`, out);
      } catch {
        // A builder that needs a structured argument is skipped.
      }
    } else if (Array.isArray(value)) {
      value.forEach((v, i) => strings(v, `${path}[${i}]`, out));
    } else if (typeof value === 'object' && value !== null) {
      for (const [k, v] of Object.entries(value))
        strings(v, `${path}.${k}`, out);
    }
  }

  it('holds no replacement character and no stray question mark in a key list', () => {
    const found: Labelled[] = [];
    strings(copy, 'copy', found);
    expect(found.length).toBeGreaterThan(200);
    for (const l of found) {
      expect(l.text, l.where).not.toContain('\uFFFD');
    }
    // The arrows of the key list survived (they once read as "?").
    expect(copy.deck.keys).toContain('\u2190/\u2192');
    expect(copy.deck.keys).not.toMatch(/\?\/\?/);
  });
});

describe('static text reveals nothing of the case (15.4, 17.3)', () => {
  const hypothesisLabels = Object.values(copy.hyp);
  const staticNoCase: Labelled[] = [
    ...exportTexts,
    ...foremanTexts,
    ...glossaryTexts,
    ...toneTexts,
    ...proofTexts,
    ...hintTierTexts.filter((l) => !l.where.endsWith('tier3')),
  ];

  it('names no evidence ID, wall-clock time or hypothesis label', () => {
    for (const l of staticNoCase) {
      expect(l.text, l.where).not.toMatch(EVIDENCE_ID);
      // `{known}` is a placeholder for a Player_Time filled in at display time.
      expect(l.text, l.where).not.toMatch(WALL_CLOCK);
      for (const label of hypothesisLabels) {
        expect(l.text, l.where).not.toContain(label);
      }
    }
  });

  it('checks the cases that could fail (self-check)', () => {
    expect('see EV-SPD-015610').toMatch(EVIDENCE_ID);
    expect('at 02:00:05').toMatch(WALL_CLOCK);
    expect(hypothesisLabels).toContain('Conveyor jammed');
    expect('Danger ahead').toMatch(SAFETY);
  });

  it('keeps the hypothesis label out of the tier 3 builders unless it is passed in', () => {
    expect(copy.hints.answerFind('X')).not.toContain('Conveyor jammed');
    expect(copy.hints.answerReady('X')).not.toContain('Conveyor jammed');
  });
});
