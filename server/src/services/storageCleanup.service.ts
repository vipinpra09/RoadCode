import type { PrismaClient } from '@prisma/client';
import { logger } from '../config/logger.js';
import {
  deleteUploadThingFileByKey,
  isUploadThingConfigured,
  makeUploadThingFilePrivate,
} from './uploadthing.service.js';

const LEASE_MS = 5 * 60_000;

export async function processStorageCleanup(client: PrismaClient) {
  if (!isUploadThingConfigured()) return;
  const jobs = await client.storageCleanupJob.findMany({
    where: { nextAttemptAt: { lte: new Date() } },
    orderBy: { nextAttemptAt: 'asc' },
    take: 10,
  });

  for (const { fileKey, action, attempts } of jobs) {
    const key = { fileKey, action };
    const claim = await client.storageCleanupJob.updateMany({
      where: { ...key, nextAttemptAt: { lte: new Date() }, attempts },
      data: { attempts: { increment: 1 }, nextAttemptAt: new Date(Date.now() + LEASE_MS) },
    });
    if (!claim.count) continue;

    try {
      if (action === 'PRIVATE') {
        await makeUploadThingFilePrivate(fileKey);
      } else if (
        !(await deleteUploadThingFileByKey(fileKey, action === 'STAGED' ? 'customId' : 'fileKey'))
          .deleted
      ) {
        throw new Error('Storage provider did not confirm deletion');
      }
      await client.storageCleanupJob.deleteMany({ where: { ...key, attempts: attempts + 1 } });
    } catch (error) {
      const retryMs = Math.min(24 * 60 * 60_000, LEASE_MS * 2 ** Math.min(attempts, 10));
      await client.storageCleanupJob.updateMany({
        where: { ...key, attempts: attempts + 1 },
        data: { nextAttemptAt: new Date(Date.now() + retryMs) },
      });
      logger.error({ error, action, attempts: attempts + 1 }, 'UploadThing cleanup job failed');
    }
  }
}
