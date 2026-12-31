import { z } from 'zod';
import { DifficultyEnum, PriorityEnum } from './roadmap.js';
import { isSafeResourceUrl, ResourceTypeEnum } from './resource.js';

export const aiModelSchema = z.string().trim().max(80).optional();

export const generateRoadmapRequestSchema = z.object({
  prompt: z.string().trim().min(8, 'Describe what you want to learn').max(10000),
  subject: z.string().trim().max(120).optional(),
  currentLevel: DifficultyEnum.optional(),
  learningGoal: z.string().trim().max(400).optional(),
  dailyStudyMinutes: z.number().int().min(15).max(720).optional(),
  targetDurationDays: z.number().int().min(7).max(730).optional(),
  preferredTechnologies: z.string().trim().max(300).optional(),
  learningPreferences: z.string().trim().max(400).optional(),
  model: aiModelSchema,
});

export const generatedResourceSchema = z.object({
  title: z.string().min(1).max(200),
  type: ResourceTypeEnum.default('DOCUMENTATION'),
  url: z
    .string()
    .max(500)
    .refine((val) => isSafeResourceUrl(val, true), {
      message: 'Resource URL must use http(s):// or /resources/',
    })
    .optional()
    .nullable(),
  description: z.string().max(600).default(''),
  verified: z.boolean().default(false),
});

export const generatedTopicSchema = z.object({
  title: z.string().min(1).max(180),
  description: z.string().max(1500).default(''),
  difficulty: DifficultyEnum.default('BEGINNER'),
  priority: PriorityEnum.default('MEDIUM'),
  estimatedMinutes: z.number().int().min(10).max(2400).default(60),
  prerequisites: z.array(z.string().max(200)).max(10).default([]),
  learningObjectives: z.array(z.string().max(300)).max(10).default([]),
  subtopics: z.array(z.string().max(200)).max(15).default([]),
  recommendedResources: z.array(generatedResourceSchema).max(5).default([]),
});

export const generatedSectionSchema = z.object({
  title: z.string().min(1).max(140),
  phaseLabel: z.string().max(60).optional().default('Phase'),
  description: z.string().max(800).default(''),
  topics: z.array(generatedTopicSchema).min(1).max(25),
});

export const generatedRoadmapSchema = z.object({
  title: z.string().min(2).max(140),
  description: z.string().max(10000),
  category: z.string().min(1).max(60),
  difficulty: DifficultyEnum.default('BEGINNER'),
  targetDurationDays: z.number().int().min(1).max(1825).default(60),
  dailyStudyMinutes: z.number().int().min(15).max(720).default(90),
  sections: z.array(generatedSectionSchema).min(1).max(15),
});

export type GeneratedRoadmap = z.infer<typeof generatedRoadmapSchema>;

export const improveRoadmapRequestSchema = z.object({
  roadmapId: z.string().uuid(),
  instruction: z.string().trim().min(4, 'Enter how you would like to improve this roadmap').max(1000),
  preset: z
    .enum([
      'EXPAND',
      'ADD_MISSING_TOPICS',
      'REORGANIZE_PHASES',
      'BEGINNER_FRIENDLY',
      'INDUSTRY_ORIENTED',
      'ADVANCED_CONCEPTS',
      'REDUCE_DURATION',
      'CUSTOM',
    ])
    .default('CUSTOM'),
  model: aiModelSchema,
});

export const improvedRoadmapResponseSchema = z.object({
  summary: z.string(),
  rationale: z.array(z.string()).default([]),
  proposedRoadmap: generatedRoadmapSchema,
});

export const analyzeProgressRequestSchema = z.object({
  roadmapId: z.string().uuid().optional(),
  days: z.number().int().min(7).max(365).default(30),
  model: aiModelSchema,
});

export const progressAnalysisResponseSchema = z.object({
  headline: z.string(),
  consistencyScore: z.number().min(0).max(100),
  summary: z.string(),
  strengths: z.array(z.string()),
  delayedOrWeakAreas: z.array(z.string()),
  inactiveRoadmaps: z.array(z.string()),
  recommendations: z.array(
    z.object({
      title: z.string(),
      action: z.string(),
      priority: PriorityEnum,
    }),
  ),
  weeklySummary: z.string(),
});

export const createAiStudyPlanRequestSchema = z.object({
  roadmapId: z.string().uuid().optional(),
  days: z.number().int().min(1).max(14).default(7),
  dailyStudyMinutes: z.number().int().min(15).max(720).default(90),
  startDate: z.string().optional(),
  focusNotes: z.string().max(500).optional(),
  model: aiModelSchema,
});

export const generatedStudyPlanSchema = z.object({
  title: z.string().min(2).max(140),
  strategySummary: z.string().max(1000),
  items: z
    .array(
      z.object({
        dayOffset: z.number().int().min(0).max(30),
        topicId: z.string().uuid().optional().nullable(),
        topicTitle: z.string().min(1).max(200),
        plannedMinutes: z.number().int().min(10).max(480),
        focusNotes: z.string().max(500).default(''),
      }),
    )
    .min(1)
    .max(100),
});

export const generateQuizRequestSchema = z.object({
  roadmapId: z.string().uuid().optional(),
  topicId: z.string().uuid().optional(),
  topicTitle: z.string().trim().min(2).max(200).optional(),
  difficulty: DifficultyEnum.default('INTERMEDIATE'),
  questionCount: z.number().int().min(3).max(15).default(5),
  model: aiModelSchema,
});

export const generatedQuizSchema = z.object({
  title: z.string().min(2).max(160),
  questions: z
    .array(
      z.object({
        questionType: z.enum(['MULTIPLE_CHOICE', 'TRUE_FALSE', 'SHORT_ANSWER']),
        prompt: z.string().min(5).max(1000),
        options: z.array(z.string().trim().min(1).max(500)).max(4).default([]),
        correctAnswer: z.string().trim().min(1).max(500),
        explanation: z.string().min(1).max(1200),
        conceptTag: z.string().max(100).default('Core Concept'),
      }).refine((question) => {
        const options = question.options.map((option) => option.toLowerCase());
        if (question.questionType === 'SHORT_ANSWER') return options.length === 0;
        if (!question.options.includes(question.correctAnswer)) return false;
        if (question.questionType === 'TRUE_FALSE') {
          return options.length === 2 && options.includes('true') && options.includes('false');
        }
        return options.length === 4 && new Set(options).size === 4;
      }, { message: 'Provide distinct options and a matching answer for the question type.' }),
    )
    .min(3)
    .max(15),
});

export const submitQuizSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid(),
        answer: z.string().max(1000),
      }),
    )
    .min(1),
});

export const aiChatRequestSchema = z.object({
  conversationId: z.string().uuid().optional(),
  roadmapId: z.string().uuid().optional().nullable(),
  message: z.string().trim().min(1, 'Message cannot be empty').max(4000),
  model: aiModelSchema,
});

export const findResourcesRequestSchema = z.object({
  query: z.string().trim().min(2, 'Enter a topic or skill').max(300),
  roadmapId: z.string().uuid().optional(),
  topicId: z.string().uuid().optional(),
  preferredTypes: z.array(ResourceTypeEnum).optional(),
  model: aiModelSchema,
});

export const ResourceProviderEnum = z.enum(['tinyfish', 'gemini']);
export type ResourceProvider = z.infer<typeof ResourceProviderEnum>;

export const ResourceVerificationStatusEnum = z.enum([
  'VERIFIED',
  'SEARCH_RETRIEVED',
  'UNVERIFIED',
]);
export type ResourceVerificationStatus = z.infer<typeof ResourceVerificationStatusEnum>;

export const foundResourcesResponseSchema = z.object({
  topic: z.string(),
  verificationNotice: z.string(),
  provider: ResourceProviderEnum.optional(),
  resources: z.array(
    z.object({
      title: z.string(),
      type: ResourceTypeEnum,
      url: z.string().nullable().optional(),
      searchHint: z.string(),
      description: z.string(),
      whyUseful: z.string(),
      verified: z.boolean(),
      provider: ResourceProviderEnum.optional(),
      verificationStatus: ResourceVerificationStatusEnum.optional(),
    }),
  ),
});
