import type { RegisterBlock } from '../modbus/frames';
import { serveFc03 } from '../modbus/server';
import { getCaseScript } from '../scenario/registry';
import { runCase } from '../scenario/run-case';
import type { WorkerRequest, WorkerResponse } from './worker-protocol';

interface LoadedRun {
  windowEndT: number;
  /** Register snapshot per whole second, index = t. */
  snapshots: readonly RegisterBlock[];
}

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * Returns a message handler. It holds only the loaded run, so tests can call it
 * directly without a Worker.
 */
export function createWorkerHandler(): (msg: WorkerRequest) => WorkerResponse {
  let loaded: LoadedRun | null = null;

  return (msg) => {
    try {
      if (msg.type === 'load') {
        const run = runCase(msg.caseId, msg.seed);
        const windowEndT = getCaseScript(msg.caseId).windowEndT;
        const snapshots: RegisterBlock[] = [];
        for (const p of run.polls) {
          if (p.kind === 'window') snapshots[p.t] = p.registers;
        }
        loaded = { windowEndT, snapshots };
        return {
          type: 'loaded',
          entries: [...run.ledger.entries],
          wireTap: [...run.ledger.wireTap],
        };
      }

      if (loaded === null) {
        return { type: 'error', message: 'fc03 received before load' };
      }
      const { t } = msg;
      if (!Number.isFinite(t) || t < 0 || t > loaded.windowEndT) {
        return {
          type: 'error',
          message: `t=${t} is outside [0, ${loaded.windowEndT}]`,
        };
      }
      const registers = loaded.snapshots[Math.floor(t)];
      if (registers === undefined) {
        return { type: 'error', message: `no snapshot for t=${t}` };
      }
      return { type: 'fc03', t, frame: serveFc03(registers, msg.frame) };
    } catch (e) {
      return { type: 'error', message: messageOf(e) };
    }
  };
}
