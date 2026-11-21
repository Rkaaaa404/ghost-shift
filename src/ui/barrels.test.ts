import { describe, expect, it } from 'vitest';
import * as engine from '../engine';
import * as sim from '../sim';

describe('D2 barrel exports', () => {
  it.each(['decodeRequest', 'decodeResponse', 'toHex'])(
    'src/sim exports %s',
    (name) => {
      expect((sim as Record<string, unknown>)[name]).toBeDefined();
    },
  );

  it.each([
    'CASE_1_ENGINE',
    'WITNESSES',
    'WITNESS_NAMES',
    'SIGNALS_BY_WITNESS',
    'QUESTION_INTENTS',
    'formatValue',
    'wallClock',
    'effectiveVerdict',
  ])('src/engine exports %s', (name) => {
    expect((engine as Record<string, unknown>)[name]).toBeDefined();
  });
});
