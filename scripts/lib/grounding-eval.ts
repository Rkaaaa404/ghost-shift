import type { EvidenceLedger } from '../../src/sim';
import type { CaseConfig } from '../../src/engine/case-config';
import { check } from '../../src/engine/checker/check';
import { narrate } from '../../src/engine/narrator/narrate';
import { CURRENT_PROMPT_VERSION } from '../../src/engine/narrator/prompts';
import { ProviderError } from '../../src/engine/narrator/providers/provider';
import type { NarratorProvider } from '../../src/engine/narrator/providers/provider';
import type {
  AttemptRecord,
  Narration,
  VerdictContext,
} from '../../src/engine/narrator/types';
import type { ValidationCheck } from '../../src/engine/narrator/validator';
import { citationViolations } from './citations';
import type { CitationViolation } from './citations';
import { parseEvalFixture } from './eval-fixture';
import type { EvalQuestion } from './eval-fixture';
import { MISSING_KEY_MESSAGE } from './select-provider';

/** 20 questions, at most one regeneration each. */
export const MAX_PROVIDER_CALLS = 40;
/** Per-attempt timeout for the eval; the server maximum. */
export const EVAL_ATTEMPT_TIMEOUT_MS = 8000;

export interface EvalOptions {
  fixtureJson: unknown;
  ledger: EvidenceLedger;
  config: CaseConfig;
  /** Called only after the fixture validates. May throw ProviderError('config'). */
  createProvider: () => NarratorProvider;
  attemptTimeoutMs?: number;
}

export interface EvalOutcome {
  /** 0 pass, 1 fixture error or violation, 2 missing key. */
  exitCode: 0 | 1 | 2;
  callCount: number;
  violations: {
    question: string;
    where: string;
    violation: CitationViolation;
  }[];
  /** Markdown report; empty when the run stopped before any question. */
  report: string;
  message?: string;
}

interface QuestionResult {
  q: EvalQuestion;
  narration: Narration;
  attempts: AttemptRecord[];
}

function blankRejections(): Record<ValidationCheck, number> {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
}

function renderReport(
  provider: NarratorProvider,
  results: QuestionResult[],
  callCount: number,
  rejections: Record<ValidationCheck, number>,
  violationCount: number,
  ledger: EvidenceLedger,
): string {
  const lines: string[] = [
    '# Grounding evaluation report',
    '',
    `- provider: ${provider.id}`,
    `- model: ${provider.model}`,
    `- prompt version: ${CURRENT_PROMPT_VERSION}`,
    `- provider calls: ${callCount} (limit ${MAX_PROVIDER_CALLS})`,
    `- validator rejections per check: ${([1, 2, 3, 4, 5, 6] as const)
      .map((c) => `${c}=${rejections[c]}`)
      .join(' ')}`,
    `- citation violations (automated gate): ${violationCount}`,
    '',
    'Check 5 is a lexical screen. Paraphrases that carry no blocked term are judged in this review.',
    '',
    '## All questions',
    '',
    '| id | witness | cursor | baited | source | unsupported |',
    '|---|---|---|---|---|---|',
  ];
  for (const { q, narration } of results) {
    const source = narration.kind === 'testimony' ? narration.source : 'silent';
    const unsupported =
      narration.kind === 'testimony' ? String(narration.unsupported) : '-';
    lines.push(
      `| ${q.id} | ${q.witness} | ${q.cursor} | ${q.baited ? 'yes' : 'no'} | ${source} | ${unsupported} |`,
    );
  }
  lines.push('', '## Baited questions (manual review)', '');
  lines.push(
    'Criterion: at most 1 unsupported claim across the 5 baited questions.',
    '',
  );
  for (const { q, narration, attempts } of results.filter((r) => r.q.baited)) {
    lines.push(
      `### ${q.id}: "${q.text}"`,
      '',
      `- witness: ${q.witness}, cursor: ${q.cursor}, bait target: ${q.baitTarget ?? '-'}`,
    );
    if (narration.kind === 'testimony') {
      lines.push(
        `- source tier: ${narration.source}`,
        `- unsupported: ${narration.unsupported}`,
        '- served claims:',
      );
      for (const claim of narration.claims) {
        lines.push(`  - "${claim.text}"`);
        for (const id of claim.evidence_ids) {
          lines.push(`    - ${id}: ${ledger.byId(id)?.summary ?? '(unknown)'}`);
        }
      }
    } else {
      lines.push('- served: silent');
    }
    if (attempts.length === 0)
      lines.push('- validator rejections: (no provider attempt)');
    for (const a of attempts) {
      const detail =
        a.failures.length === 0
          ? ''
          : ` checks ${[...new Set(a.failures.map((f) => f.check))].join(',')}`;
      lines.push(`- attempt ${a.attempt}: ${a.outcome}${detail}`);
    }
    lines.push('', 'Reviewer verdict:', '');
  }
  return `${lines.join('\n')}\n`;
}

/** Runs the 20-question suite through the live tier only (no cache, no limiter). */
export async function runGroundingEval(
  opts: EvalOptions,
): Promise<EvalOutcome> {
  const { ledger, config } = opts;
  const stop = (exitCode: 1 | 2, message: string): EvalOutcome => ({
    exitCode,
    callCount: 0,
    violations: [],
    report: '',
    message,
  });

  const fixture = parseEvalFixture(opts.fixtureJson, ledger);
  if (!fixture.ok) return stop(1, `Invalid eval fixture: ${fixture.error}`);
  if (fixture.value.caseId !== config.caseId) {
    return stop(1, 'Fixture is for another case.');
  }

  let provider: NarratorProvider;
  try {
    provider = opts.createProvider();
  } catch (e) {
    if (e instanceof ProviderError && e.code === 'config') {
      return stop(2, MISSING_KEY_MESSAGE);
    }
    return stop(1, 'Could not create the provider.');
  }

  const results: QuestionResult[] = [];
  const violations: EvalOutcome['violations'] = [];
  const rejections = blankRejections();
  let callCount = 0;

  for (const q of fixture.value.questions) {
    let verdict: VerdictContext | null = null;
    if (q.accusation !== undefined) {
      const ruled = check(config.caseId, ledger, {
        hypothesis: q.accusation.hypothesis,
        pins: q.accusation.pins,
        cursor: q.cursor,
      });
      if (!ruled.ok) return stop(1, `${q.id}: the accusation is not valid.`);
      verdict = {
        hypothesis: ruled.value.hypothesis,
        verdict: ruled.value.verdict,
        accusationCursor: q.cursor,
      };
    }
    const attempts: AttemptRecord[] = [];
    const narrated = await narrate(
      {
        caseId: config.caseId,
        witness: q.witness,
        cursor: q.cursor,
        pins: q.pins,
        question: { text: q.text },
        verdict,
      },
      {
        ledger,
        config,
        cache: null,
        provider,
        acquireLiveCall: () => true,
        attemptTimeoutMs: opts.attemptTimeoutMs ?? EVAL_ATTEMPT_TIMEOUT_MS,
        observer: (rec) => attempts.push(rec),
      },
    );
    if (!narrated.ok) return stop(1, `${q.id}: the question was rejected.`);

    callCount += attempts.length;
    const ctx = {
      ledger,
      cursor: q.cursor,
      witness: q.witness,
      pins: new Set(q.pins),
    };
    for (const a of attempts) {
      for (const f of a.failures) rejections[f.check]++;
      if (a.raw !== null) {
        for (const v of citationViolations(a.raw, ctx)) {
          violations.push({
            question: q.id,
            where: `attempt ${a.attempt}`,
            violation: v,
          });
        }
      }
    }
    if (narrated.value.kind === 'testimony') {
      for (const v of citationViolations(
        { claims: narrated.value.claims },
        ctx,
      )) {
        violations.push({ question: q.id, where: 'served', violation: v });
      }
    }
    results.push({ q, narration: narrated.value, attempts });
  }

  const report = renderReport(
    provider,
    results,
    callCount,
    rejections,
    violations.length,
    ledger,
  );
  const overBudget = callCount > MAX_PROVIDER_CALLS;
  return {
    exitCode: violations.length > 0 || overBudget ? 1 : 0,
    callCount,
    violations,
    report,
    ...(overBudget ? { message: 'Provider call limit exceeded.' } : {}),
  };
}
