import { httpServerHandler } from 'cloudflare:node';

type WorkerEnv = {
  AUTH_RATE_LIMITER: {
    limit(options: { key: string }): Promise<{ success: boolean }>;
  };
};

const AUTH_LIMITED_PATHS = new Set([
  '/api/v1/auth/register',
  '/api/v1/auth/login',
  '/api/v1/auth/recover',
  '/api/v1/auth/change-password',
]);

let handler: {
  fetch(request: Request, env: unknown, ctx: unknown): Promise<Response>;
} | null = null;

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: unknown): Promise<Response> {
    const { pathname } = new URL(request.url);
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
    return handler.fetch(request, env, ctx);
  },
};
