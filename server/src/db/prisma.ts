import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';
import { isWorkersRuntime, requestPrismaStorage } from './requestContext.js';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export function createPrismaClient(): PrismaClient {
  const log: ('warn' | 'error')[] =
    env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'];

  const useNeonAdapter =
    isWorkersRuntime() || (Boolean(env.databaseUrl) && env.databaseUrl.includes('neon.tech'));

  if (useNeonAdapter && env.databaseUrl) {
    const adapter = new PrismaNeon({ connectionString: env.databaseUrl });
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
