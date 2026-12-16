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

export const createResourceSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  url: z
    .string()
    .trim()
    .max(1000)
    .refine(
      (val) => {
        if (!val) return true;
        if (val.startsWith('/resources/')) return true;
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'Enter a valid URL (including https://) or /resources/ path' },
    )
    .optional()
    .nullable()
    .or(z.literal('')),
  description: z.string().trim().max(2000).optional().default(''),
  type: ResourceTypeEnum.default('OTHER'),
  visibility: z.enum(['PRIVATE', 'PUBLIC']).default('PRIVATE'),
  roadmapId: z.string().uuid().optional().nullable(),
  topicId: z.string().uuid().optional().nullable(),
  notes: z.string().max(5000).optional().default(''),
  verified: z.boolean().optional().default(true),
});

export const updateResourceSchema = createResourceSchema.partial();

export type CreateResourceInput = z.infer<typeof createResourceSchema>;
export type UpdateResourceInput = z.infer<typeof updateResourceSchema>;
