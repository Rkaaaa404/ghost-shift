import { describe, expect, it } from 'vitest';
import { ONBOARDING_STORAGE_KEY } from '../constants';
import type { GuideProgress } from '../state/state';
import { createOnboardingStore } from '../storage';
import { progressFromStorage, progressToStorage } from './guide';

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

const NOT_STARTED: GuideProgress = { kind: 'not-started' };

describe('Guide_Progress storage (16.8)', () => {
  it('uses the key ghost-shift.onboarding', () => {
    expect(ONBOARDING_STORAGE_KEY).toBe('ghost-shift.onboarding');
  });

  it('reads every valid value', () => {
    const cases: [string, GuideProgress][] = [
      ['step-1', { kind: 'step', step: 1 }],
      ['step-4', { kind: 'step', step: 4 }],
      ['step-7', { kind: 'step', step: 7 }],
      ['done', { kind: 'done' }],
      ['skipped', { kind: 'skipped' }],
    ];
    for (const [stored, expected] of cases) {
      const store = createOnboardingStore(() =>
        fakeStorage({ [ONBOARDING_STORAGE_KEY]: stored }),
      );
      expect(store.read()).toEqual(expected);
    }
  });

  it('reads nothing, or an invalid value, as not started', () => {
    expect(createOnboardingStore(() => fakeStorage()).read()).toEqual(
      NOT_STARTED,
    );
    for (const bad of [
      '',
      'step-0',
      'step-8',
      'step-',
      'Done',
      'on',
      '{}',
      '4',
    ]) {
      const store = createOnboardingStore(() =>
        fakeStorage({ [ONBOARDING_STORAGE_KEY]: bad }),
      );
      expect(store.read(), bad).toEqual(NOT_STARTED);
    }
  });

  it('writes the stored strings and reads them back', () => {
    const storage = fakeStorage();
    const store = createOnboardingStore(() => storage);
    store.write({ kind: 'step', step: 3 });
    expect(storage.getItem(ONBOARDING_STORAGE_KEY)).toBe('step-3');
    expect(createOnboardingStore(() => storage).read()).toEqual({
      kind: 'step',
      step: 3,
    });
    store.write({ kind: 'done' });
    expect(storage.getItem(ONBOARDING_STORAGE_KEY)).toBe('done');
    store.write({ kind: 'skipped' });
    expect(storage.getItem(ONBOARDING_STORAGE_KEY)).toBe('skipped');
  });

  it('keeps the value in memory when getting storage throws', () => {
    const store = createOnboardingStore(() => {
      throw new Error('no storage');
    });
    expect(store.read()).toEqual(NOT_STARTED);
    expect(() => store.write({ kind: 'step', step: 2 })).not.toThrow();
    expect(store.read()).toEqual({ kind: 'step', step: 2 });
  });

  it('keeps the value in memory when a read throws', () => {
    const storage = fakeStorage();
    storage.getItem = () => {
      throw new Error('denied');
    };
    const store = createOnboardingStore(() => storage);
    expect(store.read()).toEqual(NOT_STARTED);
    store.write({ kind: 'skipped' });
    expect(store.read()).toEqual({ kind: 'skipped' });
  });

  it('keeps the value in memory when a write throws', () => {
    const storage = fakeStorage();
    storage.setItem = () => {
      throw new Error('quota');
    };
    const store = createOnboardingStore(() => storage);
    expect(() => store.write({ kind: 'done' })).not.toThrow();
    expect(store.read()).toEqual({ kind: 'done' });
  });

  it('round-trips the codec', () => {
    const all: GuideProgress[] = [
      { kind: 'step', step: 1 },
      { kind: 'step', step: 2 },
      { kind: 'step', step: 3 },
      { kind: 'step', step: 4 },
      { kind: 'step', step: 5 },
      { kind: 'step', step: 6 },
      { kind: 'step', step: 7 },
      { kind: 'done' },
      { kind: 'skipped' },
    ];
    for (const p of all) {
      expect(progressFromStorage(progressToStorage(p))).toEqual(p);
    }
    expect(progressToStorage(NOT_STARTED)).toBeNull();
    expect(progressFromStorage(null)).toEqual(NOT_STARTED);
    expect(progressFromStorage(42)).toEqual(NOT_STARTED);
  });
});
