import { useQuery } from '@tanstack/react-query';
import type { AnalyticsRange } from '@zuno/shared';
import {
  CheckCircle2,
  Clock,
  Download,
  Flame,
  HelpCircle,
  Lightbulb,
  Rocket,
  Sparkles,
  Target,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ExternalActivityTracker } from '../components/analytics/ExternalActivityTracker';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Select } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { apiRequest } from '../lib/api';
import { formatMinutes } from '../lib/utils';

export function AnalyticsPage() {
  const [range, setRange] = useState<AnalyticsRange>('30d');
  const [radarMode, setRadarMode] = useState<'auto' | 'categories' | 'dimensions'>('auto');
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
        inProgressTopics?: number;
        totalLearningHours: number;
        totalSessions: number;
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
            inProgressTopics?: number;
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
        byCategory?: Array<{ category: string; minutes: number; hours: number }>;
        byTopic?: Array<{ topicId: string | null; title: string; minutes: number; hours: number }>;
      }>(`/analytics/study-time?range=${range}&tz=${tzParam}`),
  });

  const overview = overviewQuery.data;
  const activity = activityQuery.data;
  const roadmaps = roadmapsQuery.data || [];

  // Daily chart data (last 14 days of the selected window for crisp bars)
  const dailyChartData = useMemo(() => {
    const days = activity?.daily || [];
    return days.slice(-14).map((d) => ({
      label: d.date.slice(5),
      hours: Number((d.studyMinutes / 60).toFixed(2)),
      topics: d.topicsCompleted,
    }));
  }, [activity?.daily]);

  // Skill Mastery Radar data: Category Domains + 6 Real Learning Dimensions
  const categoryRadarData = useMemo(() => {
    const minutesByCat = new Map<string, number>();
    for (const c of studyTimeQuery.data?.byCategory || []) {
      minutesByCat.set(c.category, (minutesByCat.get(c.category) || 0) + c.minutes);
    }

    const byCat = new Map<
      string,
      { completed: number; inProgress: number; total: number; minutes: number }
    >();
    for (const rm of roadmaps) {
      const curr = byCat.get(rm.category) || {
        completed: 0,
        inProgress: 0,
        total: 0,
        minutes: minutesByCat.get(rm.category) || 0,
      };
      curr.completed += rm.progress.completedTopics;
      curr.inProgress += rm.progress.inProgressTopics ?? 0;
      curr.total += rm.progress.totalTopics;
      curr.minutes = Math.max(curr.minutes, rm.progress.totalActualMinutes || 0);
      byCat.set(rm.category, curr);
    }

    return Array.from(byCat.entries())
      .slice(0, 6)
      .map(([category, stats]) => {
        const completionPct =
          stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
        const shortName = category.length > 14 ? `${category.slice(0, 12)}…` : category;
        return {
          subject: shortName,
          fullLabel: category,
          mastery: completionPct,
          detail: `${stats.completed}/${stats.total} topics · ${formatMinutes(stats.minutes)} logged`,
        };
      });
  }, [roadmaps, studyTimeQuery.data?.byCategory]);

  const dimensionRadarData = useMemo(() => {
    const totalTopics = overview?.totalTopics ?? 0;
    const completed = overview?.completedTopics ?? 0;
    const inProgress = overview?.inProgressTopics ?? 0;
    const completionScore = overview?.overallPercentage ?? 0;
    const consistencyScore = activity?.consistencyPercentage ?? 0;
    const quizScore = overview?.quizAveragePercentage ?? 0;
    const momentumScore =
      totalTopics > 0
        ? Math.min(100, Math.round(((completed + inProgress * 0.5) / totalTopics) * 100))
        : 0;
    const avgDailyMins = overview?.productivity?.avgDailyMinutesLast7d ?? 0;
    const paceScore = Math.min(100, Math.round((avgDailyMins / 60) * 100));
    const streakDays = overview?.currentStreakDays ?? 0;
    const streakScore = Math.min(100, Math.round((streakDays / 7) * 100));

    return [
      {
        subject: 'Completion',
        fullLabel: 'Topic Completion',
        mastery: completionScore,
        detail: `${completed}/${totalTopics} topics completed`,
      },
      {
        subject: 'Consistency',
        fullLabel: 'Study Consistency',
        mastery: consistencyScore,
        detail: `${activity?.activeDays ?? 0}/${activity?.totalDays ?? 0} active days`,
      },
      {
        subject: 'Quizzes',
        fullLabel: 'Quiz Mastery',
        mastery: quizScore,
        detail:
          overview?.quizAveragePercentage !== null &&
          overview?.quizAveragePercentage !== undefined
            ? `${overview.quizAveragePercentage}% average score`
            : 'No quizzes taken yet',
      },
      {
        subject: 'Momentum',
        fullLabel: 'Active Momentum',
        mastery: momentumScore,
        detail: `${inProgress} topics currently in progress`,
      },
      {
        subject: 'Daily Pace',
        fullLabel: '7-Day Daily Pace',
        mastery: paceScore,
        detail: `${formatMinutes(avgDailyMins)}/day vs 60m target`,
      },
      {
        subject: 'Streak',
        fullLabel: 'Streak Strength',
        mastery: streakScore,
        detail: `${streakDays}-day streak (best: ${overview?.longestStreakDays ?? 0}d)`,
      },
    ];
  }, [overview, activity]);

  const canShowCategories = categoryRadarData.length >= 3;
  const activeRadarView: 'categories' | 'dimensions' =
    radarMode === 'auto'
      ? canShowCategories && categoryRadarData.some((c) => c.mastery > 0)
        ? 'categories'
        : 'dimensions'
      : radarMode === 'categories' && canShowCategories
        ? 'categories'
        : 'dimensions';

  const activeRadarData =
    activeRadarView === 'categories' ? categoryRadarData : dimensionRadarData;

  // Mini 14-day streak grid
  const miniStreakCells = useMemo(() => {
    const cells = activity?.heatmap || [];
    return cells.slice(-14);
  }, [activity?.heatmap]);

  const topTopic = studyTimeQuery.data?.byTopic?.[0];
  const overallPct = overview?.overallPercentage ?? 0;
  const ringCircumference = 2 * Math.PI * 16;
  const ringDashOffset = ringCircumference * (1 - overallPct / 100);

  const heatmapColors = [
    'bg-slate-100 dark:bg-slate-800',
    'bg-blue-200 dark:bg-blue-900/70',
    'bg-blue-400 dark:bg-blue-700',
    'bg-blue-600 dark:bg-blue-500',
    'bg-violet-600 dark:bg-violet-500',
  ];

  const handleExportSummary = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      range,
      timeZone,
      overview,
      roadmaps,
      studyTime: studyTimeQuery.data,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zuno-analytics-${range}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasAnalyticsError =
    overviewQuery.isError ||
    activityQuery.isError ||
    roadmapsQuery.isError ||
    studyTimeQuery.isError;

  return (
    <div className="space-y-6">
      {hasAnalyticsError && (
        <Card className="border-red-200 bg-red-50/70 dark:border-red-900/50 dark:bg-red-950/30">
          <CardContent className="flex flex-col items-center justify-between gap-3 p-4 sm:flex-row">
            <p className="text-sm font-medium text-red-800 dark:text-red-200">
              Some analytics data failed to load.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void overviewQuery.refetch();
                void activityQuery.refetch();
                void roadmapsQuery.refetch();
                void studyTimeQuery.refetch();
              }}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      )}
      {/* Header Bar */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy-900 dark:text-white">
            Progress Analytics &amp; Insights
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track your learning journey, streak consistency, and topic mastery across all roadmaps
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
            <Flame className="h-3.5 w-3.5 text-orange-500" />
            <span>{overview?.currentStreakDays ?? 0}-Day Streak</span>
          </div>

          <Select
            value={range}
            onChange={(e) => setRange(e.target.value as AnalyticsRange)}
            aria-label="Analytics date range"
            className="h-9 w-40 rounded-xl text-xs font-semibold"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="all">All Time</option>
          </Select>

          <Button variant="outline" size="sm" onClick={handleExportSummary} className="rounded-xl">
            <Download className="h-3.5 w-3.5" />
            Export
          </Button>
        </div>
      </div>

      {/* Top 4 KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Total Study Time + Sparkline */}
        <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span>Total Study Time</span>
              <Clock className="h-4 w-4 text-indigo-500" />
            </div>
            <div className="mt-2 flex items-end justify-between gap-2">
              <div>
                <p className="font-display text-2xl font-extrabold text-navy-900 dark:text-white">
                  {formatMinutes(studyTimeQuery.data?.totalMinutes ?? 0)}
                </p>
                <p className="mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {overview?.totalLearningHours ?? 0}h all-time logged
                </p>
              </div>
              <svg viewBox="0 0 80 32" className="h-8 w-20 shrink-0" fill="none" aria-hidden="true">
                <path
                  d="M2 26 C 14 24, 18 14, 30 18 C 42 22, 48 8, 60 12 C 68 15, 72 6, 78 5"
                  stroke="#4F46E5"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="78" cy="5" r="3" fill="#2563EB" />
              </svg>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Topics Completed + Ring */}
        <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span>Topics Completed</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 flex items-end justify-between gap-2">
              <div>
                <p className="font-display text-2xl font-extrabold text-navy-900 dark:text-white">
                  {overview?.completedTopics ?? 0} / {overview?.totalTopics ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {overallPct}% total progress
                </p>
              </div>
              <svg viewBox="0 0 40 40" className="h-10 w-10 shrink-0 -rotate-90" aria-hidden="true">
                <circle
                  cx="20"
                  cy="20"
                  r="16"
                  stroke="currentColor"
                  strokeWidth="4"
                  fill="none"
                  className="text-slate-200 dark:text-slate-700"
                />
                <circle
                  cx="20"
                  cy="20"
                  r="16"
                  stroke="#4F46E5"
                  strokeWidth="4"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                />
              </svg>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Study Streak + Mini Grid */}
        <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span>Study Streak</span>
              <Flame className="h-4 w-4 text-orange-500" />
            </div>
            <div className="mt-2 flex items-end justify-between gap-2">
              <div>
                <p className="font-display text-2xl font-extrabold text-navy-900 dark:text-white">
                  {overview?.currentStreakDays ?? 0} Days
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Best: {overview?.longestStreakDays ?? 0} days · {activity?.consistencyPercentage ?? 0}%
                </p>
              </div>
              <div className="grid grid-cols-7 gap-1 shrink-0" aria-hidden="true">
                {Array.from({ length: 14 }).map((_, idx) => {
                  const cell = miniStreakCells[idx];
                  const lvl = cell?.level ?? 0;
                  return (
                    <span
                      key={idx}
                      className={`h-2.5 w-2.5 rounded-[3px] ${heatmapColors[lvl] || heatmapColors[0]}`}
                    />
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 4: Quiz Average Score */}
        <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span>Quiz Average Score</span>
              <HelpCircle className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 flex items-end justify-between gap-2">
              <div>
                <p className="font-display text-2xl font-extrabold text-navy-900 dark:text-white">
                  {overview?.quizAveragePercentage !== null &&
                  overview?.quizAveragePercentage !== undefined
                    ? `${overview.quizAveragePercentage}%`
                    : '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {overview?.totalSessions ?? 0} study sessions logged
                </p>
              </div>
              <Link to="/ai?tab=quiz">
                <span className="inline-flex items-center rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                  Practice Quiz
                </span>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Charts Row: Daily Study Hours (2/3) + Skill Mastery Radar Chart (1/3) */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
          <CardHeader>
            <CardTitle>Learning Time &amp; Consistency (Daily Study Hours)</CardTitle>
            <CardDescription>
              Hours studied and topics completed over the most recent 14 days in window
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {activityQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Bar dataKey="hours" name="Study Hours" fill="#2563EB" radius={[6, 6, 0, 0]} />
                  <Bar
                    dataKey="topics"
                    name="Topics Completed"
                    fill="#7C3AED"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Skill Mastery Radar Chart</CardTitle>
                <CardDescription>
                  {activeRadarView === 'categories'
                    ? 'Completion % across your roadmap domains'
                    : 'Real-time telemetry across 6 learning dimensions'}
                </CardDescription>
              </div>
              {canShowCategories && (
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setRadarMode('categories')}
                    className={`rounded-md px-2 py-1 transition ${
                      activeRadarView === 'categories'
                        ? 'bg-white text-navy-900 shadow-2xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Domains
                  </button>
                  <button
                    type="button"
                    onClick={() => setRadarMode('dimensions')}
                    className={`rounded-md px-2 py-1 transition ${
                      activeRadarView === 'dimensions'
                        ? 'bg-white text-navy-900 shadow-2xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Skills
                  </button>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="h-80">
            {roadmapsQuery.isLoading || overviewQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart
                  cx="50%"
                  cy="50%"
                  outerRadius="54%"
                  margin={{ top: 20, right: 38, bottom: 20, left: 38 }}
                  data={activeRadarData}
                >
                  <PolarGrid stroke="#CBD5E1" />
                  <PolarAngleAxis
                    dataKey="subject"
                    tick={(props: {
                      x?: number | string;
                      y?: number | string;
                      payload?: { value?: string; index?: number };
                      textAnchor?: 'start' | 'middle' | 'end' | 'inherit';
                    }) => {
                      const x = Number(props.x ?? 0);
                      const y = Number(props.y ?? 0);
                      const idx = props.payload?.index ?? 0;
                      const item = activeRadarData[idx];
                      return (
                        <g transform={`translate(${x},${y})`}>
                          <text
                            x={0}
                            y={-3}
                            textAnchor={props.textAnchor || 'middle'}
                            fill="#475569"
                            fontSize={11}
                            fontWeight={600}
                          >
                            {props.payload?.value}
                          </text>
                          {item && (
                            <text
                              x={0}
                              y={11}
                              textAnchor={props.textAnchor || 'middle'}
                              fill="#2563EB"
                              fontSize={11}
                              fontWeight={700}
                            >
                              {item.mastery}%
                            </text>
                          )}
                        </g>
                      );
                    }}
                  />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar
                    name="Mastery"
                    dataKey="mastery"
                    stroke="#2563EB"
                    fill="#3B82F6"
                    fillOpacity={0.28}
                    strokeWidth={2}
                    dot={{ r: 3.5, fill: '#2563EB', strokeWidth: 0 }}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const item = payload[0].payload as {
                        fullLabel: string;
                        mastery: number;
                        detail: string;
                      };
                      return (
                        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-elevated dark:border-slate-700 dark:bg-slate-900">
                          <p className="font-bold text-navy-900 dark:text-white">
                            {item.fullLabel}: {item.mastery}%
                          </p>
                          <p className="mt-0.5 text-slate-500 dark:text-slate-400">{item.detail}</p>
                        </div>
                      );
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Insights Row: Roadmap Milestones Tracker + AI Performance Insights */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
          <CardHeader>
            <CardTitle>Roadmap Milestones Tracker</CardTitle>
            <CardDescription>Progress and logged study time across your roadmaps</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {roadmaps.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No roadmaps yet. Create or clone a roadmap to track milestones.
              </p>
            ) : (
              roadmaps.map((rm) => (
                <div key={rm.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-semibold text-navy-900 dark:text-white">
                      {rm.title}
                    </span>
                    <span className="shrink-0 font-bold tabular-nums text-slate-700 dark:text-slate-200">
                      {rm.progress.percentage}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-600 transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, rm.progress.percentage))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{rm.category}</span>
                    <span>
                      {rm.progress.completedTopics}/{rm.progress.totalTopics} topics ·{' '}
                      {formatMinutes(rm.progress.totalActualMinutes)} logged
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>AI Performance Insights</CardTitle>
              <CardDescription>Real-time pace &amp; focus recommendations</CardDescription>
            </div>
            <Link to="/ai?tab=analysis">
              <Button variant="outline" size="sm" className="rounded-xl">
                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                Deep Analysis
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-sm dark:border-slate-800 dark:bg-slate-900/60">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <p className="text-slate-700 dark:text-slate-200">
                {overview?.goalPrediction?.remainingEstimatedMinutes === 0
                  ? 'All active roadmap topics are completed! Consider exploring a new track or generating an advanced quiz.'
                  : overview?.goalPrediction?.estimatedDaysToGoal !== null &&
                      overview?.goalPrediction?.estimatedDaysToGoal !== undefined
                    ? `At your 7-day pace (${formatMinutes(overview.productivity?.avgDailyMinutesLast7d ?? 0)}/day), you are ~${overview.goalPrediction.estimatedDaysToGoal} days from completing all remaining topics (${formatMinutes(overview.goalPrediction.remainingEstimatedMinutes)} left).`
                    : `${formatMinutes(overview?.goalPrediction?.remainingEstimatedMinutes ?? 0)} of roadmap work remaining — log a study session to unlock goal completion projections.`}
              </p>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-sm dark:border-slate-800 dark:bg-slate-900/60">
              <Rocket className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <p className="text-slate-700 dark:text-slate-200">
                {topTopic
                  ? `Top focus area: "${topTopic.title}" with ${formatMinutes(topTopic.minutes)} studied in this window (avg session: ${formatMinutes(overview?.productivity?.avgSessionMinutes ?? 0)}).`
                  : `Average session length: ${formatMinutes(overview?.productivity?.avgSessionMinutes ?? 0)}. Start a timed session in Study Planner to track topic-level focus.`}
              </p>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-sm dark:border-slate-800 dark:bg-slate-900/60">
              <Target className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <p className="text-slate-700 dark:text-slate-200">
                Consistency score is{' '}
                <strong className="font-semibold text-navy-900 dark:text-white">
                  {activity?.consistencyPercentage ?? 0}%
                </strong>{' '}
                ({activity?.activeDays ?? 0} active days in window).{' '}
                {overview?.quizAveragePercentage !== null &&
                overview?.quizAveragePercentage !== undefined
                  ? `Quiz average is ${overview.quizAveragePercentage}%.`
                  : 'Run an AI Quiz to benchmark your conceptual retention.'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Full Activity Heatmap */}
      <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Learning Activity Heatmap</CardTitle>
              <CardDescription>
                Daily intensity combining study session minutes and topic completions ({timeZone})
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
    </div>
  );
}
