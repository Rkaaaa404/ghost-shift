import { describe, expect, it } from 'vitest';
import {
  NOTEBOOK_PAGE_STORAGE_KEY,
  REDUCE_EFFECTS_STORAGE_KEY,
  SEANCE_STORAGE_KEY,
  UNDER_THE_HOOD_STORAGE_KEY,
  VIEW_3D_STORAGE_KEY,
} from './constants';
import {
  createPageStore,
  createPreferenceStore,
  createReduceEffectsStore,
  createUnderTheHoodStore,
  createView3dStore,
} from './storage';

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    removeItem: (k: string) => {
      data.delete(k);
    },
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
  };
}

describe('createPreferenceStore (12.2 to 12.4)', () => {
  it("reads 'on' as true and 'off' as false", () => {
    expect(
      createPreferenceStore(() =>
        fakeStorage({ [SEANCE_STORAGE_KEY]: 'on' }),
      ).read(),
    ).toBe(true);
    expect(
      createPreferenceStore(() =>
        fakeStorage({ [SEANCE_STORAGE_KEY]: 'off' }),
      ).read(),
    ).toBe(false);
  });

  it('reads null for a missing or invalid value', () => {
    expect(createPreferenceStore(() => fakeStorage()).read()).toBeNull();
    for (const bad of ['', 'true', 'ON', '1', 'yes']) {
      expect(
        createPreferenceStore(() =>
          fakeStorage({ [SEANCE_STORAGE_KEY]: bad }),
        ).read(),
      ).toBeNull();
    }
  });

  it('writes the value at once under the documented key', () => {
    const storage = fakeStorage();
    const store = createPreferenceStore(() => storage);
    store.write(true);
    expect(storage.getItem('ghost-shift.seance-offline')).toBe('on');
    store.write(false);
    expect(storage.getItem('ghost-shift.seance-offline')).toBe('off');
    expect(store.read()).toBe(false);
  });

  it('keeps the value in memory when getting storage throws', () => {
    const store = createPreferenceStore(() => {
      throw new Error('denied');
    });
    expect(store.read()).toBeNull();
    store.write(true);
    expect(store.read()).toBe(true);
  });

  it('keeps the value in memory when a read throws', () => {
    const storage = fakeStorage();
    storage.getItem = () => {
      throw new Error('read failed');
    };
    const store = createPreferenceStore(() => storage);
    expect(store.read()).toBeNull();
    store.write(false);
    expect(store.read()).toBe(false);
  });

  it('keeps the value in memory when a write throws', () => {
    const storage = fakeStorage();
    storage.setItem = () => {
      throw new Error('quota');
    };
    const store = createPreferenceStore(() => storage);
    expect(() => store.write(true)).not.toThrow();
    expect(store.read()).toBe(true);
  });
});

describe('createReduceEffectsStore (Should 23.3)', () => {
  it('uses its own key, apart from the séance preference', () => {
    const storage = fakeStorage();
    const store = createReduceEffectsStore(() => storage);
    expect(store.read()).toBeNull();
    store.write(true);
    expect(storage.getItem(REDUCE_EFFECTS_STORAGE_KEY)).toBe('on');
    expect(storage.getItem(SEANCE_STORAGE_KEY)).toBeNull();
    expect(createReduceEffectsStore(() => storage).read()).toBe(true);
    store.write(false);
    expect(storage.getItem('ghost-shift.reduce-effects')).toBe('off');
  });

  it('reads null for an invalid value', () => {
    for (const bad of ['', 'true', 'ON', '1']) {
      expect(
        createReduceEffectsStore(() =>
          fakeStorage({ [REDUCE_EFFECTS_STORAGE_KEY]: bad }),
        ).read(),
      ).toBeNull();
    }
  });

  it('keeps the value in memory when storage throws on get, read or write', () => {
    const noStorage = createReduceEffectsStore(() => {
      throw new Error('denied');
    });
    expect(noStorage.read()).toBeNull();
    noStorage.write(true);
    expect(noStorage.read()).toBe(true);

    const bad = fakeStorage();
    bad.getItem = () => {
      throw new Error('read failed');
    };
    bad.setItem = () => {
      throw new Error('quota');
    };
    const store = createReduceEffectsStore(() => bad);
    expect(store.read()).toBeNull();
    expect(() => store.write(true)).not.toThrow();
    expect(store.read()).toBe(true);
  });
});

describe('createView3dStore (Should 29.3)', () => {
  it('uses its own key, apart from the other preferences', () => {
    const storage = fakeStorage();
    const store = createView3dStore(() => storage);
    expect(store.read()).toBeNull();
    store.write(false);
    expect(storage.getItem(VIEW_3D_STORAGE_KEY)).toBe('off');
    expect(storage.getItem(REDUCE_EFFECTS_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(SEANCE_STORAGE_KEY)).toBeNull();
    expect(createView3dStore(() => storage).read()).toBe(false);
    store.write(true);
    expect(storage.getItem('ghost-shift.view-3d')).toBe('on');
  });

  it('reads null for an invalid value', () => {
    for (const bad of ['', 'true', 'ON', '1']) {
      expect(
        createView3dStore(() =>
          fakeStorage({ [VIEW_3D_STORAGE_KEY]: bad }),
        ).read(),
      ).toBeNull();
    }
  });

  it('keeps the value in memory when storage throws on get, read or write', () => {
    const noStorage = createView3dStore(() => {
      throw new Error('denied');
    });
    expect(noStorage.read()).toBeNull();
    noStorage.write(false);
    expect(noStorage.read()).toBe(false);

    const bad = fakeStorage();
    bad.getItem = () => {
      throw new Error('read failed');
    };
    bad.setItem = () => {
      throw new Error('quota');
    };
    const store = createView3dStore(() => bad);
    expect(store.read()).toBeNull();
    expect(() => store.write(false)).not.toThrow();
    expect(store.read()).toBe(false);
  });
});

describe('createPageStore (Should 31.3)', () => {
  it('writes the page name under its own key and reads it back', () => {
    const storage = fakeStorage();
    const store = createPageStore(() => storage);
    expect(store.read()).toBeNull();
    for (const page of ['clues', 'accuse'] as const) {
      store.write(page);
      expect(storage.getItem('ghost-shift.notebook-page')).toBe(page);
      expect(createPageStore(() => storage).read()).toBe(page);
    }
    // An old Page name is nothing stored (room-simplification D13).
    for (const old of ['machines', 'witnesses'] as const) {
      storage.setItem('ghost-shift.notebook-page', old);
      expect(createPageStore(() => storage).read()).toBeNull();
    }
    expect(storage.getItem(SEANCE_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(UNDER_THE_HOOD_STORAGE_KEY)).toBeNull();
  });

  it('reads null for a value that is not a page', () => {
    for (const bad of ['', 'Machines', 'hood', 'on', '1', 'clues ']) {
      expect(
        createPageStore(() =>
          fakeStorage({ [NOTEBOOK_PAGE_STORAGE_KEY]: bad }),
        ).read(),
      ).toBeNull();
    }
  });

  it('keeps the page in memory when storage throws on get, read or write', () => {
    const noStorage = createPageStore(() => {
      throw new Error('denied');
    });
    expect(noStorage.read()).toBeNull();
    noStorage.write('clues');
    expect(noStorage.read()).toBe('clues');

    const bad = fakeStorage();
    bad.getItem = () => {
      throw new Error('read failed');
    };
    bad.setItem = () => {
      throw new Error('quota');
    };
    const store = createPageStore(() => bad);
    expect(store.read()).toBeNull();
    expect(() => store.write('accuse')).not.toThrow();
    expect(store.read()).toBe('accuse');
  });
});

describe('createUnderTheHoodStore (Should 31.3)', () => {
  it('uses its own key, apart from the other preferences', () => {
    const storage = fakeStorage();
    const store = createUnderTheHoodStore(() => storage);
    expect(store.read()).toBeNull();
    store.write(true);
    expect(storage.getItem('ghost-shift.under-the-hood')).toBe('on');
    expect(storage.getItem(VIEW_3D_STORAGE_KEY)).toBeNull();
    expect(createUnderTheHoodStore(() => storage).read()).toBe(true);
    store.write(false);
    expect(storage.getItem(UNDER_THE_HOOD_STORAGE_KEY)).toBe('off');
  });

  it('reads null for an invalid value', () => {
    for (const bad of ['', 'true', 'ON', '1']) {
      expect(
        createUnderTheHoodStore(() =>
          fakeStorage({ [UNDER_THE_HOOD_STORAGE_KEY]: bad }),
        ).read(),
      ).toBeNull();
    }
  });

  it('keeps the value in memory when storage throws on get, read or write', () => {
    const noStorage = createUnderTheHoodStore(() => {
      throw new Error('denied');
    });
    expect(noStorage.read()).toBeNull();
    noStorage.write(true);
    expect(noStorage.read()).toBe(true);

    const bad = fakeStorage();
    bad.getItem = () => {
      throw new Error('read failed');
    };
    bad.setItem = () => {
      throw new Error('quota');
    };
    const store = createUnderTheHoodStore(() => bad);
    expect(store.read()).toBeNull();
    expect(() => store.write(true)).not.toThrow();
    expect(store.read()).toBe(true);
  });
});
