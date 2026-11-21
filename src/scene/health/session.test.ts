import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
});

describe('session flag', () => {
  it('is false at first', async () => {
    const s = await import('./session');
    expect(s.isSessionDisabled()).toBe(false);
  });

  it('is true after disableForSession and stays true', async () => {
    const s = await import('./session');
    s.disableForSession();
    expect(s.isSessionDisabled()).toBe(true);
    s.disableForSession();
    expect(s.isSessionDisabled()).toBe(true);
  });

  it('does not leak into a fresh module instance', async () => {
    const a = await import('./session');
    a.disableForSession();
    vi.resetModules();
    const b = await import('./session');
    expect(b.isSessionDisabled()).toBe(false);
  });
});
