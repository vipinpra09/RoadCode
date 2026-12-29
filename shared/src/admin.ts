import { z } from 'zod';
import { aiModelSchema, generatedRoadmapSchema } from './ai.js';
import { DifficultyEnum } from './roadmap.js';
import { isSafeResourceUrl, ResourceTypeEnum, safeResourceUrlSchema } from './resource.js';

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
  url: safeResourceUrlSchema,
  description: z.string().trim().max(10000).optional(),
  type: z
    .enum(['DOCUMENTATION', 'YOUTUBE', 'COURSE', 'ARTICLE', 'GITHUB', 'BOOK', 'OTHER'])
    .optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).optional(),
  verified: z.boolean().optional(),
});

export const createAdminResourceSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  url: safeResourceUrlSchema,
  description: z.string().trim().max(10000).optional().default(''),
  type: ResourceTypeEnum.default('OTHER'),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).default('PUBLIC'),
  verified: z.boolean().optional().default(true),
  roadmapId: z.string().uuid().optional().nullable(),
});

export const bulkDeleteAdminResourcesSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, 'Select at least one resource').max(100),
});

export const adminRoadmapTopicInputSchema = z.object({
  title: z.string().trim().min(1, 'Topic title is required').max(180),
  description: z.string().trim().max(10000).optional().default(''),
  estimatedMinutes: z.number().int().min(5).max(10000).optional().default(60),
  difficulty: DifficultyEnum.optional().default('BEGINNER'),
});

export const adminRoadmapSectionInputSchema = z.object({
  title: z.string().trim().min(1, 'Section title is required').max(140),
  phaseLabel: z.string().trim().max(60).optional().nullable(),
  description: z.string().trim().max(1000).optional().default(''),
  topics: z.array(adminRoadmapTopicInputSchema).max(50).optional().default([]),
});

export const createAdminRoadmapSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(140),
  description: z.string().trim().max(10000).optional().default(''),
  category: z.string().trim().min(1, 'Category is required').max(60),
  difficulty: DifficultyEnum.default('BEGINNER'),
  dailyStudyMinutes: z.number().int().min(10).max(960).optional().nullable(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).default('PUBLIC'),
  isFeatured: z.boolean().optional().default(false),
  sections: z.array(adminRoadmapSectionInputSchema).max(30).optional().default([]),
});

export const adminAiGenerateRoadmapSchema = z.object({
  pastedRoadmap: z
    .string()
    .trim()
    .min(10, 'Paste your roadmap or describe what to build (at least 10 characters)')
    .max(30000),
  title: z.string().trim().max(140).optional(),
  category: z.string().trim().max(60).optional(),
  difficulty: DifficultyEnum.optional(),
  model: aiModelSchema,
});

export const adminAiSaveRoadmapSchema = z.object({
  draft: generatedRoadmapSchema,
  isFeatured: z.boolean().optional().default(false),
});

export const adminAiEditRoadmapSchema = z.object({
  instruction: z
    .string()
    .trim()
    .min(4, 'Describe how you would like to edit this roadmap')
    .max(15000),
  preset: z
    .enum([
      'ADD_MISSING_TOPICS',
      'SIMPLIFY_BEGINNER',
      'MAKE_INTERVIEW_READY',
      'CONDENSE_30_DAYS',
      'CUSTOM',
    ])
    .optional()
    .default('CUSTOM'),
  model: aiModelSchema,
});

export const adminAiApplyRoadmapEditSchema = z.object({
  proposedRoadmap: generatedRoadmapSchema,
});

export const updateAdminRoadmapSchema = z.object({
  roadmap: generatedRoadmapSchema,
  visibility: z.enum(['PUBLIC', 'PRIVATE']).optional(),
  isFeatured: z.boolean().optional(),
});

export const addAdminRoadmapResourceSchema = z.object({
  sectionId: z.string().uuid().optional().nullable(),
  topicId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(1).max(200),
  url: z
    .string()
    .trim()
    .url()
    .max(1000)
    .refine((value) => isSafeResourceUrl(value, false), {
      message: 'Resource URL must use http:// or https://',
    }),
  type: z
    .enum(['DOCUMENTATION', 'YOUTUBE', 'COURSE', 'ARTICLE', 'GITHUB', 'BOOK', 'OTHER'])
    .optional()
    .default('YOUTUBE'),
  description: z.string().trim().max(1000).optional().default(''),
});

export const updateAdminPrivacyRequestSchema = z.object({
  status: z.enum(['ACKNOWLEDGED', 'IN_REVIEW', 'RESOLVED', 'CLOSED']),
  resolutionNotes: z.string().trim().max(10000).optional(),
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
