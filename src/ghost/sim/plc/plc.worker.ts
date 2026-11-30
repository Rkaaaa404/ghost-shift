/// <reference lib="webworker" />
import { createWorkerHandler } from './worker-handler';
import type { WorkerRequest, WorkerResponse } from './worker-protocol';

const handle = createWorkerHandler();

self.onmessage = (event: MessageEvent<WorkerRequest>): void => {
  const response: WorkerResponse = handle(event.data);
  self.postMessage(response);
};
