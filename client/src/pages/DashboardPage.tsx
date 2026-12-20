import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpen,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  GitFork,
  Layers,
  Map as MapIcon,
  Plus,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { cn, formatMinutes, formatRelativeDate } from '../lib/utils';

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

interface StudyTimeResponse {
  monthly: Array<{
    month: string;
    hours: number;
    minutes: number;
  }>;
}

interface StudyPlanDto {
  id: string;
  title: string;
  items: Array<{
    id: string;
    title: string;
    scheduledDate: string;
    plannedMinutes: number;
    completed: boolean;
    missed: boolean;
  }>;
}

export function DashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [deleteTarget, setDeleteTarget] = useState<RoadmapListItem | null>(null);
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
    queryKey: ['roadmaps', 'public', 'featured'],
    queryFn: () => apiRequest<{ items: RoadmapListItem[] }>('/roadmaps?scope=public&limit=6'),
  });

  const studyPlansQuery = useQuery({
    queryKey: ['study-plans'],
    queryFn: () => apiRequest<StudyPlanDto[]>('/study-plans'),
  });

  const toggleAgendaMutation = useMutation({
    mutationFn: ({
      planId,
      itemId,
      completed,
    }: {
      planId: string;
      itemId: string;
      completed: boolean;
    }) =>
      apiRequest<StudyPlanDto>(`/study-plans/${planId}`, {
        method: 'PUT',
        body: JSON.stringify({ toggleItemId: itemId, toggleCompleted: completed }),
      }),
    onMutate: async ({ planId, itemId, completed }) => {
      await queryClient.cancelQueries({ queryKey: ['study-plans'] });
      const previous = queryClient.getQueryData<StudyPlanDto[]>(['study-plans']);
      if (previous) {
        queryClient.setQueryData<StudyPlanDto[]>(
          ['study-plans'],
          previous.map((plan) =>
            plan.id !== planId
              ? plan
              : {
                  ...plan,
                  items: plan.items.map((item) =>
                    item.id === itemId
                      ? { ...item, completed, missed: completed ? false : item.missed }
                      : item,
                  ),
                },
          ),
        );
      }
      return { previous };
    },
    onSuccess: (updatedPlan, { planId }) => {
      queryClient.setQueryData<StudyPlanDto[]>(['study-plans'], (current) =>
        current ? current.map((plan) => (plan.id === planId ? updatedPlan : plan)) : current,
      );
      queryClient.invalidateQueries({ queryKey: ['analytics'], refetchType: 'none' });
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['study-plans'], context.previous);
      }
      toast({
        variant: 'error',
        title: 'Could not update agenda item',
        description: err instanceof Error ? err.message : undefined,
      });
    },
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
  const weeklyData = (activityQuery.data?.daily || []).slice(-7).map((d) => ({
    label: d.date.slice(5),
    minutes: d.studyMinutes,
    completed: d.topicsCompleted,
  }));
  const monthlyData = studyTimeQuery.data?.monthly || [];

  const agendaItems = useMemo(() => {
    const items: Array<{
      planId: string;
      id: string;
      title: string;
      plannedMinutes: number;
      completed: boolean;
    }> = [];
    for (const plan of studyPlansQuery.data || []) {
      for (const item of plan.items || []) {
        items.push({
          planId: plan.id,
          id: item.id,
          title: item.title,
          plannedMinutes: item.plannedMinutes,
          completed: item.completed,
        });
      }
    }
    return items.slice(0, 5);
  }, [studyPlansQuery.data]);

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
    publicRoadmapsQuery.isError ||
    studyPlansQuery.isError;

  return (
    <div className="space-y-8">
      {hasDashboardError && (
        <Card className="border-red-200 bg-red-50/70 dark:border-red-900/50 dark:bg-red-950/30">
          <CardContent className="flex flex-col items-center justify-between gap-3 p-4 sm:flex-row">
            <p className="text-sm font-medium text-red-800 dark:text-red-200">
              Some dashboard data could not be loaded.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void overviewQuery.refetch();
                void roadmapsQuery.refetch();
                void publicRoadmapsQuery.refetch();
                void studyPlansQuery.refetch();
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
          {/* Golden Streak Banner */}
          <div className="relative overflow-hidden flex flex-col justify-between gap-4 rounded-2xl border border-amber-300 bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#FEF08A] p-5 shadow-soft dark:border-amber-500/40 dark:from-amber-500/25 dark:via-amber-500/15 dark:to-yellow-500/10 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/80 text-orange-600 shadow-2xs dark:bg-amber-500/20 dark:text-amber-300">
                <Flame className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-lg font-extrabold text-[#09090B] dark:text-white sm:text-xl">
                  Keep Learning, {user?.name || user?.username}!
                </h2>
                <p className="text-sm font-medium text-amber-950/80 dark:text-amber-200/90">
                  {overview?.currentStreakDays
                    ? `Today is day ${overview.currentStreakDays} of your streak.`
                    : 'Complete a topic or study session today to start your streak.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/roadmaps?new=1')}
                className="rounded-xl border-amber-950/15 bg-white/90 text-[#09090B] hover:bg-white dark:border-amber-400/30 dark:bg-slate-900/80 dark:text-white"
              >
                <Plus className="h-4 w-4" />
                New Roadmap
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/roadmaps/builder')}
                className="rounded-xl border-amber-950/15 bg-white/90 text-[#09090B] hover:bg-white dark:border-amber-400/30 dark:bg-slate-900/80 dark:text-white"
              >
                <GitFork className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                Visual Builder
              </Button>
            </div>
          </div>

          {/* My Roadmaps */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-navy-900 dark:text-white">My Roadmaps</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">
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

            {roadmapsQuery.isLoading ? (
              <div className="grid gap-5 md:grid-cols-2">
                {Array.from({ length: 2 }).map((_, i) => (
                  <Skeleton key={i} className="h-72 w-full" />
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
                    <Button variant="outline" onClick={() => navigate('/roadmaps/import')}>
                      Import PDF / DOCX
                    </Button>
                    <Button variant="outline" onClick={() => navigate('/roadmaps?new=1')}>
                      Create Manually
                    </Button>
                  </div>
                }
              />
            ) : (
              <div className="grid gap-5 md:grid-cols-2">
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
        </div>

        {/* Right Sidebar Rail: Today's Agenda, Streak Calendar, Quick Study Stats */}
        <aside className="space-y-5 xl:col-span-4">
          {/* Today's Agenda */}
          <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <CardTitle className="text-base">Today&apos;s Agenda</CardTitle>
                </div>
                <Link
                  to="/planner"
                  className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  Planner
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {studyPlansQuery.isLoading ? (
                <Skeleton className="h-28 w-full" />
              ) : agendaItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No scheduled study tasks yet.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2.5 rounded-xl"
                    onClick={() => navigate('/planner')}
                  >
                    Plan Study Session
                  </Button>
                </div>
              ) : (
                agendaItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      toggleAgendaMutation.mutate({
                        planId: item.planId,
                        itemId: item.id,
                        completed: !item.completed,
                      })
                    }
                    className="flex w-full items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 text-left transition hover:border-blue-200 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition',
                        item.completed
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800',
                      )}
                    >
                      {item.completed && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <span
                      className={cn(
                        'flex-1 truncate text-sm font-medium',
                        item.completed
                          ? 'text-slate-400 line-through dark:text-slate-500'
                          : 'text-navy-900 dark:text-slate-100',
                      )}
                    >
                      {item.title}
                    </span>
                    <span className="shrink-0 text-[11px] font-medium text-slate-400">
                      {formatMinutes(item.plannedMinutes)}
                    </span>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          {/* Streak Calendar */}
          <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-orange-500" />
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
                    className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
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
                    className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <CardDescription className="text-xs">{monthLabel}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400">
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
                          ? 'bg-blue-100 font-bold text-blue-700 dark:bg-blue-500/25 dark:text-blue-300'
                          : 'text-slate-700 dark:text-slate-300',
                        isToday && 'ring-2 ring-blue-600 dark:ring-blue-400',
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
          <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                  <CardTitle className="text-base">Quick Study Stats</CardTitle>
                </div>
                <Link
                  to="/analytics"
                  className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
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
                  accent: 'text-violet-600 bg-violet-50 dark:bg-violet-500/15 dark:text-violet-300',
                },
                {
                  label: 'Topics Done',
                  value: overview?.completedTopics ?? 0,
                  icon: CheckCircle2,
                  accent: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-300',
                },
                {
                  label: 'Active Maps',
                  value: overview?.activeRoadmaps ?? 0,
                  icon: Layers,
                  accent: 'text-blue-600 bg-blue-50 dark:bg-blue-500/15 dark:text-blue-300',
                },
                {
                  label: 'In Progress',
                  value: overview?.inProgressTopics ?? 0,
                  icon: BookOpen,
                  accent: 'text-amber-600 bg-amber-50 dark:bg-amber-500/15 dark:text-amber-300',
                },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {stat.label}
                      </span>
                      <span className={`rounded-lg p-1 ${stat.accent}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <p className="mt-1.5 font-display text-xl font-extrabold tabular-nums text-navy-900 dark:text-white">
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
              <h3 className="text-xl font-bold text-navy-900 dark:text-white">
                Explore Computer Science Roadmaps
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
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
                <div className="flex h-8 w-8 items-center justify-center rounded-xl roadcode-gradient-bg text-white">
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
            <h3 className="text-xl font-bold text-navy-900 dark:text-white">
              GitHub &amp; LeetCode Heatmaps
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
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
