import type { SignInFutureResource, SignUpFutureResource } from '@clerk/shared/types';

export interface ClerkSessionLike {
  id: string;
  status?: string;
  getToken?: () => Promise<string | null>;
  user?: {
    username?: string | null;
    primaryEmailAddress?: { emailAddress?: string | null } | null;
  } | null;
}

export interface ClerkClientLike {
  loaded?: boolean;
  session?: ClerkSessionLike | null;
  user?: {
    username?: string | null;
    primaryEmailAddress?: { emailAddress?: string | null } | null;
  } | null;
  setActive?: (params: { session: string }) => Promise<void>;
  client?: {
    signedInSessions?: ClerkSessionLike[] | null;
    signIn?: { __internal_future?: SignInFutureResource | null } | null;
    signUp?: { __internal_future?: SignUpFutureResource | null } | null;
  } | null;
}

export interface ClerkPasswordPolicy {
  minLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumbers: boolean;
  requireSpecialChar: boolean;
}

const ROADCODE_USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MISSING_FIELD_LABELS: Record<string, string> = {
  email_address: 'email address',
  username: 'username',
  password: 'password',
  first_name: 'first name',
  last_name: 'last name',
  phone_number: 'phone number',
  legal_accepted: 'terms acceptance',
  protect_check: 'security verification',
};

export function formatClerkFieldLabel(field: string): string {
  return MISSING_FIELD_LABELS[field] ?? field.replace(/_/g, ' ');
}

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

/**
 * Extracts the specific Clerk error code (preferring errors[0].code over the
 * generic top-level "api_response_error" wrapper on ClerkAPIResponseError).
 */
export function getClerkErrorCode(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const record = error as { code?: unknown; errors?: Array<{ code?: unknown }> };
  const firstCode = record.errors?.[0]?.code;
  if (typeof firstCode === 'string' && firstCode) return firstCode;
  if (typeof record.code === 'string' && record.code && record.code !== 'api_response_error') {
    return record.code;
  }
  return typeof record.code === 'string' && record.code ? record.code : null;
}

export function isAlreadySignedInError(error: unknown): boolean {
  const code = getClerkErrorCode(error);
  if (code === 'session_exists' || code === 'identifier_already_signed_in') return true;
  const message = extractClerkErrorMessage(error, '');
  return /already signed in/i.test(message);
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

export function isClerkAuthReady(isLoaded: boolean, clerk: ClerkClientLike | null | undefined): boolean {
  if (isLoaded) return true;
  return Boolean(
    clerk?.loaded &&
      (clerk.client?.signIn?.__internal_future || clerk.client?.signUp?.__internal_future),
  );
}

export function getExistingClerkSession(clerk: ClerkClientLike): ClerkSessionLike | null {
  if (clerk.session?.id) return clerk.session;
  const sessions = clerk.client?.signedInSessions;
  if (!Array.isArray(sessions) || sessions.length === 0) return null;
  const active = sessions.find((session) => session?.id && session.status === 'active');
  if (active) return active;
  return sessions.find((session) => Boolean(session?.id)) ?? null;
}

export function getExistingClerkAccountLabel(clerk: ClerkClientLike): string | null {
  const session = getExistingClerkSession(clerk);
  const candidate =
    clerk.user?.primaryEmailAddress?.emailAddress ??
    clerk.user?.username ??
    session?.user?.primaryEmailAddress?.emailAddress ??
    session?.user?.username;
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
}

/**
 * Reads the live password policy from Clerk's loaded environment.
 * Falls back to 8-character minimum if unavailable.
 */
export function readClerkPasswordPolicy(clerk: unknown): ClerkPasswordPolicy {
  const defaults: ClerkPasswordPolicy = {
    minLength: 8,
    requireUppercase: false,
    requireLowercase: false,
    requireNumbers: false,
    requireSpecialChar: false,
  };
  if (!clerk || typeof clerk !== 'object') return defaults;
  const envRecord = (clerk as { __internal_environment?: unknown }).__internal_environment;
  if (!envRecord || typeof envRecord !== 'object') return defaults;
  const userSettings = (envRecord as { userSettings?: unknown }).userSettings;
  if (!userSettings || typeof userSettings !== 'object') return defaults;
  const ps = (userSettings as { passwordSettings?: unknown }).passwordSettings;
  if (!ps || typeof ps !== 'object') return defaults;
  const record = ps as Record<string, unknown>;
  const rawMin = record.min_length ?? record.minLength;
  const minLength =
    typeof rawMin === 'number' && Number.isInteger(rawMin) && rawMin >= 8 && rawMin <= 128
      ? rawMin
      : 8;
  return {
    minLength,
    requireUppercase: Boolean(record.require_uppercase ?? record.requireUppercase),
    requireLowercase: Boolean(record.require_lowercase ?? record.requireLowercase),
    requireNumbers: Boolean(record.require_numbers ?? record.requireNumbers),
    requireSpecialChar: Boolean(record.require_special_char ?? record.requireSpecialChar),
  };
}

export function readClerkPasswordMinLength(clerk: unknown): number {
  return readClerkPasswordPolicy(clerk).minLength;
}

export function getPasswordChecks(password: string, policy: ClerkPasswordPolicy) {
  const checks = [
    { label: `At least ${policy.minLength} characters`, ok: password.length >= policy.minLength },
  ];
  if (policy.requireUppercase && policy.requireLowercase) {
    checks.push({
      label: 'Uppercase & lowercase',
      ok: /[A-Z]/.test(password) && /[a-z]/.test(password),
    });
  } else if (policy.requireUppercase) {
    checks.push({ label: 'One uppercase letter', ok: /[A-Z]/.test(password) });
  } else if (policy.requireLowercase) {
    checks.push({ label: 'One lowercase letter', ok: /[a-z]/.test(password) });
  }
  if (policy.requireNumbers) {
    checks.push({ label: 'At least one number', ok: /[0-9]/.test(password) });
  }
  if (policy.requireSpecialChar) {
    checks.push({ label: 'One special character', ok: /[^A-Za-z0-9]/.test(password) });
  }
  return checks;
}

/**
 * Reads the live SignInFuture resource.
 * Note: pinned to @clerk/react 6.22.4 because `signIn.reset()` returns `{ error }`
 * without the replacement instance; this centralized shim lets clicks continue
 * synchronously before React receives the next signal update.
 */
export function readLiveSignIn(clerk: ClerkClientLike): SignInFutureResource | null {
  return clerk.client?.signIn?.__internal_future ?? null;
}

export function readLiveSignUp(clerk: ClerkClientLike): SignUpFutureResource | null {
  return clerk.client?.signUp?.__internal_future ?? null;
}

export async function getFreshClerkSignIn(
  clerk: ClerkClientLike,
  initialSignIn?: SignInFutureResource | null,
): Promise<SignInFutureResource> {
  const current = readLiveSignIn(clerk) ?? initialSignIn ?? null;
  if (!current) {
    throw new Error('Authentication service is still loading. Please try again.');
  }
  if (current.id) {
    const { error } = await current.reset();
    if (error) throw error;
  }
  const fresh = readLiveSignIn(clerk) ?? (current.id ? null : current);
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
