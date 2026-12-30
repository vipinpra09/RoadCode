import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  GitFork,
  Layers,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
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
import { PandaEmptyState } from '../components/empty-state';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient, publicContentQueryOptions } from '../lib/queryClient';
import { cn, formatRelativeDate } from '../lib/utils';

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
  heatmap?: Array<{
    date: string;
    studyMinutes: number;
    topicsCompleted: number;
    level: number;
  }>;
}

export function DashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [deleteTarget, setDeleteTarget] = useState<RoadmapListItem | null>(null);
  const [roadmapSearch, setRoadmapSearch] = useState('');
  const [roadmapStatusFilter, setRoadmapStatusFilter] = useState<'ALL' | 'ACTIVE' | 'COMPLETED'>('ALL');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const overviewQuery = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: () => apiRequest<OverviewStats>('/analytics/overview'),
  });

  const roadmapsQuery = useQuery({
    queryKey: ['roadmaps', 'mine'],
    queryFn: () => apiRequest<{ items: RoadmapListItem[] }>('/roadmaps?scope=mine&limit=6'),
  });

  const publicRoadmapsQuery = useQuery({
    ...publicContentQueryOptions,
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
    queryKey: ['analytics', 'activity', '90d'],
    queryFn: () => apiRequest<ActivityResponse>('/analytics/activity?range=90d'),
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
  const filteredRoadmaps = useMemo(() => {
    const q = roadmapSearch.trim().toLowerCase();
    return roadmaps.filter((rm) => {
      if (roadmapStatusFilter === 'COMPLETED' && rm.progress.percentage < 100) return false;
      if (roadmapStatusFilter === 'ACTIVE' && rm.progress.percentage >= 100) return false;
      if (q) {
        const hay = `${rm.title} ${rm.category} ${rm.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [roadmaps, roadmapSearch, roadmapStatusFilter]);
  const weeklyData = (activityQuery.data?.daily || []).slice(-7).map((d) => ({
    label: d.date.slice(5),
    minutes: d.studyMinutes,
    completed: d.topicsCompleted,
  }));

  const activeDateMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const cell of activityQuery.data?.heatmap || []) {
      if (cell.level > 0 || cell.studyMinutes > 0 || cell.topicsCompleted > 0) {
        map.set(cell.date, Math.max(1, cell.level));
      }
    }
    return map;
  }, [activityQuery.data?.heatmap]);

  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push({ day: null, dateKey: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, dateKey: `${year}-${mm}-${dd}` });
    }
    return cells;
  }, [calendarMonth]);

  const todayKey = new Date().toISOString().slice(0, 10);
  const monthLabel = calendarMonth.toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const hasDashboardError =
    overviewQuery.isError ||
    roadmapsQuery.isError ||
    publicRoadmapsQuery.isError;

  return (
    <div className="space-y-8">
      {hasDashboardError && (
        <Card className="border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)]">
          <CardContent className="flex flex-col items-center justify-between gap-3 p-4 sm:flex-row">
            <p className="text-sm font-medium text-[var(--rc-danger-text)]">
              Some dashboard data could not be loaded.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void overviewQuery.refetch();
                void roadmapsQuery.refetch();
                void publicRoadmapsQuery.refetch();
              }}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      )}
      {/* Main 2-Column Dashboard Workspace (Left: Streak Banner + Roadmaps, Right: Agenda + Calendar + Stats) */}
      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left Main Column */}
        <div className="space-y-6 xl:col-span-8">
          {/* Calm Workspace Welcome Strip */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-5 shadow-[var(--rc-shadow)] sm:flex-row sm:items-center sm:p-6">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-xl font-bold tracking-tight text-[var(--rc-text)] sm:text-2xl">
                  Welcome back, {user?.name || user?.username}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[var(--rc-warning-text)]">
                  <Flame className="size-3.5 text-[var(--rc-warning)]" aria-hidden="true" />
                  {overview?.currentStreakDays
                    ? `${overview.currentStreakDays}-day streak`
                    : 'Start streak'}
                </span>
              </div>
              <p className="text-sm text-[var(--rc-text-secondary)]">
                {overview?.currentStreakDays
                  ? 'Keep your momentum going with a focused study session today.'
                  : 'Complete a topic or study session today to start your learning streak.'}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/roadmaps/builder')}
              >
                <GitFork className="size-3.5 text-[var(--rc-text-secondary)]" aria-hidden="true" />
                Visual Builder
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/roadmaps?new=1')}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                New Roadmap
              </Button>
            </div>
          </div>

          {/* My Roadmaps */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-[var(--rc-text)]">My Roadmaps</h3>
                <p className="text-sm text-[var(--rc-text-secondary)]">
                  Jump back into your active learning paths.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link to="/roadmaps/import">
                  <Button variant="outline" size="sm">
                    Import Roadmap
                  </Button>
                </Link>
                <Link to="/roadmaps">
                  <Button variant="ghost" size="sm">
                    View All
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </div>

            {roadmaps.length > 0 && (
              <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--rc-placeholder)]"
                    aria-hidden="true"
                  />
                  <Input
                    value={roadmapSearch}
                    onChange={(e) => setRoadmapSearch(e.target.value)}
                    placeholder="Filter your roadmaps by title or category..."
                    aria-label="Filter your roadmaps"
                    className="h-9 pl-9 text-xs"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  {(['ALL', 'ACTIVE', 'COMPLETED'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setRoadmapStatusFilter(status)}
                      className={cn(
                        'h-9 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]',
                        roadmapStatusFilter === status
                          ? 'border-[var(--rc-button)] bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                          : 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
                      )}
                    >
                      {status === 'ALL' ? 'All' : status === 'ACTIVE' ? 'In Progress' : 'Completed'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {roadmapsQuery.isLoading ? (
              <div className="grid gap-5 md:grid-cols-2">
                {Array.from({ length: 2 }).map((_, i) => (
                  <Skeleton key={i} className="h-72 w-full" />
                ))}
              </div>
            ) : roadmapsQuery.isError ? (
              <Card className="border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)]">
                <CardContent className="flex flex-col items-center justify-between gap-3 p-6 text-center sm:flex-row sm:text-left">
                  <div>
                    <p className="font-semibold text-[var(--rc-danger-text)]">
                      Could not load your roadmaps
                    </p>
                    <p className="text-sm text-[var(--rc-danger-text)]">
                      {roadmapsQuery.error instanceof Error
                        ? roadmapsQuery.error.message
                        : 'Please try again.'}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => roadmapsQuery.refetch()}>
                    Retry
                  </Button>
                </CardContent>
              </Card>
            ) : roadmaps.length === 0 ? (
              <PandaEmptyState
                type="roadmaps"
                title="Your learning journey starts here."
                description="Your panda is waiting for its first roadmap. Create one manually, explore roadmaps, or ask Zuno AI."
                action={
                  <div className="flex flex-wrap justify-center gap-2.5">
                    <Button variant="gradient" onClick={() => navigate('/ai?tab=generate')}>
                      <Sparkles className="h-4 w-4" />
                      Create a roadmap with AI
                    </Button>
                    <Button variant="outline" onClick={() => navigate('/explore')}>
                      Explore Roadmaps
                    </Button>
                    <Button variant="outline" onClick={() => navigate('/roadmaps?new=1')}>
                      Create Manually
                    </Button>
                  </div>
                }
              />
            ) : filteredRoadmaps.length === 0 ? (
              <PandaEmptyState
                type="search"
                title="Hmm... where did everything go?"
                description="Your panda couldn't find any roadmaps matching that search or filter."
                actionLabel="Clear Filters"
                onAction={() => {
                  setRoadmapSearch('');
                  setRoadmapStatusFilter('ALL');
                }}
              />
            ) : (
              <div className="grid gap-5 md:grid-cols-2">
                {filteredRoadmaps.map((rm) => (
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
        </div>

        {/* Right Sidebar Rail: Streak Calendar, Quick Study Stats */}
        <aside className="space-y-5 xl:col-span-4">
          {/* Streak Calendar */}
          <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-[var(--rc-warning)]" />
                  <CardTitle className="text-base">Streak Calendar</CardTitle>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() =>
                      setCalendarMonth(
                        (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1),
                      )
                    }
                    className="rounded-lg p-1 text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() =>
                      setCalendarMonth(
                        (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1),
                      )
                    }
                    className="rounded-lg p-1 text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <CardDescription className="text-xs">{monthLabel}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[var(--rc-text-secondary)]">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <span key={d} className="py-1">
                    {d}
                  </span>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-1 text-center text-xs">
                {calendarDays.map((cell, idx) => {
                  if (!cell.day || !cell.dateKey) {
                    return <span key={`empty-${idx}`} className="h-8" />;
                  }
                  const activeLevel = activeDateMap.get(cell.dateKey) || 0;
                  const isToday = cell.dateKey === todayKey;
                  return (
                    <span
                      key={cell.dateKey}
                      className={cn(
                        'flex h-8 items-center justify-center rounded-lg font-medium tabular-nums transition',
                        activeLevel > 0
                          ? 'bg-[var(--rc-wash)] font-bold text-[var(--rc-primary)]'
                          : 'text-[var(--rc-text-secondary)]',
                        isToday && 'ring-2 ring-[var(--rc-primary)]',
                      )}
                    >
                      {cell.day}
                    </span>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Quick Study Stats */}
          <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[var(--rc-success)]" />
                  <CardTitle className="text-base">Quick Study Stats</CardTitle>
                </div>
                <Link
                  to="/analytics"
                  className="text-xs font-semibold text-[var(--rc-primary)] hover:text-[var(--rc-primary-hover)] hover:underline"
                >
                  Full Analytics
                </Link>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3">
              {[
                {
                  label: 'Total Hours',
                  value: `${overview?.totalLearningHours ?? 0}h`,
                  icon: Clock,
                  accent: 'border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-cyan)]',
                },
                {
                  label: 'Topics Done',
                  value: overview?.completedTopics ?? 0,
                  icon: CheckCircle2,
                  accent: 'bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]',
                },
                {
                  label: 'Active Maps',
                  value: overview?.activeRoadmaps ?? 0,
                  icon: Layers,
                  accent: 'bg-[var(--rc-wash)] text-[var(--rc-primary)]',
                },
                {
                  label: 'In Progress',
                  value: overview?.inProgressTopics ?? 0,
                  icon: BookOpen,
                  accent: 'bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)]',
                },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[var(--rc-text-secondary)]">
                        {stat.label}
                      </span>
                      <span className={`rounded-lg p-1 ${stat.accent}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <p className="mt-1.5 font-display text-xl font-extrabold tabular-nums text-[var(--rc-text)]">
                      {stat.value}
                    </p>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </aside>
      </div>

      {/* Curated CS Public Roadmaps Shelf */}
      {(publicRoadmapsQuery.data?.items || []).length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-xl font-bold text-[var(--rc-text)]">
                Explore Computer Science Roadmaps
              </h3>
              <p className="text-sm text-[var(--rc-text-secondary)]">
                Curated public CS learning paths—inspect the visual node graph or clone any into
                your workspace.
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
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Weekly Learning Activity</CardTitle>
                <CardDescription>
                  Completed topics over the last 7 days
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
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--rc-border)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: 'var(--rc-text-secondary)' }}
                    axisLine={{ stroke: 'var(--rc-border)' }}
                    tickLine={{ stroke: 'var(--rc-border)' }}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: 'var(--rc-text-secondary)' }}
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
                  <Bar
                    dataKey="completed"
                    name="Topics Completed"
                    fill="var(--rc-primary)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Zuno AI Widget & Recently Completed */}
        <div className="space-y-6">
          <Card className="border-[var(--rc-border)]">
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <div className="flex size-8 items-center justify-center rounded-lg bg-[var(--rc-wash)] text-[var(--rc-primary)]">
                  <Sparkles className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <CardTitle className="text-base">Zuno AI Suggestions</CardTitle>
                  <CardDescription>Context-aware shortcuts</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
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
                  className="flex w-full items-center justify-between rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3.5 py-2.5 text-left text-sm font-medium text-[var(--rc-text)] transition-colors hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)]"
                >
                  <span>{action.label}</span>
                  <ArrowRight className="size-4 text-[var(--rc-placeholder)]" aria-hidden="true" />
                </button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <TrendingUp className="size-4 text-[var(--rc-success)]" aria-hidden="true" />
                <CardTitle className="text-base">Recently Completed</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {overview?.recentCompletedTopics && overview.recentCompletedTopics.length > 0 ? (
                <ul className="space-y-2">
                  {overview.recentCompletedTopics.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3"
                    >
                      <Link
                        to={`/roadmaps/${item.roadmapId}`}
                        className="text-sm font-semibold text-[var(--rc-text)] transition-colors hover:text-[var(--rc-primary)]"
                      >
                        {item.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-[var(--rc-text-secondary)]">
                        {item.roadmapTitle} · {formatRelativeDate(item.completedAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[var(--rc-text-secondary)]">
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
            <h3 className="text-xl font-bold text-[var(--rc-text)]">
              GitHub &amp; LeetCode Heatmaps
            </h3>
            <p className="text-sm text-[var(--rc-text-secondary)]">
              Dedicated contribution and submission heatmaps tracked separately on your dashboard.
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

      {githubHeatmapDays.length > 0 && <div className="hidden" aria-hidden="true" />}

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
