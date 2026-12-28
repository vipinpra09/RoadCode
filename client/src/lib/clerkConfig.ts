export interface ClerkRuntimeConfig {
  enabled: boolean;
  publishableKey: string;
}

const RUNTIME_CONFIG_STORAGE_KEY = 'roadcode_clerk_runtime_config';
export const PENDING_CHALLENGE_STORAGE_KEY = 'roadcode_pending_clerk_challenge';

function readBuildTimeConfig(): ClerkRuntimeConfig | null {
  const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const rawKey = viteEnv?.VITE_CLERK_PUBLISHABLE_KEY?.trim() ?? '';
  const rawFlag = viteEnv?.VITE_CLERK_AUTH_ENABLED?.trim().toLowerCase() ?? '';
  if (rawFlag === 'true' && rawKey.startsWith('pk_')) {
    return { enabled: true, publishableKey: rawKey };
  }
  return null;
}

function readEdgeMetaConfig(): ClerkRuntimeConfig | null {
  if (typeof document === 'undefined') return null;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="roadcode-clerk-pk"]');
  const pk = meta?.content?.trim() ?? '';
  if (pk.startsWith('pk_')) {
    return { enabled: true, publishableKey: pk };
  }
  return null;
}

export function readInitialClerkConfig(): ClerkRuntimeConfig {
  const buildTime = readBuildTimeConfig();
  if (buildTime) return buildTime;

  const edgeMeta = readEdgeMetaConfig();
  if (edgeMeta) return edgeMeta;

  try {
    const raw = sessionStorage.getItem(RUNTIME_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ClerkRuntimeConfig>;
      if (parsed.enabled && typeof parsed.publishableKey === 'string' && parsed.publishableKey.startsWith('pk_')) {
        return { enabled: true, publishableKey: parsed.publishableKey };
      }
    }
  } catch {
    // Ignore storage unavailability
  }

  return { enabled: false, publishableKey: '' };
}

export function saveRuntimeClerkConfig(config: ClerkRuntimeConfig): void {
  try {
    if (!config.enabled || !config.publishableKey) {
      sessionStorage.removeItem(RUNTIME_CONFIG_STORAGE_KEY);
    } else {
      sessionStorage.setItem(RUNTIME_CONFIG_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function hasSynchronousClerkConfig(): boolean {
  return Boolean(readBuildTimeConfig() || readEdgeMetaConfig());
}

const initial = readInitialClerkConfig();
export const CLERK_PUBLISHABLE_KEY = initial.publishableKey;
export const CLERK_AUTH_ENABLED = initial.enabled;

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
    if (
      typeof parsed.challengeExpiresAt !== 'string' ||
      !Number.isFinite(Date.parse(parsed.challengeExpiresAt)) ||
      typeof parsed.maskedUsername !== 'string' ||
      !parsed.maskedUsername
    ) return null;
    return {
      challengeExpiresAt: parsed.challengeExpiresAt,
      maskedUsername: parsed.maskedUsername,
      alreadyLinked: Boolean(parsed.alreadyLinked),
    };
  } catch {
    return null;
  }
}

export function hasActivePendingChallenge(): boolean {
  const pending = loadPendingChallengeMeta();
  if (!pending) return false;
  if (Date.parse(pending.challengeExpiresAt) > Date.now()) return true;
  savePendingChallengeMeta(null);
  return false;
}
