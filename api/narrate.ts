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
