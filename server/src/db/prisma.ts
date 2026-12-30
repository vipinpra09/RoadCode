import { PrismaNeon, PrismaNeonHTTP } from '@prisma/adapter-neon';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';
import {
  getHyperdriveConnectionString,
  isWorkersRuntime,
  requestPrismaStorage,
} from './requestContext.js';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export type PrismaClientMode = 'ws' | 'http';

export function createPrismaClient(
  mode: PrismaClientMode = 'ws',
  hyperdriveOverride?: string,
): PrismaClient {
  const log: ('warn' | 'error')[] =
    env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'];

  const hyperdriveUrl = hyperdriveOverride || getHyperdriveConnectionString();
  if (isWorkersRuntime() && hyperdriveUrl) {
    const adapter = new PrismaPg({
      connectionString: hyperdriveUrl,
      // Workers cap simultaneous subrequests/sockets per invocation at 6; leave headroom for external fetches.
      max: 5,
    });
    return new PrismaClient({ adapter, log });
  }

  const useNeonAdapter =
    isWorkersRuntime() || (Boolean(env.databaseUrl) && env.databaseUrl.includes('neon.tech'));

  if (useNeonAdapter && env.databaseUrl) {
    const adapter =
      mode === 'http'
        ? new PrismaNeonHTTP(env.databaseUrl, {})
        : new PrismaNeon({ connectionString: env.databaseUrl });
    return new PrismaClient({ adapter, log });
  }

  return new PrismaClient({ log });
}

const defaultPrisma = globalForPrisma.prisma ?? createPrismaClient();

export const prisma = new Proxy(defaultPrisma, {
  get(target, prop) {
    const active = requestPrismaStorage.getStore() ?? target;
    const value = Reflect.get(active, prop, active);
    return typeof value === 'function' ? value.bind(active) : value;
  },
});

if (env.nodeEnv !== 'production') {
  globalForPrisma.prisma = defaultPrisma;
}

export async function checkDatabaseConnection(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
}
