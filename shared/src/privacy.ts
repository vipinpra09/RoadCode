import { z } from 'zod';

export const DPDP_NOTICE_VERSION = '2026.1';

/**
 * Verified RoadCode privacy & support contact details (single source of truth).
 * See commit 61ddeb3 for the verified support email address.
 */
export const PRIVACY_CONTACT = {
  dataFiduciary: 'RoadCode — Your True Study Companion',
  officerName: 'Vipin (Data Protection & Grievance Officer)',
  officerShortName: 'Vipin',
  email: 'roadcode.support@gmail.com',
  address: 'Bengaluru, Karnataka, India',
  acknowledgementSlaHours: 24,
  resolutionSlaDays: 7,
} as const;

export const CONSENT_PURPOSES = [
  'CORE_ACCOUNT',
  'AI_PROCESSING',
  'EXTERNAL_INTEGRATIONS',
] as const;

export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

export const GRIEVANCE_CATEGORIES = [
  'ACCESS',
  'CORRECTION',
  'ERASURE',
  'CONSENT',
  'BREACH_CONCERN',
  'OTHER',
] as const;

export type GrievanceCategory = (typeof GRIEVANCE_CATEGORIES)[number];

export const confirmAdultAgeSchema = z.object({ confirmed: z.literal(true) }).strict();

export const updateConsentSchema = z.object({
  purpose: z.enum(CONSENT_PURPOSES),
  granted: z.boolean(),
  noticeVersion: z.string().trim().min(1).max(32).default(DPDP_NOTICE_VERSION),
  mechanism: z.string().trim().min(1).max(80).default('settings_toggle'),
});

export const upsertNomineeSchema = z.object({
  nomineeName: z.string().trim().min(2, 'Nominee name must be at least 2 characters').max(120),
  relationship: z.string().trim().min(2, 'Relationship is required').max(60),
  contactInfo: z
    .string()
    .trim()
    .min(3, 'Provide a contact email, phone, or postal reference')
    .max(200),
  notes: z.string().trim().max(500).optional().default(''),
});

export const createGrievanceSchema = z.object({
  category: z.enum(GRIEVANCE_CATEGORIES),
  subject: z.string().trim().min(4, 'Subject must be at least 4 characters').max(160),
  description: z.string().trim().min(10, 'Please describe your grievance in at least 10 characters').max(10000),
});

export const eraseAccountSchema = z.object({
  currentPassword: z.string().min(1).optional(),
  reauthMethod: z.enum(['password', 'clerk']).optional(),
  reauthChallenge: z.string().trim().min(16).max(128).optional(),
  confirmationText: z
    .string()
    .trim()
    .refine((val) => val === 'DELETE', {
      message: 'Please type DELETE to confirm permanent account erasure',
    }),
});

export const parentalConsentRequestSchema = z.object({
  minorUsername: z
    .string()
    .trim()
    .min(3, 'Minor username must be at least 3 characters')
    .max(20, 'Minor username must be at most 20 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
});

export type UpdateConsentInput = z.infer<typeof updateConsentSchema>;
export type UpsertNomineeInput = z.infer<typeof upsertNomineeSchema>;
export type CreateGrievanceInput = z.infer<typeof createGrievanceSchema>;
export type EraseAccountInput = z.infer<typeof eraseAccountSchema>;
