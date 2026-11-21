import type { EvidenceEntry, EvidenceLedger, Witness } from '../../sim';
import type { CoronerStep } from '../checker/types';
import { findBlockedTerm } from './blocked-terms';
import { allowedNumbers, extractNumberTokens } from './numbers';
import { parseNarratorResponse } from './schema';
import type { Claim, NarratorResponse } from './schema';
import type { ValidationFailure } from './validation-types';

export type { ValidationCheck, ValidationFailure } from './validation-types';

export interface ValidationContext {
  ledger: EvidenceLedger;
  cursor: number;
  witness: Witness;
  pins: ReadonlySet<string>;
  supportedState: boolean;
}

export type ValidationResult =
  | { ok: true; response: NarratorResponse }
  | { ok: false; failures: readonly ValidationFailure[] };

/** Context for a coroner's-report flavor sentence: the narrator speaks, not one witness. */
export type FlavorContext = Pick<
  ValidationContext,
  'ledger' | 'cursor' | 'supportedState'
>;

const ID_IN_TEXT = /\bEV-[A-Z]+(?:-[A-Z0-9]+)+\b/g;

function byClaimThenCheck(a: ValidationFailure, b: ValidationFailure): number {
  const ai = a.claimIndex ?? -1;
  const bi = b.claimIndex ?? -1;
  return ai !== bi ? ai - bi : a.check - b.check;
}

/**
 * Checks 1, 2, 4, 5 for one claim, plus check 3 through `ownership`.
 * `ownership` returns the IDs that violate the witness rule.
 */
function checkClaim(
  claim: Claim,
  index: number,
  ctx: FlavorContext,
  ownership: (visible: readonly EvidenceEntry[]) => string[],
): ValidationFailure[] {
  const failures: ValidationFailure[] = [];
  const add = (check: ValidationFailure['check'], token?: string): void => {
    failures.push(
      token === undefined
        ? { check, claimIndex: index }
        : { check, claimIndex: index, token },
    );
  };

  if (claim.evidence_ids.length === 0) add(1);

  const mentioned = [
    ...new Set([
      ...claim.evidence_ids,
      ...(claim.text.match(ID_IN_TEXT) ?? []),
    ]),
  ];
  const visible: EvidenceEntry[] = [];
  for (const id of mentioned) {
    const e = ctx.ledger.byId(id);
    if (e === undefined || e.t > ctx.cursor) add(2, id);
    else visible.push(e);
  }
  for (const id of ownership(visible)) add(3, id);

  const allowed = allowedNumbers(visible);
  for (const token of new Set(extractNumberTokens(claim.text))) {
    if (!allowed.has(token)) add(4, token);
  }

  if (!ctx.supportedState) {
    const term = findBlockedTerm(claim.text);
    if (term !== undefined) add(5, term);
  }
  return failures;
}

/** Runs checks 1-6. Pure and deterministic; shared by client, `narrate()`, the adapter and the scripts. */
export function validateResponse(
  raw: unknown,
  ctx: ValidationContext,
): ValidationResult {
  const parsed = parseNarratorResponse(raw);
  if (!parsed.ok) return { ok: false, failures: [parsed.error] };
  const response = parsed.value;
  const failures: ValidationFailure[] = [];
  response.claims.forEach((claim, i) => {
    failures.push(
      ...checkClaim(claim, i, ctx, (visible) =>
        visible
          .filter((e) => e.witness !== ctx.witness && !ctx.pins.has(e.id))
          .map((e) => e.id),
      ),
    );
  });
  if (failures.length > 0) {
    return { ok: false, failures: failures.sort(byClaimThenCheck) };
  }
  return { ok: true, response };
}

/**
 * Accepts a coroner's-report flavor sentence only if its IDs are a non-empty
 * subset of the step's evidence and checks 1, 2, 4, 5 and 6 pass at the
 * report cursor. The subset rule replaces check 3.
 */
export function validateFlavor(
  claim: unknown,
  step: Pick<CoronerStep, 'evidenceIds'>,
  ctx: FlavorContext,
): ValidationResult {
  const parsed = parseNarratorResponse({ claims: [claim], unsupported: false });
  if (!parsed.ok) return { ok: false, failures: [parsed.error] };
  const response = parsed.value;
  const only = response.claims[0] as Claim;
  const allowedIds = new Set<string>(step.evidenceIds);
  const failures = checkClaim(only, 0, ctx, (visible) =>
    visible.map((e) => e.id).filter((id) => !allowedIds.has(id)),
  );
  if (failures.length > 0) {
    return { ok: false, failures: failures.sort(byClaimThenCheck) };
  }
  return { ok: true, response };
}
