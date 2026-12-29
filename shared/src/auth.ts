import { z } from 'zod';

export const nameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(80, 'Name must be at most 80 characters');

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(20, 'Username must be at most 20 characters')
  .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

export const registerSchema = z
  .object({
    name: z.string().trim().max(80, 'Name must be at most 80 characters').optional().default(''),
    course: z
      .string()
      .trim()
      .max(120, 'Course must be at most 120 characters')
      .optional()
      .default(''),
    department: z
      .string()
      .trim()
      .max(120, 'Department must be at most 120 characters')
      .optional()
      .default(''),
    username: usernameSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    consentAccepted: z.boolean().refine((val) => val === true, {
      message: 'Core account consent is required to create an account',
    }),
    aiConsent: z.boolean().optional().default(false),
    isAdultConfirmed: z.boolean(),
    parentalConsentToken: z.string().trim().min(10).max(512).optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })
  .refine((data) => data.isAdultConfirmed || Boolean(data.parentalConsentToken), {
    message:
      'You must confirm you are 18+ or provide a verifiable parental consent token from an adult guardian',
    path: ['isAdultConfirmed'],
  });

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
    confirmNewPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: 'New passwords do not match',
    path: ['confirmNewPassword'],
  });

export const recoverAccountSchema = z
  .object({
    username: usernameSchema,
    recoveryCode: z.string().trim().min(8, 'Recovery code is required'),
    newPassword: passwordSchema,
    confirmNewPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: 'New passwords do not match',
    path: ['confirmNewPassword'],
  });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RecoverAccountInput = z.infer<typeof recoverAccountSchema>;

export type UserRole = 'USER' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED';
export type AuthProvider = 'LEGACY' | 'LEGACY_LINKED' | 'CLERK';

export interface AuthUser {
  id: string;
  name: string;
  course?: string;
  department?: string;
  username: string;
  role: UserRole;
  status: AccountStatus;
  authProvider?: AuthProvider;
  clerkLinked?: boolean;
  hasPassword?: boolean;
  createdAt: string;
  updatedAt: string;
}

export const clerkLinkExistingSchema = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

export const clerkOnboardingSchema = z
  .object({
    name: z.string().trim().max(80, 'Name must be at most 80 characters').optional().default(''),
    course: z
      .string()
      .trim()
      .max(120, 'Course must be at most 120 characters')
      .optional()
      .default(''),
    department: z
      .string()
      .trim()
      .max(120, 'Department must be at most 120 characters')
      .optional()
      .default(''),
    username: usernameSchema,
    consentAccepted: z.boolean().refine((val) => val === true, {
      message: 'Core account consent is required to create an account',
    }),
    aiConsent: z.boolean().optional().default(false),
    isAdultConfirmed: z.boolean().optional(),
    parentalConsentToken: z.string().trim().min(10).max(512).optional(),
  })
  .refine((data) => data.isAdultConfirmed !== false || Boolean(data.parentalConsentToken), {
    message:
      'A verifiable parental consent token from an adult guardian is required for users under 18',
    path: ['parentalConsentToken'],
  });

export const clerkUnlinkSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required to unlink Clerk'),
});

export const REAUTH_ACTIONS = ['UPDATE_USERNAME', 'ERASE_ACCOUNT'] as const;
export type ReauthAction = (typeof REAUTH_ACTIONS)[number];

export const reauthChallengeSchema = z.object({
  action: z.enum(REAUTH_ACTIONS),
});

/**
 * Validates that a post-auth redirect destination is a safe internal relative path.
 * Rejects absolute URLs, protocol-relative URLs, backslashes, and control characters.
 */
export function sanitizeRedirectPath(raw?: string | null, fallback = '/dashboard'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;
  if (/[\u0000-\u001F\u007F\\]/.test(trimmed)) return fallback;
  try {
    const parsed = new URL(trimmed, 'https://roadcode.invalid');
    if (parsed.origin !== 'https://roadcode.invalid') return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export type ClerkLinkExistingInput = z.infer<typeof clerkLinkExistingSchema>;
export type ClerkOnboardingInput = z.infer<typeof clerkOnboardingSchema>;
export type ClerkUnlinkInput = z.infer<typeof clerkUnlinkSchema>;
