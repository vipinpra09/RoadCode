import crypto from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { createPrismaClient } from './db/prisma.js';
import { isWorkersRuntime, requestPrismaStorage } from './db/requestContext.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { requireAuth } from './middleware/auth.js';
import { downloadCountRateLimiter, globalRateLimiter } from './middleware/rateLimit.js';
import { getPlatformSettings } from './services/admin/settings.service.js';
import { CURATED_RESOURCE_FILES } from './services/curatedResourceFiles.js';
import { livenessHandler, readinessHandler } from './routes/health.routes.js';
import { adminRouter } from './routes/admin/index.js';
import { apiV1Router } from './routes/index.js';
import { seoRouter } from './routes/seo.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  const allowedOrigins = new Set(
    [env.clientUrl, env.allowedOrigins]
      .join(',')
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean),
  );
  if (!env.isProd) {
    allowedOrigins.add('http://localhost:5173');
    allowedOrigins.add('http://127.0.0.1:5173');
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: [
            "'self'",
            'https://scripts.simpleanalyticscdn.com',
            'https://*.clerk.accounts.dev',
            'https://clerk.roadcode.xyz',
            'https://cdn.protect.clerk.com',
            'https://*.protect.clerk.com',
            'https://*.client.protect.clerk.com',
            'https://challenges.cloudflare.com',
          ],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:', 'https://queue.simpleanalyticscdn.com'],
          frameSrc: [
            "'self'",
            'blob:',
            'https://www.youtube-nocookie.com',
            'https://www.youtube.com',
            'https://challenges.cloudflare.com',
            'https://*.clerk.accounts.dev',
            'https://clerk.roadcode.xyz',
            'https://*.protect.clerk.com',
            'https://*.client.protect.clerk.com',
          ],
          connectSrc: [
            "'self'",
            'https://*.ufs.sh',
            'https://queue.simpleanalyticscdn.com',
            'https://*.clerk.accounts.dev',
            'https://clerk.roadcode.xyz',
            'https://*.protect.clerk.com',
            'https://*.client.protect.clerk.com',
            'https://api.clerk.com',
            'https://clerk-telemetry.com',
            ...Array.from(allowedOrigins),
          ],
          workerSrc: ["'self'", 'blob:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          ...(env.isProd ? { upgradeInsecureRequests: [] } : {}),
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
    if (req.path.toLowerCase() === '/api/v1/jobs' && req.method === 'GET') {
      res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=300');
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    next();
  });

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Authorization'],
    }),
  );

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        if (req.url && req.url.startsWith('/api/v1/auth/clerk/webhook')) {
          (req as unknown as { rawBody?: Buffer }).rawBody = Buffer.from(buf);
        }
      },
    }),
  );
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());
  if (isWorkersRuntime()) {
    const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
    const canUseHttpPrisma = (req: express.Request): boolean => {
      if (SAFE_METHODS.has(req.method)) return true;
      const p = req.path;
      if (req.method === 'PATCH') {
        if (p === '/api/v1/topics/reorder' || p === '/api/v1/sections/reorder') return true;
        if (/^\/api\/v1\/topics\/[^/]+\/(status|bookmark)$/.test(p)) return true;
      }
      if (req.method === 'POST') {
        if (/^\/api\/v1\/topics\/[^/]+\/revision$/.test(p)) return true;
        if (/^\/api\/v1\/roadmaps\/[^/]+\/sections$/.test(p)) return true;
        if (/^\/api\/v1\/notes\/[^/]+\/download$/.test(p)) return true;
        if (/^\/api\/v1\/company-packs\/[^/]+\/download$/.test(p)) return true;
      }
      if (req.method === 'DELETE' && /^\/api\/v1\/topics\/[^/]+$/.test(p)) {
        return true;
      }
      if (req.method === 'PUT' && /^\/api\/v1\/topics\/[^/]+$/.test(p)) {
        return (req.body as Record<string, unknown> | undefined)?.url === undefined;
      }
      return false;
    };

    app.use((req, res, next) => {
      const client = createPrismaClient(canUseHttpPrisma(req) ? 'http' : 'ws');
      let disconnected = false;
      const cleanup = () => {
        if (disconnected) return;
        disconnected = true;
        void client.$disconnect().catch(() => undefined);
      };
      res.once('finish', cleanup);
      res.once('close', cleanup);
      requestPrismaStorage.run(client, () => next());
    });
  }
  app.use(globalRateLimiter);

  app.use((req, res, next) => {
    const incomingId = req.get('x-request-id');
    const safeRequestId =
      incomingId && /^[A-Za-z0-9_-]{8,64}$/.test(incomingId)
        ? incomingId
        : crypto.randomUUID();
    res.locals.requestId = safeRequestId;
    res.setHeader('X-Request-Id', safeRequestId);

    const start = Date.now();
    const originalWriteHead = res.writeHead.bind(res);
    res.writeHead = ((...args: Parameters<typeof res.writeHead>) => {
      const elapsed = Date.now() - start;
      if (!res.headersSent) {
        res.setHeader('Server-Timing', `app;dur=${elapsed}`);
        res.setHeader('X-Response-Time', `${elapsed}ms`);
      }
      return originalWriteHead(...args);
    }) as typeof res.writeHead;

    res.on('finish', () => {
      const durationMs = Date.now() - start;
      if (env.nodeEnv !== 'test') {
        const logPayload = {
          requestId: safeRequestId,
          method: req.method,
          url: req.originalUrl,
          statusCode: res.statusCode,
          durationMs,
        };
        if (durationMs >= 500) {
          logger.warn(logPayload, 'slow_http_request');
        } else {
          logger.info(logPayload, 'http_request');
        }
      }
    });
    next();
  });

  app.get('/health/live', livenessHandler);
  app.get('/health/ready', readinessHandler);
  app.get('/health', readinessHandler);
  app.use('/', seoRouter);

  app.use('/api/v1', async (req, res, next) => {
    const isHealthRoute = req.path === '/health' || req.path.startsWith('/health/');
    const isAdminRoute = req.path === '/admin' || req.path.startsWith('/admin/');
    const isAuthSessionRoute = [
      '/auth/config',
      '/auth/login',
      '/auth/logout',
      '/auth/me',
      '/auth/clerk/verify-challenge',
      '/auth/clerk/cancel-challenge',
      '/auth/clerk/session',
      '/auth/clerk/webhook',
    ].includes(req.path);
    if (!isHealthRoute && !isAdminRoute && !isAuthSessionRoute) {
      try {
        const { settings } = await getPlatformSettings();
        if (settings.maintenanceMode) {
          res.status(503).json({
            success: false,
            error: {
              code: 'MAINTENANCE_MODE',
              message: 'ROADCODE is temporarily unavailable while maintenance is in progress.',
            },
          });
          return;
        }
      } catch (err) {
        next(err);
        return;
      }
    }
    next();
  });

  app.use('/api/v1', apiV1Router);
  app.use('/api/admin', adminRouter);

  app.get('/resources/dsa/:fileName', requireAuth, downloadCountRateLimiter, (req, res) => {
    const fileName = String(req.params.fileName || '');
    const file = Object.prototype.hasOwnProperty.call(CURATED_RESOURCE_FILES, fileName)
      ? CURATED_RESOURCE_FILES[fileName]
      : undefined;
    if (!file) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Resource not found' },
      });
      return;
    }
    const bytes = Buffer.from(file.base64, 'base64');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', String(bytes.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.attachment(file.fileName);
    res.send(bytes);
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
