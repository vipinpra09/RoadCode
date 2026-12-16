import { useQuery } from '@tanstack/react-query';
import type { AnalyticsRange } from '@zuno/shared';
import { Flame, Target, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { ExternalActivityTracker } from '../components/analytics/ExternalActivityTracker';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '../components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Progress } from '../components/ui/progress';
import { Skeleton } from '../components/ui/skeleton';
import { apiRequest } from '../lib/api';
import { cn, formatMinutes } from '../lib/utils';

export function AnalyticsPage() {
  const [range, setRange] = useState<AnalyticsRange>('30d');
  const timeZone =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC';
  const tzParam = encodeURIComponent(timeZone);

  const overviewQuery = useQuery({
    queryKey: ['analytics', 'overview', timeZone],
    queryFn: () =>
      apiRequest<{
        overallPercentage: number;
        totalTopics: number;
        completedTopics: number;
        totalLearningHours: number;
        currentStreakDays: number;
        longestStreakDays: number;
        quizAveragePercentage: number | null;
        productivity?: {
          avgSessionMinutes: number;
          avgDailyMinutesLast7d: number;
          last7DaysMinutes: number;
        };
        goalPrediction?: {
          remainingEstimatedMinutes: number;
          estimatedDaysToGoal: number | null;
        };
      }>(`/analytics/overview?tz=${tzParam}`),
  });

  const activityQuery = useQuery({
    queryKey: ['analytics', 'activity', range, timeZone],
    queryFn: () =>
      apiRequest<{
        activeDays: number;
        totalDays: number;
        consistencyPercentage: number;
        daily: Array<{
          date: string;
          studyMinutes: number;
          topicsCompleted: number;
        }>;
        heatmap: Array<{
          date: string;
          studyMinutes: number;
          topicsCompleted: number;
          level: number;
        }>;
      }>(`/analytics/activity?range=${range}&tz=${tzParam}`),
  });

  const roadmapsQuery = useQuery({
    queryKey: ['analytics', 'roadmaps'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: string;
          title: string;
          category: string;
          progress: {
            percentage: number;
            completedTopics: number;
            totalTopics: number;
            totalActualMinutes: number;
          };
        }>
      >('/analytics/roadmaps'),
  });

  const studyTimeQuery = useQuery({
    queryKey: ['analytics', 'study-time', range, timeZone],
    queryFn: () =>
      apiRequest<{
        totalMinutes: number;
        weekly: Array<{ week: string; hours: number; minutes: number }>;
        monthly: Array<{ month: string; hours: number; minutes: number }>;
        byTopic?: Array<{ topicId: string | null; title: string; minutes: number; hours: number }>;
      }>(`/analytics/study-time?range=${range}&tz=${tzParam}`),
  });

  const overview = overviewQuery.data;
  const activity = activityQuery.data;

  const heatmapColors = [
    'bg-slate-100',
    'bg-blue-200',
    'bg-blue-400',
    'bg-blue-600',
    'bg-violet-600',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-navy-900">Progress Analytics</h2>
          <p className="text-sm text-slate-500">
            Real learning telemetry calculated from your topics, sessions, and quizzes.
          </p>
        </div>

        <div className="flex rounded-xl border border-slate-200 bg-white p-1">
          {(['7d', '30d', '90d', 'all'] as AnalyticsRange[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                range === r
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-navy-900',
              )}
            >
              {r === 'all' ? 'All time' : `Last ${r.replace('d', ' days')}`}
            </button>
          ))}
        </div>
      </div>

      {/* Top Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Overall Progress</span>
              <Target className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-2 font-display text-3xl font-extrabold text-navy-900">
              {overview?.overallPercentage ?? 0}%
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {overview?.completedTopics ?? 0} of {overview?.totalTopics ?? 0} topics
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Study Consistency</span>
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 font-display text-3xl font-extrabold text-navy-900">
              {activity?.consistencyPercentage ?? 0}%
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {activity?.activeDays ?? 0} active days in window
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Learning Streak</span>
              <Flame className="h-4 w-4 text-orange-600" />
            </div>
            <p className="mt-2 font-display text-3xl font-extrabold text-navy-900">
              {overview?.currentStreakDays ?? 0} days
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Longest: {overview?.longestStreakDays ?? 0} days
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Study Time in Range</span>
            </div>
            <p className="mt-2 font-display text-3xl font-extrabold text-navy-900">
              {formatMinutes(studyTimeQuery.data?.totalMinutes ?? 0)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {overview?.quizAveragePercentage !== null &&
              overview?.quizAveragePercentage !== undefined
                ? `Avg Quiz: ${overview.quizAveragePercentage}%`
                : `Total all-time: ${overview?.totalLearningHours ?? 0}h`}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Weekly Study Hours</CardTitle>
            <CardDescription>Hours logged per week</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {studyTimeQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={studyTimeQuery.data?.weekly || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Bar
                    dataKey="hours"
                    name="Study Hours"
                    fill="#2563EB"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Topic Completion Trend</CardTitle>
            <CardDescription>Topics completed per day</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {activityQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={(activity?.daily || []).map((d) => ({
                    date: d.date.slice(5),
                    completed: d.topicsCompleted,
                    minutes: d.studyMinutes,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="Completed Topics"
                    stroke="#7C3AED"
                    fill="#EDE9FE"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Activity Heatmap */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Learning Activity Heatmap</CardTitle>
              <CardDescription>
                Daily intensity combining study session minutes and topic completions
              </CardDescription>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>Less</span>
              {heatmapColors.map((c, idx) => (
                <span key={idx} className={`h-3.5 w-3.5 rounded-sm ${c}`} />
              ))}
              <span>More</span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {(activity?.heatmap || []).length === 0 ? (
            <p className="text-sm text-slate-500">No activity recorded in this range.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {activity?.heatmap.map((cell) => (
                <div
                  key={cell.date}
                  title={`${cell.date}: ${cell.studyMinutes} mins, ${cell.topicsCompleted} topics`}
                  className={`h-4 w-4 rounded-sm ${
                    heatmapColors[cell.level] || heatmapColors[0]
                  }`}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* GitHub & LeetCode External Contribution Heatmaps */}
      <ExternalActivityTracker />

      {/* Productivity & Time Spent Per Topic */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Productivity &amp; Goal Prediction</CardTitle>
            <CardDescription>
              Pace calculated in your local timezone ({timeZone})
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">Avg Session Length</p>
              <p className="mt-1 font-display text-2xl font-bold text-navy-900">
                {formatMinutes(overview?.productivity?.avgSessionMinutes ?? 0)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">7-Day Daily Pace</p>
              <p className="mt-1 font-display text-2xl font-bold text-navy-900">
                {formatMinutes(overview?.productivity?.avgDailyMinutesLast7d ?? 0)}/day
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2">
              <p className="text-xs font-medium text-slate-500">Estimated Goal Completion</p>
              <p className="mt-1 text-sm font-semibold text-navy-900">
                {overview?.goalPrediction?.remainingEstimatedMinutes === 0
                  ? 'All active roadmap topics completed!'
                  : overview?.goalPrediction?.estimatedDaysToGoal !== null &&
                      overview?.goalPrediction?.estimatedDaysToGoal !== undefined
                    ? `~${overview.goalPrediction.estimatedDaysToGoal} days remaining (${formatMinutes(overview.goalPrediction.remainingEstimatedMinutes)} left at your 7-day pace)`
                    : `${formatMinutes(overview?.goalPrediction?.remainingEstimatedMinutes ?? 0)} remaining — log a session to project completion`}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Time Spent Per Topic</CardTitle>
            <CardDescription>Top studied topics in selected range</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {(studyTimeQuery.data?.byTopic || []).length === 0 ? (
              <p className="text-sm text-slate-500">
                No topic-level study sessions recorded in this range yet.
              </p>
            ) : (
              studyTimeQuery.data?.byTopic?.slice(0, 6).map((item, idx) => (
                <div
                  key={`${item.topicId || 'gen'}-${idx}`}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-sm"
                >
                  <span className="truncate font-medium text-navy-900">{item.title}</span>
                  <Badge variant="blue">{formatMinutes(item.minutes)}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Roadmap-wise Progress */}
      <Card>
        <CardHeader>
          <CardTitle>Roadmap-Wise Progress</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {(roadmapsQuery.data || []).length === 0 ? (
            <p className="text-sm text-slate-500">No roadmaps yet.</p>
          ) : (
            roadmapsQuery.data?.map((rm) => (
              <div key={rm.id} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-navy-900">{rm.title}</span>
                    <Badge variant="slate">{rm.category}</Badge>
                  </div>
                  <span className="text-xs font-semibold text-slate-600">
                    {rm.progress.completedTopics}/{rm.progress.totalTopics} topics (
                    {rm.progress.percentage}%) ·{' '}
                    {formatMinutes(rm.progress.totalActualMinutes)} logged
                  </span>
                </div>
                <Progress value={rm.progress.percentage} />
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
