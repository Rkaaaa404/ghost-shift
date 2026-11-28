import { describe, expect, it } from 'vitest';
import { copy } from './copy';

/**
 * Requirement 8.5 and the Copy plan of room-simplification: the keys of removed
 * controls do not come back, and the guide, the hints and the glossary name no
 * removed control. A text names a control only when the whole text, without
 * surrounding space and a final ":", "?" or ".", equals the control's name. So
 * "Machines remember what they measured." passes, and the Machines page label
 * fails.
 */

/** Keys the design's Copy plan removes. `scrub.*` is where the Replay_Deck keys lived in this code. */
const REMOVED_KEYS: readonly string[] = [
  'simulated',
  'board.empty',
  'room.narrator',
  'deck.jumpTo',
  'deck.speed',
  'deck.stopAtAlarms',
  'deck.previousEvent',
  'deck.noteTicks',
  'scrub.back',
  'scrub.backName',
  'scrub.forward',
  'scrub.forwardName',
  'scrub.previousEvent',
  'scrub.start',
  'scrub.end',
  'scrub.help',
  'notebook.machines',
  'notebook.witnessesTab',
  'notebook.pageHeadings.machines',
  'notebook.pageHeadings.witnesses',
  'machines.ask',
  'room.hint',
  'room.glossary',
  'foreman.step4NoAlarm',
  'foreman.steps',
  'foreman.step3NoAlarm',
  'foreman.gotIt',
  'objective.find',
  'objective.progress',
  'objective.guide',
];

/** Control names the guide, hints and glossary must not show as a whole text. */
const REMOVED_CONTROL_NAMES: readonly string[] = [
  'Start',
  'Machines',
  'Witnesses',
  'Hint button',
];

function hasPath(root: unknown, path: string): boolean {
  let node: unknown = root;
  for (const key of path.split('.')) {
    if (typeof node !== 'object' || node === null || !(key in node)) {
      return false;
    }
    node = (node as Record<string, unknown>)[key];
  }
  return true;
}

/** Every string inside a value, at any depth. Functions and numbers are skipped. */
function stringsIn(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(stringsIn);
  if (typeof node === 'object' && node !== null) {
    return Object.values(node).flatMap(stringsIn);
  }
  return [];
}

/** The removed control name a text is as a whole, or undefined. */
function controlNameOf(text: string): string | undefined {
  const label = text
    .trim()
    .replace(/[:?.]+$/, '')
    .trim();
  return REMOVED_CONTROL_NAMES.find((name) => label === name);
}

describe('removed copy (room-simplification 8.5)', () => {
  it.each(REMOVED_KEYS)('has no %s key', (key) => {
    expect(hasPath(copy, key), key).toBe(false);
  });

  it('names no removed control in the guide, hints or glossary', () => {
    const texts = [
      ...stringsIn(copy.foreman),
      ...stringsIn(copy.hints),
      ...stringsIn(copy.glossary),
    ];
    const found = texts
      .map((text) => [text, controlNameOf(text)] as const)
      .filter(([, name]) => name !== undefined);
    expect(found).toEqual([]);
  });

  it('flags a whole label and passes a sentence that uses the same word (self-check)', () => {
    expect(controlNameOf('Machines')).toBe('Machines');
    expect(controlNameOf(' Hint button: ')).toBe('Hint button');
    expect(
      controlNameOf('Machines remember what they measured.'),
    ).toBeUndefined();
    expect(controlNameOf('Click the track to rewind.')).toBeUndefined();
  });
});
