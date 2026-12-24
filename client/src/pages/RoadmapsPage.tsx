import { useMutation, useQuery } from '@tanstack/react-query';
import type { CreateRoadmapInput } from '@roadcode/shared';
import {
  ArrowRight,
  BrainCircuit,
  Code2,
  Database,
  FileUp,
  GitFork,
  Layers,
  LayoutGrid,
  List,
  Map as MapIcon,
  MoreHorizontal,
  Network,
  Plus,
  Server,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { usePandaMascot } from '../components/panda';
import { CreateRoadmapDialog } from '../components/roadmaps/CreateRoadmapDialog';
import { type RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { ConfirmDialog } from '../components/ui/dialog';
import { PandaEmptyState } from '../components/empty-state';
import { Select } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { cn, DIFFICULTY_LABELS } from '../lib/utils';

type SortMode = 'lastActive' | 'progress' | 'title';
type ViewMode = 'grid' | 'list';
type FilterTab = 'ALL' | 'ACTIVE' | 'COMPLETED';

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return 'Recently';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getCategoryVisual(category: string, title: string) {
  const text = `${category} ${title}`.toLowerCase();
  if (text.includes('machine learning') || text.includes('deep learning') || text.includes('ai')) {
    return {
      icon: BrainCircuit,
      boxClass:
        'bg-cyan-50 text-cyan-600 ring-cyan-100 dark:bg-cyan-500/15 dark:text-cyan-300 dark:ring-cyan-500/25',
    };
  }
  if (text.includes('frontend') || text.includes('react') || text.includes('web')) {
    return {
      icon: Layers,
      boxClass:
        'bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/25',
    };
  }
  if (text.includes('backend') || text.includes('api') || text.includes('node')) {
    return {
      icon: Server,
      boxClass:
        'bg-indigo-50 text-indigo-600 ring-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/25',
    };
  }
  if (text.includes('data') || text.includes('sql') || text.includes('database')) {
    return {
      icon: Database,
      boxClass:
        'bg-amber-50 text-amber-600 ring-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/25',
    };
  }
  if (text.includes('dsa') || text.includes('algorithm') || text.includes('computer science')) {
    return {
      icon: Network,
      boxClass:
        'bg-blue-50 text-blue-600 ring-blue-100 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/25',
    };
  }
  return {
    icon: Code2,
    boxClass:
      'bg-violet-50 text-violet-600 ring-violet-100 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/25',
  };
}

function getNextTopicHint(rm: RoadmapListItem): string | null {
  for (const sec of rm.sectionPreviews ?? []) {
    const next = sec.topics.find((t) => t.status !== 'COMPLETED');
    if (next?.title) return next.title;
  }
  return null;
}

function RoadmapOverflowMenu({
  roadmap,
  dark = false,
  onEdit,
  onDelete,
  onOpenBuilder,
}: {
  roadmap: RoadmapListItem;
  dark?: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onOpenBuilder: () => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-label={`More actions for ${roadmap.title}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={cn(
          'inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
          dark
            ? 'text-slate-300 hover:bg-white/10 hover:text-white'
            : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
        )}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-9 z-30 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-elevated dark:border-slate-700 dark:bg-[#0F172A]"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenBuilder();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <GitFork className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            Graph Builder
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Settings2 className="h-3.5 w-3.5 text-slate-500" />
            Edit Roadmap
          </button>
          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

export function RoadmapsPage() {
  const { toast } = useToast();
  const { triggerEvent: triggerPandaEvent } = usePandaMascot();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState<FilterTab>('ALL');
  const [sortBy, setSortBy] = useState<SortMode>('lastActive');
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return localStorage.getItem('roadcode_roadmaps_view') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RoadmapListItem | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('roadcode_roadmaps_view', viewMode);
    } catch {
      // Ignore storage quota errors
    }
  }, [viewMode]);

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
    onSuccess: (created, values) => {
      toast({ variant: 'success', title: 'Roadmap created' });
      triggerPandaEvent({
        type: 'ROADMAP_STARTED',
        dedupeKey: `roadmap-start:${created.id}`,
        contextTitle: values.title,
      });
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

  const sortedRoadmaps = useMemo(() => {
    return [...rawRoadmaps].sort((a, b) => {
      if (sortBy === 'progress') {
        return b.progress.percentage - a.progress.percentage;
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title);
      }
      return new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime();
    });
  }, [rawRoadmaps, sortBy]);

  // Promote the most active / highest-progress roadmap into the dark spotlight hero card
  const heroRoadmap = useMemo(() => {
    if (sortedRoadmaps.length === 0 || search.trim()) return null;
    const inProgress = [...sortedRoadmaps]
      .filter((r) => r.progress.percentage > 0 && r.progress.percentage < 100)
      .sort((a, b) => b.progress.percentage - a.progress.percentage);
    return inProgress[0] ?? sortedRoadmaps[0];
  }, [sortedRoadmaps, search]);

  const libraryRoadmaps = useMemo(() => {
    if (!heroRoadmap) return sortedRoadmaps;
    return sortedRoadmaps.filter((r) => r.id !== heroRoadmap.id);
  }, [sortedRoadmaps, heroRoadmap]);

  const clearSearch = () => {
    setSearch('');
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('search');
    setSearchParams(nextParams, { replace: true });
  };

  const heroHasStarted = heroRoadmap
    ? heroRoadmap.progress.completedTopics > 0 || heroRoadmap.progress.inProgressTopics > 0
    : false;
  const heroNextTopic = heroRoadmap ? getNextTopicHint(heroRoadmap) : null;
  const heroVisual = heroRoadmap
    ? getCategoryVisual(heroRoadmap.category, heroRoadmap.title)
    : null;
  const HeroIcon = heroVisual?.icon ?? Network;

  return (
    <div className="space-y-7">
      {/* Active search filter chip (since global Ctrl+K bar lives in AppShell) */}
      {search.trim() && (
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <span>Showing results for</span>
          <button
            type="button"
            onClick={clearSearch}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-navy-900 shadow-2xs transition hover:border-blue-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <span>&ldquo;{search.trim()}&rdquo;</span>
            <X className="h-3.5 w-3.5 text-slate-400" />
          </button>
        </div>
      )}

      {query.isLoading ? (
        <div className="space-y-6">
          <Skeleton className="h-52 w-full rounded-2xl" />
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-48 w-full rounded-2xl" />
            ))}
          </div>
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
      ) : sortedRoadmaps.length === 0 ? (
        search || statusFilter !== 'ALL' ? (
          <PandaEmptyState
            type="search"
            title="Hmm... where did everything go?"
            description="Your panda couldn't find any roadmaps matching your search or filter."
            actionLabel="Clear Filters"
            onAction={() => {
              setSearch('');
              setStatusFilter('ALL');
            }}
          />
        ) : (
          <PandaEmptyState
            type="roadmaps"
            title="Your learning journey starts here."
            description="Start from a blank roadmap, import a PDF/DOCX syllabus, or let Zuno AI architect a multi-phase curriculum for you."
            action={
              <div className="flex flex-wrap justify-center gap-2.5">
                <Button variant="outline" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Create Manually
                </Button>
                <Button variant="outline" onClick={() => navigate('/roadmaps/import')}>
                  <FileUp className="h-4 w-4 text-indigo-600" />
                  Import Roadmap
                </Button>
                <Button variant="gradient" onClick={() => navigate('/ai?tab=generate')}>
                  <Sparkles className="h-4 w-4" />
                  Generate with AI
                </Button>
              </div>
            }
          />
        )
      ) : (
        <>
          {/* Dark Midnight Hero Spotlight Card */}
          {heroRoadmap && (
            <section
              aria-label="Continue learning spotlight"
              className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0B1222] p-6 text-white shadow-[0_20px_50px_-24px_rgba(15,23,42,0.65)] sm:p-7"
            >
              {/* Subtle ambient radial glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-indigo-600/25 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-blue-600/15 blur-3xl"
              />

              <div className="relative z-10 space-y-6">
                {/* Top row: status badge + last active + overflow menu */}
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center rounded-full bg-blue-100/95 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-900 shadow-[0_0_20px_-4px_rgba(147,197,253,0.65)]">
                    {heroRoadmap.progress.percentage === 100
                      ? 'Completed'
                      : heroHasStarted
                        ? 'Continue Learning'
                        : 'Up Next'}
                  </span>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span>Last active {formatRelativeTime(heroRoadmap.lastActivityAt)}</span>
                    <RoadmapOverflowMenu
                      roadmap={heroRoadmap}
                      dark
                      onOpenBuilder={() => navigate(`/roadmaps/${heroRoadmap.id}/builder`)}
                      onEdit={() => navigate(`/roadmaps/${heroRoadmap.id}/edit`)}
                      onDelete={() => setDeleteTarget(heroRoadmap)}
                    />
                  </div>
                </div>

                {/* Middle row: icon + title + metadata + actions */}
                <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-indigo-300 shadow-inner backdrop-blur-sm">
                      <HeroIcon className="h-8 w-8 stroke-[1.6]" />
                    </div>
                    <div className="min-w-0">
                      <Link
                        to={`/roadmaps/${heroRoadmap.id}`}
                        className="block truncate font-display text-2xl font-bold tracking-tight text-white transition hover:text-blue-200 sm:text-[26px]"
                      >
                        {heroRoadmap.title}
                      </Link>
                      <p className="mt-1 truncate text-sm text-slate-300/90">
                        {heroRoadmap.category} ·{' '}
                        {DIFFICULTY_LABELS[heroRoadmap.difficulty] || heroRoadmap.difficulty}
                        {heroNextTopic ? ` · Next up: ${heroNextTopic}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                    <Link to={`/roadmaps/${heroRoadmap.id}`}>
                      <button
                        type="button"
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                      >
                        {heroHasStarted ? 'Resume Learning' : 'Start Learning'}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </Link>
                    <Link to={`/roadmaps/${heroRoadmap.id}/builder`}>
                      <button
                        type="button"
                        className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                      >
                        Graph Builder
                      </button>
                    </Link>
                  </div>
                </div>

                {/* Bottom row: glowing progress bar */}
                <div className="space-y-2 pt-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-500 shadow-[0_0_14px_rgba(99,102,241,0.75)] transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, heroRoadmap.progress.percentage))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-end text-xs font-medium text-slate-300 tabular-nums">
                    {heroRoadmap.progress.completedTopics} / {heroRoadmap.progress.totalTopics} topics
                    {' · '}
                    {heroRoadmap.progress.percentage}%
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Library Header & Controls */}
          <section className="space-y-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <h2 className="font-display text-lg font-bold text-navy-900 dark:text-white">
                    Your Library
                  </h2>
                  {!search.trim() && statusFilter === 'ALL' && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                      {rawRoadmaps.length} / 5
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: 'ALL', label: 'All' },
                      { key: 'ACTIVE', label: 'Active' },
                      { key: 'COMPLETED', label: 'Completed' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusFilter(tab.key)}
                      className={cn(
                        'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                        statusFilter === tab.key
                          ? 'bg-slate-900 text-white shadow-2xs dark:bg-white dark:text-slate-900'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white',
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => navigate('/roadmaps/import')}
                    className="ml-1 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    Import PDF/DOCX
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <Select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortMode)}
                  className="h-9 w-44 rounded-xl text-xs"
                  aria-label="Sort roadmaps"
                >
                  <option value="lastActive">Sort: Last Active</option>
                  <option value="progress">Sort: Progress</option>
                  <option value="title">Sort: Title (A–Z)</option>
                </Select>

                <div
                  role="group"
                  aria-label="View layout"
                  className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-[#0F172A]"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                    aria-pressed={viewMode === 'list'}
                    className={cn(
                      'inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors',
                      viewMode === 'list'
                        ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200',
                    )}
                  >
                    <List className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                    aria-pressed={viewMode === 'grid'}
                    className={cn(
                      'inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors',
                      viewMode === 'grid'
                        ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200',
                    )}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {libraryRoadmaps.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center dark:border-slate-800 dark:bg-slate-900/40">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  No additional roadmaps in your library yet.
                </p>
                <div className="mt-3 flex justify-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus className="h-3.5 w-3.5" />
                    New Roadmap
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => navigate('/explore')}>
                    Explore Roadmaps
                  </Button>
                </div>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {libraryRoadmaps.map((rm) => {
                  const hasStarted =
                    rm.progress.completedTopics > 0 || rm.progress.inProgressTopics > 0;
                  const visual = getCategoryVisual(rm.category, rm.title);
                  const Icon = visual.icon;
                  return (
                    <article
                      key={rm.id}
                      className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-slate-300 hover:shadow-[0_10px_28px_-14px_rgba(15,23,42,0.12)] dark:border-slate-800 dark:bg-[#0F172A] dark:hover:border-slate-700"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div
                            className={cn(
                              'flex h-12 w-12 items-center justify-center rounded-xl ring-1',
                              visual.boxClass,
                            )}
                          >
                            <Icon className="h-6 w-6 stroke-[1.75]" />
                          </div>
                          <RoadmapOverflowMenu
                            roadmap={rm}
                            onOpenBuilder={() => navigate(`/roadmaps/${rm.id}/builder`)}
                            onEdit={() => navigate(`/roadmaps/${rm.id}/edit`)}
                            onDelete={() => setDeleteTarget(rm)}
                          />
                        </div>

                        <Link
                          to={`/roadmaps/${rm.id}`}
                          className="mt-4 block font-display text-[17px] font-bold leading-snug text-navy-900 transition-colors hover:text-blue-600 line-clamp-2 dark:text-white dark:hover:text-blue-400"
                        >
                          {rm.title}
                        </Link>
                        <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                          {rm.category} · {DIFFICULTY_LABELS[rm.difficulty] || rm.difficulty}
                        </p>

                        <div className="mt-4 space-y-2">
                          <p className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                            {rm.progress.completedTopics} / {rm.progress.totalTopics} topics ·{' '}
                            {rm.progress.percentage}%
                          </p>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-500 transition-all duration-300"
                              style={{ width: `${Math.min(100, Math.max(0, rm.progress.percentage))}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="mt-5 pt-1">
                        <Link
                          to={`/roadmaps/${rm.id}`}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 transition-colors hover:text-blue-600 dark:text-teal-400 dark:hover:text-blue-400"
                        >
                          <span>{hasStarted ? 'Resume Learning' : 'Start Learning'}</span>
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3">
                {libraryRoadmaps.map((rm) => {
                  const hasStarted =
                    rm.progress.completedTopics > 0 || rm.progress.inProgressTopics > 0;
                  const visual = getCategoryVisual(rm.category, rm.title);
                  const Icon = visual.icon;
                  return (
                    <article
                      key={rm.id}
                      className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-[#0F172A] dark:hover:border-slate-700 sm:flex-row sm:items-center sm:px-5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-4">
                        <div
                          className={cn(
                            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1',
                            visual.boxClass,
                          )}
                        >
                          <Icon className="h-5 w-5 stroke-[1.75]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/roadmaps/${rm.id}`}
                            className="block truncate font-display text-base font-bold text-navy-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                          >
                            {rm.title}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span>
                              {rm.category} · {DIFFICULTY_LABELS[rm.difficulty] || rm.difficulty}
                            </span>
                            <span>·</span>
                            <span className="tabular-nums">
                              {rm.progress.completedTopics}/{rm.progress.totalTopics} topics (
                              {rm.progress.percentage}%)
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 max-w-sm overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-500"
                              style={{ width: `${Math.min(100, Math.max(0, rm.progress.percentage))}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <Link to={`/roadmaps/${rm.id}`}>
                          <Button variant={hasStarted ? 'primary' : 'outline'} size="sm" className="rounded-xl">
                            {hasStarted ? 'Resume Learning' : 'Start Learning'}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                        <RoadmapOverflowMenu
                          roadmap={rm}
                          onOpenBuilder={() => navigate(`/roadmaps/${rm.id}/builder`)}
                          onEdit={() => navigate(`/roadmaps/${rm.id}/edit`)}
                          onDelete={() => setDeleteTarget(rm)}
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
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
