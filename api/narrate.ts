import { handleNarrate } from './_lib/handler';

/** Host glue: the only host-specific code. Replace when a host is chosen. */
function hostClientId(request: Request): string | undefined {
  const first = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return first === undefined || first === '' ? undefined : first.slice(0, 64);
}

export async function POST(request: Request): Promise<Response> {
  return handleNarrate(request, {
    clientId: hostClientId(request),
    env: process.env,
  });
}

/**
 * Availability probe. Routed to the same handler, which rejects every
 * non-POST method with a JSON 405 before building the ledger or calling
 * the model, so the client can tell "function deployed" from "no route".
 */
export async function GET(request: Request): Promise<Response> {
  return POST(request);
}
