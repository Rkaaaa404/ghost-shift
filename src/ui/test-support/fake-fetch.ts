/** How a scripted `fetch` answers one call. */
export type FetchScript =
  | {
      kind: 'reply';
      status: number;
      headers?: Readonly<Record<string, string>>;
      /** A string is sent as is; anything else is sent as JSON. */
      body?: unknown;
    }
  | { kind: 'throw' }
  /** Never answers, and rejects only when the request is aborted. */
  | { kind: 'hang' }
  /** Never answers and ignores the abort signal. */
  | { kind: 'hang-deaf' };

export interface FetchCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
  signal: AbortSignal | undefined;
}

export type FakeFetch = typeof fetch & {
  readonly calls: readonly FetchCall[];
};

function headersOf(init: RequestInit | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  const h = init?.headers;
  if (h === undefined) return out;
  new Headers(h).forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

/**
 * A `fetch` that follows a script: one entry per call, the last entry repeats.
 * Every call is recorded, so a test can assert on the URL, method and body.
 */
export function createFakeFetch(...script: readonly FetchScript[]): FakeFetch {
  const calls: FetchCall[] = [];
  const fake = (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const n = calls.length;
    const step = script[Math.min(n, script.length - 1)] ?? { kind: 'throw' };
    calls.push({
      url: String(input),
      method: init?.method ?? 'GET',
      headers: headersOf(init),
      body: typeof init?.body === 'string' ? init.body : undefined,
      signal: init?.signal ?? undefined,
    });
    switch (step.kind) {
      case 'throw':
        return Promise.reject(new TypeError('network error'));
      case 'hang-deaf':
        return new Promise<Response>(() => undefined);
      case 'hang':
        return new Promise<Response>((_, reject) => {
          const signal = init?.signal;
          if (signal?.aborted)
            reject(new DOMException('aborted', 'AbortError'));
          signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        });
      case 'reply': {
        const raw =
          step.body === undefined
            ? ''
            : typeof step.body === 'string'
              ? step.body
              : JSON.stringify(step.body);
        return Promise.resolve(
          new Response(raw, {
            status: step.status,
            headers: step.headers ?? { 'Content-Type': 'application/json' },
          }),
        );
      }
    }
  };
  return Object.assign(fake, {
    get calls(): readonly FetchCall[] {
      return calls;
    },
  }) as unknown as FakeFetch;
}
