import { z } from 'zod';

export const ExternalPlatformEnum = z.enum(['GITHUB', 'LEETCODE']);
export type ExternalPlatform = z.infer<typeof ExternalPlatformEnum>;

export const connectActivityProfileSchema = z.object({
  url: z.string().trim().min(5, 'Paste your GitHub or LeetCode profile URL').max(500),
});

export interface HeatmapDay {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface ParsedActivityUrl {
  platform: ExternalPlatform;
  username: string;
  profileUrl: string;
}

/**
 * Automatically detects whether a pasted URL belongs to GitHub or LeetCode
 * and extracts the normalized username and canonical profile URL.
 */
export function parseActivityProfileUrl(rawInput: string): ParsedActivityUrl | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const segments = parsed.pathname.split('/').filter(Boolean);

  if (host === 'github.com') {
    const candidate = segments[0];
    if (
      !candidate ||
      ['users', 'orgs', 'topics', 'explore', 'settings', 'features', 'marketplace'].includes(
        candidate.toLowerCase(),
      )
    ) {
      return null;
    }
    if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(candidate)) {
      return null;
    }
    return {
      platform: 'GITHUB',
      username: candidate,
      profileUrl: `https://github.com/${candidate}`,
    };
  }

  if (host === 'leetcode.com' || host === 'leetcode.cn') {
    // Supports both https://leetcode.com/u/username/ and https://leetcode.com/username/
    let candidate = segments[0];
    if (candidate?.toLowerCase() === 'u') {
      candidate = segments[1];
    }
    if (
      !candidate ||
      ['problems', 'contest', 'explore', 'discuss', 'playground', 'submissions'].includes(
        candidate.toLowerCase(),
      )
    ) {
      return null;
    }
    if (!/^[a-zA-Z0-9_-]{2,40}$/.test(candidate)) {
      return null;
    }
    return {
      platform: 'LEETCODE',
      username: candidate,
      profileUrl: `https://leetcode.com/u/${candidate}/`,
    };
  }

  return null;
}
