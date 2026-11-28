import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Layout rules of the scene's Witness_List, read from scene.css (room-simplification
 * 4.1 to 4.3). The canvas fills the Room_View, and the list is an absolutely positioned
 * toolbar whose buttons are collapsed until one has focus or its part is hovered. Then one
 * label chip shows at the bottom-left, and the list covers no witness part.
 */
const css = readFileSync(
  new URL('./scene.css', import.meta.url),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

interface Rule {
  selectors: string[];
  body: string;
}

function rules(): Rule[] {
  const out: Rule[] = [];
  for (const match of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const selectors = (match[1] ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    out.push({ selectors, body: match[2] ?? '' });
  }
  return out;
}

/** Every declaration body of the rules whose selector list names `selector`. */
function rule(selector: string): string {
  return rules()
    .filter((r) => r.selectors.includes(selector))
    .map((r) => r.body)
    .join(';');
}

const LIST = '.gs-scene-witnesses';
const BUTTON = `${LIST} button`;
const SHOWN = `${BUTTON}:focus-visible`;
const HOVER = `${BUTTON}[data-hover]`;

describe('scene.css Witness_List layout', () => {
  it('gives the scene one area with no grid row, so the canvas takes the full height', () => {
    const scene = rule('.gs-scene');
    expect(scene).toMatch(/height:\s*100%/);
    expect(scene).not.toMatch(/display:\s*grid/);
    expect(scene).not.toMatch(/grid-template-rows/);
  });

  it('fills the scene with the canvas, absolutely placed', () => {
    const canvas = rule('.gs-scene-canvas');
    expect(canvas).toMatch(/position:\s*absolute/);
    expect(canvas).toMatch(/inset:\s*0/);
  });

  it('places the list over the bottom-left of the view and takes no pointer', () => {
    const list = rule(LIST);
    expect(list).toMatch(/position:\s*absolute/);
    expect(list).toMatch(/left:\s*0\.5rem/);
    expect(list).toMatch(/bottom:\s*0\.5rem/);
    expect(list).toMatch(/pointer-events:\s*none/);
    expect(list).not.toMatch(/flex-wrap:\s*wrap\b/);
  });

  it('collapses each button to a 1 px box clipped out of view at rest', () => {
    const button = rule(BUTTON);
    expect(button).toMatch(/width:\s*1px/);
    expect(button).toMatch(/height:\s*1px/);
    expect(button).toMatch(/min-width:\s*0/);
    expect(button).toMatch(/min-height:\s*0/);
    expect(button).toMatch(/overflow:\s*hidden/);
    expect(button).toMatch(/clip-path:\s*inset\(50%\)/);
    expect(button).toMatch(/white-space:\s*nowrap/);
  });

  it('shows the same label chip on keyboard focus and on hover', () => {
    for (const selector of [SHOWN, HOVER]) {
      const chip = rule(selector);
      expect(selector, 'chip rule').toBeTruthy();
      expect(chip, selector).toMatch(/clip-path:\s*none/);
      expect(chip, selector).toMatch(/min-width:\s*24px/);
      expect(chip, selector).toMatch(/min-height:\s*24px/);
      expect(chip, selector).toMatch(/background:\s*var\(--gs-raised/);
    }
  });

  it('draws the focus indicator inside the chip, where the Room_View edge does not clip it', () => {
    const focus = rule(SHOWN);
    expect(focus).toMatch(/outline:\s*2px solid/);
    expect(focus).toMatch(/outline-offset:\s*-\d+px/);
  });
});
