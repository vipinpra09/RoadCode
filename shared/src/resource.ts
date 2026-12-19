import { z } from 'zod';

export const ResourceTypeEnum = z.enum([
  'DOCUMENTATION',
  'YOUTUBE',
  'COURSE',
  'ARTICLE',
  'GITHUB',
  'BOOK',
  'OTHER',
]);

export type ResourceType = z.infer<typeof ResourceTypeEnum>;

export function isSafeResourceUrl(val: string, allowRelativeResources = true): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (allowRelativeResources && trimmed.startsWith('/resources/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const safeResourceUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .refine((val) => isSafeResourceUrl(val, true), {
    message: 'Enter a valid URL (including https://) or /resources/ path',
  })
  .optional()
  .nullable()
  .or(z.literal(''));

export const createResourceSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  url: safeResourceUrlSchema,
  description: z.string().trim().max(10000).optional().default(''),
  type: ResourceTypeEnum.default('OTHER'),
  visibility: z.enum(['PRIVATE', 'PUBLIC']).default('PRIVATE'),
  roadmapId: z.string().uuid().optional().nullable(),
  topicId: z.string().uuid().optional().nullable(),
  notes: z.string().max(5000).optional().default(''),
});

export const updateResourceSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200).optional(),
  url: safeResourceUrlSchema,
  description: z.string().trim().max(10000).optional(),
  type: ResourceTypeEnum.optional(),
  visibility: z.enum(['PRIVATE', 'PUBLIC']).optional(),
  roadmapId: z.string().uuid().optional().nullable(),
  topicId: z.string().uuid().optional().nullable(),
  notes: z.string().max(5000).optional(),
});

export type CreateResourceInput = z.infer<typeof createResourceSchema>;
export type UpdateResourceInput = z.infer<typeof updateResourceSchema>;
