import { httpServerHandler } from 'cloudflare:node';
import {
  NOTE_SUBJECT_SEO,
  getStaticRouteSeo,
  injectSeoMetaIntoHtml,
  isEdgeSeoRoute,
  isKnownSpaRoute,
  isUuid,
  type PageSeoMeta,
} from './utils/seoMeta.js';

type RateLimiterBinding = {
  limit(options: { key: string }): Promise<{ success: boolean }>;
};

type WorkerEnv = {
  ASSETS?: {
    fetch(request: Request): Promise<Response>;
  };
  AUTH_RATE_LIMITER: RateLimiterBinding;
  DOWNLOAD_RATE_LIMITER?: RateLimiterBinding;
  AI_RATE_LIMITER?: RateLimiterBinding;
  YOUTUBE_RATE_LIMITER?: RateLimiterBinding;
};

type WorkerCtx = {
  waitUntil?(promise: Promise<unknown>): void;
};

type WorkerCacheStorage = {
  default: Cache;
};

const AUTH_LIMITED_PATHS = new Set([
  '/api/v1/auth/register',
  '/api/v1/auth/login',
  '/api/v1/auth/recover',
  '/api/v1/auth/change-password',
]);

const AI_LIMITED_PATHS = new Set([
  '/api/v1/ai/generate-roadmap',
  '/api/v1/ai/improve-roadmap',
  '/api/v1/ai/analyze-progress',
  '/api/v1/ai/create-study-plan',
  '/api/v1/ai/generate-quiz',
  '/api/v1/ai/chat',
  '/api/v1/ai/find-resources',
  '/api/v1/roadmaps/import/preview',
]);

function isDownloadCountPost(method: string, pathname: string): boolean {
  if (method !== 'POST') return false;
  return (
    /^\/api\/v1\/(notes|study-material|company-packs)\/public\/[^/]+\/download$/.test(pathname)
  );
}

async function checkOptionalEdgeRateLimit(
  limiter: RateLimiterBinding | undefined,
  request: Request,
  code: string,
  message: string,
): Promise<Response | null> {
  if (!limiter) return null;
  const clientIp = request.headers.get('CF-Connecting-IP');
  if (!clientIp) return null;
  try {
    const { success } = await limiter.limit({ key: clientIp });
    if (!success) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { code, message },
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } },
      );
    }
  } catch {
    // Allow Express-layer rate limiting to remain as fallback for non-auth routes.
  }
  return null;
}

function isEdgeCacheablePublicGet(pathname: string): boolean {
  if (pathname === '/sitemap.xml') return true;
  if (pathname === '/api/v1/roadmaps/public') return true;
  if (/^\/api\/v1\/roadmaps\/public\/[0-9a-f-]{36}$/i.test(pathname)) return true;
  if (pathname === '/api/v1/notes/public') return true;
  if (pathname === '/api/v1/study-material/public') return true;
  if (pathname === '/api/v1/company-packs/public') return true;
  if (pathname === '/api/v1/resources/public') return true;
  if (pathname === '/api/v1/jobs') return true;
  return false;
}

let handler: {
  fetch(request: Request, env: unknown, ctx: unknown): Promise<Response>;
} | null = null;

async function resolveEdgeSeoMeta(pathname: string): Promise<PageSeoMeta | null> {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const staticMeta = getStaticRouteSeo(normalized);
  if (staticMeta) return staticMeta;

  if (normalized.startsWith('/study-material/') || normalized.startsWith('/notes/')) {
    const prefix = normalized.startsWith('/study-material/') ? '/study-material/' : '/notes/';
    const slug = decodeURIComponent(normalized.slice(prefix.length)).toLowerCase();
    if (slug === 'sheets') {
      return {
        title: 'Excel Study Sheets (.xlsx) — Striver, NeetCode, Blind 75 | RoadCode',
        description:
          'Download free Excel (.xlsx) DSA tracker sheets including Striver A2Z, Striver SDE, NeetCode 150, Blind 75, Grind 75, and Love Babbar 450 on RoadCode.',
        canonicalPath: '/study-material/sheets',
        robots: 'index, follow',
      };
    }
    const subject = NOTE_SUBJECT_SEO[slug];
    if (!subject) {
      return {
        title: 'Page Not Found · RoadCode',
        description: 'The requested study material category could not be found on RoadCode.',
        canonicalPath: normalized,
        robots: 'noindex, nofollow',
        status: 404,
      };
    }

    let robots = 'index, follow';
    try {
      const { createPrismaClient } = await import('./db/prisma.js');
      const client = createPrismaClient('http');
      try {
        const count = await client.note.count({
          where: {
            visibility: 'PUBLIC',
            category: { equals: subject.category, mode: 'insensitive' },
          },
        });
        if (count === 0) {
          robots = 'noindex, follow';
        }
      } finally {
        await client.$disconnect().catch(() => undefined);
      }
    } catch {
      // Keep default index directive if DB lookup is temporarily unavailable.
    }

    return {
      title: subject.title,
      description: subject.description,
      canonicalPath: `/study-material/${slug}`,
      robots,
    };
  }

  if (normalized.startsWith('/company-packs/')) {
    const slug = decodeURIComponent(normalized.slice('/company-packs/'.length)).toLowerCase();
    const displayCompany = slug
      .split('-')
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
    return {
      title: displayCompany
        ? `${displayCompany} Interview Questions PDF | Company Packs — RoadCode`
        : 'Company Packs — Interview Questions PDF | RoadCode',
      description: displayCompany
        ? `Download curated ${displayCompany} interview question PDF packs by role, timeframe, and difficulty on RoadCode.`
        : 'Download free company-wise interview question PDF packs on RoadCode.',
      canonicalPath: `/company-packs/${encodeURIComponent(slug)}`,
      robots: 'index, follow',
    };
  }

  if (normalized.startsWith('/roadmaps/public/')) {
    const id = decodeURIComponent(normalized.slice('/roadmaps/public/'.length));
    if (!isUuid(id)) {
      return {
        title: 'Page Not Found · RoadCode',
        description: 'The requested public roadmap could not be found on RoadCode.',
        canonicalPath: normalized,
        robots: 'noindex, nofollow',
        status: 404,
      };
    }

    try {
      const { createPrismaClient } = await import('./db/prisma.js');
      const client = createPrismaClient('http');
      try {
        const roadmap = await client.roadmap.findFirst({
          where: { id, visibility: 'PUBLIC' },
          select: { title: true, description: true, category: true },
        });
        if (!roadmap) {
          return {
            title: 'Page Not Found · RoadCode',
            description: 'The requested public roadmap could not be found on RoadCode.',
            canonicalPath: normalized,
            robots: 'noindex, nofollow',
            status: 404,
          };
        }
        const desc =
          roadmap.description?.trim() ||
          `Explore the free ${roadmap.title} (${roadmap.category}) visual learning roadmap on RoadCode.`;
        return {
          title: `${roadmap.title} (${roadmap.category}) Roadmap | RoadCode`,
          description: desc.slice(0, 160),
          canonicalPath: `/roadmaps/public/${encodeURIComponent(id)}`,
          robots: 'index, follow',
        };
      } finally {
        await client.$disconnect().catch(() => undefined);
      }
    } catch {
      return {
        title: 'Public Roadmap | RoadCode',
        description:
          'Preview and clone free public computer science and tech roadmaps on RoadCode.',
        canonicalPath: `/roadmaps/public/${encodeURIComponent(id)}`,
        robots: 'index, follow',
      };
    }
  }

  return null;
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: WorkerCtx): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      env.ASSETS &&
      !pathname.startsWith('/api/') &&
      pathname !== '/health' &&
      !pathname.startsWith('/health/') &&
      pathname !== '/sitemap.xml'
    ) {
      if (isEdgeSeoRoute(pathname)) {
        const assetResponse = await env.ASSETS.fetch(request);
        const contentType = assetResponse.headers.get('content-type') || '';
        if (contentType.includes('text/html')) {
          const meta = await resolveEdgeSeoMeta(pathname);
          if (meta) {
            const headers = new Headers(assetResponse.headers);
            headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
            headers.set('X-Content-Type-Options', 'nosniff');
            headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
            headers.set('X-Frame-Options', 'SAMEORIGIN');
            headers.set('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
            headers.set(
              'Content-Security-Policy',
              "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; frame-src 'self' blob: https://www.youtube-nocookie.com https://www.youtube.com; connect-src 'self' https://*.ufs.sh https://roadcode.xyz https://roadcode.zunoweb.workers.dev; object-src 'none'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests",
            );
            headers.set('Cache-Control', 'no-cache');

            if (request.method === 'HEAD') {
              return new Response(null, { status: meta.status ?? assetResponse.status, headers });
            }

            const html = await assetResponse.text();
            const rewritten = injectSeoMetaIntoHtml(html, meta);
            headers.delete('content-length');
            return new Response(rewritten, {
              status: meta.status ?? assetResponse.status,
              headers,
            });
          }
        }
        return assetResponse;
      }

      // Non-asset, non-API route: serve SPA index.html for known routes (noindex) or 404 for unknown URLs.
      const indexUrl = new URL('/index.html', request.url);
      const indexResponse = await env.ASSETS.fetch(new Request(indexUrl, { method: 'GET' }));
      const indexContentType = indexResponse.headers.get('content-type') || '';
      if (indexContentType.includes('text/html')) {
        const headers = new Headers(indexResponse.headers);
        headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        headers.set('X-Content-Type-Options', 'nosniff');
        headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
        headers.set('X-Frame-Options', 'SAMEORIGIN');
        headers.set('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
        headers.set(
          'Content-Security-Policy',
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; frame-src 'self' blob: https://www.youtube-nocookie.com https://www.youtube.com; connect-src 'self' https://*.ufs.sh https://roadcode.xyz https://roadcode.zunoweb.workers.dev; object-src 'none'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests",
        );
        headers.set('Cache-Control', 'no-cache');

        const knownSpa = isKnownSpaRoute(pathname);
        const status = knownSpa ? 200 : 404;
        const meta: PageSeoMeta = knownSpa
          ? {
              title: 'RoadCode',
              description: 'RoadCode learning workspace.',
              canonicalPath: pathname,
              robots: 'noindex, nofollow',
            }
          : {
              title: 'Page Not Found · RoadCode',
              description: 'The requested page could not be found on RoadCode.',
              canonicalPath: pathname,
              robots: 'noindex, nofollow',
              status: 404,
            };

        if (request.method === 'HEAD') {
          return new Response(null, { status, headers });
        }

        const html = await indexResponse.text();
        const rewritten = injectSeoMetaIntoHtml(html, meta);
        headers.delete('content-length');
        return new Response(rewritten, { status, headers });
      }
      return indexResponse;
    }

    if (AUTH_LIMITED_PATHS.has(pathname)) {
      if (!env.AUTH_RATE_LIMITER) {
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: 'RATE_LIMIT_UNAVAILABLE', message: 'Request could not be safely limited.' },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        );
      }

      const clientIp = request.headers.get('CF-Connecting-IP');
      if (!clientIp) {
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: 'RATE_LIMIT_UNAVAILABLE', message: 'Request could not be safely limited.' },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        );
      }

      try {
        const { success } = await env.AUTH_RATE_LIMITER.limit({ key: clientIp });
        if (!success) {
          return new Response(
            JSON.stringify({
              success: false,
              error: { code: 'AUTH_RATE_LIMITED', message: 'Too many authentication attempts.' },
            }),
            { status: 429, headers: { 'Content-Type': 'application/json' } },
          );
        }
      } catch {
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: 'RATE_LIMIT_UNAVAILABLE', message: 'Request could not be safely limited.' },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        );
      }
    }

    if (isDownloadCountPost(request.method, pathname)) {
      const limited = await checkOptionalEdgeRateLimit(
        env.DOWNLOAD_RATE_LIMITER,
        request,
        'DOWNLOAD_RATE_LIMITED',
        'Too many download requests. Please wait a minute and try again.',
      );
      if (limited) return limited;
    }

    if (request.method === 'POST' && AI_LIMITED_PATHS.has(pathname)) {
      const limited = await checkOptionalEdgeRateLimit(
        env.AI_RATE_LIMITER,
        request,
        'AI_RATE_LIMITED',
        'AI request rate limit reached. Please wait a minute before sending another request.',
      );
      if (limited) return limited;
    }

    if (request.method === 'GET' && pathname.startsWith('/api/v1/youtube/playlist/')) {
      const limited = await checkOptionalEdgeRateLimit(
        env.YOUTUBE_RATE_LIMITER,
        request,
        'YOUTUBE_RATE_LIMITED',
        'Too many YouTube playlist lookups. Please wait a minute and try again.',
      );
      if (limited) return limited;
    }

    const canEdgeCache =
      request.method === 'GET' &&
      isEdgeCacheablePublicGet(pathname) &&
      typeof caches !== 'undefined';

    if (canEdgeCache) {
      const edgeCache = (caches as unknown as WorkerCacheStorage).default;
      const cacheKey = new Request(request.url, { method: 'GET' });
      try {
        const cached = await edgeCache.match(cacheKey);
        if (cached) {
          const hitHeaders = new Headers(cached.headers);
          hitHeaders.set('X-Edge-Cache', 'HIT');
          return new Response(cached.body, {
            status: cached.status,
            statusText: cached.statusText,
            headers: hitHeaders,
          });
        }
      } catch {
        // Proceed to origin handler if Cache API is unavailable.
      }
    }

    if (!handler) {
      const [{ createApp }, { env: appEnv }] = await Promise.all([
        import('./app.js'),
        import('./config/env.js'),
      ]);
      const app = createApp();
      const port = appEnv.port || 4000;
      app.listen(port);
      handler = httpServerHandler({ port });
    }
    const response = await handler.fetch(request, env, ctx);

    if (canEdgeCache && response.status === 200) {
      const cc = response.headers.get('cache-control') || '';
      const hasSetCookie = response.headers.has('set-cookie');
      if (cc.includes('public') && !hasSetCookie) {
        const edgeCache = (caches as unknown as WorkerCacheStorage).default;
        const cacheKey = new Request(request.url, { method: 'GET' });
        const missHeaders = new Headers(response.headers);
        missHeaders.set('X-Edge-Cache', 'MISS');
        const cacheableResponse = new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers: missHeaders,
        });
        const putPromise = edgeCache.put(cacheKey, cacheableResponse.clone()).catch(() => undefined);
        if (typeof ctx?.waitUntil === 'function') {
          ctx.waitUntil(putPromise);
        }
        return cacheableResponse;
      }
    }

    return response;
  },
};
