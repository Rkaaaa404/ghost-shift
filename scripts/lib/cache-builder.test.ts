import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serializeLedger } from '../../src/sim';
import { CASE_1_ENGINE } from '../../src/engine/case-1';
import { parseTestimonyCache } from '../../src/engine/narrator/cache';
import { createFakeProvider } from '../../src/engine/narrator/providers/fake';
import { validateResponse } from '../../src/engine/narrator/validator';
import { defaultLedger } from '../../src/engine/test-support/ledgers';
import { buildTestimonyCache, planGroups } from './cache-builder';

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'ghost-cache-'));
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

const ledger = defaultLedger();
const config = CASE_1_ENGINE;

describe('buildTestimonyCache with the Fake provider', () => {
  it('plans 540 keys and writes a cache that passes Req 6.3, 6.6 and 6.7', async () => {
    expect(planGroups(ledger, config).keys).toBe(540);
    const out = join(dir, 'full.json');
    const lines: string[] = [];
    const summary = await buildTestimonyCache({
      provider: createFakeProvider(),
      ledger,
      config,
      outPath: out,
      log: (l) => lines.push(l),
    });
    expect(summary.status).toBe('ok');
    expect(summary.skippedKeys).toEqual([]);
    expect(summary.acceptedKeys).toBe(540);
    expect(summary.calls).toBe(summary.plannedCalls);
    expect(lines[0]).toContain(`planned calls = ${summary.plannedCalls}`);

    const text = readFileSync(out, 'utf8');
    const parsed = parseTestimonyCache(text);
    if (!parsed.ok) throw new Error(parsed.error.message);
    const cache = parsed.value;
    expect(cache.entries).toHaveLength(540);
    expect(cache.model).toBe('fake');
    expect(cache.seed).toBe(config.defaultSeed);
    expect(cache.ledgerDigest).toBe(
      createHash('sha256').update(serializeLedger(ledger)).digest('hex'),
    );
    for (const e of cache.entries) {
      const v = validateResponse(e.response, {
        ledger,
        cursor: e.bucketStart,
        witness: e.witness,
        pins: new Set(),
        supportedState: false,
      });
      expect(v.ok, `${e.witness}|${e.bucketStart}|${e.intent}`).toBe(true);
    }
    // No Night Watch entry in bucket 0 (silent).
    expect(
      cache.entries.some(
        (e) => e.witness === 'night-watch' && e.bucketStart === 0,
      ),
    ).toBe(false);
    // Req 9.7: no key pattern, prompt text or environment values.
    expect(text).not.toMatch(/AIza[0-9A-Za-z_-]{35}/);
    expect(text).not.toContain('<case_data>');
    expect(text).not.toContain('GEMINI_');
  }, 60_000);

  it('writes the config case id and asks the narrator for that case', async () => {
    const other = { ...config, caseId: 'case-2' as const };
    const out = join(dir, 'case-id.json');
    const provider = createFakeProvider();
    const summary = await buildTestimonyCache({
      provider,
      ledger,
      config: other,
      outPath: out,
      log: () => undefined,
    });
    expect(summary.status).toBe('ok');
    expect(summary.acceptedKeys).toBe(540);
    const written = JSON.parse(readFileSync(out, 'utf8')) as { caseId: string };
    expect(written.caseId).toBe(other.caseId);
  }, 60_000);

  it('skips and lists the keys of a group that is rejected twice', async () => {
    const out = join(dir, 'skip.json');
    const summary = await buildTestimonyCache({
      provider: createFakeProvider({
        script: [
          { kind: 'raw', text: 'not json' },
          { kind: 'raw', text: '{"claims":[]}' },
        ],
      }),
      ledger,
      config,
      outPath: out,
      concurrency: 1,
    });
    expect(summary.status).toBe('ok');
    expect(summary.skippedKeys.length).toBeGreaterThan(0);
    expect(summary.skippedKeys[0]).toMatch(/^[a-z-]+\|\d+\|[a-z]+$/);
    expect(summary.rejectionsByCheck[6]).toBe(2);
    expect(summary.calls).toBe(summary.plannedCalls + 1);
    const parsed = parseTestimonyCache(readFileSync(out, 'utf8'));
    if (!parsed.ok) throw new Error(parsed.error.message);
    const present = new Set(
      parsed.value.entries.map(
        (e) => `${e.witness}|${e.bucketStart}|${e.intent}`,
      ),
    );
    for (const k of summary.skippedKeys) expect(present.has(k)).toBe(false);
    expect(parsed.value.entries.length + summary.skippedKeys.length).toBe(540);
  }, 60_000);

  it('aborts without writing when planned calls exceed max calls', async () => {
    const out = join(dir, 'untouched.json');
    writeFileSync(out, 'ORIGINAL', 'utf8');
    const provider = createFakeProvider();
    const summary = await buildTestimonyCache({
      provider,
      ledger,
      config,
      outPath: out,
      maxCalls: 1,
    });
    expect(summary.status).toBe('over-max-calls');
    expect(summary.calls).toBe(0);
    expect(provider.inputs).toHaveLength(0);
    expect(readFileSync(out, 'utf8')).toBe('ORIGINAL');
  }, 60_000);

  it('does not replace the file when the call budget runs out mid-run', async () => {
    const out = join(dir, 'budget.json');
    writeFileSync(out, 'ORIGINAL', 'utf8');
    const groups = planGroups(ledger, config).groups.length;
    // Budget covers the plan, but one rejection needs a call beyond it.
    const summary = await buildTestimonyCache({
      provider: createFakeProvider({ script: [{ kind: 'raw', text: 'x' }] }),
      ledger,
      config,
      outPath: out,
      maxCalls: groups,
      concurrency: 1,
    });
    expect(summary.status).toBe('budget-exhausted');
    expect(summary.calls).toBe(groups);
    expect(readFileSync(out, 'utf8')).toBe('ORIGINAL');
  }, 60_000);
});

describe('build-testimony-cache CLI', () => {
  const tsx = join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');

  it('live without a key exits 2 before any call and prints no environment values', () => {
    const env = { ...process.env, GEMINI_API_KEY: '' };
    const r = spawnSync(
      process.execPath,
      [
        tsx,
        'scripts/build-testimony-cache.ts',
        `--out=${join(dir, 'no.json')}`,
      ],
      { env, encoding: 'utf8' },
    );
    expect(r.status).toBe(2);
    expect(r.stderr.trim()).toBe('GEMINI_API_KEY is not set.');
    expect(r.stdout).toBe('');
  }, 60_000);

  it('exits 1 when --max-calls is below the planned count', () => {
    const out = join(dir, 'cli.json');
    writeFileSync(out, 'ORIGINAL', 'utf8');
    const r = spawnSync(
      process.execPath,
      [
        tsx,
        'scripts/build-testimony-cache.ts',
        '--provider=fake',
        '--max-calls=1',
        `--out=${out}`,
      ],
      { env: { ...process.env, GEMINI_API_KEY: '' }, encoding: 'utf8' },
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('planned calls');
    expect(readFileSync(out, 'utf8')).toBe('ORIGINAL');
  }, 60_000);
});
