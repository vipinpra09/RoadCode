import { z } from 'zod';

export const createStudySessionSchema = z.object({
  roadmapId: z.string().uuid().optional().nullable(),
  topicId: z.string().uuid().optional().nullable(),
  startedAt: z.string().datetime().optional(),
  endedAt: z.string().datetime().optional().nullable(),
  durationMinutes: z.number().int().min(0).max(1440).optional(),
  notes: z.string().max(4000).optional().default(''),
  completed: z.boolean().optional().default(true),
});

export const completeStudySessionSchema = z.object({
  endedAt: z.string().datetime().optional(),
  durationMinutes: z.number().int().min(1).max(1440).optional(),
  notes: z.string().max(4000).optional(),
  markTopicCompleted: z.boolean().optional().default(false),
});

export const studyPlanItemInputSchema = z.object({
  id: z.string().uuid().optional(),
  topicId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(1).max(200),
  scheduledDate: z.string().datetime(),
  plannedMinutes: z.number().int().min(5).max(720),
  completed: z.boolean().default(false),
  missed: z.boolean().default(false),
  notes: z.string().max(1000).optional().default(''),
});

export const createStudyPlanSchema = z.object({
  title: z.string().trim().min(2).max(140),
  roadmapId: z.string().uuid().optional().nullable(),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  notes: z.string().max(2000).optional().default(''),
  items: z.array(studyPlanItemInputSchema).min(1).max(100),
});

export const updateStudyPlanSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  notes: z.string().max(2000).optional(),
  items: z.array(studyPlanItemInputSchema).optional(),
  toggleItemId: z.string().uuid().optional(),
  toggleCompleted: z.boolean().optional(),
  markMissedItemId: z.string().uuid().optional(),
  rescheduleItemId: z.string().uuid().optional(),
  newScheduledDate: z.string().datetime().optional(),
});

export type CreateStudySessionInput = z.infer<typeof createStudySessionSchema>;
export type CreateStudyPlanInput = z.infer<typeof createStudyPlanSchema>;
export type UpdateStudyPlanInput = z.infer<typeof updateStudyPlanSchema>;
