import { effectiveVerdict, validateResponse } from '../../engine';
import type { NarrateRequest, Narration, NarrationSource } from '../../engine';
import type { EvidenceLedger } from '../../sim';
import type { LedgerIndex } from '../data/ledger-index';

export interface AcceptContext {
  ledger: EvidenceLedger;
  index: Pick<LedgerIndex, 'isSilent'>;
}

const SOURCES: readonly NarrationSource[] = ['live', 'cache', 'template'];

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Accepts a reply of the Live_Endpoint only when every clause of 11.4 holds,
 * and returns the Narration to show, or null. The displayed claims are the
 * validator's own parsed copy, never the raw reply (11.7).
 */
export function acceptLiveReply(
  json: unknown,
  request: Pick<NarrateRequest, 'witness' | 'cursor' | 'pins' | 'verdict'>,
  ctx: AcceptContext,
): Narration | null {
  if (!isObject(json)) return null;
  const { kind, witness, cursor } = json;
  if (witness !== request.witness || cursor !== request.cursor) return null;

  if (kind === 'silent') {
    return ctx.index.isSilent(request.witness, request.cursor)
      ? { kind: 'silent', witness: request.witness, cursor: request.cursor }
      : null;
  }
  if (kind !== 'testimony') return null;

  const source = json.source;
  if (!SOURCES.includes(source as NarrationSource)) return null;
  const supported = effectiveVerdict(request)?.verdict === 'supported';
  const checked = validateResponse(
    { claims: json.claims, unsupported: json.unsupported },
    {
      ledger: ctx.ledger,
      cursor: request.cursor,
      witness: request.witness,
      pins: new Set(request.pins),
      supportedState: supported,
    },
  );
  if (!checked.ok) return null;
  return {
    kind: 'testimony',
    witness: request.witness,
    cursor: request.cursor,
    claims: checked.response.claims,
    unsupported: checked.response.unsupported,
    source: source as NarrationSource,
  };
}
