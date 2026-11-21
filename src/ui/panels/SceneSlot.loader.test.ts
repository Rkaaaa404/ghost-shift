import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SCENE_LOADER } from './SceneSlot';

// The other SceneSlot tests inject a loader, so they cannot catch a wrong glob
// path. This one checks the real production default against the file system.
describe('SceneSlot default loader', () => {
  it('is defined exactly when src/scene/index.tsx exists', () => {
    const exists = existsSync(
      new URL('../../scene/index.tsx', import.meta.url),
    );
    expect(DEFAULT_SCENE_LOADER !== undefined).toBe(exists);
  });

  it('resolves to a module with a named Scene component', async () => {
    if (DEFAULT_SCENE_LOADER === undefined) return;
    const mod = (await DEFAULT_SCENE_LOADER()) as { Scene?: unknown };
    expect(typeof mod.Scene).toBe('function');
  }, 60_000);
});
