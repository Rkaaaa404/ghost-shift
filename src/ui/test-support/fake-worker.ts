import { createWorkerHandler } from '../../sim/plc/worker-handler';
import type { WorkerRequest, WorkerResponse } from '../../sim';

export type FakeWorkerMode =
  'ok' | 'error-reply' | 'onerror' | 'messageerror' | 'silent';

export type FakeWorker = Worker & {
  readonly posted: readonly unknown[];
  readonly terminated: boolean;
};

/**
 * A Worker-shaped fake around `createWorkerHandler`. Every message is
 * structured-cloned in both directions, like a real worker. Replies arrive
 * asynchronously, after the caller has assigned its handlers.
 */
export function createFakeWorker(mode: FakeWorkerMode = 'ok'): FakeWorker {
  const handler = createWorkerHandler();
  const posted: unknown[] = [];
  const listeners = new Set<(e: MessageEvent) => void>();
  const deliver = (reply: WorkerResponse): void => {
    const event = { data: structuredClone(reply) } as MessageEvent;
    fake.onmessage?.(event);
    for (const listener of [...listeners]) listener(event);
  };
  const fake = {
    onmessage: null as ((e: MessageEvent) => void) | null,
    onerror: null as ((e: ErrorEvent) => void) | null,
    onmessageerror: null as ((e: MessageEvent) => void) | null,
    terminated: false,
    posted,
    postMessage(message: WorkerRequest): void {
      posted.push(message);
      const request = structuredClone(message);
      void Promise.resolve().then(() => {
        if (fake.terminated) return;
        switch (mode) {
          case 'silent':
            return;
          case 'onerror':
            fake.onerror?.(new Event('error') as ErrorEvent);
            return;
          case 'messageerror':
            fake.onmessageerror?.(new Event('messageerror') as MessageEvent);
            return;
          case 'error-reply': {
            const reply: WorkerResponse = {
              type: 'error',
              message: 'scripted failure',
            };
            deliver(reply);
            return;
          }
          case 'ok': {
            deliver(handler(request));
            return;
          }
        }
      });
    },
    addEventListener(type: string, listener: (e: MessageEvent) => void): void {
      if (type === 'message') listeners.add(listener);
    },
    removeEventListener(
      type: string,
      listener: (e: MessageEvent) => void,
    ): void {
      if (type === 'message') listeners.delete(listener);
    },
    terminate(): void {
      fake.terminated = true;
    },
  };
  return fake as unknown as FakeWorker;
}
