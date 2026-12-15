import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './db/prisma.js';

if (env.isProd && (!env.sessionSecret || env.sessionSecret.length < 32)) {
  logger.fatal('SESSION_SECRET must be set to at least 32 characters in production');
  process.exit(1);
}

const app = createApp();

const server = app.listen(env.port, () => {
  logger.info(
    {
      port: env.port,
      env: env.nodeEnv,
      aiConfigured: Boolean(env.geminiApiKey),
      aiModel: env.geminiModel,
    },
    'ZUNO API server listening',
  );
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down server gracefully');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
