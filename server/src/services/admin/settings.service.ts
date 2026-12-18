import type { PlatformSettingsPayload } from '@roadcode/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { recordAdminAuditLog } from './audit.service.js';

export interface PlatformSettingsState {
  maintenanceMode: boolean;
  allowPublicRoadmapSubmissions: boolean;
  allowResourceSubmissions: boolean;
  requireModerationForPublicRoadmaps: boolean;
  aiAssistantEnabled: boolean;
  platformAnnouncement: string;
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettingsState = {
  maintenanceMode: false,
  allowPublicRoadmapSubmissions: true,
  allowResourceSubmissions: true,
  requireModerationForPublicRoadmaps: false,
  aiAssistantEnabled: true,
  platformAnnouncement: '',
};

const SETTINGS_KEY = 'global_platform_settings';

export async function getPlatformSettings(): Promise<{
  settings: PlatformSettingsState;
  updatedAt: string | null;
}> {
  const model = (prisma as unknown as { platformSetting?: typeof prisma.platformSetting })
    .platformSetting;
  if (!model || typeof model.findUnique !== 'function') {
    return { settings: { ...DEFAULT_PLATFORM_SETTINGS }, updatedAt: null };
  }

  const row = await model.findUnique({ where: { key: SETTINGS_KEY } });
  if (!row || typeof row.value !== 'object' || row.value === null) {
    return { settings: { ...DEFAULT_PLATFORM_SETTINGS }, updatedAt: null };
  }

  const raw = row.value as Partial<PlatformSettingsState>;
  return {
    settings: {
      maintenanceMode:
        typeof raw.maintenanceMode === 'boolean'
          ? raw.maintenanceMode
          : DEFAULT_PLATFORM_SETTINGS.maintenanceMode,
      allowPublicRoadmapSubmissions:
        typeof raw.allowPublicRoadmapSubmissions === 'boolean'
          ? raw.allowPublicRoadmapSubmissions
          : DEFAULT_PLATFORM_SETTINGS.allowPublicRoadmapSubmissions,
      allowResourceSubmissions:
        typeof raw.allowResourceSubmissions === 'boolean'
          ? raw.allowResourceSubmissions
          : DEFAULT_PLATFORM_SETTINGS.allowResourceSubmissions,
      requireModerationForPublicRoadmaps:
        typeof raw.requireModerationForPublicRoadmaps === 'boolean'
          ? raw.requireModerationForPublicRoadmaps
          : DEFAULT_PLATFORM_SETTINGS.requireModerationForPublicRoadmaps,
      aiAssistantEnabled:
        typeof raw.aiAssistantEnabled === 'boolean'
          ? raw.aiAssistantEnabled
          : DEFAULT_PLATFORM_SETTINGS.aiAssistantEnabled,
      platformAnnouncement:
        typeof raw.platformAnnouncement === 'string'
          ? raw.platformAnnouncement
          : DEFAULT_PLATFORM_SETTINGS.platformAnnouncement,
    },
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function updatePlatformSettings(
  input: PlatformSettingsPayload,
  actorId: string,
  ipAddress?: string,
) {
  const current = await getPlatformSettings();
  const nextSettings: PlatformSettingsState = {
    ...current.settings,
    ...input,
  };

  const saved = await prisma.$transaction(async (tx) => {
    const row = await tx.platformSetting.upsert({
      where: { key: SETTINGS_KEY },
      create: {
        key: SETTINGS_KEY,
        value: nextSettings as unknown as Prisma.InputJsonValue,
        updatedById: actorId,
      },
      update: {
        value: nextSettings as unknown as Prisma.InputJsonValue,
        updatedById: actorId,
      },
    });

    await recordAdminAuditLog(
      {
        actorId,
        action: 'PLATFORM_SETTINGS_UPDATED',
        targetType: 'PlatformSetting',
        targetId: SETTINGS_KEY,
        metadata: { changes: input },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );

    return row;
  });

  return {
    settings: nextSettings,
    updatedAt: saved.updatedAt.toISOString(),
  };
}
