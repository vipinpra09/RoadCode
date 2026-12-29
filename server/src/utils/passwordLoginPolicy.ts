import { env } from '../config/env.js';
import { ForbiddenError, ServiceUnavailableError } from './errors.js';

// Password sign-in is limited to exactly two explicitly configured account IDs.
export function getRestrictedPasswordAccountIds(): readonly string[] {
  const ids = env.passwordLoginUserIds;
  if (
    new Set(ids).size !== 2 ||
    ids.length !== 2 ||
    !ids.every((id) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))
  ) {
    throw new ServiceUnavailableError(
      'Password sign-in is temporarily unavailable.',
      'PASSWORD_LOGIN_UNAVAILABLE',
    );
  }
  return ids;
}

export function assertPasswordSignInAvailableForUnlink(userId: string): '/login' | '/admin' {
  if (!env.restrictedPasswordLogin) return '/login';
  if (!getRestrictedPasswordAccountIds().includes(userId)) {
    throw new ForbiddenError(
      'Clerk cannot be unlinked because it is your only available sign-in method.',
      'CLERK_UNLINK_WOULD_LOCK_ACCOUNT',
    );
  }
  return '/admin';
}
