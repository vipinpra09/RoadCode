import { useQuery } from '@tanstack/react-query';
import { Award, CheckCircle2, Clock, Crown, Flame, Medal, Sparkles, Trophy } from 'lucide-react';
import { Badge } from '../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';
import { apiRequest } from '../lib/api';
import { formatMinutes } from '../lib/utils';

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
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
        <Medal className="h-4 w-4" />
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-orange-100 text-orange-600 dark:bg-orange-950/60 dark:text-orange-400">
        <Award className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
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
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
            <Trophy className="h-3.5 w-3.5" />
            XP Leaderboard · Top 10 Learners
          </div>
          <h2 className="mt-2 text-2xl font-bold text-navy-900 dark:text-white">
            Top 10 Learners by XP
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Earn XP by completing roadmap topics, logging focused study minutes, and acing quizzes.
          </p>
        </div>

        {data?.xpRules && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 dark:border-slate-800 dark:bg-[#11192C] dark:text-slate-200">
              +{data.xpRules.perCompletedTopic} XP / topic
            </span>
            <span className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 dark:border-slate-800 dark:bg-[#11192C] dark:text-slate-200">
              +{data.xpRules.perStudyMinute} XP / study min
            </span>
            <span className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 dark:border-slate-800 dark:bg-[#11192C] dark:text-slate-200">
              +{data.xpRules.perQuizCorrect} XP / quiz answer
            </span>
          </div>
        )}
      </div>

      {currentUser && (
        <Card className="border-blue-200 bg-gradient-to-r from-blue-50/80 via-white to-violet-50/70 dark:border-blue-900/50 dark:from-blue-950/30 dark:via-[#11192C] dark:to-violet-950/20">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div className="flex items-center gap-3.5">
              {getRankBadge(currentUser.rank)}
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-navy-900 dark:text-white">
                    {currentUser.name || currentUser.username}
                  </p>
                  <Badge variant="blue">Your Rank #{currentUser.rank}</Badge>
                  <Badge variant="violet">Level {currentUser.level}</Badge>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  @{currentUser.username} · {currentUser.completedTopics} topics ·{' '}
                  {formatMinutes(currentUser.studyMinutes)} studied ·{' '}
                  {currentUser.quizCorrectAnswers} quiz answers
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xl font-extrabold text-blue-600 dark:text-blue-400">
                {currentUser.xp.toLocaleString()} XP
              </p>
              {xpToTopTen !== null ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {xpToTopTen.toLocaleString()} XP away from Top 10
                </p>
              ) : (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">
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
              <Skeleton key={i} className="h-36 w-full rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
      ) : query.isError ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-red-600">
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
                      ? 'border-amber-300 bg-gradient-to-br from-amber-50/80 to-white dark:border-amber-800/60 dark:from-amber-950/30 dark:to-[#11192C]'
                      : entry.isCurrentUser
                        ? 'border-blue-300 dark:border-blue-800'
                        : ''
                  }
                >
                  <CardContent className="space-y-3 pt-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        {getRankBadge(entry.rank)}
                        <div>
                          <p className="font-bold text-navy-900 dark:text-white">
                            {entry.name || entry.username}
                          </p>
                          <p className="text-xs text-slate-500">@{entry.username}</p>
                        </div>
                      </div>
                      <Badge variant={entry.rank === 1 ? 'amber' : 'slate'}>
                        Lvl {entry.level}
                      </Badge>
                    </div>

                    <div className="flex items-baseline justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                      <span className="inline-flex items-center gap-1 text-lg font-extrabold text-navy-900 dark:text-white">
                        <Flame className="h-4 w-4 text-amber-500" />
                        {entry.xp.toLocaleString()} XP
                      </span>
                      <span className="text-xs text-slate-500">
                        {entry.completedTopics} topics · {formatMinutes(entry.studyMinutes)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <Card>
            <CardHeader className="border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="h-4 w-4 text-blue-600" />
                  Top 10 Standings
                </CardTitle>
                <span className="text-xs text-slate-500">
                  {data?.totalRankedUsers ?? topUsers.length} active learners
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {topUsers.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">
                  No learners ranked yet. Complete a topic or study session to claim #1!
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Rank</th>
                        <th className="px-4 py-3 font-semibold">Learner</th>
                        <th className="px-4 py-3 font-semibold">Level</th>
                        <th className="px-4 py-3 font-semibold">Topics</th>
                        <th className="px-4 py-3 font-semibold">Study Time</th>
                        <th className="px-4 py-3 text-right font-semibold">Total XP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {topUsers.map((entry) => (
                        <tr
                          key={entry.userId}
                          className={
                            entry.isCurrentUser
                              ? 'bg-blue-50/60 dark:bg-blue-950/25'
                              : 'hover:bg-slate-50/60 dark:hover:bg-slate-900/30'
                          }
                        >
                          <td className="px-4 py-3">{getRankBadge(entry.rank)}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div>
                                <p className="font-semibold text-navy-900 dark:text-white">
                                  {entry.name || entry.username}
                                </p>
                                <p className="text-xs text-slate-500">@{entry.username}</p>
                              </div>
                              {entry.isCurrentUser && <Badge variant="blue">You</Badge>}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="violet">Level {entry.level}</Badge>
                          </td>
                          <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                            <span className="inline-flex items-center gap-1.5">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                              {entry.completedTopics}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5 text-blue-500" />
                              {formatMinutes(entry.studyMinutes)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-navy-900 dark:text-white">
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
