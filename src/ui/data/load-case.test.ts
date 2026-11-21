import { afterEach, describe, expect, it, vi } from 'vitest';
import cacheJson from '../../data/cases/case-1/testimony-cache.json';
import { serializeLedger } from '../../sim';
import type { EvidenceLedger } from '../../sim';
import { WORKER_TIMEOUT_MS } from '../constants';
import { createFakeWorker } from '../test-support/fake-worker';
import type { FakeWorkerMode } from '../test-support/fake-worker';
import { defaultLedger } from '../test-support/ledgers';
import { loadCase } from './load-case';
import type { LoadDeps } from './load-case';

function makeDeps(
  overrides: Partial<LoadDeps> = {},
  mode: FakeWorkerMode = 'ok',
): LoadDeps {
  return {
    createWorker: () => createFakeWorker(mode),
    buildOnMainThread: () => defaultLedger(),
    importCache: () => Promise.resolve(cacheJson),
    afterPaint: () => Promise.resolve(),
    workerTimeoutMs: WORKER_TIMEOUT_MS,
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('loadCase: worker path', () => {
  it('builds a ledger byte-identical to the main-thread ledger (2.9)', async () => {
    const buildOnMainThread = vi.fn<() => EvidenceLedger>(() => {
      throw new Error('main thread must not run');
    });
    const data = await loadCase(makeDeps({ buildOnMainThread }));
    expect(buildOnMainThread).not.toHaveBeenCalled();
    expect(serializeLedger(data.ledger)).toBe(serializeLedger(defaultLedger()));
    expect(data.worker).toBeDefined();
  });

  it('builds the index once from the loaded ledger', async () => {
    const data = await loadCase(makeDeps());
    expect(data.index.sampleAt('SPD', 370)?.id).toBe('EV-SPD-015610');
  });

  it('posts one load request with the default seed', async () => {
    const worker = createFakeWorker('ok');
    await loadCase(makeDeps({ createWorker: () => worker }));
    expect(worker.posted).toEqual([
      { type: 'load', caseId: 'case-1', seed: 0x20261031 },
    ]);
  });
});

describe('loadCase: main-thread fallback (2.3)', () => {
  async function expectFallback(deps: LoadDeps): Promise<void> {
    const order: string[] = [];
    const base = deps.buildOnMainThread;
    const data = await loadCase({
      ...deps,
      afterPaint: () => {
        order.push('afterPaint');
        return Promise.resolve();
      },
      buildOnMainThread: () => {
        order.push('build');
        return base();
      },
    });
    expect(order).toEqual(['afterPaint', 'build']);
    expect(data.worker).toBeUndefined();
    expect(serializeLedger(data.ledger)).toBe(serializeLedger(defaultLedger()));
  }

  it('falls back when Worker is unavailable', async () => {
    await expectFallback(makeDeps({ createWorker: () => null }));
  });

  it('falls back when creating the worker throws', async () => {
    await expectFallback(
      makeDeps({
        createWorker: () => {
          throw new Error('no worker');
        },
      }),
    );
  });

  it('falls back on an error reply', async () => {
    await expectFallback(makeDeps({}, 'error-reply'));
  });

  it('falls back on a worker error event', async () => {
    await expectFallback(makeDeps({}, 'onerror'));
  });

  it('falls back on a message error event', async () => {
    await expectFallback(makeDeps({}, 'messageerror'));
  });

  it('falls back and terminates the worker after the timeout', async () => {
    vi.useFakeTimers();
    const worker = createFakeWorker('silent');
    const order: string[] = [];
    const promise = loadCase(
      makeDeps({
        createWorker: () => worker,
        afterPaint: () => {
          order.push('afterPaint');
          return Promise.resolve();
        },
        buildOnMainThread: () => {
          order.push('build');
          return defaultLedger();
        },
      }),
    );
    await vi.advanceTimersByTimeAsync(WORKER_TIMEOUT_MS - 1);
    expect(worker.terminated).toBe(false);
    expect(order).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    const data = await promise;
    expect(worker.terminated).toBe(true);
    expect(order).toEqual(['afterPaint', 'build']);
    expect(data.worker).toBeUndefined();
  });

  it('does not build on the main thread before the loading state has painted', async () => {
    let release: () => void = () => undefined;
    const painted = new Promise<void>((resolve) => {
      release = resolve;
    });
    const buildOnMainThread = vi.fn(() => defaultLedger());
    const promise = loadCase(
      makeDeps({
        createWorker: () => null,
        afterPaint: () => painted,
        buildOnMainThread,
      }),
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(buildOnMainThread).not.toHaveBeenCalled();
    release();
    await promise;
    expect(buildOnMainThread).toHaveBeenCalledTimes(1);
  });
});

describe('loadCase: failures (2.5)', () => {
  it('rejects when the worker and the main thread both fail', async () => {
    await expect(
      loadCase(
        makeDeps(
          {
            buildOnMainThread: () => {
              throw new Error('main thread failed');
            },
          },
          'error-reply',
        ),
      ),
    ).rejects.toThrow('main thread failed');
  });
});

describe('loadCase: testimony cache (2.6)', () => {
  it('parses the committed cache', async () => {
    const data = await loadCase(makeDeps());
    expect(data.cache).not.toBeNull();
    expect(data.cache?.caseId).toBe('case-1');
  });

  it('gives cache null when the import rejects', async () => {
    const data = await loadCase(
      makeDeps({ importCache: () => Promise.reject(new Error('missing')) }),
    );
    expect(data.cache).toBeNull();
    expect(data.ledger.entries.length).toBeGreaterThan(0);
  });

  it('gives cache null when the cache is invalid', async () => {
    const data = await loadCase(
      makeDeps({ importCache: () => Promise.resolve({ schemaVersion: 99 }) }),
    );
    expect(data.cache).toBeNull();
  });

  it('gives cache null when the import throws synchronously', async () => {
    const data = await loadCase(
      makeDeps({
        importCache: () => {
          throw new Error('boom');
        },
      }),
    );
    expect(data.cache).toBeNull();
  });
});
