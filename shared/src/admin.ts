import { z } from 'zod';

export const adminDateRangeSchema = z.enum(['7d', '30d', '90d', 'all']).default('30d');
export type AdminDateRange = z.infer<typeof adminDateRangeSchema>;

export const userRoleSchema = z.enum(['USER', 'ADMIN']);
export const accountStatusSchema = z.enum(['ACTIVE', 'SUSPENDED']);
export const moderationStatusSchema = z.enum([
  'NONE',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'REPORTED',
]);

export type ModerationStatus = z.infer<typeof moderationStatusSchema>;

export const updateUserRoleSchema = z.object({
  role: userRoleSchema,
  reason: z.string().trim().max(300).optional().default(''),
});

export const updateUserStatusSchema = z.object({
  status: accountStatusSchema,
  reason: z.string().trim().max(300).optional().default(''),
});

export const moderateRoadmapSchema = z.object({
  moderationStatus: moderationStatusSchema.optional(),
  moderationReason: z.string().trim().max(500).optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).optional(),
  status: z.enum(['ACTIVE', 'COMPLETED', 'PAUSED', 'ARCHIVED']).optional(),
  isFeatured: z.boolean().optional(),
});

export const moderateResourceSchema = z.object({
  moderationStatus: moderationStatusSchema.optional(),
  moderationReason: z.string().trim().max(500).optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).optional(),
  verified: z.boolean().optional(),
});

export const updateAdminResourceSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  url: z.string().trim().max(1000).nullable().optional(),
  description: z.string().trim().max(2000).optional(),
  type: z
    .enum(['DOCUMENTATION', 'YOUTUBE', 'COURSE', 'ARTICLE', 'GITHUB', 'BOOK', 'OTHER'])
    .optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).optional(),
  verified: z.boolean().optional(),
});

export const updateAdminPrivacyRequestSchema = z.object({
  status: z.enum(['ACKNOWLEDGED', 'IN_REVIEW', 'RESOLVED', 'CLOSED']),
  resolutionNotes: z.string().trim().max(2000).optional(),
  assignToSelf: z.boolean().optional(),
});

export const platformSettingsSchema = z.object({
  maintenanceMode: z.boolean().optional(),
  allowPublicRoadmapSubmissions: z.boolean().optional(),
  allowResourceSubmissions: z.boolean().optional(),
  requireModerationForPublicRoadmaps: z.boolean().optional(),
  aiAssistantEnabled: z.boolean().optional(),
  platformAnnouncement: z.string().trim().max(500).optional(),
});

export type PlatformSettingsPayload = z.infer<typeof platformSettingsSchema>;
