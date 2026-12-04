import type { CaseId } from '../scenario/case-id';
import type {
  EvidenceEntry,
  WireTapRecord,
} from '../historian/evidence';

/** Messages the main thread sends to the PLC worker. */
export type WorkerRequest =
  | { type: 'load'; caseId: CaseId; seed: number }
  | { type: 'fc03'; t: number; frame: Uint8Array };

/** Messages the PLC worker sends back. */
export type WorkerResponse =
  | { type: 'loaded'; entries: EvidenceEntry[]; wireTap: WireTapRecord[] }
  | { type: 'fc03'; t: number; frame: Uint8Array | null }
  | { type: 'error'; message: string };
