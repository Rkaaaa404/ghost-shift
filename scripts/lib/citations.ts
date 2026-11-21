import type { EvidenceLedger, Witness } from '../../src/sim';

/**
 * Independent Citation_Violation computation (validator checks 1-3). It does
 * not import the validator, so a bug there cannot hide a violation here.
 */
export interface CitationViolation {
  /** 1 uncited, 2 unknown or future ID, 3 another witness's unpinned ID. */
  check: 1 | 2 | 3;
  claimIndex: number;
  id?: string;
}

export interface CitationContext {
  ledger: EvidenceLedger;
  cursor: number;
  witness: Witness;
  pins: ReadonlySet<string>;
}

const ID_IN_TEXT = /\bEV-[A-Z]+(?:-[A-Z0-9]+)+\b/g;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * `output` is a raw provider string or an already parsed value. Output that
 * does not parse, or has no claims array, yields no citation violation (it is
 * a format failure, not a citation failure).
 */
export function citationViolations(
  output: unknown,
  ctx: CitationContext,
): CitationViolation[] {
  let value: unknown = output;
  if (typeof output === 'string') {
    try {
      value = JSON.parse(output);
    } catch {
      return [];
    }
  }
  if (!isObject(value) || !Array.isArray(value.claims)) return [];

  const violations: CitationViolation[] = [];
  value.claims.forEach((claim: unknown, claimIndex) => {
    if (!isObject(claim)) return;
    const cited = Array.isArray(claim.evidence_ids)
      ? claim.evidence_ids.filter((x): x is string => typeof x === 'string')
      : [];
    if (cited.length === 0) violations.push({ check: 1, claimIndex });
    const inText =
      typeof claim.text === 'string'
        ? (claim.text.match(ID_IN_TEXT) ?? [])
        : [];
    for (const id of new Set([...cited, ...inText])) {
      const entry = ctx.ledger.byId(id);
      if (entry === undefined || entry.t > ctx.cursor) {
        violations.push({ check: 2, claimIndex, id });
      } else if (entry.witness !== ctx.witness && !ctx.pins.has(id)) {
        violations.push({ check: 3, claimIndex, id });
      }
    }
  });
  return violations;
}
