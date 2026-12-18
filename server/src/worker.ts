import { httpServerHandler } from 'cloudflare:node';

let handler: {
  fetch(request: Request, env: unknown, ctx: unknown): Promise<Response>;
} | null = null;

export default {
  async fetch(request: Request, env: unknown, ctx: unknown): Promise<Response> {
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
