// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FailReason } from '../health/fail-reason';
import { loadLine3, peekLine3, type Line3Parts } from './line3';
import { useLine3 } from './use-line3';

vi.mock('./line3', () => ({
  loadLine3: vi.fn(),
  peekLine3: vi.fn(() => null),
}));

const parts = { drive: {} } as unknown as Line3Parts;

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.mocked(peekLine3).mockReturnValue(null);
});

/** A promise the test settles by hand, to control when the load finishes. */
function deferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
} {
  let resolve: (value: T) => void = () => undefined;
  let reject: (reason: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useLine3', () => {
  it('returns the already loaded parts at once and does not load again', () => {
    vi.mocked(peekLine3).mockReturnValue(parts);
    const onFail = vi.fn<(reason: FailReason) => void>();
    const { result } = renderHook(() => useLine3(onFail));
    expect(result.current).toBe(parts);
    expect(loadLine3).not.toHaveBeenCalled();
  });

  it('starts empty, then sets the parts once the load resolves', async () => {
    const load = deferred<Line3Parts>();
    vi.mocked(loadLine3).mockReturnValue(load.promise);
    const onFail = vi.fn<(reason: FailReason) => void>();
    const { result } = renderHook(() => useLine3(onFail));
    expect(result.current).toBeNull();
    await act(async () => {
      load.resolve(parts);
      await load.promise;
    });
    await waitFor(() => expect(result.current).toBe(parts));
    expect(onFail).not.toHaveBeenCalled();
  });

  it("reports 'asset-error' exactly once when the load rejects", async () => {
    const load = deferred<Line3Parts>();
    vi.mocked(loadLine3).mockReturnValue(load.promise);
    const onFail = vi.fn<(reason: FailReason) => void>();
    const { result } = renderHook(() => useLine3(onFail));
    await act(async () => {
      load.reject(new Error('network down'));
      await load.promise.catch(() => undefined);
    });
    await waitFor(() => expect(onFail).toHaveBeenCalledTimes(1));
    expect(onFail).toHaveBeenCalledWith('asset-error');
    expect(result.current).toBeNull();
  });

  it('reports nothing after unmount, for a resolved or a rejected load', async () => {
    const resolved = deferred<Line3Parts>();
    vi.mocked(loadLine3).mockReturnValueOnce(resolved.promise);
    const onFailA = vi.fn<(reason: FailReason) => void>();
    const a = renderHook(() => useLine3(onFailA));
    a.unmount();
    await act(async () => {
      resolved.resolve(parts);
      await resolved.promise;
    });
    expect(onFailA).not.toHaveBeenCalled();

    const rejected = deferred<Line3Parts>();
    vi.mocked(loadLine3).mockReturnValueOnce(rejected.promise);
    const onFailB = vi.fn<(reason: FailReason) => void>();
    const b = renderHook(() => useLine3(onFailB));
    b.unmount();
    await act(async () => {
      rejected.reject(new Error('late'));
      await rejected.promise.catch(() => undefined);
    });
    expect(onFailB).not.toHaveBeenCalled();
  });
});
