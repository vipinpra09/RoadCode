import { useMutation, useQuery } from '@tanstack/react-query';
import type { CreateRoadmapInput } from '@roadcode/shared';
import {
  ArrowRight,
  Award,
  FileUp,
  GitFork,
  LayoutGrid,
  List,
  Map as MapIcon,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CreateRoadmapDialog } from '../components/roadmaps/CreateRoadmapDialog';
import { RoadmapCard, type RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { RoadmapMiniDiagram } from '../components/roadmaps/RoadmapMiniDiagram';
import { RoadmapSubjectIllustration } from '../components/roadmaps/RoadmapSubjectIllustration';
import { Badge, statusBadgeVariant } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { ConfirmDialog } from '../components/ui/dialog';
import { EmptyState } from '../components/ui/empty-state';
import { Input, Select } from '../components/ui/input';
import { Progress } from '../components/ui/progress';
import { Skeleton } from '../components/ui/skeleton';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { DIFFICULTY_LABELS, STATUS_LABELS, cn, formatMinutes } from '../lib/utils';

type ViewMode = 'grid' | 'list' | 'graph';
type SortMode = 'lastActive' | 'progress' | 'title';

export function RoadmapsPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [difficultyFilter, setDifficultyFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<SortMode>('lastActive');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RoadmapListItem | null>(null);

  useEffect(() => {
    const urlSearch = searchParams.get('search');
    if (urlSearch !== null) {
      setSearch(urlSearch);
    }
    if (searchParams.get('new') === '1') {
      setCreateOpen(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('new');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const query = useQuery({
    queryKey: ['roadmaps', 'mine', search, statusFilter],
    queryFn: () => {
      const params = new URLSearchParams({ scope: 'mine', limit: '50' });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      return apiRequest<{ items: RoadmapListItem[] }>(`/roadmaps?${params.toString()}`);
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateRoadmapInput) =>
      apiRequest<{ id: string }>('/roadmaps', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: (created) => {
      toast({ variant: 'success', title: 'Roadmap created' });
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      navigate(`/roadmaps/${created.id}/edit`);
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not create roadmap',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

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
        title: 'Could not delete roadmap',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const rawRoadmaps = query.data?.items || [];

  const roadmaps = useMemo(() => {
    const filtered = rawRoadmaps.filter((rm) => {
      if (difficultyFilter !== 'ALL' && rm.difficulty !== difficultyFilter) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'progress') {
        return b.progress.percentage - a.progress.percentage;
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title);
      }
      return new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime();
    });
  }, [rawRoadmaps, difficultyFilter, sortBy]);

  const { totalEarnedXp, totalPossibleXp } = useMemo(() => {
    let earned = 0;
    let possible = 0;
    for (const rm of rawRoadmaps) {
      const xp = Math.max(1000, rm.progress.totalTopics * 200);
      possible += xp;
      earned += Math.round((rm.progress.percentage / 100) * xp);
    }
    return { totalEarnedXp: earned, totalPossibleXp: possible };
  }, [rawRoadmaps]);

  const savedCount = rawRoadmaps.length;
  const slotsAvailable = Math.max(0, 5 - savedCount);
  const slotPct = Math.min(100, Math.round((savedCount / 5) * 100));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold text-navy-900 dark:text-white">My Roadmaps</h2>
            {!search.trim() && statusFilter === 'ALL' && !query.isLoading && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {savedCount} / 5 saved
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Create, organize, and track up to 5 learning paths in your workspace.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Button variant="outline" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Manually
          </Button>
          <Button variant="outline" onClick={() => navigate('/roadmaps/import')}>
            <FileUp className="h-4 w-4 text-indigo-600" />
            Import Roadmap
          </Button>
          <Button variant="outline" onClick={() => navigate('/roadmaps/builder')}>
            <GitFork className="h-4 w-4 text-blue-600" />
            Visual Graph Builder
          </Button>
          <Button variant="gradient" onClick={() => navigate('/ai?tab=generate')}>
            <Sparkles className="h-4 w-4" />
            Generate with AI
          </Button>
        </div>
      </div>

      {/* Workspace Summary & View Switcher Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-[#0F172A] lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
          <div className="min-w-[200px] flex-1 max-w-xs space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-navy-900 dark:text-white">{savedCount} / 5 Slots Used</span>
              <span className="text-slate-500 dark:text-slate-400">
                {slotsAvailable} {slotsAvailable === 1 ? 'Slot' : 'Slots'} Available
              </span>
            </div>
            <Progress value={slotPct} />
          </div>

          <div className="flex items-center gap-2.5 border-t border-slate-100 pt-3 dark:border-slate-800 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-navy-900 dark:text-white">
                Total XP:{' '}
                <span className="text-amber-600 dark:text-amber-400">
                  {totalEarnedXp.toLocaleString()} XP
                </span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {totalPossibleXp.toLocaleString()} XP across active paths
              </p>
            </div>
          </div>
        </div>

        {/* View Switcher */}
        <div className="inline-flex self-start rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-900 lg:self-auto">
          {(
            [
              { id: 'grid', label: 'Grid View', icon: LayoutGrid },
              { id: 'list', label: 'List View', icon: List },
              { id: 'graph', label: 'Visual Graph', icon: GitFork },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                  viewMode === tab.id
                    ? 'bg-white text-navy-900 shadow-2xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters & Sort */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-[#0F172A] lg:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search roadmaps by title, description, or category..."
            className="pl-10"
          />
        </div>
        <div className="flex flex-wrap gap-2.5 sm:flex-nowrap">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:w-40"
            aria-label="Filter by roadmap status"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="PAUSED">Paused</option>
            <option value="COMPLETED">Completed</option>
            <option value="ARCHIVED">Archived</option>
          </Select>

          <Select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
            className="sm:w-44"
            aria-label="Filter by difficulty"
          >
            <option value="ALL">Difficulty: All</option>
            <option value="BEGINNER">Difficulty: Beginner</option>
            <option value="INTERMEDIATE">Difficulty: Intermediate</option>
            <option value="ADVANCED">Difficulty: Advanced</option>
            <option value="EXPERT">Difficulty: Expert</option>
          </Select>

          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
            className="sm:w-48"
            aria-label="Sort roadmaps"
          >
            <option value="lastActive">Sort by: Last Active</option>
            <option value="progress">Sort by: Progress</option>
            <option value="title">Sort by: Title (A–Z)</option>
          </Select>
        </div>
      </div>

      {query.isLoading ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-72 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <Card className="border-red-200 bg-red-50/70 dark:border-red-900/50 dark:bg-red-950/30">
          <CardContent className="flex flex-col items-center justify-between gap-3 p-6 text-center sm:flex-row sm:text-left">
            <div>
              <p className="font-semibold text-red-900 dark:text-red-200">
                Could not load your roadmaps
              </p>
              <p className="text-sm text-red-700 dark:text-red-300">
                {query.error instanceof Error ? query.error.message : 'Please try again.'}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => query.refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : roadmaps.length === 0 ? (
        <EmptyState
          icon={MapIcon}
          title={
            search || statusFilter !== 'ALL' || difficultyFilter !== 'ALL'
              ? 'No matching roadmaps'
              : 'Create your first roadmap'
          }
          description="Start from a blank roadmap or let Zuno AI architect a multi-phase curriculum for you."
          action={
            <div className="flex gap-2.5">
              <Button variant="outline" onClick={() => setCreateOpen(true)}>
                Create Manually
              </Button>
              <Button variant="gradient" onClick={() => navigate('/ai?tab=generate')}>
                Generate with AI
              </Button>
            </div>
          }
        />
      ) : viewMode === 'grid' ? (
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
      ) : viewMode === 'list' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {roadmaps.map((rm) => {
              const hasStarted =
                rm.progress.completedTopics > 0 || rm.progress.inProgressTopics > 0;
              return (
                <div
                  key={rm.id}
                  className="flex flex-col justify-between gap-4 p-5 transition hover:bg-slate-50/70 dark:hover:bg-slate-900/50 lg:flex-row lg:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <RoadmapSubjectIllustration
                      category={rm.category}
                      title={rm.title}
                      className="hidden h-16 w-20 sm:flex"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="green">{rm.category}</Badge>
                        <Badge variant={statusBadgeVariant(rm.status)}>
                          {STATUS_LABELS[rm.status] || rm.status}
                        </Badge>
                        <Badge variant="slate">
                          {DIFFICULTY_LABELS[rm.difficulty] || rm.difficulty}
                        </Badge>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {rm.progress.completedTopics}/{rm.progress.totalTopics} topics ·{' '}
                          {rm.progress.percentage}% ·{' '}
                          {formatMinutes(rm.progress.totalEstimatedMinutes)} total
                        </span>
                      </div>
                      <Link
                        to={`/roadmaps/${rm.id}`}
                        className="block font-display text-base font-bold text-navy-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                      >
                        {rm.title}
                      </Link>
                      <div className="max-w-md">
                        <Progress value={rm.progress.percentage} />
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link to={`/roadmaps/${rm.id}`}>
                      <Button variant="primary" size="sm" className="rounded-xl">
                        {hasStarted ? 'Resume Learning' : 'Start Learning'}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                    <Link to={`/roadmaps/${rm.id}/builder`}>
                      <Button variant="outline" size="sm" className="rounded-xl">
                        <GitFork className="h-3.5 w-3.5" />
                        Graph Builder
                      </Button>
                    </Link>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Edit ${rm.title}`}
                      onClick={() => navigate(`/roadmaps/${rm.id}/edit`)}
                      className="rounded-xl"
                    >
                      <Settings2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Delete ${rm.title}`}
                      onClick={() => setDeleteTarget(rm)}
                      className="rounded-xl text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Visual Graph Overview Mode */
        <div className="grid gap-5 md:grid-cols-2">
          {roadmaps.map((rm) => (
            <Card
              key={rm.id}
              className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]"
            >
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="green">{rm.category}</Badge>
                      <Badge variant={statusBadgeVariant(rm.status)}>
                        {STATUS_LABELS[rm.status] || rm.status}
                      </Badge>
                    </div>
                    <Link
                      to={`/roadmaps/${rm.id}`}
                      className="mt-2 block truncate font-display text-lg font-bold text-navy-900 hover:text-blue-600 dark:text-white"
                    >
                      {rm.title}
                    </Link>
                  </div>
                  <RoadmapSubjectIllustration
                    category={rm.category}
                    title={rm.title}
                    className="h-14 w-16"
                  />
                </div>

                <RoadmapMiniDiagram
                  sections={rm.sectionPreviews || []}
                  totalTopics={rm.progress.totalTopics}
                />

                <div className="flex items-center justify-between gap-2 pt-1">
                  <Link to={`/roadmaps/${rm.id}/builder`} className="flex-1">
                    <Button variant="primary" size="sm" className="w-full rounded-xl">
                      <GitFork className="h-3.5 w-3.5" />
                      Open in Graph Builder
                    </Button>
                  </Link>
                  <Link to={`/roadmaps/${rm.id}`}>
                    <Button variant="outline" size="sm" className="rounded-xl">
                      Details
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <CreateRoadmapDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={async (values) => {
          await createMutation.mutateAsync(values);
        }}
        loading={createMutation.isPending}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        title="Delete Roadmap"
        message={`Delete "${deleteTarget?.title}" permanently?`}
        confirmLabel="Delete"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
