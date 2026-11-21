import { describe, expect, it, vi } from 'vitest';
import { GET } from './narrate';

describe('api/narrate GET probe', () => {
  it('answers 405 with a JSON body and makes no provider call', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const res = await GET(new Request('http://localhost/api/narrate'));
      expect(res.status).toBe(405);
      expect(res.headers.get('content-type')).toMatch(/^application\/json/);
      expect(await res.json()).toEqual({ error: 'Method not allowed' });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
      log.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});
