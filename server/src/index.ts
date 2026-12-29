import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './db/prisma.js';

import { pruneExpiredAuthRecords } from './services/clerkAuth.service.js';
import { processStorageCleanup } from './services/storageCleanup.service.js';

const app = createApp();
const storageCleanupTimer = setInterval(() => {
  void processStorageCleanup(prisma).catch((err) => logger.error({ err }, 'Storage cleanup failed'));
  void pruneExpiredAuthRecords(prisma).catch((err) =>
    logger.error({ err }, 'Expired auth record cleanup failed'),
  );
}, 5 * 60_000);
storageCleanupTimer.unref();

const server = app.listen(env.port, () => {
  logger.info(
    {
      port: env.port,
      env: env.nodeEnv,
      aiConfigured: Boolean(env.geminiApiKey),
      aiModel: env.geminiModel,
    },
    'ROADCODE API server listening',
  );
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down server gracefully');
  clearInterval(storageCleanupTimer);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
});

process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception — shutting down');
  void shutdown('uncaughtException');
});

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
