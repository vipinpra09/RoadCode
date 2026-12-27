export const RESERVED_CURATOR_USERNAME = 'roadcode_curated';

export function hasUnlimitedUserQuotas(
  user?: {
    role?: string | null;
    username?: string | null;
    usernameLower?: string | null;
  } | null,
): boolean {
  return user?.role === 'ADMIN';
}
