import { publicRoadmapWhere } from './utils/publicRoadmap.js';
import { httpServerHandler } from 'cloudflare:node';
import {
  NOTE_SUBJECT_SEO,
  getLegacyRedirectTarget,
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
  HYPERDRIVE?: {
    connectionString: string;
  };
  AUTH_RATE_LIMITER: RateLimiterBinding;
  DOWNLOAD_RATE_LIMITER?: RateLimiterBinding;
  AI_RATE_LIMITER?: RateLimiterBinding;
  YOUTUBE_RATE_LIMITER?: RateLimiterBinding;
  RESTRICTED_PASSWORD_LOGIN?: string;
  CLERK_AUTH_ENABLED?: string;
  CLERK_PUBLISHABLE_KEY?: string;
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
  '/api/v1/auth/admin/login',
  '/api/v1/auth/recover',
  '/api/v1/auth/change-password',
  '/api/v1/auth/clerk/verify-challenge',
  '/api/v1/auth/clerk/cancel-challenge',
  '/api/v1/auth/clerk/session',
  '/api/v1/auth/clerk/link-existing',
  '/api/v1/auth/clerk/onboarding',
  '/api/v1/auth/clerk/unlink',
  '/api/v1/auth/reauth/challenge',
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

function isPublicDownload(method: string, pathname: string): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false;
  return (
    /^\/api\/v1\/(notes|study-material|company-packs)\/public\/[^/]+\/download$/.test(pathname) ||
    /^\/api\/v1\/roadmaps\/public\/[^/]+\/attachments\/[^/]+\/download$/.test(pathname) ||
    pathname.startsWith('/resources/')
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
        { status: 429, headers: { 'Content-Type': 'application/json', 'Cache-Control': PRIVATE_CACHE_CONTROL } },
      );
    }
  } catch {
    // Allow Express-layer rate limiting to remain as fallback for non-auth routes.
  }
  return null;
}

// Jobs are an external, non-personalized feed. All database-backed content bypasses this cache.
const JOBS_CACHE_CONTROL = 'public, max-age=30, s-maxage=60';
const PRIVATE_CACHE_CONTROL = 'private, no-store';
const JOBS_CACHE_BYPASS_HEADERS = [
  'Authorization',
  'Cookie',
  'Origin',
  'Range',
  'If-Range',
  'If-None-Match',
  'If-Modified-Since',
  'If-Match',
  'If-Unmodified-Since',
  'Cache-Control',
  'Pragma',
];

type WorkerHandler = {
  fetch(request: Request, env: unknown, ctx: unknown): Promise<Response>;
};

let handler: WorkerHandler | null = null;
let handlerInitialization: Promise<WorkerHandler> | null = null;

async function getHandler(workerEnv: WorkerEnv): Promise<WorkerHandler> {
  if (handler) return handler;
  if (handlerInitialization) return handlerInitialization;

  // Coalesce concurrent cold-start requests instead of starting multiple HTTP servers.
  handlerInitialization = (async () => {
    const [{ createApp }, { env: appEnv }, { setWorkersEnv }] = await Promise.all([
      import('./app.js'),
      import('./config/env.js'),
      import('./db/requestContext.js'),
    ]);
    try {
      const cfWorkers = await import('cloudflare:workers');
      setWorkersEnv(cfWorkers.env as { HYPERDRIVE?: { connectionString?: string } });
    } catch {
      setWorkersEnv(workerEnv);
    }
    const app = createApp();
    const port = appEnv.port || 4000;
    app.listen(port);
    return httpServerHandler({ port });
  })();
  try {
    handler = await handlerInitialization;
    return handler;
  } finally {
    // A failed initialization must not poison all later requests.
    handlerInitialization = null;
  }
}

function workerElapsedMs(startedAt: number): number {
  return Math.max(0, Date.now() - startedAt);
}

function removeRequestSpecificCacheHeaders(headers: Headers): void {
  headers.delete('Server-Timing');
  headers.delete('X-Response-Time');
  headers.delete('X-Request-Id');
  headers.delete('X-Edge-Cache');
}

function safeDecodeURIComponent(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

async function resolveEdgeSeoMeta(pathname: string, env: WorkerEnv): Promise<PageSeoMeta | null> {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const staticMeta = getStaticRouteSeo(normalized);
  if (staticMeta) return staticMeta;

  if (normalized.startsWith('/study-material/') || normalized.startsWith('/notes/')) {
    const prefix = normalized.startsWith('/study-material/') ? '/study-material/' : '/notes/';
    const slug = safeDecodeURIComponent(normalized.slice(prefix.length))?.toLowerCase();
    if (slug === undefined) {
      return {
        title: 'Page Not Found · RoadCode',
        description: 'The requested study material category could not be found on RoadCode.',
        canonicalPath: '/study-material',
        robots: 'noindex, nofollow',
        status: 404,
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
    if (slug !== 'sheets') {
      try {
        const { createPrismaClient } = await import('./db/prisma.js');
        const client = createPrismaClient('http', env.HYPERDRIVE?.connectionString);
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
    }

    const breadcrumbName = slug === 'sheets' ? 'Excel DSA Sheets' : subject.category;

    return {
      title: subject.title,
      description: subject.description,
      canonicalPath: `/study-material/${slug}`,
      robots,
      jsonLd: robots.startsWith('noindex')
        ? undefined
        : [
            {
              '@context': 'https://schema.org',
              '@type': 'CollectionPage',
              name: subject.title,
              description: subject.description,
              url: `https://roadcode.xyz/study-material/${slug}`,
            },
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://roadcode.xyz/' },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: 'Study Material',
                  item: 'https://roadcode.xyz/study-material',
                },
                {
                  '@type': 'ListItem',
                  position: 3,
                  name: breadcrumbName,
                  item: `https://roadcode.xyz/study-material/${slug}`,
                },
              ],
            },
          ],
    };
  }

  if (normalized.startsWith('/company-packs/')) {
    const slug = normalized.slice('/company-packs/'.length).toLowerCase();
    const missing: PageSeoMeta = {
      title: 'Company Pack Not Found | RoadCode',
      description: 'No public interview question packs are available for this company.',
      canonicalPath: normalized,
      robots: 'noindex, nofollow',
      status: 404,
    };
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return missing;
    try {
      const { createPrismaClient } = await import('./db/prisma.js');
      const client = createPrismaClient('http', env.HYPERDRIVE?.connectionString);
      try {
        const pack = await client.companyPack.findFirst({
          where: { companySlug: slug, visibility: 'PUBLIC' },
          select: { company: true },
        });
        if (!pack) return missing;
        const title = `${pack.company} Interview Questions PDF | RoadCode`;
        const description = `Curated ${pack.company} interview question PDF packs by role, timeframe, and difficulty on RoadCode. Sign in free to download.`;
        return {
          title,
          description,
          canonicalPath: `/company-packs/${slug}`,
          robots: 'index, follow',
          jsonLd: [
            {
              '@context': 'https://schema.org',
              '@type': 'CollectionPage',
              name: title,
              description,
              url: `https://roadcode.xyz/company-packs/${slug}`,
            },
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://roadcode.xyz/' },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: 'Company Packs',
                  item: 'https://roadcode.xyz/company-packs',
                },
                {
                  '@type': 'ListItem',
                  position: 3,
                  name: pack.company,
                  item: `https://roadcode.xyz/company-packs/${slug}`,
                },
              ],
            },
          ],
        };
      } finally {
        await client.$disconnect().catch(() => undefined);
      }
    } catch {
      return { ...missing, title: 'Company Packs | RoadCode', status: 503 };
    }
  }

  if (normalized.startsWith('/roadmaps/public/')) {
    const id = safeDecodeURIComponent(normalized.slice('/roadmaps/public/'.length));
    if (!id || !isUuid(id)) {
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
      const client = createPrismaClient('http', env.HYPERDRIVE?.connectionString);
      try {
        const roadmap = await client.roadmap.findFirst({
          where: { id, ...publicRoadmapWhere },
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
        const fullTitle = `${roadmap.title} (${roadmap.category}) Roadmap | RoadCode`;
        const plainTitle = `${roadmap.title} Roadmap | RoadCode`;
        const title =
          fullTitle.length <= 62
            ? fullTitle
            : plainTitle.length <= 62
              ? plainTitle
              : `${roadmap.title.slice(0, 39).trimEnd()}… | RoadCode`;
        return {
          title,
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
        robots: 'noindex, nofollow',
        status: 503,
      };
    }
  }

  return null;
}

const SECURITY_CSP =
  "default-src 'self'; script-src 'self' https://scripts.simpleanalyticscdn.com https://*.clerk.accounts.dev https://clerk.roadcode.xyz https://cdn.protect.clerk.com https://*.protect.clerk.com https://*.client.protect.clerk.com https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https: https://queue.simpleanalyticscdn.com; frame-src 'self' blob: https://www.youtube-nocookie.com https://www.youtube.com https://challenges.cloudflare.com https://*.clerk.accounts.dev https://clerk.roadcode.xyz https://*.protect.clerk.com https://*.client.protect.clerk.com; connect-src 'self' https://*.ufs.sh https://queue.simpleanalyticscdn.com https://*.clerk.accounts.dev https://clerk.roadcode.xyz https://*.protect.clerk.com https://*.client.protect.clerk.com https://api.clerk.com https://clerk-telemetry.com https://roadcode.xyz https://roadcode.zunoweb.workers.dev; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests";

function escapeMetaAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectClerkMetaIntoHtml(html: string, env: WorkerEnv): string {
  const metaTags: string[] = [];
  if (env.RESTRICTED_PASSWORD_LOGIN === 'true') {
    metaTags.push('<meta name="roadcode-restricted-password-login" content="true" />');
  }
  const pk = (env.CLERK_PUBLISHABLE_KEY ?? '').trim();
  if (
    env.CLERK_AUTH_ENABLED === 'true' &&
    pk.startsWith('pk_') &&
    !html.includes('name="roadcode-clerk-pk"')
  ) {
    metaTags.push(`<meta name="roadcode-clerk-pk" content="${escapeMetaAttr(pk)}" />`);
  }
  if (metaTags.length === 0) return html;
  return html.replace(/<\/head>/i, `  ${metaTags.join('\n  ')}\n  </head>`);
}

function applySecurityHeaders(headers: Headers): void {
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
  headers.set('Content-Security-Policy', SECURITY_CSP);
  headers.set('Cache-Control', PRIVATE_CACHE_CONTROL);
}

export default {
  async scheduled(_controller: unknown, env?: WorkerEnv): Promise<void> {
    const [
      { createPrismaClient },
      { processStorageCleanup },
      { pruneExpiredAuthRecords },
    ] = await Promise.all([
      import('./db/prisma.js'),
      import('./services/storageCleanup.service.js'),
      import('./services/clerkAuth.service.js'),
    ]);
    const client = createPrismaClient('http', env?.HYPERDRIVE?.connectionString);
    try {
      await Promise.allSettled([
        processStorageCleanup(client),
        pruneExpiredAuthRecords(client),
      ]);
    } finally {
      await client.$disconnect();
    }
  },

  async fetch(request: Request, env: WorkerEnv, ctx: WorkerCtx): Promise<Response> {
    const startedAt = Date.now();
    const requestUrl = new URL(request.url);
    const { pathname } = requestUrl;
    const apiPath = pathname.toLowerCase().replace(/\/+$/, '');

    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      env.ASSETS &&
      !apiPath.startsWith('/api/') &&
      !pathname.startsWith('/resources/') &&
      pathname !== '/health' &&
      !pathname.startsWith('/health/') &&
      pathname !== '/sitemap.xml'
    ) {
      const legacyRedirect = getLegacyRedirectTarget(pathname);
      if (legacyRedirect) {
        const targetUrl = new URL(`${legacyRedirect}${requestUrl.search}`, request.url);
        const headers = new Headers({
          Location: targetUrl.toString(),
          'Cache-Control': 'public, max-age=3600',
        });
        headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        headers.set('X-Content-Type-Options', 'nosniff');
        return new Response(null, { status: 301, headers });
      }

      if (isEdgeSeoRoute(pathname)) {
        const indexUrl = new URL('/index.html', request.url);
        const assetResponse = await env.ASSETS.fetch(new Request(indexUrl, { method: 'GET' }));
        const contentType = assetResponse.headers.get('content-type') || '';
        if (contentType.includes('text/html')) {
          const meta = await resolveEdgeSeoMeta(pathname, env);
          if (meta) {
            const headers = new Headers(assetResponse.headers);
            applySecurityHeaders(headers);

            if (request.method === 'HEAD') {
              return new Response(null, { status: meta.status ?? assetResponse.status, headers });
            }

            const html = await assetResponse.text();
            const rewritten = injectClerkMetaIntoHtml(injectSeoMetaIntoHtml(html, meta), env);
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
        applySecurityHeaders(headers);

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
        const rewritten = injectClerkMetaIntoHtml(injectSeoMetaIntoHtml(html, meta), env);
        headers.delete('content-length');
        return new Response(rewritten, { status, headers });
      }
      return indexResponse;
    }

    if (AUTH_LIMITED_PATHS.has(apiPath)) {
      if (!env.AUTH_RATE_LIMITER) {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: 'RATE_LIMIT_UNAVAILABLE',
              message: 'Request could not be safely limited.',
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': PRIVATE_CACHE_CONTROL } },
        );
      }

      const clientIp = request.headers.get('CF-Connecting-IP');
      if (!clientIp) {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: 'RATE_LIMIT_UNAVAILABLE',
              message: 'Request could not be safely limited.',
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': PRIVATE_CACHE_CONTROL } },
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
            { status: 429, headers: { 'Content-Type': 'application/json', 'Cache-Control': PRIVATE_CACHE_CONTROL } },
          );
        }
      } catch {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: 'RATE_LIMIT_UNAVAILABLE',
              message: 'Request could not be safely limited.',
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': PRIVATE_CACHE_CONTROL } },
        );
      }
    }

    if (isPublicDownload(request.method, apiPath)) {
      const limited = await checkOptionalEdgeRateLimit(
        env.DOWNLOAD_RATE_LIMITER,
        request,
        'DOWNLOAD_RATE_LIMITED',
        'Too many download requests. Please wait a minute and try again.',
      );
      if (limited) return limited;
    }

    if (request.method === 'POST' && AI_LIMITED_PATHS.has(apiPath)) {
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

    const isAnonymousJobsRequest =
      request.method === 'GET' &&
      pathname === '/api/v1/jobs' &&
      !JOBS_CACHE_BYPASS_HEADERS.some((header) => request.headers.has(header));
    const edgeCache =
      isAnonymousJobsRequest && typeof caches !== 'undefined'
        ? (caches as unknown as WorkerCacheStorage).default
        : undefined;
    // Retain the full query string and isolate new entries from the previous cache policy.
    const cacheKey = edgeCache
      ? new Request(new URL('/.roadcode-cache/v2/jobs' + requestUrl.search, requestUrl))
      : undefined;

    if (edgeCache && cacheKey) {
      try {
        const cached = await edgeCache.match(cacheKey);
        if (cached) {
          const hitHeaders = new Headers(cached.headers);
          removeRequestSpecificCacheHeaders(hitHeaders);
          const elapsed = workerElapsedMs(startedAt);
          const incomingId = request.headers.get('X-Request-Id');
          hitHeaders.set(
            'X-Request-Id',
            incomingId && /^[A-Za-z0-9_-]{8,64}$/.test(incomingId)
              ? incomingId
              : crypto.randomUUID(),
          );
          hitHeaders.set('Server-Timing', `worker;dur=${elapsed}, edge-cache;desc="HIT"`);
          hitHeaders.set('X-Response-Time', `${elapsed}ms`);
          hitHeaders.set('X-Edge-Cache', 'HIT');
          hitHeaders.set('Cache-Control', JOBS_CACHE_CONTROL);
          hitHeaders.set('Vary', 'Origin, Cookie, Authorization');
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

    const response = await (await getHandler(env)).fetch(request, env, ctx);

    const headers = new Headers(response.headers);
    const vary = (headers.get('Vary') ?? '')
      .toLowerCase()
      .split(',')
      .map((value) => value.trim());
    const canCacheJobs =
      isAnonymousJobsRequest &&
      response.status === 200 &&
      !headers.has('Set-Cookie') &&
      vary.every((value) => value === '' || value === 'origin');

    headers.set('Cache-Control', canCacheJobs ? JOBS_CACHE_CONTROL : PRIVATE_CACHE_CONTROL);
    if (canCacheJobs && edgeCache) {
      headers.set('X-Edge-Cache', 'MISS');
      headers.append('Server-Timing', `worker;dur=${workerElapsedMs(startedAt)}`);
      headers.append('Server-Timing', 'edge-cache;desc="MISS"');
    }
    const outgoingResponse = new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });

    if (canCacheJobs && edgeCache && cacheKey && ctx?.waitUntil) {
      const cacheHeaders = new Headers(headers);
      removeRequestSpecificCacheHeaders(cacheHeaders);
      cacheHeaders.set('Cache-Control', 'public, max-age=60');
      const cachedResponse = new Response(outgoingResponse.clone().body, {
        status: outgoingResponse.status,
        statusText: outgoingResponse.statusText,
        headers: cacheHeaders,
      });
      ctx.waitUntil(edgeCache.put(cacheKey, cachedResponse).catch(() => undefined));
    }

    if (canCacheJobs) outgoingResponse.headers.set('Vary', 'Origin, Cookie, Authorization');
    return outgoingResponse;
  },
};
