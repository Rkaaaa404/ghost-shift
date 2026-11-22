import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Layout rules of the scene's Witness_List, read from scene.css (investigation-room 2.5,
 * 26.2). At 1280x720 with the Notebook open the Room_View is 640 px wide, and a wrapping
 * list laid over the canvas covered the drive cabinet, stator and belt legs. The list is
 * one scrolling row under the canvas, so it covers no part at any size.
 */
const css = readFileSync(
  new URL('./scene.css', import.meta.url),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

function rule(selector: string): string {
  const escaped = selector.replace(/[.[\]'=]/g, '\\$&');
  const match = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(
    css,
  );
  return match?.[1] ?? '';
}

describe('scene.css Witness_List layout', () => {
  it('stacks the canvas and the list in a grid: canvas takes the rest, list its own row', () => {
    const scene = rule('.gs-scene');
    expect(scene).toMatch(/display:\s*grid/);
    expect(scene).toMatch(/grid-template-rows:\s*minmax\(0,\s*1fr\)\s+auto/);
  });

  it('keeps the canvas in the flow, not stretched behind the list', () => {
    const canvas = rule('.gs-scene-canvas');
    expect(canvas).not.toMatch(/position:\s*absolute/);
    expect(canvas).not.toMatch(/inset:/);
    expect(canvas).toMatch(/min-height:\s*0/);
  });

  it('lays the list in one row that scrolls sideways and never overlays the canvas', () => {
    const list = rule('.gs-scene-witnesses');
    expect(list).not.toMatch(/position:\s*(absolute|fixed)/);
    expect(list).toMatch(/flex-wrap:\s*nowrap/);
    expect(list).not.toMatch(/flex-wrap:\s*wrap\b/);
    expect(list).toMatch(/overflow-x:\s*auto/);
  });

  it('keeps every button its full size and label in the scrolling row', () => {
    const button = rule('.gs-scene-witnesses button');
    expect(button).toMatch(/flex:\s*none/);
    expect(button).toMatch(/white-space:\s*nowrap/);
    expect(button).toMatch(/min-width:\s*24px/);
    expect(button).toMatch(/min-height:\s*24px/);
  });

  it('draws the focus indicator inside the button, where the clipping row keeps it', () => {
    const focus = rule('.gs-scene-witnesses button:focus-visible');
    expect(focus).toMatch(/outline:\s*2px solid/);
    expect(focus).toMatch(/outline-offset:\s*-\d+px/);
  });
});
