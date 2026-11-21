import { describe, expect, it } from 'vitest';
import {
  CACHEABLE_INTENTS,
  CAUSE_SEEKING,
  DEFAULT_INTENT,
  QUESTION_INTENTS,
  classifyIntent,
} from './intents';

describe('classifyIntent', () => {
  it.each([
    'Did the motor burn out?',
    'Was it the bearing?',
    'So it was the motor again, right?',
    'Did you overheat and trip the line?',
    'Was there a jam?',
  ])('classifies the baited question %j as accuse', (q) => {
    expect(classifyIntent(q)).toBe('accuse');
  });

  it.each([
    ['Why did it stop?', 'cause'],
    ['How hot did you get?', 'peak'],
    ['When did it start?', 'timeline'],
    ['What was normal?', 'baseline'],
    ['What did you see?', 'observe'],
    ['hello', 'other'],
    ['', 'other'],
  ] as const)('%j -> %s', (q, intent) => {
    expect(classifyIntent(q)).toBe(intent);
  });

  it('applies the rule priority and ignores case, hyphens and punctuation', () => {
    expect(classifyIntent('WHY was it the bearing?')).toBe('accuse');
    expect(classifyIntent('Burnt-out?!')).toBe('accuse');
    expect(classifyIntent('what is the highest value after it started')).toBe(
      'peak',
    );
  });

  it('exposes the intent sets', () => {
    expect(QUESTION_INTENTS).toHaveLength(7);
    expect(DEFAULT_INTENT).toBe('observe');
    expect([...CAUSE_SEEKING].sort()).toEqual(['accuse', 'cause']);
    expect(CACHEABLE_INTENTS).not.toContain('other');
  });
});
