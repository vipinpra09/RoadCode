const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
const rawKey = viteEnv?.VITE_CLERK_PUBLISHABLE_KEY?.trim() ?? '';
const rawFlag = viteEnv?.VITE_CLERK_AUTH_ENABLED?.trim().toLowerCase() ?? '';

export const CLERK_PUBLISHABLE_KEY = rawKey;
export const CLERK_AUTH_ENABLED = rawFlag === 'true' && Boolean(rawKey);

export const PENDING_CHALLENGE_STORAGE_KEY = 'roadcode_pending_clerk_challenge';

export interface PendingChallengeMeta {
  challengeExpiresAt: string;
  maskedUsername: string;
  alreadyLinked: boolean;
}

export function savePendingChallengeMeta(meta: PendingChallengeMeta | null): void {
  try {
    if (!meta) {
      sessionStorage.removeItem(PENDING_CHALLENGE_STORAGE_KEY);
    } else {
      sessionStorage.setItem(PENDING_CHALLENGE_STORAGE_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function loadPendingChallengeMeta(): PendingChallengeMeta | null {
  try {
    const raw = sessionStorage.getItem(PENDING_CHALLENGE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingChallengeMeta>;
    if (!parsed.challengeExpiresAt || !parsed.maskedUsername) return null;
    return {
      challengeExpiresAt: parsed.challengeExpiresAt,
      maskedUsername: parsed.maskedUsername,
      alreadyLinked: Boolean(parsed.alreadyLinked),
    };
  } catch {
    return null;
  }
}
