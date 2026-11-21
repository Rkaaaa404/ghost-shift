import { act, screen, within } from '@testing-library/react';
import { expect } from 'vitest';
import { copy } from '../copy';
import { createFakeFetch } from './fake-fetch';
import type { FakeFetch } from './fake-fetch';
import { memoryPreferences, renderApp } from './render';
import type { RenderAppOptions } from './render';

export type LayerUser = ReturnType<typeof renderApp>['user'];

/** Renders the app with Séance offline on (by default) and opens the investigation layer. */
export async function openLayer(
  options: {
    offline?: boolean;
    fetch?: FakeFetch;
    sceneLoader?: () => Promise<unknown>;
    audio?: RenderAppOptions['audio'];
    reduceEffects?: RenderAppOptions['reduceEffects'];
  } = {},
) {
  const utils = renderApp({
    preferences: memoryPreferences(options.offline ?? true),
    fetch: options.fetch ?? createFakeFetch({ kind: 'throw' }),
    ...(options.sceneLoader === undefined
      ? {}
      : { sceneLoader: options.sceneLoader }),
    ...(options.audio === undefined ? {} : { audio: options.audio }),
    ...(options.reduceEffects === undefined
      ? {}
      : { reduceEffects: options.reduceEffects }),
  });
  await utils.user.keyboard('{Enter}');
  await screen.findByRole('slider', { name: copy.scrub.label });
  return utils;
}

/** Moves the cursor to `t` with the keyboard only (Home, then Page Up, Shift+Right and Right). */
export async function scrubTo(user: LayerUser, t: number): Promise<void> {
  const slider = screen.getByRole('slider', { name: copy.scrub.label });
  act(() => slider.focus());
  await user.keyboard('{Home}');
  let c = 0;
  while (t - c >= 60) {
    await user.keyboard('{PageUp}');
    c += 60;
  }
  while (t - c >= 10) {
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    c += 10;
  }
  while (t > c) {
    await user.keyboard('{ArrowRight}');
    c += 1;
  }
  expect(slider.getAttribute('aria-valuenow')).toBe(String(t));
}

/** The panel section with the given heading. */
export function section(heading: string): HTMLElement {
  return screen
    .getByRole('heading', { name: heading })
    .closest('section') as HTMLElement;
}

/** Pins an entry through its first visible Pin control. */
export async function pin(user: LayerUser, id: string): Promise<void> {
  const [button] = screen.getAllByRole('button', { name: `Pin ${id}` });
  if (button === undefined) throw new Error(`No Pin control for ${id}`);
  await user.click(button);
}

/** Chooses a hypothesis by its label and presses Accuse. */
export async function accuse(user: LayerUser, label: string): Promise<void> {
  const panel = section(copy.h.accuse);
  await user.click(within(panel).getByRole('radio', { name: label }));
  await user.click(
    within(panel).getByRole('button', { name: copy.accuse.button }),
  );
}
