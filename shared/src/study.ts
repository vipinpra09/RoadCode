import { z } from 'zod';

export const createStudySessionSchema = z.object({
  roadmapId: z.string().uuid().optional().nullable(),
  topicId: z.string().uuid().optional().nullable(),
  startedAt: z.string().datetime().optional(),
  endedAt: z.string().datetime().optional().nullable(),
  durationMinutes: z.number().int().min(0).max(1440).optional(),
  durationSeconds: z.number().int().min(1).max(86400).optional(),
  idempotencyKey: z.string().uuid().optional(),
  expectedAccountId: z.string().uuid().optional(),
  notes: z.string().max(4000).optional().default(''),
  completed: z.boolean().optional().default(true),
}).refine((v) => v.durationSeconds === undefined || (v.completed && !!v.idempotencyKey && !!v.expectedAccountId && v.durationMinutes === undefined), { message: 'Precise tracking requires a completed, account-scoped idempotent event.' });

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
}).refine((item) => !(item.completed && item.missed), { message: 'An item cannot be both completed and missed' });

export const createStudyPlanSchema = z
  .object({
    title: z.string().trim().min(2).max(140),
    roadmapId: z.string().uuid().optional().nullable(),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
    notes: z.string().max(10000).optional().default(''),
    items: z.array(studyPlanItemInputSchema).min(1).max(100),
  })
  .superRefine((plan, ctx) => {
    plan.items.forEach((item, index) => {
      if (new Date(item.scheduledDate) < new Date(plan.startDate) || new Date(item.scheduledDate) > new Date(plan.endDate)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index, 'scheduledDate'], message: 'Scheduled date must be within the plan dates' });
      }
    });
    if (new Date(plan.startDate) > new Date(plan.endDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'End date must be on or after the start date',
      });
    }
  });

export const updateStudyPlanSchema = z
  .object({
    title: z.string().trim().min(2).max(140).optional(),
    notes: z.string().max(10000).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    items: z.array(studyPlanItemInputSchema).min(1).max(100).optional(),
    expectedVersion: z.number().int().nonnegative().optional(),
    editItemId: z.string().uuid().optional(),
    itemTitle: z.string().trim().min(1).max(200).optional(),
    toggleItemId: z.string().uuid().optional(),
    toggleCompleted: z.boolean().optional(),
    markMissedItemId: z.string().uuid().optional(),
    rescheduleItemId: z.string().uuid().optional(),
    newScheduledDate: z.string().datetime().optional(),
  })
  .superRefine((plan, ctx) => {
    const operations = [plan.items, plan.editItemId, plan.toggleItemId, plan.markMissedItemId, plan.rescheduleItemId].filter(Boolean);
    if (operations.length > 1) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Only one item update operation is allowed at a time' });
    if (Boolean(plan.editItemId) !== Boolean(plan.itemTitle)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Editing a title requires an item and title' });
    if (Boolean(plan.rescheduleItemId) !== Boolean(plan.newScheduledDate)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Rescheduling requires an item and a date' });
    if (plan.toggleCompleted !== undefined && !plan.toggleItemId) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'A completion value requires an item' });
    if (plan.startDate && plan.endDate && new Date(plan.startDate) > new Date(plan.endDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'End date must be on or after the start date',
      });
    }
  });

export type CreateStudySessionInput = z.infer<typeof createStudySessionSchema>;
export type CreateStudyPlanInput = z.infer<typeof createStudyPlanSchema>;
export type UpdateStudyPlanInput = z.infer<typeof updateStudyPlanSchema>;
