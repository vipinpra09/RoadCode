import { z } from 'zod';
import { DifficultyEnum, VisibilityEnum, type Difficulty, type Visibility } from './roadmap.js';

export const COMPANY_PACK_ROLES = [
  'SDE',
  'Frontend',
  'Backend',
  'Full Stack',
  'ML / AI',
  'Data Science',
  'System Design',
  'Intern',
] as const;

export const COMPANY_PACK_TIMEFRAMES = [
  'Last 30 Days',
  'Last 3 Months',
  'Last 6 Months',
  'Last 1 Year',
  'All Time',
] as const;

export const POPULAR_COMPANIES = [
  'Google',
  'Amazon',
  'Microsoft',
  'Meta',
  'Apple',
  'Netflix',
  'Uber',
  'Adobe',
  'Atlassian',
  'Flipkart',
  'Razorpay',
  'Oracle',
  'Goldman Sachs',
  'Bloomberg',
  'Stripe',
] as const;

export function toCompanySlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export const updateCompanyPackSchema = z.object({
  company: z.string().trim().min(1).max(80).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(5000).optional(),
  role: z.string().trim().min(1).max(60).optional(),
  timeframe: z.string().trim().min(1).max(40).optional(),
  difficulty: DifficultyEnum.optional(),
  questionCount: z.number().int().min(1).max(10000).nullable().optional(),
  visibility: VisibilityEnum.optional(),
});

export type UpdateCompanyPackInput = z.infer<typeof updateCompanyPackSchema>;

export interface CompanyPackItem {
  id: string;
  company: string;
  companySlug: string;
  title: string;
  description: string;
  role: string;
  timeframe: string;
  difficulty: Difficulty;
  questionCount: number | null;
  fileName: string;
  fileKey: string;
  fileUrl: string;
  mimeType: string;
  sizeBytes: number;
  downloadCount: number;
  visibility: Visibility;
  ownerUsername: string;
  createdAt: string;
  updatedAt: string;
}
