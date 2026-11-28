import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Layout rules of the scene's Witness_List, read from scene.css (gameplay-clarity
 * 3.1 to 3.4, D2, D3, D6). The list fills the Room_View and takes no pointer. Each
 * button is a 24 px badge placed by its inline percent position. Its label opens
 * on hover, focus, data-hover and selection, and it keeps a visible focus outline.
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
const CHECKED = `${BUTTON}[data-checked='true']`;
const LABEL = '.gs-marker-label';
const LEFT_LABEL = `${BUTTON}[data-side='left'] ${LABEL}`;
const FOCUS = `${BUTTON}:focus-visible`;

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

  it('fills the Room_View with the list and takes no pointer', () => {
    const list = rule(LIST);
    expect(list).toMatch(/position:\s*absolute/);
    expect(list).toMatch(/inset:\s*0/);
    expect(list).toMatch(/pointer-events:\s*none/);
    expect(list).not.toMatch(/flex-wrap:\s*wrap\b/);
  });

  it('draws each button as a 24 px badge centred on its position', () => {
    const button = rule(BUTTON);
    expect(button).toMatch(/position:\s*absolute/);
    expect(button).toMatch(/width:\s*24px/);
    expect(button).toMatch(/height:\s*24px/);
    expect(button).toMatch(/min-width:\s*24px/);
    expect(button).toMatch(/min-height:\s*24px/);
    expect(button).toMatch(/translate\(-50%,\s*-50%\)/);
    expect(button).toMatch(/pointer-events:\s*auto/);
  });

  it('keeps the checked badge distinct by a second ring, not only by colour', () => {
    const checked = rule(CHECKED);
    expect(checked).toMatch(/box-shadow:\s*0 0 0 2px/);
    expect(rule(BUTTON)).toMatch(/box-shadow:\s*0 0 0 1px/);
  });

  it('hides the label at rest and opens it on hover, focus, data-hover and selection', () => {
    expect(rule(LABEL)).toMatch(/display:\s*none/);
    for (const selector of [
      `${BUTTON}:hover ${LABEL}`,
      `${BUTTON}:focus-visible ${LABEL}`,
      `${BUTTON}[data-hover] ${LABEL}`,
      `${BUTTON}[aria-pressed='true'] ${LABEL}`,
    ]) {
      expect(rule(selector), selector).toMatch(/display:\s*block/);
    }
  });

  it('puts the label on the left for a marker on the right of the box', () => {
    expect(rule(LEFT_LABEL)).toMatch(/right:\s*100%/);
  });

  it('draws a visible focus outline outside the badge', () => {
    const focus = rule(FOCUS);
    expect(focus).toMatch(/outline:\s*2px solid/);
    expect(focus).toMatch(/outline-offset:\s*2px/);
  });

  it('has no transition and no animation in the list', () => {
    expect(css).not.toMatch(/\btransition\s*:/);
    expect(css).not.toMatch(/\banimation\s*:/);
  });
});
