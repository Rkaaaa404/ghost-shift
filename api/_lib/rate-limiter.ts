/**
 * Best-effort limiter. Counters live in memory: they reset on a cold start and
 * are not shared between serverless instances, so the real daily total is the
 * cap times the number of live instances. A durable store can implement
 * `CounterStore` later. Client identities are used only as in-memory map keys;
 * they are never logged or persisted.
 */
import type { ServerConfig } from './config';

export interface CounterItem {
  key: string;
  limit: number;
  expiresAtMs: number;
}

export interface CounterStore {
  /**
   * Increments every key whose count is below its limit, only if all are.
   * Returns false, changing nothing, otherwise.
   */
  tryIncrement(items: readonly CounterItem[], nowMs: number): boolean;
}

interface Counter {
  count: number;
  expiresAtMs: number;
}

/** Fails closed: when the store is full after pruning, new keys are refused. */
export function createMemoryStore(maxKeys = 10_000): CounterStore {
  const counters = new Map<string, Counter>();
  return {
    tryIncrement(items, nowMs) {
      for (const [key, counter] of counters) {
        if (counter.expiresAtMs <= nowMs) counters.delete(key);
      }
      let newKeys = 0;
      for (const item of items) {
        const current = counters.get(item.key);
        if ((current?.count ?? 0) >= item.limit) return false;
        if (current === undefined) newKeys += 1;
      }
      if (counters.size + newKeys > maxKeys) return false;
      for (const item of items) {
        const current = counters.get(item.key);
        if (current === undefined) {
          counters.set(item.key, { count: 1, expiresAtMs: item.expiresAtMs });
        } else {
          current.count += 1;
        }
      }
      return true;
    },
  };
}

export interface RateLimiter {
  acquire(clientId: string | undefined): boolean;
}

const DAY_MS = 86_400_000;
const ANONYMOUS = 'anonymous';

export function createRateLimiter(
  store: CounterStore,
  cfg: Pick<ServerConfig, 'dailyCap' | 'clientMax' | 'clientWindowS'>,
  now: () => number,
): RateLimiter {
  return {
    acquire(clientId) {
      const nowMs = now();
      const dayStart = Math.floor(nowMs / DAY_MS) * DAY_MS;
      const day = new Date(dayStart).toISOString().slice(0, 10);
      const windowMs = cfg.clientWindowS * 1000;
      const windowIndex = Math.floor(nowMs / windowMs);
      const id = clientId === undefined || clientId === '' ? ANONYMOUS : clientId;
      return store.tryIncrement(
        [
          {
            key: `day:${day}`,
            limit: cfg.dailyCap,
            expiresAtMs: dayStart + DAY_MS,
          },
          {
            key: `client:${id}:${windowIndex}`,
            limit: cfg.clientMax,
            expiresAtMs: (windowIndex + 1) * windowMs,
          },
        ],
        nowMs,
      );
    },
  };
}
