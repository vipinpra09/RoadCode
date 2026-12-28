import { useQuery } from '@tanstack/react-query';
import type { AnalyticsRange } from '@roadcode/shared';
import {
  Calendar,
  CheckCircle2,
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
import { PandaEmptyState } from '../components/empty-state';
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
    typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' : 'UTC';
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
          overview?.quizAveragePercentage !== null && overview?.quizAveragePercentage !== undefined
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

  const activeRadarData = activeRadarView === 'categories' ? categoryRadarData : dimensionRadarData;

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
    'bg-[var(--rc-bg-secondary)] border border-[var(--rc-border)]',
    'bg-[#cce4cf] dark:bg-[#234532]',
    'bg-[#8dc498] dark:bg-[#2f6647]',
    'bg-[#3d8b5e] dark:bg-[#5ba879]',
    'bg-[#164532] dark:bg-[#bdeec6]',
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
    a.download = `roadcode-analytics-${range}.json`;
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
        <Card className="border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)]">
          <CardContent className="flex flex-col items-center justify-between gap-3 p-4 sm:flex-row">
            <p className="text-sm font-medium text-[var(--rc-danger-text)]">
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
          <h2 className="text-2xl font-bold tracking-tight text-[var(--rc-text)]">
            Progress Analytics &amp; Insights
          </h2>
          <p className="text-sm text-[var(--rc-text-secondary)]">
            Track your learning journey, streak consistency, and topic mastery across all roadmaps
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--rc-warning-text)]">
            <Flame className="h-3.5 w-3.5 text-[var(--rc-warning)]" />
            <span>{overview?.currentStreakDays ?? 0}-Day Streak</span>
          </div>

          <Select
            value={range}
            onChange={(e) => setRange(e.target.value as AnalyticsRange)}
            aria-label="Analytics date range"
            className="h-9 w-40 rounded-lg text-xs font-semibold"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="all">All Time</option>
          </Select>

          <Button variant="outline" size="sm" onClick={handleExportSummary} className="rounded-lg">
            <Download className="h-3.5 w-3.5" />
            Export
          </Button>
        </div>
      </div>

      {/* Top 4 KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Active Days + Sparkline */}
        <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--rc-text-secondary)]">
              <span>Active Days</span>
              <Calendar className="h-4 w-4 text-[var(--rc-primary)]" />
            </div>
            <div className="mt-2 flex items-end justify-between gap-2">
              <div>
                <p className="font-display text-2xl font-extrabold text-[var(--rc-text)]">
                  {activity?.activeDays ?? 0}
                </p>
                <p className="mt-1 text-xs font-medium text-[var(--rc-success-text)]">
                  {activity?.consistencyPercentage ?? 0}% consistency
                </p>
              </div>
              <svg viewBox="0 0 80 32" className="h-8 w-20 shrink-0" fill="none" aria-hidden="true">
                <path
                  d="M2 26 C 14 24, 18 14, 30 18 C 42 22, 48 8, 60 12 C 68 15, 72 6, 78 5"
                  stroke="var(--rc-primary)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="78" cy="5" r="3" fill="var(--rc-primary)" />
              </svg>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Topics Completed + Ring */}
        <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--rc-text-secondary)]">
              <span>Topics Completed</span>
              <CheckCircle2 className="h-4 w-4 text-[var(--rc-success)]" />
            </div>
            <div className="mt-2 flex items-end justify-between gap-2">
              <div>
                <p className="font-display text-2xl font-extrabold text-[var(--rc-text)]">
                  {overview?.completedTopics ?? 0} / {overview?.totalTopics ?? 0}
                </p>
                <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">
                  {overallPct}% total progress
                </p>
              </div>
              <svg viewBox="0 0 40 40" className="h-10 w-10 shrink-0 -rotate-90" aria-hidden="true">
                <circle
                  cx="20"
                  cy="20"
                  r="16"
                  stroke="var(--rc-border)"
                  strokeWidth="4"
                  fill="none"
                />
                <circle
                  cx="20"
                  cy="20"
                  r="16"
                  stroke="var(--rc-primary)"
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
        <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--rc-text-secondary)]">
              <span>Study Streak</span>
              <Flame className="h-4 w-4 text-[var(--rc-warning)]" />
            </div>
            <div className="mt-2 flex items-end justify-between gap-2">
              <div>
                <p className="font-display text-2xl font-extrabold text-[var(--rc-text)]">
                  {overview?.currentStreakDays ?? 0} Days
                </p>
                <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">
                  Best: {overview?.longestStreakDays ?? 0} days ·{' '}
                  {activity?.consistencyPercentage ?? 0}%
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
        <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--rc-text-secondary)]">
              <span>Quiz Average Score</span>
              <HelpCircle className="h-4 w-4 text-[var(--rc-warning)]" />
            </div>
            <div className="mt-2 flex items-end justify-between gap-2">
              <div>
                <p className="font-display text-2xl font-extrabold text-[var(--rc-text)]">
                  {overview?.quizAveragePercentage !== null &&
                  overview?.quizAveragePercentage !== undefined
                    ? `${overview.quizAveragePercentage}%`
                    : '—'}
                </p>
                <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">
                  {overview?.totalSessions ?? 0} study sessions logged
                </p>
              </div>
              <Link to="/ai?tab=quiz">
                <span className="inline-flex items-center rounded-lg border border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rc-warning-text)] hover:opacity-90">
                  Practice Quiz
                </span>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Charts Row: Daily Study Hours (2/3) + Skill Mastery Radar Chart (1/3) */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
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
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--rc-border)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: 'var(--rc-text-secondary)' }}
                    axisLine={{ stroke: 'var(--rc-border)' }}
                    tickLine={{ stroke: 'var(--rc-border)' }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: 'var(--rc-text-secondary)' }}
                    axisLine={{ stroke: 'var(--rc-border)' }}
                    tickLine={{ stroke: 'var(--rc-border)' }}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--rc-wash)', opacity: 0.55 }}
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid var(--rc-border)',
                      backgroundColor: 'var(--rc-surface)',
                      color: 'var(--rc-text)',
                      fontSize: 12,
                    }}
                    labelStyle={{ color: 'var(--rc-text)', fontWeight: 600 }}
                    itemStyle={{ color: 'var(--rc-text-secondary)' }}
                  />
                  <Bar dataKey="hours" name="Study Hours" fill="var(--rc-primary)" radius={[6, 6, 0, 0]} />
                  <Bar
                    dataKey="topics"
                    name="Topics Completed"
                    fill="#c27803"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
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
                <div className="inline-flex rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setRadarMode('categories')}
                    className={`rounded-md px-2 py-1 transition ${
                      activeRadarView === 'categories'
                        ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                        : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]'
                    }`}
                  >
                    Domains
                  </button>
                  <button
                    type="button"
                    onClick={() => setRadarMode('dimensions')}
                    className={`rounded-md px-2 py-1 transition ${
                      activeRadarView === 'dimensions'
                        ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                        : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]'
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
                  <PolarGrid stroke="var(--rc-border)" />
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
                            fill="var(--rc-text-secondary)"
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
                              fill="var(--rc-primary)"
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
                    stroke="var(--rc-primary)"
                    fill="var(--rc-primary)"
                    fillOpacity={0.22}
                    strokeWidth={2}
                    dot={{ r: 3.5, fill: 'var(--rc-primary)', strokeWidth: 0 }}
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
                        <div className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-2 text-xs shadow-elevated">
                          <p className="font-bold text-[var(--rc-text)]">
                            {item.fullLabel}: {item.mastery}%
                          </p>
                          <p className="mt-0.5 text-[var(--rc-text-secondary)]">{item.detail}</p>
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
        <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
          <CardHeader>
            <CardTitle>Roadmap Milestones Tracker</CardTitle>
            <CardDescription>Progress and logged study time across your roadmaps</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {roadmaps.length === 0 ? (
              <PandaEmptyState
                type="roadmaps"
                size="sm"
                title="Your learning journey starts here."
                description="Create or clone a roadmap to track your milestones."
                action={
                  <Link to="/explore">
                    <Button size="sm" variant="outline" className="rounded-lg">
                      Explore Roadmaps
                    </Button>
                  </Link>
                }
              />
            ) : (
              roadmaps.map((rm) => (
                <div key={rm.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-semibold text-[var(--rc-text)]">
                      {rm.title}
                    </span>
                    <span className="shrink-0 font-bold tabular-nums text-[var(--rc-text)]">
                      {rm.progress.percentage}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--rc-bg-secondary)]">
                    <div
                      className="h-full rounded-full bg-[var(--rc-primary)] transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, rm.progress.percentage))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--rc-text-secondary)]">
                    <span>{rm.category}</span>
                    <span>
                      {rm.progress.completedTopics}/{rm.progress.totalTopics} topics
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>AI Performance Insights</CardTitle>
              <CardDescription>Real-time pace &amp; focus recommendations</CardDescription>
            </div>
            <Link to="/ai?tab=analysis">
              <Button variant="outline" size="sm" className="rounded-lg">
                <Sparkles className="h-3.5 w-3.5 text-[var(--rc-primary)]" />
                Deep Analysis
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-start gap-3 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5 text-sm">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-warning)]" />
              <p className="text-[var(--rc-text)]">
                {overview?.completedTopics === overview?.totalTopics && (overview?.totalTopics ?? 0) > 0
                  ? 'All active roadmap topics are completed! Consider exploring a new track or generating an advanced quiz.'
                  : `You have completed ${overview?.completedTopics ?? 0} of ${overview?.totalTopics ?? 0} roadmap topics (${overview?.overallPercentage ?? 0}%).`}
              </p>
            </div>

            <div className="flex items-start gap-3 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5 text-sm">
              <Rocket className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-primary)]" />
              <p className="text-[var(--rc-text)]">
                {topTopic
                  ? `Top focus area: "${topTopic.title}" across your active roadmaps.`
                  : 'Mark topics as In Progress or Completed on your roadmaps to track subject-level momentum.'}
              </p>
            </div>

            <div className="flex items-start gap-3 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5 text-sm">
              <Target className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-success)]" />
              <p className="text-[var(--rc-text)]">
                Consistency score is{' '}
                <strong className="font-semibold text-[var(--rc-text)]">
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
      <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Learning Activity Heatmap</CardTitle>
              <CardDescription>
                Daily intensity combining study session minutes and topic completions ({timeZone})
              </CardDescription>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[var(--rc-text-secondary)]">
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
            <PandaEmptyState
              type="activity"
              size="sm"
              title="Your learning story begins today."
              description="Complete a topic or log a study session to light up your heatmap."
              action={
                <Link to="/roadmaps">
                  <Button size="sm" variant="outline" className="rounded-lg">
                    Continue Learning
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {activity?.heatmap.map((cell) => (
                <div
                  key={cell.date}
                  title={`${cell.date}: ${cell.studyMinutes} mins, ${cell.topicsCompleted} topics`}
                  className={`h-4 w-4 rounded-sm ${heatmapColors[cell.level] || heatmapColors[0]}`}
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
