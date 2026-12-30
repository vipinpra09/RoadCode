import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const listen = vi.fn();
  return {
    listen,
    createApp: vi.fn(() => ({ listen })),
    fetch: vi.fn(),
    httpServerHandler: vi.fn(),
  };
});

vi.mock('cloudflare:node', () => ({
  httpServerHandler: mocks.httpServerHandler,
}));

vi.mock('../src/app.js', () => ({ createApp: mocks.createApp }));
vi.mock('../src/config/env.js', () => ({ env: { port: 4000 } }));

const env = { AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) } };
const publicUrl = 'https://roadcode.xyz/api/v1/jobs';

describe('Worker response latency and cold startup', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mocks.listen.mockImplementation(() => undefined);
    mocks.httpServerHandler.mockImplementation(() => ({ fetch: mocks.fetch }));
    mocks.fetch.mockImplementation(async () => new Response('ok', { status: 200 }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does not replay stale origin timings or request IDs on a cache hit', async () => {
    const { default: worker } = await import('../src/worker.js');
    const match = vi.fn(
      async () =>
        new Response('cached content', {
          headers: {
            'Server-Timing': 'app;dur=279',
            'X-Response-Time': '279ms',
            'X-Request-Id': 'previous-request',
            'X-Edge-Cache': 'MISS',
            'Cache-Control': 'public, max-age=14400',
            'Content-Type': 'application/json',
          },
        }),
    );
    vi.stubGlobal('caches', { default: { match, put: vi.fn() } });
    vi.spyOn(Date, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(1012);
    const response = await worker.fetch(
      new Request(publicUrl, { headers: { 'X-Request-Id': 'current-request' } }),
      env,
      {},
    );

    expect(await response.text()).toBe('cached content');
    expect(response.headers.get('Server-Timing')).toBe('worker;dur=12, edge-cache;desc="HIT"');
    expect(response.headers.get('X-Response-Time')).toBe('12ms');
    expect(response.headers.get('X-Request-Id')).toBe('current-request');
    expect(response.headers.get('X-Edge-Cache')).toBe('HIT');
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=30, s-maxage=60');
    expect(response.headers.get('Content-Type')).toBe('application/json');
    expect(mocks.createApp).not.toHaveBeenCalled();
  });

  it('preserves live MISS timings but does not cache per-request headers', async () => {
    const { default: worker } = await import('../src/worker.js');
    const cachedResponses: Response[] = [];
    vi.stubGlobal('caches', {
      default: {
        match: vi.fn(async () => undefined),
        put: vi.fn(async (_key: Request, response: Response) => {
          cachedResponses.push(response);
        }),
      },
    });
    mocks.fetch.mockImplementation(
      async () =>
        new Response('fresh content', {
          headers: {
            'Server-Timing': 'app;dur=30',
            'X-Response-Time': '30ms',
            'X-Request-Id': 'origin-request',
            'Cache-Control': 'public, max-age=30',
            'Content-Type': 'application/json',
          },
        }),
    );
    const pending: Promise<unknown>[] = [];
    const response = await worker.fetch(new Request(publicUrl), env, {
      waitUntil: (promise) => pending.push(promise),
    });
    await Promise.all(pending);

    expect(response.headers.get('Server-Timing')).toMatch(
      /^app;dur=30, worker;dur=\d+, edge-cache;desc="MISS"$/,
    );
    expect(response.headers.get('X-Response-Time')).toBe('30ms');
    expect(response.headers.get('X-Request-Id')).toBe('origin-request');
    expect(response.headers.get('X-Edge-Cache')).toBe('MISS');
    expect(await response.text()).toBe('fresh content');
    expect(cachedResponses).toHaveLength(1);
    const stored = cachedResponses[0];
    for (const header of ['Server-Timing', 'X-Response-Time', 'X-Request-Id', 'X-Edge-Cache']) {
      expect(stored.headers.has(header)).toBe(false);
    }
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=30, s-maxage=60');
    expect(stored.headers.get('Cache-Control')).toBe('public, max-age=60');
    expect(stored.headers.get('Content-Type')).toBe('application/json');
    expect(await stored.text()).toBe('fresh content');
  });

  it('keeps jobs cache keys scoped to host and query and skips credentialed or CORS requests', async () => {
    const { default: worker } = await import('../src/worker.js');
    const entries = new Map<string, Response>();
    const match = vi.fn(async (key: Request) => entries.get(key.url)?.clone());
    const put = vi.fn(async (key: Request, response: Response) => {
      entries.set(key.url, response);
    });
    vi.stubGlobal('caches', { default: { match, put } });
    mocks.fetch.mockImplementation(async (request: Request) => {
      const origin = request.headers.get('Origin');
      const headers = new Headers({ Vary: 'Origin' });
      if (origin === 'https://allowed.example') headers.set('Access-Control-Allow-Origin', origin);
      return new Response(request.headers.get('Cookie') ?? request.url, { headers });
    });
    const pending: Promise<unknown>[] = [];
    const ctx = { waitUntil: (promise: Promise<unknown>) => pending.push(promise) };
    const filtered = `${publicUrl}?source=remoteok&search=a%2Bb`;
    const first = await worker.fetch(new Request(filtered), env, ctx);
    expect(first.headers.get('X-Edge-Cache')).toBe('MISS');
    await Promise.all(pending);
    expect(match.mock.calls[0][0].url).toBe(
      'https://roadcode.xyz/.roadcode-cache/v2/jobs?source=remoteok&search=a%2Bb',
    );
    const hit = await worker.fetch(new Request(filtered), env, ctx);
    expect(hit.headers.get('X-Edge-Cache')).toBe('HIT');
    expect(hit.headers.get('Cache-Control')).toBe(first.headers.get('Cache-Control'));
    for (const url of [publicUrl, filtered.replace('roadcode.xyz', 'preview.example')]) {
      expect((await worker.fetch(new Request(url), env, ctx)).headers.get('X-Edge-Cache')).toBe('MISS');
    }
    expect(match).toHaveBeenCalledTimes(4);
    expect(put).toHaveBeenCalledTimes(3);

    for (const headers of [
      { Cookie: 'test_user=a' }, { Cookie: 'test_user=b' }, { Authorization: 'Bearer test' },
      { Origin: 'https://allowed.example' }, { Origin: 'https://other.example' },
      { 'If-None-Match': '"old-representation"' }, { Range: 'bytes=0-10' },
    ] as HeadersInit[]) {
      const response = await worker.fetch(new Request(filtered, { headers }), env, ctx);
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
      expect(response.headers.get('X-Edge-Cache')).toBeNull();
      const requestHeaders = new Headers(headers);
      const origin = requestHeaders.get('Origin');
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe(
        origin === 'https://allowed.example' ? origin : null,
      );
      expect(response.headers.get('Vary')).toContain('Origin');
      expect(await response.text()).toBe(requestHeaders.get('Cookie') ?? filtered);
    }
    expect(match).toHaveBeenCalledTimes(4);
    expect(put).toHaveBeenCalledTimes(3);
  });

  it('bypasses previously cached public content after privacy and moderation changes', async () => {
    const { default: worker } = await import('../src/worker.js');
    const match = vi.fn(async () => new Response('obsolete public fixture'));
    const put = vi.fn();
    vi.stubGlobal('caches', { default: { match, put } });
    for (const [path, nextStatus] of [
      ['/api/v1/roadmaps/public', 200],
      ['/api/v1/roadmaps/public/11111111-1111-4111-8111-111111111111', 403],
      ['/api/v1/notes/public', 200],
      ['/api/v1/study-material/public/categories', 200],
      ['/api/v1/resources/public', 200],
      ['/api/v1/company-packs/public/companies', 200],
      ['/api/v1/company-packs/public/11111111-1111-4111-8111-111111111111/download', 404],
      ['/sitemap.xml', 200],
    ] as const) {
      const url = `https://roadcode.xyz${path}?page=2`;
      mocks.fetch.mockResolvedValueOnce(new Response('public fixture', {
        headers: { 'Cache-Control': 'public, max-age=14400' },
      }));
      const first = await worker.fetch(new Request(url), env, {});
      expect(first.headers.get('Cache-Control')).toBe('private, no-store');
      expect(await first.text()).toBe('public fixture');
      mocks.fetch.mockResolvedValueOnce(new Response('updated fixture', { status: nextStatus }));
      const next = await worker.fetch(new Request(url), env, {});
      expect(next.status).toBe(nextStatus);
      expect(next.headers.get('Cache-Control')).toBe('private, no-store');
      expect(await next.text()).toBe('updated fixture');
    }
    expect(match).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('never stores jobs with Set-Cookie, unrecognized Vary, or failure responses', async () => {
    const { default: worker } = await import('../src/worker.js');
    const match = vi.fn(async () => undefined);
    const put = vi.fn();
    vi.stubGlobal('caches', { default: { match, put } });
    mocks.fetch
      .mockResolvedValueOnce(new Response('fixture', { headers: { 'Set-Cookie': 'test_user=a' } }))
      .mockResolvedValueOnce(new Response('fixture', { headers: { Vary: 'Accept-Language' } }))
      .mockResolvedValueOnce(new Response('fixture', { status: 503 }));
    for (let i = 0; i < 3; i++) {
      const result = await worker.fetch(new Request(publicUrl), env, { waitUntil: vi.fn() });
      expect(result.headers.get('Cache-Control')).toBe('private, no-store');
    }
    expect(put).not.toHaveBeenCalled();
  });

  it('starts the internal HTTP server once for concurrent cold requests', async () => {
    const { default: worker } = await import('../src/worker.js');
    const responses = await Promise.all([
      worker.fetch(new Request('https://roadcode.xyz/health/live'), env, {}),
      worker.fetch(new Request('https://roadcode.xyz/health/ready'), env, {}),
      worker.fetch(new Request('https://roadcode.xyz/api/v1/auth/me'), env, {}),
    ]);
    expect(responses.map((response) => response.status)).toEqual([200, 200, 200]);
    expect(mocks.createApp).toHaveBeenCalledTimes(1);
    expect(mocks.listen).toHaveBeenCalledTimes(1);
    expect(mocks.httpServerHandler).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
  });

  it('retries a failed initialization on a later request', async () => {
    const { default: worker } = await import('../src/worker.js');
    mocks.listen.mockImplementationOnce(() => {
      throw new Error('test startup failure');
    });
    await expect(
      worker.fetch(new Request('https://roadcode.xyz/health/live'), env, {}),
    ).rejects.toThrow('test startup failure');
    expect(
      (await worker.fetch(new Request('https://roadcode.xyz/health/live'), env, {})).status,
    ).toBe(200);
    expect(mocks.listen).toHaveBeenCalledTimes(2);
  });

  it('returns a noindex 404 for malformed percent-encoded SEO paths', async () => {
    const { default: worker } = await import('../src/worker.js');
    const assets = {
      fetch: async () =>
        new Response(
          '<html><head><meta name="robots" content="index, follow" /></head><body></body></html>',
          {
            headers: { 'Content-Type': 'text/html' },
          },
        ),
    };
    for (const path of ['/study-material/%E0%A4%A', '/notes/%ZZ', '/roadmaps/public/%ZZ']) {
      const response = await worker.fetch(
        new Request(`https://roadcode.xyz${path}`),
        {
          ...env,
          ASSETS: assets,
        },
        {},
      );
      expect(response.status, path).toBe(404);
      expect(await response.text()).toContain('noindex, nofollow');
    }
  });
});
