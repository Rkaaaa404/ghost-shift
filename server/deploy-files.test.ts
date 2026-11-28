import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALLOWED_MODELS, readServerConfig } from '../api/_lib/config';
import type { LogRecord } from '../api/_lib/log';

// Requirement 12.2: the deploy files are checked without a VM, Caddy or systemd.

const read = (path: string): string =>
  readFileSync(new URL(`../deploy/${path}`, import.meta.url), 'utf8');

const caddyfile = read('Caddyfile');
const unit = read('ghost-shift.service');
const template = read('ghost-shift.env.template');

/** Parses `KEY=VALUE` lines. Comments and blank lines are skipped. */
function parseEnvTemplate(text: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    env[line.slice(0, eq)] = line.slice(eq + 1);
  }
  return env;
}

/** Splits an INI-style unit into sections of `Key=Value` lines. */
function unitSections(text: string): Record<string, string[]> {
  const sections: Record<string, string[]> = {};
  let current = '';
  for (const line of text.split('\n')) {
    const header = /^\[(\w+)\]$/.exec(line);
    if (header?.[1] !== undefined) {
      current = header[1];
      sections[current] = [];
    } else if (current !== '' && line.trim() !== '') {
      sections[current]?.push(line);
    }
  }
  return sections;
}

const hasTls = (text: string): boolean => /^\s*tls\b/m.test(text);
const hasKeyAssignment = (text: string): boolean =>
  /^\s*GEMINI_API_KEY\s*=/m.test(text);

describe('line endings (Requirement 3, 4, 5)', () => {
  it.each([
    ['Caddyfile', caddyfile],
    ['unit', unit],
    ['template', template],
  ])('%s has no carriage return', (_, text) => {
    expect(text.includes('\r')).toBe(false);
  });
});

describe('Caddyfile (Requirement 3)', () => {
  it('has one site block whose address is the GS_DOMAIN placeholder', () => {
    const blocks = caddyfile.match(/^\S.*\{$/gm) ?? [];
    expect(blocks).toEqual(['{$GS_DOMAIN} {']);
  });

  it('has no tls directive, so Caddy obtains its own certificate (3.1)', () => {
    expect(hasTls(caddyfile)).toBe(false);
  });

  it('proxies /api/* to 127.0.0.1:8787 with X-Forwarded-For set and keep-alive off (3.2)', () => {
    expect(caddyfile).toContain('handle /api/*');
    expect(caddyfile).toContain('reverse_proxy 127.0.0.1:8787');
    expect(caddyfile).toContain('header_up X-Forwarded-For {remote_host}');
    expect(caddyfile).toContain('keepalive off');
    expect(caddyfile).toContain('max_size 8KB');
  });

  it('serves static files from the release root with no SPA fallback (3.3)', () => {
    expect(caddyfile).toContain('root * /var/www/ghost-shift/dist');
    expect(caddyfile).toContain('file_server');
    expect(caddyfile).not.toContain('try_files');
  });

  it('compresses, and sets cache lifetimes for assets, index and models (3.4)', () => {
    expect(caddyfile).toContain('encode zstd gzip');
    expect(caddyfile).toContain('max-age=31536000, immutable');
    expect(caddyfile).toContain('"no-cache"');
    expect(caddyfile).toContain('max-age=3600');
  });

  it('sets nosniff and no-referrer, removes Server, and sets no HSTS (3.5, D9)', () => {
    expect(caddyfile).toContain('X-Content-Type-Options nosniff');
    expect(caddyfile).toContain('Referrer-Policy no-referrer');
    expect(caddyfile).toContain('-Server');
    expect(caddyfile).not.toContain('Strict-Transport-Security');
  });

  it('turns access logging off (3.6)', () => {
    expect(/^\s*log\b/m.test(caddyfile)).toBe(false);
  });

  it('holds no IP address other than loopback, and no e-mail address (3.7)', () => {
    const addresses = caddyfile.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g) ?? [];
    expect(addresses.every((a) => a === '127.0.0.1')).toBe(true);
    expect(/[\w.+-]+@[\w-]+\.[\w.-]+/.test(caddyfile)).toBe(false);
  });

  it('detects a tls directive in a copy, so the check above can fail', () => {
    const copy = caddyfile.replace(
      '{$GS_DOMAIN} {',
      '{$GS_DOMAIN} {\n\ttls internal',
    );
    expect(hasTls(copy)).toBe(true);
  });
});

describe('systemd unit (Requirement 4)', () => {
  const sections = unitSections(unit);
  const service = sections.Service ?? [];

  it('runs Node on server.mjs with the env file and production mode (4.1)', () => {
    expect(service).toContain(
      'ExecStart=/usr/local/bin/node --max-old-space-size=256 /opt/ghost-shift/server.mjs',
    );
    expect(service).toContain('EnvironmentFile=/etc/ghost-shift/env');
    expect(service).toContain('Environment=NODE_ENV=production');
    expect(sections.Install).toContain('WantedBy=multi-user.target');
  });

  it('has the hardening directives and no MemoryDenyWriteExecute (4.2)', () => {
    for (const line of [
      'DynamicUser=yes',
      'NoNewPrivileges=yes',
      'ProtectSystem=strict',
      'ProtectHome=yes',
      'PrivateTmp=yes',
      'PrivateDevices=yes',
      'CapabilityBoundingSet=',
      'RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX',
      'MemoryMax=512M',
    ]) {
      expect(service).toContain(line);
    }
    expect(unit).not.toContain('MemoryDenyWriteExecute');
  });

  it('restarts on failure, with the start limit in [Unit] (4.3, D8)', () => {
    expect(service).toContain('Restart=on-failure');
    expect(service).toContain('RestartSec=5');
    expect(sections.Unit).toContain('StartLimitIntervalSec=300');
    expect(sections.Unit).toContain('StartLimitBurst=5');
  });

  it('holds no GEMINI_ or NARRATE_ text (4.4)', () => {
    expect(unit).not.toMatch(/GEMINI_|NARRATE_/);
  });
});

describe('env template (Requirement 5.2, 8.1)', () => {
  const env = parseEnvTemplate(template);

  it('lists every setting except the key', () => {
    for (const name of [
      'HOST',
      'PORT',
      'NARRATE_LIVE',
      'GEMINI_MODEL',
      'NARRATE_DAILY_CAP',
      'NARRATE_CLIENT_MAX',
      'NARRATE_CLIENT_WINDOW_S',
      'NARRATE_ATTEMPT_TIMEOUT_MS',
    ]) {
      expect(env).toHaveProperty(name);
    }
    expect(hasKeyAssignment(template)).toBe(false);
  });

  it('detects a key assignment in a copy, so the check above can fail', () => {
    expect(hasKeyAssignment(`${template}GEMINI_API_KEY=x\n`)).toBe(true);
  });

  it('reads as live config with the approved limits (Q3)', () => {
    const logged: LogRecord[] = [];
    const config = readServerConfig(env, (record) => logged.push(record));
    expect(logged.filter((r) => r.evt === 'config-invalid')).toEqual([]);
    expect(config.live).toBe(true);
    expect(ALLOWED_MODELS).toContain(config.model);
    expect(config.dailyCap).toBe(150);
    expect(config.clientMax).toBe(4);
    expect(config.clientWindowS).toBe(3600);
  });
});
