import { CASE_1_DEFAULT_SEED } from '../../data/cases/case-1/scenario';
import { parseTestimonyCache } from '../../engine';
import type { TestimonyCache } from '../../engine';
import { ledgerFromEntries } from '../../sim';
import type { EvidenceLedger, WorkerRequest, WorkerResponse } from '../../sim';
import { buildLedgerIndex } from './ledger-index';
import type { LedgerIndex } from './ledger-index';

export interface CaseData {
  ledger: EvidenceLedger;
  index: LedgerIndex;
  /** Null when the committed testimony cache is missing or invalid. */
  cache: TestimonyCache | null;
  /** The PLC worker, kept alive for the optional Modbus probe; absent after a fallback. */
  worker?: Worker;
}

export interface LoadDeps {
  /** Returns null when workers are unavailable. */
  createWorker: () => Worker | null;
  /** Builds the ledger on the main thread: `runCase('case-1', CASE_1_DEFAULT_SEED).ledger`. */
  buildOnMainThread: () => EvidenceLedger;
  /** Resolves the parsed JSON of `testimony-cache.json`. */
  importCache: () => Promise<unknown>;
  /** Resolves after the loading state has painted. */
  afterPaint: () => Promise<void>;
  workerTimeoutMs: number;
}

interface WorkerLedger {
  ledger: EvidenceLedger;
  worker: Worker;
}

/** Resolves a ledger from the worker, or null when the caller must fall back. */
function loadViaWorker(deps: LoadDeps): Promise<WorkerLedger | null> {
  let worker: Worker | null;
  try {
    worker = deps.createWorker();
  } catch {
    worker = null;
  }
  if (worker === null) return Promise.resolve(null);
  const w = worker;

  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => fail(), deps.workerTimeoutMs);

    function finish(value: WorkerLedger | null): void {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    }
    function fail(): void {
      if (settled) return;
      try {
        w.terminate();
      } catch {
        // Nothing to do: the worker is being abandoned.
      }
      finish(null);
    }

    w.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.type !== 'loaded') {
        fail();
        return;
      }
      try {
        finish({
          ledger: ledgerFromEntries(msg.entries, msg.wireTap),
          worker: w,
        });
      } catch {
        fail();
      }
    };
    w.onerror = () => fail();
    w.onmessageerror = () => fail();

    const request: WorkerRequest = {
      type: 'load',
      caseId: 'case-1',
      seed: CASE_1_DEFAULT_SEED,
    };
    try {
      w.postMessage(request);
    } catch {
      fail();
    }
  });
}

async function loadCache(deps: LoadDeps): Promise<TestimonyCache | null> {
  try {
    const parsed = parseTestimonyCache(await deps.importCache());
    return parsed.ok ? parsed.value : null;
  } catch {
    return null;
  }
}

/**
 * Loads the case: the testimony cache and the ledger start together. The
 * ledger comes from the PLC worker, or from the main thread after a failure
 * (once the loading state has painted). Rejects only when both ledger paths fail.
 */
export async function loadCase(deps: LoadDeps): Promise<CaseData> {
  const cachePromise = loadCache(deps);

  const fromWorker = await loadViaWorker(deps);
  let ledger: EvidenceLedger;
  let worker: Worker | undefined;
  if (fromWorker !== null) {
    ledger = fromWorker.ledger;
    worker = fromWorker.worker;
  } else {
    await deps.afterPaint();
    ledger = deps.buildOnMainThread();
  }

  const cache = await cachePromise;
  const data: CaseData = { ledger, index: buildLedgerIndex(ledger), cache };
  if (worker !== undefined) data.worker = worker;
  return data;
}
