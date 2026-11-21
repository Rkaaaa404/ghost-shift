import { describe, expect, it } from 'vitest';
import { createMemoryStore, createRateLimiter } from './rate-limiter';

const CFG = { dailyCap: 8, clientMax: 4, clientWindowS: 3600 };
const T0 = Date.UTC(2026, 11, 5, 10, 0, 0);

function clock(start: number) {
  const state = { t: start };
  return { now: () => state.t, set: (t: number) => (state.t = t) };
}

describe('rate limiter', () => {
  it('stops the daily cap at 8 across clients and resets at 00:00 UTC', () => {
    const c = clock(T0);
    const limiter = createRateLimiter(createMemoryStore(), CFG, c.now);
    for (let i = 0; i < 8; i++) {
      expect(limiter.acquire(`client-${i}`), `call ${i + 1}`).toBe(true);
    }
    expect(limiter.acquire('client-new')).toBe(false);
    c.set(Date.UTC(2026, 11, 5, 23, 59, 59));
    expect(limiter.acquire('client-new')).toBe(false);
    c.set(Date.UTC(2026, 11, 6, 0, 0, 0));
    expect(limiter.acquire('client-new')).toBe(true);
  });

  it('limits one client per window and resets in the next window', () => {
    const c = clock(T0);
    const limiter = createRateLimiter(createMemoryStore(), CFG, c.now);
    for (let i = 0; i < 4; i++) expect(limiter.acquire('a')).toBe(true);
    expect(limiter.acquire('a')).toBe(false);
    expect(limiter.acquire('b')).toBe(true);
    c.set(T0 + 3600_000);
    expect(limiter.acquire('a')).toBe(true);
  });

  it('does not charge the daily cap when the client bucket is full', () => {
    const c = clock(T0);
    const limiter = createRateLimiter(
      createMemoryStore(),
      { dailyCap: 5, clientMax: 4, clientWindowS: 3600 },
      c.now,
    );
    for (let i = 0; i < 4; i++) expect(limiter.acquire('a')).toBe(true);
    for (let i = 0; i < 20; i++) expect(limiter.acquire('a')).toBe(false);
    // One daily call is left because the refusals consumed nothing.
    expect(limiter.acquire('b')).toBe(true);
    expect(limiter.acquire('c')).toBe(false);
  });

  it('shares one bucket among missing client IDs', () => {
    const c = clock(T0);
    const limiter = createRateLimiter(createMemoryStore(), CFG, c.now);
    for (let i = 0; i < 2; i++) expect(limiter.acquire(undefined)).toBe(true);
    for (let i = 0; i < 2; i++) expect(limiter.acquire('')).toBe(true);
    expect(limiter.acquire(undefined)).toBe(false);
    expect(limiter.acquire('real')).toBe(true);
  });

  it('fails closed when the store is full, and recovers after expiry', () => {
    const c = clock(T0);
    // Each acquire for a new client needs two keys (day + client).
    const store = createMemoryStore(3);
    const limiter = createRateLimiter(
      store,
      { dailyCap: 100, clientMax: 4, clientWindowS: 60 },
      c.now,
    );
    expect(limiter.acquire('a')).toBe(true); // day, client a  (2 keys)
    expect(limiter.acquire('b')).toBe(true); // client b        (3 keys)
    expect(limiter.acquire('c')).toBe(false); // would need a 4th key
    expect(limiter.acquire('a')).toBe(true); // existing keys still work
    c.set(T0 + 61_000); // client windows expired and pruned
    expect(limiter.acquire('c')).toBe(true);
  });
});
