import { z } from 'zod';
import { nameSchema, usernameSchema } from './auth.js';

export const analyticsRangeSchema = z.enum(['7d', '30d', '90d', 'all']).default('30d');
export type AnalyticsRange = z.infer<typeof analyticsRangeSchema>;

export const updatePreferencesSchema = z.object({
  dailyGoalMinutes: z.number().int().min(10).max(720).optional(),
  preferredDifficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT']).optional(),
  learningStyle: z.string().trim().max(120).optional(),
  showAiPanel: z.boolean().optional(),
  compactSidebar: z.boolean().optional(),
});

export const updateUsernameSchema = z.object({
  username: usernameSchema,
  currentPassword: z.string().min(1).optional(),
  reauthMethod: z.enum(['password', 'clerk']).optional(),
  reauthChallenge: z.string().trim().min(16).max(128).optional(),
});

export const updateProfileSchema = z.object({
  name: nameSchema,
  course: z.string().trim().max(120, 'Course must be at most 120 characters').optional(),
  department: z
    .string()
    .trim()
    .max(120, 'Department must be at most 120 characters')
    .optional(),
});

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
export type UpdateUsernameInput = z.infer<typeof updateUsernameSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
