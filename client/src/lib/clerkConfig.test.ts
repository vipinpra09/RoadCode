// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { hasActivePendingChallenge, loadPendingChallengeMeta, savePendingChallengeMeta } from './clerkConfig';

afterEach(() => savePendingChallengeMeta(null));

describe('Clerk challenge routing', () => {
  it('keeps a current challenge available across the provider redirect', () => {
    const meta = {
      challengeExpiresAt: new Date(Date.now() + 60_000).toISOString(),
      maskedUsername: 'Le**y',
      alreadyLinked: true,
    };

    savePendingChallengeMeta(meta);

    expect(hasActivePendingChallenge()).toBe(true);
    expect(loadPendingChallengeMeta()).toEqual(meta);
  });

  it('drops expired verification metadata before routing an OAuth callback', () => {
    savePendingChallengeMeta({
      challengeExpiresAt: new Date(Date.now() - 1000).toISOString(),
      maskedUsername: 'Le**y',
      alreadyLinked: true,
    });

    expect(hasActivePendingChallenge()).toBe(false);
    expect(loadPendingChallengeMeta()).toBeNull();
  });
});
