import { z } from 'zod';

export const DifficultyEnum = z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT']);
export const PriorityEnum = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
export const TopicStatusEnum = z.enum(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD']);
export const VisibilityEnum = z.enum(['PRIVATE', 'PUBLIC']);
export const RoadmapStatusEnum = z.enum(['ACTIVE', 'COMPLETED', 'PAUSED', 'ARCHIVED']);

export type Difficulty = z.infer<typeof DifficultyEnum>;
export type Priority = z.infer<typeof PriorityEnum>;
export type TopicStatus = z.infer<typeof TopicStatusEnum>;
export type Visibility = z.infer<typeof VisibilityEnum>;

export const optionalHttpUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Link URL must start with http:// or https://' },
  )
  .optional();

export const subtopicSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  completed: z.boolean().default(false),
});

export type SubtopicItem = z.infer<typeof subtopicSchema>;

export const createRoadmapSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(140),
  description: z.string().trim().max(10000).optional().default(''),
  url: optionalHttpUrlSchema,
  category: z.string().trim().min(1, 'Category is required').max(60),
  difficulty: DifficultyEnum.default('BEGINNER'),
  targetDurationDays: z.number().int().min(1).max(1825).optional().nullable(),
  targetCompletionDate: z.string().datetime().optional().nullable(),
  dailyStudyMinutes: z.number().int().min(10).max(960).optional().nullable(),
  visibility: VisibilityEnum.default('PRIVATE'),
  status: RoadmapStatusEnum.default('ACTIVE'),
});

export const updateRoadmapSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  description: z.string().trim().max(10000).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  difficulty: DifficultyEnum.optional(),
  targetDurationDays: z.number().int().min(1).max(1825).optional().nullable(),
  targetCompletionDate: z.string().datetime().optional().nullable(),
  dailyStudyMinutes: z.number().int().min(10).max(960).optional().nullable(),
  visibility: VisibilityEnum.optional(),
  status: RoadmapStatusEnum.optional(),
});

export const RESERVED_GRAPH_NODE_IDS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

export function isReservedGraphKey(key: string): boolean {
  return RESERVED_GRAPH_NODE_IDS.has(key);
}

const safeGraphIdSchema = (label: string, maxLen: number) =>
  z
    .string()
    .min(1)
    .max(maxLen)
    .refine((id) => !isReservedGraphKey(id), {
      message: `${label} cannot be a reserved key (__proto__, constructor, prototype)`,
    });

export const graphNodeSchema = z.object({
  id: safeGraphIdSchema('Node ID', 100),
  kind: z.enum(['PHASE', 'TOPIC']).default('TOPIC'),
  title: z.string().trim().min(1, 'Node title is required').max(180),
  description: z.string().trim().max(10000).optional().default(''),
  url: optionalHttpUrlSchema,
  difficulty: DifficultyEnum.optional().default('BEGINNER'),
  priority: PriorityEnum.optional().default('MEDIUM'),
  estimatedMinutes: z.number().int().min(5).max(10000).optional().default(60),
  x: z.number().min(0).max(5000),
  y: z.number().min(0).max(5000),
});

export const graphEdgeSchema = z.object({
  id: safeGraphIdSchema('Edge ID', 120),
  source: safeGraphIdSchema('Edge source', 100),
  target: safeGraphIdSchema('Edge target', 100),
  label: z.string().trim().max(60).optional().default(''),
});

export type GraphNodeInput = z.infer<typeof graphNodeSchema>;
export type GraphEdgeInput = z.infer<typeof graphEdgeSchema>;

function validateGraphIntegrity(
  data: { nodes: GraphNodeInput[]; edges: GraphEdgeInput[] },
  ctx: z.RefinementCtx,
): void {
  const nodeIds = new Set<string>();
  data.nodes.forEach((node, index) => {
    if (nodeIds.has(node.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['nodes', index, 'id'],
        message: `Duplicate node ID "${node.id}"`,
      });
    } else {
      nodeIds.add(node.id);
    }
  });

  const edgeIds = new Set<string>();
  data.edges.forEach((edge, index) => {
    if (edgeIds.has(edge.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['edges', index, 'id'],
        message: `Duplicate edge ID "${edge.id}"`,
      });
    } else {
      edgeIds.add(edge.id);
    }

    if (!nodeIds.has(edge.source)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['edges', index, 'source'],
        message: `Edge "${edge.id}" references missing source node "${edge.source}"`,
      });
    }
    if (!nodeIds.has(edge.target)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['edges', index, 'target'],
        message: `Edge "${edge.id}" references missing target node "${edge.target}"`,
      });
    }
    if (edge.source === edge.target) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['edges', index],
        message: `Edge "${edge.id}" cannot connect node "${edge.source}" to itself`,
      });
    }
  });
}

export const MAX_GRAPH_NODES = 150;
export const MAX_GRAPH_EDGES = 400;

export const createRoadmapFromGraphSchema = z
  .object({
    title: z.string().trim().min(2, 'Title must be at least 2 characters').max(140),
    description: z.string().trim().max(10000).optional().default(''),
    category: z.string().trim().min(1, 'Category is required').max(60),
    difficulty: DifficultyEnum.default('BEGINNER'),
    visibility: VisibilityEnum.default('PRIVATE'),
    nodes: z.array(graphNodeSchema).min(1, 'Add at least one node to save').max(MAX_GRAPH_NODES),
    edges: z.array(graphEdgeSchema).max(MAX_GRAPH_EDGES).default([]),
  })
  .superRefine(validateGraphIntegrity);

export const updateRoadmapGraphSchema = z
  .object({
    nodes: z.array(graphNodeSchema).min(1).max(MAX_GRAPH_NODES),
    edges: z.array(graphEdgeSchema).max(MAX_GRAPH_EDGES).default([]),
  })
  .superRefine(validateGraphIntegrity);

export type CreateRoadmapFromGraphInput = z.infer<typeof createRoadmapFromGraphSchema>;
export type UpdateRoadmapGraphInput = z.infer<typeof updateRoadmapGraphSchema>;

export const createSectionSchema = z.object({
  title: z.string().trim().min(1, 'Section title is required').max(140),
  description: z.string().trim().max(1000).optional().default(''),
  phaseLabel: z.string().trim().max(60).optional().nullable(),
  orderIndex: z.number().int().min(0).optional(),
});

export const updateSectionSchema = createSectionSchema.partial();

export const reorderSectionsSchema = z.object({
  roadmapId: z.string().uuid(),
  sectionIds: z.array(z.string().uuid()).min(1),
});

export const createTopicSchema = z.object({
  title: z.string().trim().min(1, 'Topic title is required').max(180),
  description: z.string().trim().max(3000).optional().default(''),
  url: optionalHttpUrlSchema,
  notes: z.string().max(20000).optional().default(''),
  learningObjectives: z.array(z.string().trim().min(1).max(300)).max(20).optional().default([]),
  subtopics: z.array(subtopicSchema).max(50).optional().default([]),
  prerequisites: z.array(z.string().trim().min(1).max(200)).max(20).optional().default([]),
  difficulty: DifficultyEnum.default('BEGINNER'),
  priority: PriorityEnum.default('MEDIUM'),
  estimatedMinutes: z.number().int().min(5).max(10000).default(60),
  actualMinutes: z.number().int().min(0).max(100000).default(0),
  status: TopicStatusEnum.default('NOT_STARTED'),
  orderIndex: z.number().int().min(0).optional(),
});

export const updateTopicSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().max(3000).optional(),
  url: optionalHttpUrlSchema,
  notes: z.string().max(20000).optional(),
  learningObjectives: z.array(z.string().trim().min(1).max(300)).max(20).optional(),
  subtopics: z.array(subtopicSchema).max(50).optional(),
  prerequisites: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  difficulty: DifficultyEnum.optional(),
  priority: PriorityEnum.optional(),
  estimatedMinutes: z.number().int().min(5).max(10000).optional(),
  actualMinutes: z.number().int().min(0).max(100000).optional(),
  status: TopicStatusEnum.optional(),
  orderIndex: z.number().int().min(0).optional(),
  sectionId: z.string().uuid().optional(),
});

export const updateTopicStatusSchema = z.object({
  status: TopicStatusEnum,
});

export const reorderTopicsSchema = z.object({
  roadmapId: z.string().uuid(),
  items: z
    .array(
      z.object({
        id: z.string().uuid(),
        sectionId: z.string().uuid(),
        orderIndex: z.number().int().min(0),
      }),
    )
    .min(1),
});

export type CreateRoadmapInput = z.infer<typeof createRoadmapSchema>;
export type UpdateRoadmapInput = z.infer<typeof updateRoadmapSchema>;
export type CreateSectionInput = z.infer<typeof createSectionSchema>;
export type UpdateSectionInput = z.infer<typeof updateSectionSchema>;
export type CreateTopicInput = z.infer<typeof createTopicSchema>;
export type UpdateTopicInput = z.infer<typeof updateTopicSchema>;

export interface RoadmapProgressSummary {
  totalTopics: number;
  completedTopics: number;
  inProgressTopics: number;
  onHoldTopics: number;
  notStartedTopics: number;
  percentage: number;
  totalEstimatedMinutes: number;
  totalActualMinutes: number;
}

export const ATTACHMENT_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB off-DB object storage
export const ATTACHMENT_LEGACY_DB_MAX_BYTES = 50 * 1024; // 50 KB fallback when object storage is unconfigured in dev/test
export const ATTACHMENT_MAX_PER_ROADMAP = 5;
export const ATTACHMENT_ALLOWED_EXTENSIONS = ['.xlsx'] as const;
export type AttachmentFileType = 'pdf' | 'xlsx';

export const ATTACHMENT_MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export interface RoadmapAttachmentItem {
  id: string;
  roadmapId: string;
  fileName: string;
  fileType: AttachmentFileType;
  mimeType: string;
  sizeBytes: number;
  fileUrl?: string | null;
  storageType?: 'object' | 'legacy_db';
  createdAt: string;
}

export const roadmapFeedbackInputSchema = z.object({
  perceivedDifficulty: DifficultyEnum.nullable().optional(),
  hoursSpent: z.number().int().min(1).max(2000).nullable().optional(),
  comment: z.string().trim().max(600).optional().default(''),
});

export type RoadmapFeedbackInput = z.infer<typeof roadmapFeedbackInputSchema>;

export const toggleShareCardSchema = z.object({
  enabled: z.boolean(),
});

export type ToggleShareCardInput = z.infer<typeof toggleShareCardSchema>;

export interface RoadmapCommunitySummary {
  likeCount: number;
  bookmarkCount: number;
  cloneCount: number;
  userLiked: boolean;
  userBookmarked: boolean;
  feedbackCount: number;
  avgHoursSpent: number | null;
  topDifficulty: Difficulty | null;
}

export interface RoadmapUpstreamUpdateInfo {
  available: boolean;
  sourceId: string;
  sourceTitle: string;
  sourceUpdatedAt: string;
  newTopicsCount: number;
  addedSectionTitles: string[];
}

export interface RoadmapFeedbackEntry {
  id: string;
  userId: string;
  username: string;
  perceivedDifficulty: Difficulty | null;
  hoursSpent: number | null;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShareProgressCardData {
  slug: string;
  roadmapId: string;
  title: string;
  description: string;
  category: string;
  difficulty: Difficulty;
  ownerUsername: string;
  ownerName: string;
  progress: RoadmapProgressSummary;
  sections: Array<{
    title: string;
    totalTopics: number;
    completedTopics: number;
    percentage: number;
  }>;
  isPublicRoadmap: boolean;
  updatedAt: string;
}
