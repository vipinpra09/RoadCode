const UNLIMITED_QUOTA_USERNAMES = new Set(['roadcode_curated']);

export function hasUnlimitedUserQuotas(
  user?: {
    role?: string | null;
    username?: string | null;
    usernameLower?: string | null;
  } | null,
): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  const uname = (user.usernameLower || user.username || '').toLowerCase();
  return UNLIMITED_QUOTA_USERNAMES.has(uname);
}
