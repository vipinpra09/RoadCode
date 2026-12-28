import { useQuery } from '@tanstack/react-query';
import { Award, CheckCircle2, Crown, Flame, Medal, Sparkles, Trophy } from 'lucide-react';
import { Badge } from '../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';
import { apiRequest } from '../lib/api';

interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  name: string;
  xp: number;
  level: number;
  completedTopics: number;
  studyMinutes: number;
  quizCorrectAnswers: number;
  isCurrentUser: boolean;
}

interface LeaderboardResponse {
  topUsers: LeaderboardEntry[];
  currentUser: LeaderboardEntry | null;
  totalRankedUsers: number;
  xpRules: {
    perCompletedTopic: number;
    perStudyMinute: number;
    perQuizCorrect: number;
    perLevel: number;
  };
}

function getRankBadge(rank: number) {
  if (rank === 1) {
    return (
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
        <Crown className="h-4 w-4" />
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#e5e9e7] text-[#3d4a44] dark:bg-[#2d3833] dark:text-[#d3ddd7]">
        <Medal className="h-4 w-4" />
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300">
        <Award className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--rc-bg-secondary)] text-xs font-bold text-[var(--rc-text-secondary)]">
      #{rank}
    </span>
  );
}

export function LeaderboardPage() {
  const query = useQuery({
    queryKey: ['leaderboard', 'top-10'],
    queryFn: () => apiRequest<LeaderboardResponse>('/leaderboard'),
    staleTime: 30_000,
  });

  const data = query.data;
  const topUsers = data?.topUsers ?? [];
  const podium = topUsers.slice(0, 3);
  const currentUser = data?.currentUser ?? null;
  const tenthXp = topUsers.length >= 10 ? topUsers[9].xp : null;
  const xpToTopTen =
    currentUser && tenthXp !== null && currentUser.rank > 10
      ? Math.max(1, tenthXp - currentUser.xp + 1)
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] px-3 py-1 text-xs font-semibold text-[var(--rc-warning-text)]">
            <Trophy className="h-3.5 w-3.5" />
            XP Leaderboard · Top 10 Learners
          </div>
          <h2 className="mt-2 text-2xl font-bold text-[var(--rc-text)]">
            Top 10 Learners by XP
          </h2>
          <p className="mt-1 text-sm text-[var(--rc-text-secondary)]">
            Earn XP by completing roadmap topics and acing quizzes.
          </p>
        </div>

        {data?.xpRules && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-1.5 font-medium text-[var(--rc-text)]">
              +{data.xpRules.perCompletedTopic} XP / topic
            </span>
            <span className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-1.5 font-medium text-[var(--rc-text)]">
              +{data.xpRules.perQuizCorrect} XP / quiz answer
            </span>
          </div>
        )}
      </div>

      {currentUser && (
        <Card className="border-[var(--rc-border)] bg-[var(--rc-bg-secondary)]">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div className="flex items-center gap-3.5">
              {getRankBadge(currentUser.rank)}
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-[var(--rc-text)]">
                    {currentUser.name || currentUser.username}
                  </p>
                  <Badge variant="blue">Your Rank #{currentUser.rank}</Badge>
                  <Badge variant="violet">Level {currentUser.level}</Badge>
                </div>
                <p className="text-xs text-[var(--rc-text-secondary)]">
                  @{currentUser.username} · {currentUser.completedTopics} topics ·{' '}
                  {currentUser.quizCorrectAnswers} quiz answers
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xl font-extrabold text-[var(--rc-primary)]">
                {currentUser.xp.toLocaleString()} XP
              </p>
              {xpToTopTen !== null ? (
                <p className="text-xs text-[var(--rc-text-secondary)]">
                  {xpToTopTen.toLocaleString()} XP away from Top 10
                </p>
              ) : (
                <p className="text-xs text-[var(--rc-success-text)]">
                  Ranked in Top 10 of {data?.totalRankedUsers ?? topUsers.length} learners
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {query.isLoading ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-36 w-full rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      ) : query.isError ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[var(--rc-error)]">
            Unable to load leaderboard right now. Please try again shortly.
          </CardContent>
        </Card>
      ) : (
        <>
          {podium.length > 0 && (
            <div className="grid gap-4 md:grid-cols-3">
              {podium.map((entry) => (
                <Card
                  key={entry.userId}
                  className={
                    entry.rank === 1
                      ? 'border-amber-300 bg-amber-50/70 dark:border-amber-700/60 dark:bg-[#2b2315]'
                      : entry.isCurrentUser
                        ? 'border-[var(--rc-primary)]'
                        : ''
                  }
                >
                  <CardContent className="space-y-3 pt-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        {getRankBadge(entry.rank)}
                        <div>
                          <p className="font-bold text-[var(--rc-text)]">
                            {entry.name || entry.username}
                          </p>
                          <p className="text-xs text-[var(--rc-text-secondary)]">@{entry.username}</p>
                        </div>
                      </div>
                      <Badge variant={entry.rank === 1 ? 'amber' : 'slate'}>
                        Lvl {entry.level}
                      </Badge>
                    </div>

                    <div className="flex items-baseline justify-between border-t border-[var(--rc-border)] pt-3">
                      <span className="inline-flex items-center gap-1 text-lg font-extrabold text-[var(--rc-text)]">
                        <Flame className="h-4 w-4 text-[var(--rc-warning)]" />
                        {entry.xp.toLocaleString()} XP
                      </span>
                      <span className="text-xs text-[var(--rc-text-secondary)]">
                        {entry.completedTopics} topics · {entry.quizCorrectAnswers} quizzes
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <Card>
            <CardHeader className="border-b border-[var(--rc-border)]">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="h-4 w-4 text-[var(--rc-primary)]" />
                  Top 10 Standings
                </CardTitle>
                <span className="text-xs text-[var(--rc-text-secondary)]">
                  {data?.totalRankedUsers ?? topUsers.length} active learners
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {topUsers.length === 0 ? (
                <p className="py-12 text-center text-sm text-[var(--rc-text-secondary)]">
                  No learners ranked yet. Complete a topic or study session to claim #1!
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-xs uppercase text-[var(--rc-text-secondary)]">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Rank</th>
                        <th className="px-4 py-3 font-semibold">Learner</th>
                        <th className="px-4 py-3 font-semibold">Level</th>
                        <th className="px-4 py-3 font-semibold">Topics</th>
                        <th className="px-4 py-3 text-right font-semibold">Total XP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--rc-border)]">
                      {topUsers.map((entry) => (
                        <tr
                          key={entry.userId}
                          className={
                            entry.isCurrentUser
                              ? 'bg-[var(--rc-wash)]'
                              : 'hover:bg-[var(--rc-bg-secondary)]'
                          }
                        >
                          <td className="px-4 py-3">{getRankBadge(entry.rank)}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div>
                                <p className="font-semibold text-[var(--rc-text)]">
                                  {entry.name || entry.username}
                                </p>
                                <p className="text-xs text-[var(--rc-text-secondary)]">@{entry.username}</p>
                              </div>
                              {entry.isCurrentUser && <Badge variant="blue">You</Badge>}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="violet">Level {entry.level}</Badge>
                          </td>
                          <td className="px-4 py-3 text-[var(--rc-text)]">
                            <span className="inline-flex items-center gap-1.5">
                              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--rc-success)]" />
                              {entry.completedTopics}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-[var(--rc-text)]">
                            {entry.xp.toLocaleString()} XP
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
