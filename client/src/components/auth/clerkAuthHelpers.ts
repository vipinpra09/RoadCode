import type { SignInFutureResource, SignUpFutureResource } from '@clerk/shared/types';

export interface ClerkClientLike {
  client?: {
    signIn?: { __internal_future?: SignInFutureResource | null } | null;
    signUp?: { __internal_future?: SignUpFutureResource | null } | null;
  } | null;
}

const ROADCODE_USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmailAddress(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 3 && trimmed.length <= 254 && SIMPLE_EMAIL_RE.test(trimmed);
}

export function isValidRoadcodeUsername(value: string): boolean {
  return ROADCODE_USERNAME_RE.test(value.trim());
}

export function getSuggestedRoadcodeUsername(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  return ROADCODE_USERNAME_RE.test(trimmed) ? trimmed : '';
}

export function getClerkErrorCode(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const record = error as { code?: unknown; errors?: Array<{ code?: unknown }> };
  if (typeof record.code === 'string' && record.code) return record.code;
  const firstCode = record.errors?.[0]?.code;
  return typeof firstCode === 'string' && firstCode ? firstCode : null;
}

export function extractClerkErrorMessage(error: unknown, fallback: string): string {
  if (!error || typeof error !== 'object') {
    return error instanceof Error && error.message ? error.message : fallback;
  }
  const record = error as {
    longMessage?: unknown;
    message?: unknown;
    errors?: Array<{ longMessage?: unknown; message?: unknown }>;
  };
  const first = record.errors?.[0];
  if (typeof first?.longMessage === 'string' && first.longMessage) return first.longMessage;
  if (typeof first?.message === 'string' && first.message) return first.message;
  if (typeof record.longMessage === 'string' && record.longMessage) return record.longMessage;
  if (typeof record.message === 'string' && record.message) return record.message;
  return fallback;
}

/**
 * Reads the instance password minimum length from Clerk's loaded environment.
 * Falls back to 8 if unavailable.
 */
export function readClerkPasswordMinLength(clerk: unknown): number {
  if (!clerk || typeof clerk !== 'object') return 8;
  const envRecord = (clerk as { __internal_environment?: unknown }).__internal_environment;
  if (!envRecord || typeof envRecord !== 'object') return 8;
  const userSettings = (envRecord as { userSettings?: unknown }).userSettings;
  if (!userSettings || typeof userSettings !== 'object') return 8;
  const passwordSettings = (userSettings as { passwordSettings?: unknown }).passwordSettings;
  if (!passwordSettings || typeof passwordSettings !== 'object') return 8;
  const raw =
    (passwordSettings as { min_length?: unknown; minLength?: unknown }).min_length ??
    (passwordSettings as { minLength?: unknown }).minLength;
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 8 && raw <= 128) {
    return raw;
  }
  return 8;
}

export function readLiveSignIn(clerk: ClerkClientLike): SignInFutureResource | null {
  return clerk.client?.signIn?.__internal_future ?? null;
}

export function readLiveSignUp(clerk: ClerkClientLike): SignUpFutureResource | null {
  return clerk.client?.signUp?.__internal_future ?? null;
}

export async function getFreshClerkSignIn(clerk: ClerkClientLike): Promise<SignInFutureResource> {
  const current = readLiveSignIn(clerk);
  if (!current) {
    throw new Error('Authentication service is still loading. Please try again.');
  }
  if (current.id) {
    const { error } = await current.reset();
    if (error) throw error;
  }
  const fresh = readLiveSignIn(clerk);
  if (!fresh || fresh.id) {
    throw new Error('Could not start a fresh sign-in. Please try again.');
  }
  return fresh;
}

export async function getFreshClerkSignUp(clerk: ClerkClientLike): Promise<SignUpFutureResource> {
  const current = readLiveSignUp(clerk);
  if (!current) {
    throw new Error('Authentication service is still loading. Please try again.');
  }
  if (current.id) {
    const { error } = await current.reset();
    if (error) throw error;
  }
  const fresh = readLiveSignUp(clerk);
  if (!fresh || fresh.id) {
    throw new Error('Could not start a fresh sign-up. Please try again.');
  }
  return fresh;
}
