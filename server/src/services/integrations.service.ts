import { parseActivityProfileUrl, type ExternalPlatform, type HeatmapDay } from '@roadcode/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import {
  AppError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../utils/errors.js';

function toDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function computeCalendarStreaks(days: HeatmapDay[]): {
  currentStreak: number;
  longestStreak: number;
} {
  if (days.length === 0) return { currentStreak: 0, longestStreak: 0 };

  const activeSet = new Set(days.filter((d) => d.count > 0).map((d) => d.date));
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const todayKey = toDateKey(today);
  const yesterday = new Date(today);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayKey = toDateKey(yesterday);

  let currentStreak = 0;
  if (activeSet.has(todayKey) || activeSet.has(yesterdayKey)) {
    const cursor = new Date(activeSet.has(todayKey) ? today : yesterday);
    while (activeSet.has(toDateKey(cursor))) {
      currentStreak += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
  }

  let longestStreak = 0;
  let run = 0;
  let prevTime: number | null = null;
  for (const day of days) {
    const time = Date.parse(`${day.date}T00:00:00.000Z`);
    if (day.count > 0) {
      run = prevTime !== null && time - prevTime === 86_400_000 ? run + 1 : 1;
      if (run > longestStreak) longestStreak = run;
      prevTime = Number.isFinite(time) ? time : null;
    } else {
      run = 0;
      prevTime = null;
    }
  }

  return { currentStreak, longestStreak };
}

export async function fetchGithubHeatmap(username: string) {
  const endpoint = `https://github.com/users/${encodeURIComponent(username)}/contributions`;

  let res: Response;
  try {
    res = await fetch(endpoint, {
      headers: {
        'User-Agent': 'Roadcode-Learning-OS/1.0',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ServiceUnavailableError(
      'Unable to reach GitHub right now. Please try again shortly.',
      'GITHUB_UNREACHABLE',
    );
  }

  if (res.status === 404) {
    throw new NotFoundError(`GitHub user "${username}" was not found`);
  }
  if (!res.ok) {
    throw new ServiceUnavailableError(
      `GitHub returned status ${res.status} while fetching contributions`,
      'GITHUB_FETCH_ERROR',
    );
  }

  const ghContentLength = Number(res.headers?.get?.('content-length') || 0);
  if (Number.isFinite(ghContentLength) && ghContentLength > 2 * 1024 * 1024) {
    throw new ServiceUnavailableError('GitHub response exceeded size limit.', 'GITHUB_FETCH_ERROR');
  }
  const html = await res.text();
  if (html.length > 2 * 1024 * 1024) {
    throw new ServiceUnavailableError('GitHub response exceeded size limit.', 'GITHUB_FETCH_ERROR');
  }

  // Map tooltip element id -> contribution count
  const tooltipCounts = new Map<string, number>();
  const tooltipRegex = /<tool-tip[^>]*\bfor="([^"]+)"[^>]*>([^<]+)<\/tool-tip>/gi;
  let ttMatch: RegExpExecArray | null;
  while ((ttMatch = tooltipRegex.exec(html)) !== null) {
    const targetId = ttMatch[1];
    const label = ttMatch[2].trim();
    const numMatch = label.match(/^([\d,]+)\s+contribution/i);
    const count = numMatch ? Number(numMatch[1].replace(/,/g, '')) : 0;
    tooltipCounts.set(targetId, Number.isFinite(count) ? count : 0);
  }

  // Extract each contribution day cell
  const daysMap = new Map<string, HeatmapDay>();
  const tagRegex = /<(?:td|rect)\b[^>]*\bdata-date="(\d{4}-\d{2}-\d{2})"[^>]*>/gi;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = tagRegex.exec(html)) !== null) {
    const tag = tagMatch[0];
    const date = tagMatch[1];
    const levelMatch = tag.match(/\bdata-level="([0-4])"/i);
    const idMatch = tag.match(/\bid="([^"]+)"/i);

    const level = (levelMatch ? Number(levelMatch[1]) : 0) as 0 | 1 | 2 | 3 | 4;
    const tooltipCount = idMatch ? tooltipCounts.get(idMatch[1]) : undefined;
    const count = tooltipCount !== undefined ? tooltipCount : level > 0 ? level : 0;

    daysMap.set(date, { date, count, level });
  }

  if (daysMap.size === 0) {
    throw new AppError(
      `Could not detect a public contribution heatmap for GitHub user "${username}".`,
      422,
      'HEATMAP_NOT_FOUND',
    );
  }

  const heatmap = Array.from(daysMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const headerMatch = html.match(/([\d,]+)\s+contributions?\s+in\s+the\s+last\s+year/i);
  const summed = heatmap.reduce((acc, d) => acc + d.count, 0);
  const totalContributions = headerMatch ? Number(headerMatch[1].replace(/,/g, '')) : summed;

  const activeDays = heatmap.filter((d) => d.count > 0).length;
  const { currentStreak, longestStreak } = computeCalendarStreaks(heatmap);

  return {
    platform: 'GITHUB' as ExternalPlatform,
    username,
    profileUrl: `https://github.com/${username}`,
    totalContributions,
    currentStreak,
    longestStreak,
    activeDays,
    stats: {
      totalLastYear: totalContributions,
    },
    heatmap,
  };
}

export async function fetchLeetcodeHeatmap(username: string) {
  let res: Response;
  try {
    res = await fetch('https://leetcode.com/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Referer: 'https://leetcode.com',
        'User-Agent': 'Roadcode-Learning-OS/1.0',
      },
      body: JSON.stringify({
        query: `query userProfileCalendar($username: String!, $year: Int) {
          matchedUser(username: $username) {
            username
            submitStats {
              acSubmissionNum {
                difficulty
                count
              }
            }
            userCalendar(year: $year) {
              activeYears
              streak
              totalActiveDays
              submissionCalendar
            }
          }
        }`,
        variables: { username },
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ServiceUnavailableError(
      'Unable to reach LeetCode right now. Please try again shortly.',
      'LEETCODE_UNREACHABLE',
    );
  }

  if (!res.ok) {
    throw new ServiceUnavailableError(
      `LeetCode returned status ${res.status}`,
      'LEETCODE_FETCH_ERROR',
    );
  }

  const lcContentLength = Number(res.headers?.get?.('content-length') || 0);
  if (Number.isFinite(lcContentLength) && lcContentLength > 2 * 1024 * 1024) {
    throw new ServiceUnavailableError(
      'LeetCode response exceeded size limit.',
      'LEETCODE_FETCH_ERROR',
    );
  }
  const json = (await res.json()) as {
    data?: {
      matchedUser?: {
        username: string;
        submitStats?: {
          acSubmissionNum?: Array<{ difficulty: string; count: number }>;
        };
        userCalendar?: {
          activeYears?: number[];
          streak?: number;
          totalActiveDays?: number;
          submissionCalendar?: string;
        };
      } | null;
    };
  };

  const matched = json?.data?.matchedUser;
  if (!matched) {
    throw new NotFoundError(`LeetCode user "${username}" was not found`);
  }

  const rawCalendar = (() => {
    try {
      return matched.userCalendar?.submissionCalendar
        ? (JSON.parse(matched.userCalendar.submissionCalendar) as Record<string, number>)
        : {};
    } catch {
      return {};
    }
  })();

  const countsByDate = new Map<string, number>();
  for (const [epochStr, count] of Object.entries(rawCalendar)) {
    const ms = Number(epochStr) * 1000;
    if (!Number.isFinite(ms)) continue;
    const key = toDateKey(new Date(ms));
    countsByDate.set(key, (countsByDate.get(key) || 0) + Number(count || 0));
  }

  // Build rolling 365-day grid ending today
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 364);

  const heatmap: HeatmapDay[] = [];
  const cursor = new Date(start);
  while (cursor <= today) {
    const key = toDateKey(cursor);
    const count = countsByDate.get(key) || 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
    heatmap.push({ date: key, count, level });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  const totalSubmissionsInWindow = heatmap.reduce((acc, d) => acc + d.count, 0);
  const activeDaysInWindow = heatmap.filter((d) => d.count > 0).length;
  const computed = computeCalendarStreaks(heatmap);

  const acNums = matched.submitStats?.acSubmissionNum || [];
  const getCount = (diff: string) => acNums.find((x) => x.difficulty === diff)?.count ?? 0;

  return {
    platform: 'LEETCODE' as ExternalPlatform,
    username: matched.username,
    profileUrl: `https://leetcode.com/u/${matched.username}/`,
    totalContributions: totalSubmissionsInWindow,
    currentStreak: Math.max(matched.userCalendar?.streak || 0, computed.currentStreak),
    longestStreak: computed.longestStreak,
    activeDays: matched.userCalendar?.totalActiveDays || activeDaysInWindow,
    stats: {
      totalSolved: getCount('All'),
      easySolved: getCount('Easy'),
      mediumSolved: getCount('Medium'),
      hardSolved: getCount('Hard'),
    },
    heatmap,
  };
}

export async function listExternalActivityProfiles(userId: string) {
  return prisma.externalActivityProfile.findMany({
    where: { userId },
    orderBy: { platform: 'asc' },
  });
}

async function assertExternalIntegrationConsent(userId: string) {
  const consent = await prisma.consentRecord.findFirst({
    where: { userId, purpose: 'EXTERNAL_INTEGRATIONS' },
    orderBy: { createdAt: 'desc' },
    select: { granted: true },
  });
  if (!consent?.granted) {
    throw new ForbiddenError(
      'Enable External Integrations consent in Settings -> Privacy before connecting or syncing profiles.',
      'EXTERNAL_INTEGRATIONS_CONSENT_REQUIRED',
    );
  }
}

export async function connectExternalActivityProfile(userId: string, rawUrl: string) {
  const parsed = parseActivityProfileUrl(rawUrl);
  if (!parsed) {
    throw new AppError(
      'Enter a valid GitHub (https://github.com/username) or LeetCode (https://leetcode.com/u/username) profile URL.',
      400,
      'INVALID_PROFILE_URL',
    );
  }

  await assertExternalIntegrationConsent(userId);

  const fetched =
    parsed.platform === 'GITHUB'
      ? await fetchGithubHeatmap(parsed.username)
      : await fetchLeetcodeHeatmap(parsed.username);

  return prisma.externalActivityProfile.upsert({
    where: {
      userId_platform: {
        userId,
        platform: fetched.platform,
      },
    },
    create: {
      userId,
      platform: fetched.platform,
      username: fetched.username,
      profileUrl: fetched.profileUrl,
      totalContributions: fetched.totalContributions,
      currentStreak: fetched.currentStreak,
      longestStreak: fetched.longestStreak,
      activeDays: fetched.activeDays,
      stats: fetched.stats,
      heatmap: fetched.heatmap as unknown as Prisma.InputJsonValue,
      lastSyncedAt: new Date(),
    },
    update: {
      username: fetched.username,
      profileUrl: fetched.profileUrl,
      totalContributions: fetched.totalContributions,
      currentStreak: fetched.currentStreak,
      longestStreak: fetched.longestStreak,
      activeDays: fetched.activeDays,
      stats: fetched.stats,
      heatmap: fetched.heatmap as unknown as Prisma.InputJsonValue,
      lastSyncedAt: new Date(),
    },
  });
}

export async function syncExternalActivityProfile(profileId: string, userId: string) {
  const existing = await prisma.externalActivityProfile.findUnique({
    where: { id: profileId },
  });

  if (!existing) throw new NotFoundError('Connected profile not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  await assertExternalIntegrationConsent(userId);

  const fetched =
    existing.platform === 'GITHUB'
      ? await fetchGithubHeatmap(existing.username)
      : await fetchLeetcodeHeatmap(existing.username);

  return prisma.externalActivityProfile.update({
    where: { id: profileId },
    data: {
      totalContributions: fetched.totalContributions,
      currentStreak: fetched.currentStreak,
      longestStreak: fetched.longestStreak,
      activeDays: fetched.activeDays,
      stats: fetched.stats,
      heatmap: fetched.heatmap as unknown as Prisma.InputJsonValue,
      lastSyncedAt: new Date(),
    },
  });
}

export async function deleteExternalActivityProfile(profileId: string, userId: string) {
  const existing = await prisma.externalActivityProfile.findUnique({
    where: { id: profileId },
    select: { id: true, userId: true },
  });

  if (!existing) throw new NotFoundError('Connected profile not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  await prisma.externalActivityProfile.delete({ where: { id: profileId } });
}
