import { createHash } from 'node:crypto';
import { renameSync, writeFileSync } from 'node:fs';
import { serializeLedger } from '../../src/sim';
import type { EvidenceLedger, Witness } from '../../src/sim';
import type { CaseConfig } from '../../src/engine/case-config';
import {
  CURRENT_PROMPT_VERSION,
  renderPrompt,
} from '../../src/engine/narrator/prompts';
import { buildNarratorInput } from '../../src/engine/narrator/input-builder';
import {
  CACHEABLE_INTENTS,
  QUESTION_INTENTS,
} from '../../src/engine/narrator/intents';
import type { QuestionIntent } from '../../src/engine/narrator/intents';
import type { NarratorResponse } from '../../src/engine/narrator/schema';
import { validateResponse } from '../../src/engine/narrator/validator';
import type {
  ValidationCheck,
  ValidationContext,
} from '../../src/engine/narrator/validator';
import type { NarratorProvider } from '../../src/engine/narrator/providers/provider';
import type { NarratorInput } from '../../src/engine/narrator/types';
import { WITNESSES } from '../../src/engine/witnesses';

/** Same bound `narrate()` uses before it skips the live tier. */
const MAX_PROMPT_CHARS = 15_000;

export interface BuildOptions {
  provider: NarratorProvider;
  ledger: EvidenceLedger;
  config: CaseConfig;
  outPath: string;
  /** Default: twice the number of keys. */
  maxCalls?: number;
  /** Default: 4. */
  concurrency?: number;
  /** Per-call abort timeout. Default 20 000 ms. */
  attemptTimeoutMs?: number;
  log?: (line: string) => void;
}

export interface BuildSummary {
  status: 'ok' | 'over-max-calls' | 'budget-exhausted';
  keys: number;
  groups: number;
  plannedCalls: number;
  calls: number;
  acceptedKeys: number;
  skippedKeys: string[];
  rejectionsByCheck: Record<ValidationCheck, number>;
  providerErrors: number;
  model: string;
  promptVersion: string;
  wrote: boolean;
}

interface CacheKey {
  witness: Witness;
  bucketStart: number;
  intent: QuestionIntent;
}

interface Group {
  keys: CacheKey[];
  input: NarratorInput;
}

const keyName = (k: CacheKey): string =>
  `${k.witness}|${k.bucketStart}|${k.intent}`;

/** Witness x bucket x cacheable intent, grouped by equal Narrator_Input (ignoring cursorTime). */
export function planGroups(
  ledger: EvidenceLedger,
  config: CaseConfig,
): { groups: Group[]; keys: number } {
  const groups = new Map<string, Group>();
  let keys = 0;
  for (const witness of WITNESSES) {
    for (const bucketStart of config.bucketStarts) {
      for (const intent of CACHEABLE_INTENTS) {
        const built = buildNarratorInput(
          ledger,
          config,
          {
            caseId: config.caseId,
            witness,
            cursor: bucketStart,
            pins: [],
            question: { intent },
            verdict: null,
          },
          CURRENT_PROMPT_VERSION,
        );
        if (!built.ok) throw new Error('Cannot build a Narrator_Input.');
        if (built.value.evidence.length === 0) continue; // silent witness
        keys++;
        const signature = JSON.stringify({ ...built.value, cursorTime: '' });
        const group = groups.get(signature);
        const key: CacheKey = { witness, bucketStart, intent };
        if (group === undefined) {
          groups.set(signature, { keys: [key], input: built.value });
        } else {
          group.keys.push(key);
        }
      }
    }
  }
  return { groups: [...groups.values()], keys };
}

/** Req 6.6 conditions for one key: cursor = bucketStart, no pins, no verdict. */
function validAtEveryKey(
  raw: string,
  group: Group,
  ledger: EvidenceLedger,
):
  | { ok: true; response: NarratorResponse }
  | { ok: false; checks: ValidationCheck[] } {
  let response: NarratorResponse | undefined;
  const checks = new Set<ValidationCheck>();
  for (const key of group.keys) {
    const ctx: ValidationContext = {
      ledger,
      cursor: key.bucketStart,
      witness: key.witness,
      pins: new Set(),
      supportedState: false,
    };
    const v = validateResponse(raw, ctx);
    if (v.ok) response = v.response;
    else for (const f of v.failures) checks.add(f.check);
  }
  if (checks.size > 0 || response === undefined) {
    return { ok: false, checks: [...checks].sort((a, b) => a - b) };
  }
  return { ok: true, response };
}

function emptyRejections(): Record<ValidationCheck, number> {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
}

export function formatSummary(s: BuildSummary): string {
  const rej = (Object.keys(s.rejectionsByCheck) as unknown as ValidationCheck[])
    .map((c) => `check ${c}: ${s.rejectionsByCheck[c]}`)
    .join(', ');
  return [
    `status: ${s.status}`,
    `keys: ${s.keys}, groups: ${s.groups}`,
    `calls: ${s.calls} (planned ${s.plannedCalls})`,
    `accepted keys: ${s.acceptedKeys}`,
    `skipped keys: ${s.skippedKeys.length}${s.skippedKeys.length > 0 ? ` -> ${s.skippedKeys.join(', ')}` : ''}`,
    `rejections: ${rej}; provider errors: ${s.providerErrors}`,
    `model: ${s.model}`,
    `prompt version: ${s.promptVersion}`,
    `wrote file: ${s.wrote ? 'yes' : 'no'}`,
  ].join('\n');
}

/**
 * Builds the testimony cache with the given provider. The file is replaced only
 * after the whole run finishes within the call budget; it holds metadata and
 * validated responses only.
 */
export async function buildTestimonyCache(
  opts: BuildOptions,
): Promise<BuildSummary> {
  const { provider, ledger, config } = opts;
  const log = opts.log ?? ((): void => undefined);
  const { groups, keys } = planGroups(ledger, config);
  const maxCalls = opts.maxCalls ?? keys * 2;
  const concurrency = Math.max(1, opts.concurrency ?? 4);
  const timeoutMs = opts.attemptTimeoutMs ?? 20_000;

  const summary: BuildSummary = {
    status: 'ok',
    keys,
    groups: groups.length,
    plannedCalls: groups.length,
    calls: 0,
    acceptedKeys: 0,
    skippedKeys: [],
    rejectionsByCheck: emptyRejections(),
    providerErrors: 0,
    model: provider.model,
    promptVersion: CURRENT_PROMPT_VERSION,
    wrote: false,
  };
  log(
    `planned calls = ${summary.plannedCalls} (keys ${keys}, max ${maxCalls})`,
  );
  if (summary.plannedCalls > maxCalls) {
    summary.status = 'over-max-calls';
    return summary;
  }

  const accepted = new Map<
    string,
    { key: CacheKey; response: NarratorResponse }
  >();
  const skipped: CacheKey[] = [];
  let exhausted = false;

  const attempt = async (input: NarratorInput): Promise<string | undefined> => {
    if (summary.calls >= maxCalls) {
      exhausted = true;
      return undefined;
    }
    summary.calls++;
    const prompt = renderPrompt(input);
    if (prompt.system.length + prompt.user.length > MAX_PROMPT_CHARS) {
      summary.providerErrors++;
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await provider.generate(prompt, controller.signal);
    } catch {
      summary.providerErrors++;
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  };

  const runGroup = async (group: Group): Promise<void> => {
    let input = group.input;
    for (let n = 1; n <= 2; n++) {
      const raw = await attempt(input);
      if (exhausted) break;
      if (raw !== undefined) {
        const v = validAtEveryKey(raw, group, ledger);
        if (v.ok) {
          for (const key of group.keys) {
            accepted.set(keyName(key), { key, response: v.response });
          }
          return;
        }
        for (const c of v.checks) summary.rejectionsByCheck[c]++;
        input = { ...input, previousRejection: v.checks };
      }
    }
    skipped.push(...group.keys);
  };

  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < groups.length && !exhausted) {
      const group = groups[next++] as Group;
      await runGroup(group);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(concurrency, groups.length) }, worker),
  );

  summary.acceptedKeys = accepted.size;
  summary.skippedKeys = skipped.map(keyName).sort();
  if (exhausted) {
    summary.status = 'budget-exhausted';
    return summary;
  }

  const entries = [...accepted.values()]
    .sort(
      (a, b) =>
        WITNESSES.indexOf(a.key.witness) - WITNESSES.indexOf(b.key.witness) ||
        a.key.bucketStart - b.key.bucketStart ||
        QUESTION_INTENTS.indexOf(a.key.intent) -
          QUESTION_INTENTS.indexOf(b.key.intent),
    )
    .map(({ key, response }) => ({
      witness: key.witness,
      bucketStart: key.bucketStart,
      intent: key.intent,
      response: {
        claims: response.claims.map((c) => ({
          text: c.text,
          evidence_ids: [...c.evidence_ids],
        })),
        unsupported: response.unsupported,
      },
    }));
  const file = {
    schemaVersion: 1,
    caseId: config.caseId,
    seed: config.defaultSeed,
    ledgerDigest: createHash('sha256')
      .update(serializeLedger(ledger))
      .digest('hex'),
    promptVersion: CURRENT_PROMPT_VERSION,
    model: provider.model,
    entries,
  };
  const tmp = `${opts.outPath}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(file, null, 2)}\n`, 'utf8');
  renameSync(tmp, opts.outPath);
  summary.wrote = true;
  return summary;
}
