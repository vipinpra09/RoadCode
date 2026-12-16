import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  GitFork,
  Layers,
  Map as MapIcon,
  Plus,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
import { RoadmapCard, type RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import {
  ExternalActivityTracker,
  type ExternalActivityProfileDto,
} from '../components/analytics/ExternalActivityTracker';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { ConfirmDialog } from '../components/ui/dialog';
import { EmptyState } from '../components/ui/empty-state';
import { Skeleton } from '../components/ui/skeleton';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { formatRelativeDate } from '../lib/utils';

interface OverviewStats {
  totalRoadmaps: number;
  activeRoadmaps: number;
  completedTopics: number;
  inProgressTopics: number;
  totalLearningHours: number;
  currentStreakDays: number;
  recentCompletedTopics: Array<{
    id: string;
    title: string;
    completedAt: string;
    roadmapId: string;
    roadmapTitle: string;
  }>;
}

interface ActivityResponse {
  daily: Array<{
    date: string;
    studyMinutes: number;
    topicsCompleted: number;
  }>;
}

interface StudyTimeResponse {
  monthly: Array<{
    month: string;
    hours: number;
    minutes: number;
  }>;
}

export function DashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [deleteTarget, setDeleteTarget] = useState<RoadmapListItem | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: () => apiRequest<OverviewStats>('/analytics/overview'),
  });

  const roadmapsQuery = useQuery({
    queryKey: ['roadmaps', 'mine'],
    queryFn: () => apiRequest<{ items: RoadmapListItem[] }>('/roadmaps?scope=mine&limit=6'),
  });

  const publicRoadmapsQuery = useQuery({
    queryKey: ['roadmaps', 'public', 'featured'],
    queryFn: () => apiRequest<{ items: RoadmapListItem[] }>('/roadmaps?scope=public&limit=6'),
  });

  const [cloningId, setCloningId] = useState<string | null>(null);
  const cloneMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ id: string }>(`/roadmaps/${id}/clone`, { method: 'POST' }),
    onSuccess: (cloned) => {
      toast({ variant: 'success', title: 'Roadmap cloned to your workspace!' });
      setCloningId(null);
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      navigate(`/roadmaps/${cloned.id}`);
    },
    onError: (err) => {
      setCloningId(null);
      toast({
        variant: 'error',
        title: 'Clone failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const activityQuery = useQuery({
    queryKey: ['analytics', 'activity', '7d'],
    queryFn: () => apiRequest<ActivityResponse>('/analytics/activity?range=7d'),
  });

  const studyTimeQuery = useQuery({
    queryKey: ['analytics', 'study-time', '90d'],
    queryFn: () => apiRequest<StudyTimeResponse>('/analytics/study-time?range=90d'),
  });

  const externalProfilesQuery = useQuery({
    queryKey: ['integrations', 'activity'],
    queryFn: () => apiRequest<ExternalActivityProfileDto[]>('/integrations/activity'),
  });

  const githubProfile = (externalProfilesQuery.data || []).find(
    (p) => p.platform === 'GITHUB' && Array.isArray(p.heatmap) && p.heatmap.length > 0,
  );
  const githubHeatmapDays = githubProfile ? githubProfile.heatmap.slice(-364) : [];

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/roadmaps/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Roadmap deleted' });
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Failed to delete roadmap',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const overview = overviewQuery.data;
  const roadmaps = roadmapsQuery.data?.items || [];
  const weeklyData = (activityQuery.data?.daily || []).map((d) => ({
    label: d.date.slice(5),
    minutes: d.studyMinutes,
    completed: d.topicsCompleted,
  }));
  const monthlyData = studyTimeQuery.data?.monthly || [];

  const statCards = [
    {
      label: 'Total Roadmaps',
      value: overview?.totalRoadmaps ?? 0,
      icon: MapIcon,
      accent: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Active Roadmaps',
      value: overview?.activeRoadmaps ?? 0,
      icon: Layers,
      accent: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Completed Topics',
      value: overview?.completedTopics ?? 0,
      icon: CheckCircle2,
      accent: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Topics In Progress',
      value: overview?.inProgressTopics ?? 0,
      icon: BookOpen,
      accent: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Total Learning Hours',
      value: `${overview?.totalLearningHours ?? 0}h`,
      icon: Clock,
      accent: 'bg-violet-50 text-violet-600',
    },
    {
      label: 'Current Learning Streak',
      value: `${overview?.currentStreakDays ?? 0}d`,
      icon: Flame,
      accent: 'bg-orange-50 text-orange-600',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden flex flex-col justify-between gap-5 rounded-3xl border border-[#E4E4E7] bg-white p-6 shadow-soft dark:border-slate-800 dark:bg-[#0D1424] sm:flex-row sm:items-center sm:p-8">
        {githubHeatmapDays.length > 0 ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <div
              className="grid h-full w-full grid-flow-col grid-rows-7 gap-1 p-2 opacity-95"
              style={{ gridAutoColumns: 'minmax(8px, 1fr)' }}
            >
              {githubHeatmapDays.map((day, idx) => {
                const levelClass =
                  day.level === 4
                    ? 'bg-emerald-600/90 dark:bg-emerald-500/85'
                    : day.level === 3
                      ? 'bg-emerald-500/80 dark:bg-emerald-500/70'
                      : day.level === 2
                        ? 'bg-emerald-400/70 dark:bg-emerald-500/55'
                        : day.level === 1
                          ? 'bg-emerald-300/60 dark:bg-emerald-500/40'
                          : 'bg-zinc-200/70 dark:bg-slate-800/75';
                return (
                  <div
                    key={`${day.date}-${idx}`}
                    className={`rounded-[2px] ${levelClass}`}
                  />
                );
              })}
            </div>
            <div className="absolute inset-0 bg-gradient-to-r from-white/85 via-white/55 to-white/20 dark:from-[#0D1424]/85 dark:via-[#0D1424]/55 dark:to-[#0D1424]/20" />
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-0 zuno-studio-grid opacity-50" />
        )}
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50/80 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
            Personal Learning Workspace
          </span>
          <h2 className="mt-2 font-display text-2xl font-extrabold text-navy-900 dark:text-white sm:text-3xl">
            Welcome back, {user?.name || user?.username}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Keep building your future, one milestone at a time.
          </p>
        </div>

        <div className="relative flex flex-wrap gap-2.5">
          <Button variant="outline" onClick={() => navigate('/roadmaps?new=1')}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Manual Roadmap
          </Button>
          <Button variant="outline" onClick={() => navigate('/roadmaps/builder')}>
            <GitFork className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            Visual Graph Builder
          </Button>
          <Button variant="gradient" onClick={() => navigate('/ai?tab=generate')}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Create a roadmap with AI
          </Button>
        </div>
      </div>

      {/* Statistics Cards (Real DB records) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {overviewQuery.isLoading
          ? Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full" />
            ))
          : statCards.map((stat) => {
              const Icon = stat.icon;
              return (
                <Card key={stat.label}>
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-500">
                        {stat.label}
                      </span>
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-xl ${stat.accent}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                    <p className="mt-3 font-display text-2xl font-extrabold tabular-nums text-navy-900 dark:text-white">
                      {stat.value}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
      </div>

      {/* My Roadmaps */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-xl font-bold text-navy-900">My Roadmaps</h3>
            <p className="text-sm text-slate-500">
              Jump back into your active learning paths.
            </p>
          </div>
          <Link to="/roadmaps">
            <Button variant="ghost" size="sm">
              View All
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>

        {roadmapsQuery.isLoading ? (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-64 w-full" />
            ))}
          </div>
        ) : roadmaps.length === 0 ? (
          <EmptyState
            icon={MapIcon}
            title="No learning roadmaps yet"
            description="Create a roadmap manually or ask Zuno AI to build a structured curriculum tailored to your goals."
            action={
              <div className="flex flex-wrap justify-center gap-2.5">
                <Button variant="gradient" onClick={() => navigate('/ai?tab=generate')}>
                  <Sparkles className="h-4 w-4" />
                  Create a roadmap with AI
                </Button>
                <Button variant="outline" onClick={() => navigate('/roadmaps?new=1')}>
                  Create Manually
                </Button>
              </div>
            }
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {roadmaps.map((rm) => (
              <RoadmapCard
                key={rm.id}
                roadmap={rm}
                onEdit={() => navigate(`/roadmaps/${rm.id}/edit`)}
                onDelete={(target) => setDeleteTarget(target)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Curated CS Public Roadmaps Shelf */}
      {(publicRoadmapsQuery.data?.items || []).length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-xl font-bold text-navy-900">
                Explore Computer Science Roadmaps
              </h3>
              <p className="text-sm text-slate-500">
                Curated public CS learning paths—inspect the visual node graph or clone
                any into your workspace.
              </p>
            </div>
            <Link to="/explore">
              <Button variant="outline" size="sm">
                Explore All CS Roadmaps
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {publicRoadmapsQuery.data?.items.map((rm) => (
              <RoadmapCard
                key={rm.id}
                roadmap={rm}
                isOwner={false}
                cloning={cloningId === rm.id}
                onClone={(target) => {
                  setCloningId(target.id);
                  cloneMutation.mutate(target.id);
                }}
              />
            ))}
          </div>
        </section>
      )}

      {/* Learning Activity + Zuno AI Widget */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Weekly Activity Chart */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Weekly Learning Activity</CardTitle>
                <CardDescription>
                  Study minutes &amp; completed topics over the last 7 days
                </CardDescription>
              </div>
              <Link to="/analytics">
                <Button variant="ghost" size="sm">
                  Full Analytics
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #E2E8F0',
                      fontSize: 12,
                    }}
                  />
                  <Bar
                    dataKey="minutes"
                    name="Study Minutes"
                    fill="#2563EB"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {monthlyData.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Monthly Study Hours
                </p>
                <div className="h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={monthlyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="hours"
                        name="Hours"
                        stroke="#7C3AED"
                        fill="#EDE9FE"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Zuno AI Widget & Recently Completed */}
        <div className="space-y-6">
          <Card className="border-blue-100 bg-gradient-to-br from-white via-white to-blue-50/50">
            <CardHeader>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl zuno-gradient-bg text-white">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base">Zuno AI Suggestions</CardTitle>
                  <CardDescription>Context-aware shortcuts</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {[
                {
                  label: 'What should I learn next?',
                  to: '/ai?tab=mentor&prompt=What%20should%20I%20learn%20next%3F',
                },
                {
                  label: 'Analyze my learning progress',
                  to: '/ai?tab=analyst',
                },
                {
                  label: 'Create a weekly study plan',
                  to: '/ai?tab=planner',
                },
                {
                  label: 'Improve my existing roadmap',
                  to: '/ai?tab=improve',
                },
              ].map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => navigate(action.to)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm font-medium text-navy-900 transition hover:border-blue-300 hover:bg-blue-50/40"
                >
                  <span>{action.label}</span>
                  <ArrowRight className="h-4 w-4 text-blue-600" />
                </button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-600" />
                <CardTitle className="text-base">Recently Completed Topics</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {overview?.recentCompletedTopics && overview.recentCompletedTopics.length > 0 ? (
                <ul className="space-y-2.5">
                  {overview.recentCompletedTopics.map((item) => (
                    <li key={item.id} className="rounded-xl bg-slate-50 p-3">
                      <Link
                        to={`/roadmaps/${item.roadmapId}`}
                        className="text-sm font-semibold text-navy-900 hover:text-blue-600"
                      >
                        {item.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.roadmapTitle} · {formatRelativeDate(item.completedAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">
                  Complete your first topic to see your learning milestones here.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Separate GitHub & LeetCode Activity Heatmaps */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xl font-bold text-navy-900">
              GitHub &amp; LeetCode Heatmaps
            </h3>
            <p className="text-sm text-slate-500">
              Dedicated contribution and submission heatmaps tracked separately on your
              dashboard.
            </p>
          </div>
          <Link to="/analytics">
            <Button variant="ghost" size="sm">
              Full Analytics
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>

        <ExternalActivityTracker separateCards />
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        title="Delete Roadmap"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? All sections and topics inside it will be permanently removed.`}
        confirmLabel="Delete Roadmap"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
