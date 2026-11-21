import { describe, expect, it } from 'vitest';
import { SEANCE_STORAGE_KEY } from './constants';
import { createPreferenceStore } from './storage';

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
