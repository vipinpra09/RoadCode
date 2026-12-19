import { z } from 'zod';
import { DifficultyEnum } from './roadmap.js';
import { generatedTopicSchema, type GeneratedRoadmap } from './ai.js';

export const IMPORT_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const IMPORT_ALLOWED_EXTENSIONS = ['.pdf', '.docx'] as const;
export const IMPORT_MONTHLY_LIMIT = 5;

export const importedSectionSchema = z.object({
  title: z.string().min(1).max(140),
  phaseLabel: z.string().max(60).optional().default('Phase'),
  description: z.string().max(800).default(''),
  topics: z.array(generatedTopicSchema).min(1).max(40),
});

export const importedRoadmapDataSchema = z.object({
  title: z.string().min(2).max(140),
  description: z.string().max(10000).default(''),
  category: z.string().min(1).max(60).default('General'),
  difficulty: DifficultyEnum.default('BEGINNER'),
  targetDurationDays: z.number().int().min(1).max(1825).default(60),
  dailyStudyMinutes: z.number().int().min(15).max(720).default(90),
  sections: z.array(importedSectionSchema).min(1).max(30),
});

export const importAiExtractionResponseSchema = z.object({
  roadmap: importedRoadmapDataSchema,
  warnings: z.array(z.string().max(400)).max(20).default([]),
});

export const importRoadmapPreviewSchema = z.object({
  roadmap: importedRoadmapDataSchema,
  warnings: z.array(z.string().max(400)).default([]),
  metadata: z.object({
    fileName: z.string(),
    fileType: z.enum(['pdf', 'docx']),
    pageCount: z.number().int().nonnegative().optional(),
    extractedCharCount: z.number().int().nonnegative(),
    sectionsDetected: z.number().int().nonnegative(),
    topicsDetected: z.number().int().nonnegative(),
    chunked: z.boolean().default(false),
  }),
});

export const confirmImportedRoadmapSchema = importedRoadmapDataSchema;

export type ImportedRoadmapData = z.infer<typeof importedRoadmapDataSchema> & GeneratedRoadmap;
export type ImportRoadmapPreview = z.infer<typeof importRoadmapPreviewSchema>;
