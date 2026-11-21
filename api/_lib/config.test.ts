import { describe, expect, it } from 'vitest';
import { readServerConfig } from './config';
import type { LogRecord } from './log';

function read(env: Record<string, string | undefined>) {
  const logs: LogRecord[] = [];
  const config = readServerConfig(env, (r) => logs.push(r));
  return { config, logs };
}

describe('readServerConfig', () => {
  it('uses the documented defaults for an empty env', () => {
    const { config, logs } = read({});
    expect(config).toEqual({
      live: false,
      hasKey: false,
      model: 'gemini-3.6-flash',
      dailyCap: 8,
      clientMax: 4,
      clientWindowS: 3600,
      attemptTimeoutMs: 4000,
    });
    expect(logs).toEqual([]);
  });

  it('treats empty strings as unset without logging', () => {
    const { config, logs } = read({
      GEMINI_API_KEY: '',
      GEMINI_MODEL: '',
      NARRATE_LIVE: '',
      NARRATE_DAILY_CAP: '',
    });
    expect(config.dailyCap).toBe(8);
    expect(config.hasKey).toBe(false);
    expect(logs).toEqual([]);
  });

  it('applies each override', () => {
    const { config, logs } = read({
      GEMINI_API_KEY: 'present',
      GEMINI_MODEL: 'gemini-3.8-flash',
      NARRATE_LIVE: 'on',
      NARRATE_DAILY_CAP: '3',
      NARRATE_CLIENT_MAX: '2',
      NARRATE_CLIENT_WINDOW_S: '60',
      NARRATE_ATTEMPT_TIMEOUT_MS: '2500',
    });
    expect(config).toEqual({
      live: true,
      hasKey: true,
      model: 'gemini-3.8-flash',
      dailyCap: 3,
      clientMax: 2,
      clientWindowS: 60,
      attemptTimeoutMs: 2500,
    });
    expect(logs).toEqual([]);
  });

  it.each(['ON', 'On', 'true', '1', 'yes', ' on', 'off'])(
    'NARRATE_LIVE=%j does not enable live calls',
    (value) => {
      expect(read({ NARRATE_LIVE: value }).config.live).toBe(false);
    },
  );

  it('clamps the timeout to [1000, 8000]', () => {
    expect(read({ NARRATE_ATTEMPT_TIMEOUT_MS: '5' }).config.attemptTimeoutMs).toBe(
      1000,
    );
    expect(
      read({ NARRATE_ATTEMPT_TIMEOUT_MS: '60000' }).config.attemptTimeoutMs,
    ).toBe(8000);
  });

  it('falls back to defaults for invalid values and logs only the name', () => {
    const { config, logs } = read({
      GEMINI_MODEL: 'gemini-1.0-pro',
      NARRATE_DAILY_CAP: '-1',
      NARRATE_CLIENT_MAX: 'abc',
      NARRATE_CLIENT_WINDOW_S: '0',
      NARRATE_ATTEMPT_TIMEOUT_MS: '1.5',
    });
    expect(config.model).toBe('gemini-3.6-flash');
    expect(config.dailyCap).toBe(8);
    expect(config.clientMax).toBe(4);
    expect(config.clientWindowS).toBe(3600);
    expect(config.attemptTimeoutMs).toBe(4000);
    expect(logs.map((l) => (l.evt === 'config-invalid' ? l.name : l.evt))).toEqual(
      [
        'GEMINI_MODEL',
        'NARRATE_DAILY_CAP',
        'NARRATE_CLIENT_MAX',
        'NARRATE_CLIENT_WINDOW_S',
        'NARRATE_ATTEMPT_TIMEOUT_MS',
      ],
    );
    expect(JSON.stringify(logs)).not.toContain('gemini-1.0-pro');
  });

  it('never contains the key value', () => {
    const sentinel = 'AIza' + 'S'.repeat(35);
    const { config, logs } = read({
      GEMINI_API_KEY: sentinel,
      NARRATE_DAILY_CAP: sentinel,
    });
    expect(config.hasKey).toBe(true);
    expect(JSON.stringify(config)).not.toContain(sentinel);
    expect(JSON.stringify(logs)).not.toContain(sentinel);
    expect(Object.keys(config)).not.toContain('apiKey');
  });
});
