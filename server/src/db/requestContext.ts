import { AsyncLocalStorage } from 'node:async_hooks';
import type { PrismaClient } from '@prisma/client';

export const requestPrismaStorage = new AsyncLocalStorage<PrismaClient>();
export const hyperdriveUrlStorage = new AsyncLocalStorage<string | undefined>();

let workersEnvRef: { HYPERDRIVE?: { connectionString?: string } } | null = null;

export function setWorkersEnv(env: { HYPERDRIVE?: { connectionString?: string } } | null): void {
  workersEnvRef = env;
}

export function getHyperdriveConnectionString(): string | undefined {
  const fromStorage = hyperdriveUrlStorage.getStore();
  if (fromStorage) return fromStorage;
  const fromEnv = workersEnvRef?.HYPERDRIVE?.connectionString;
  return typeof fromEnv === 'string' && fromEnv.length > 0 ? fromEnv : undefined;
}

export function isWorkersRuntime(): boolean {
  return typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair !== 'undefined';
}
