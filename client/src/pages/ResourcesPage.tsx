import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import type { ResourceType } from '@roadcode/shared';
import {
  AlertTriangle,
  BookMarked,
  BookOpen,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  Lock,
  PlaySquare,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { ConfirmDialog, Dialog } from '../components/ui/dialog';
import { PandaEmptyState } from '../components/empty-state';
import { Input, Label, Select, Textarea } from '../components/ui/input';
import { Progress } from '../components/ui/progress';
import { Skeleton } from '../components/ui/skeleton';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { RESOURCE_TYPE_LABELS, cn } from '../lib/utils';

interface ResourceItem {
  id: string;
  title: string;
  url: string | null;
  description: string;
  type: ResourceType;
  visibility: 'PRIVATE' | 'PUBLIC';
  roadmapId: string | null;
  topicId: string | null;
  notes: string;
  verified: boolean;
  ownerUsername?: string;
  isOwner?: boolean;
  roadmap?: { id: string; title: string } | null;
  topic?: { id: string; title: string } | null;
}

function TypeBadgeAndIcon({ type }: { type: ResourceType }) {
  switch (type) {
    case 'DOCUMENTATION':
      return {
        badge:
          'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300',
        icon: <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
      };
    case 'ARTICLE':
      return {
        badge:
          'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300',
        icon: <Globe className="h-4 w-4 text-slate-600 dark:text-slate-300" />,
      };
    case 'YOUTUBE':
      return {
        badge:
          'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300',
        icon: <PlaySquare className="h-4 w-4 text-red-600 dark:text-red-400" />,
      };
    case 'BOOK':
      return {
        badge:
          'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300',
        icon: <BookOpen className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
      };
    case 'GITHUB':
      return {
        badge:
          'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200',
        icon: <Code2 className="h-4 w-4 text-slate-800 dark:text-slate-200" />,
      };
    case 'COURSE':
      return {
        badge:
          'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300',
        icon: <GraduationCap className="h-4 w-4 text-violet-600 dark:text-violet-400" />,
      };
    default:
      return {
        badge:
          'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
        icon: <BookMarked className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
      };
  }
}

function ordinalSlot(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export function ResourcesPage() {
  const { toast } = useToast();
  const [scope, setScope] = useState<'mine' | 'public'>('mine');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [roadmapFilter, setRoadmapFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ResourceItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResourceItem | null>(null);
  const [cloningId, setCloningId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [type, setType] = useState<ResourceType>('DOCUMENTATION');
  const [visibility, setVisibility] = useState<'PRIVATE' | 'PUBLIC'>('PRIVATE');
  const [roadmapId, setRoadmapId] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');

  const resourcesQuery = useInfiniteQuery({
    queryKey: ['resources', scope, search, typeFilter, scope === 'mine' ? roadmapFilter : 'ALL'],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ scope, page: String(pageParam), limit: '24' });
      if (search.trim()) params.set('search', search.trim());
      if (typeFilter !== 'ALL') params.set('type', typeFilter);
      if (scope === 'mine' && roadmapFilter !== 'ALL') params.set('roadmapId', roadmapFilter);
      return apiRequest<ResourceItem[]>(`/resources?${params.toString()}`, { signal });
    },
    getNextPageParam: (last, _pages, page) => (last.length === 24 ? page + 1 : undefined),
  });

  // Unfiltered count of user's own resources for the 5-slot meter
  const myCountQuery = useQuery({
    queryKey: ['resources', 'mine-count'],
    queryFn: () => apiRequest<ResourceItem[]>('/resources?scope=mine'),
  });

  const roadmapsQuery = useQuery({
    queryKey: ['roadmaps', 'mine'],
    queryFn: () => apiRequest<{ items: RoadmapListItem[] }>('/roadmaps?scope=mine&limit=50'),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const rawUrl = url.trim();
      const normalizedUrl =
        rawUrl && !/^https?:\/\//i.test(rawUrl) && !rawUrl.startsWith('/resources/')
          ? `https://${rawUrl}`
          : rawUrl;
      const body = {
        title: title.trim(),
        url: normalizedUrl || null,
        type,
        visibility,
        roadmapId: roadmapId || null,
        description: description.trim(),
        notes,
        verified: editing ? editing.verified : true,
      };
      if (editing) {
        return apiRequest(`/resources/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
      }
      return apiRequest('/resources', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    onSuccess: () => {
      toast({
        variant: 'success',
        title: editing ? 'Resource updated' : 'Resource saved',
      });
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['resources'] });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Save failed',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/resources/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Resource deleted' });
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['resources'] });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const cloneMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<ResourceItem>(`/resources/${id}/clone`, { method: 'POST' }),
    onSuccess: () => {
      setCloningId(null);
      toast({
        variant: 'success',
        title: 'Resource saved to your library',
        description: 'Added as a private copy in My Library.',
      });
      queryClient.invalidateQueries({ queryKey: ['resources'] });
    },
    onError: (err) => {
      setCloningId(null);
      toast({
        variant: 'error',
        title: 'Could not save resource',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setUrl('');
    setType('DOCUMENTATION');
    setVisibility('PRIVATE');
    setRoadmapId('');
    setDescription('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (item: ResourceItem) => {
    setEditing(item);
    setTitle(item.title);
    setUrl(item.url || '');
    setType(item.type);
    setVisibility(item.visibility || 'PRIVATE');
    setRoadmapId(item.roadmapId || '');
    setDescription(item.description || '');
    setNotes(item.notes || '');
    setModalOpen(true);
  };

  const items = resourcesQuery.data?.pages.flat() ?? [];
  const savedCount =
    myCountQuery.data?.length ??
    (scope === 'mine' && !search && typeFilter === 'ALL' ? items.length : 0);
  const slotPct = Math.min(100, Math.round((savedCount / 5) * 100));
  const slotsRemaining = Math.max(0, 5 - savedCount);
  const hasActiveFilters =
    Boolean(search.trim()) || typeFilter !== 'ALL' || (scope === 'mine' && roadmapFilter !== 'ALL');

  const typeCounts = useMemo(() => {
    const source = scope === 'mine' ? myCountQuery.data || items : items;
    const map = new Map<string, number>();
    for (const r of source) {
      map.set(r.type, (map.get(r.type) || 0) + 1);
    }
    return map;
  }, [scope, myCountQuery.data, items]);

  const quickFilterPills: Array<{ key: string; label: string }> = [
    { key: 'ALL', label: 'All' },
    { key: 'DOCUMENTATION', label: 'Documentation' },
    { key: 'ARTICLE', label: 'Articles' },
    { key: 'YOUTUBE', label: 'Videos' },
    { key: 'BOOK', label: 'Books' },
    { key: 'GITHUB', label: 'Repositories' },
    { key: 'COURSE', label: 'Courses' },
    { key: 'OTHER', label: 'Other' },
  ];

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold text-[#09090B] dark:text-white">Resource Library</h2>
            <div className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-3 py-1 shadow-2xs dark:border-slate-800 dark:bg-[#0F172A]">
              <span className="text-xs font-semibold text-navy-900 dark:text-slate-100">
                {savedCount} of 5 slots used
              </span>
              <div className="w-16">
                <Progress value={slotPct} />
              </div>
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{slotPct}%</span>
            </div>
          </div>
          <p className="mt-1 text-sm text-zinc-600 dark:text-slate-400">
            {scope === 'mine'
              ? 'Save up to 5 documentation links, courses, videos, repositories, and personal study notes.'
              : 'Browse community-shared learning resources, guides, and markdown docs. Excel (.xlsx) sheets are now in Study Material.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-1 dark:border-slate-800 dark:bg-[#0F172A]">
            <button
              type="button"
              onClick={() => setScope('mine')}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                scope === 'mine'
                  ? 'bg-white text-[#09090B] shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-zinc-600 hover:text-[#09090B] dark:text-slate-400 dark:hover:text-white',
              )}
            >
              My Library ({savedCount})
            </button>
            <button
              type="button"
              onClick={() => setScope('public')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                scope === 'public'
                  ? 'bg-white text-[#09090B] shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-zinc-600 hover:text-[#09090B] dark:text-slate-400 dark:hover:text-white',
              )}
            >
              <Globe className="h-3.5 w-3.5" />
              Public Community
            </button>
          </div>
          <Link to="/ai?tab=resources">
            <Button variant="outline">
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Find via TinyFish AI
            </Button>
          </Link>
          <Button variant="gradient" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Resource
          </Button>
        </div>
      </div>

      {/* Search & Category Pill Filter Card */}
      <div className="space-y-3 rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                scope === 'mine'
                  ? 'Search saved resources...'
                  : 'Search public community resources...'
              }
              className="pl-10"
            />
          </div>
          <Select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="sm:w-48"
            aria-label="Filter by resource type"
          >
            <option value="ALL">All Types</option>
            {Object.entries(RESOURCE_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
          {scope === 'mine' && (
            <Select
              value={roadmapFilter}
              onChange={(e) => setRoadmapFilter(e.target.value)}
              className="sm:w-52"
              aria-label="Filter by roadmap"
            >
              <option value="ALL">All Roadmaps</option>
              {(roadmapsQuery.data?.items || []).map((rm) => (
                <option key={rm.id} value={rm.id}>
                  {rm.title}
                </option>
              ))}
            </Select>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {quickFilterPills.map((pill) => {
            const count = pill.key === 'ALL' ? null : typeCounts.get(pill.key) || 0;
            const active = typeFilter === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => setTypeFilter(pill.key)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-semibold transition',
                  active
                    ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/20 dark:text-blue-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
                )}
              >
                {pill.label}
                {count !== null && count > 0 ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>
      </div>

      {resourcesQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-52 w-full" />
          ))}
        </div>
      ) : resourcesQuery.isError ? (
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-200">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
            <span>
              {resourcesQuery.error instanceof Error
                ? resourcesQuery.error.message
                : 'Failed to load resources.'}
            </span>
          </div>
          <Button variant="outline" size="sm" onClick={() => resourcesQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        hasActiveFilters ? (
          <PandaEmptyState
            type="search"
            title="Hmm... where did everything go?"
            description="Your panda couldn't find any resources matching your search or filter."
            actionLabel="Clear Filters"
            onAction={() => {
              setSearch('');
              setTypeFilter('ALL');
              setRoadmapFilter('ALL');
            }}
          />
        ) : scope === 'public' ? (
          <PandaEmptyState
            type="generic"
            title="No public resources yet"
            description="Share one of your resources publicly so other learners can discover and save it."
            actionLabel="Share a Resource"
            onAction={openCreate}
          />
        ) : (
          <PandaEmptyState
            type="bookmarks"
            title="Nothing saved for later."
            description="Found something useful? Save documentation, tutorials, or books here so your panda can help you find them again."
            actionLabel="Add First Resource"
            onAction={openCreate}
          />
        )
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const safeUrl =
              item.url && (/^https?:\/\//i.test(item.url) || item.url.startsWith('/resources/'))
                ? item.url
                : null;
            const isLocalFile = Boolean(safeUrl && safeUrl.startsWith('/resources/'));
            const isXlsx = Boolean(safeUrl && /\.xlsx$/i.test(safeUrl));
            const isMdDoc = Boolean(safeUrl && /\.md$/i.test(safeUrl));
            const typeVisual = TypeBadgeAndIcon({ type: item.type });
            const isVerifiedNote = (item.notes ?? '')
              .toLowerCase()
              .startsWith('verified live resource');

            return (
              <Card
                key={item.id}
                className="flex flex-col border-[#E4E4E7] bg-white shadow-soft transition-all hover:border-blue-300 hover:shadow-elevated dark:border-slate-800 dark:bg-[#0F172A]"
              >
                <CardContent className="flex flex-1 flex-col justify-between gap-4 p-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                            typeVisual.badge,
                          )}
                        >
                          {RESOURCE_TYPE_LABELS[item.type] || item.type}
                        </span>
                        {item.visibility === 'PUBLIC' ? (
                          <Badge variant="green" className="inline-flex items-center gap-1">
                            <Globe className="h-3 w-3" />
                            Public
                          </Badge>
                        ) : (
                          <Badge variant="slate" className="inline-flex items-center gap-1">
                            <Lock className="h-3 w-3" />
                            Private
                          </Badge>
                        )}
                        {!item.verified && <Badge variant="amber">Unverified AI</Badge>}
                      </div>

                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-800">
                        {typeVisual.icon}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-bold leading-snug text-[#09090B] dark:text-slate-100">
                        {item.title}
                      </h3>
                      {scope === 'public' && item.ownerUsername && (
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-slate-400">
                          Shared by @{item.ownerUsername}
                        </p>
                      )}
                      {item.roadmap && (scope === 'mine' || item.isOwner) && (
                        <Link
                          to={`/roadmaps/${item.roadmap.id}`}
                          className="mt-0.5 inline-block text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {item.roadmap.title}
                        </Link>
                      )}
                    </div>

                    {item.description && (
                      <p className="text-xs leading-relaxed text-zinc-600 dark:text-slate-300 line-clamp-3 whitespace-pre-wrap">
                        {item.description}
                      </p>
                    )}

                    {item.notes && (
                      <div
                        className={cn(
                          'flex items-start gap-2 rounded-xl border p-2.5 text-xs leading-relaxed',
                          isVerifiedNote
                            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
                            : 'border-violet-200/70 bg-violet-50/50 text-slate-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-slate-200',
                        )}
                      >
                        {isVerifiedNote ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                        )}
                        <p className="line-clamp-3 whitespace-pre-wrap">{item.notes}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        {...(isLocalFile
                          ? { download: safeUrl.split('/').pop() || true }
                          : { target: '_blank', rel: 'noopener noreferrer' })}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {isXlsx ? (
                          <>
                            <Download className="h-3.5 w-3.5" />
                            Download .xlsx
                          </>
                        ) : isMdDoc ? (
                          <>
                            <Download className="h-3.5 w-3.5" />
                            Download Docs
                          </>
                        ) : item.type === 'YOUTUBE' ? (
                          <>
                            Watch on YouTube
                            <ExternalLink className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            Open Link
                            <ExternalLink className="h-3.5 w-3.5" />
                          </>
                        )}
                      </a>
                    ) : (
                      <span className="text-xs text-stone-400 dark:text-slate-500">
                        No URL attached
                      </span>
                    )}

                    <div className="flex gap-1">
                      {scope === 'mine' ? (
                        <>
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => openEdit(item)}
                            aria-label={`Edit ${item.title}`}
                            className="h-8 w-8 rounded-lg"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => setDeleteTarget(item)}
                            aria-label={`Delete ${item.title}`}
                            className="h-8 w-8 rounded-lg text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : item.isOwner ? (
                        <Button variant="outline" size="sm" onClick={() => setScope('mine')}>
                          Manage in My Resources
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          loading={cloningId === item.id && cloneMutation.isPending}
                          onClick={() => {
                            setCloningId(item.id);
                            cloneMutation.mutate(item.id);
                          }}
                          className="rounded-lg"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Save Copy
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {/* Dashed Empty Slot Card in My Library */}
          {scope === 'mine' && !hasActiveFilters && slotsRemaining > 0 && (
            <button
              type="button"
              onClick={openCreate}
              className="flex min-h-[210px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 p-6 text-center transition hover:border-blue-400 hover:bg-blue-50/30 dark:border-slate-800 dark:bg-slate-900/30 dark:hover:border-blue-500/50"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-blue-600 shadow-2xs dark:bg-slate-800 dark:text-blue-400">
                <Plus className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-bold text-navy-900 dark:text-white">
                Add {ordinalSlot(savedCount + 1)} Resource ({slotsRemaining}{' '}
                {slotsRemaining === 1 ? 'slot' : 'slots'} remaining)
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Paste a URL, repository, or course link here
              </p>
            </button>
          )}
          {resourcesQuery.hasNextPage && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                loading={resourcesQuery.isFetchingNextPage}
                onClick={() => void resourcesQuery.fetchNextPage()}
              >
                Load more resources
              </Button>
            </div>
          )}
        </div>
      )}

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Resource' : 'Add Resource'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="res-title">Title</Label>
            <Input
              id="res-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="res-type">Type</Label>
              <Select
                id="res-type"
                value={type}
                onChange={(e) => setType(e.target.value as ResourceType)}
              >
                {Object.entries(RESOURCE_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="res-rm">Associated Roadmap</Label>
              <Select id="res-rm" value={roadmapId} onChange={(e) => setRoadmapId(e.target.value)}>
                <option value="">None</option>
                {(roadmapsQuery.data?.items || []).map((rm) => (
                  <option key={rm.id} value={rm.id}>
                    {rm.title}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="res-visibility">Visibility</Label>
            <Select
              id="res-visibility"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as 'PRIVATE' | 'PUBLIC')}
            >
              <option value="PRIVATE">Private — Only visible in your library</option>
              <option value="PUBLIC">Public — Shared with the Roadcode community</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="res-url">URL (optional)</Label>
            <Input
              id="res-url"
              type="text"
              inputMode="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://docs.example.com"
            />
          </div>
          <div>
            <Label htmlFor="res-desc">Description</Label>
            <Textarea
              id="res-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="res-notes">Personal Notes</Label>
            <Textarea id="res-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gradient" loading={saveMutation.isPending}>
              {editing ? 'Save Changes' : 'Save Resource'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        title="Delete Resource"
        message={`Delete "${deleteTarget?.title}" from your library?`}
        confirmLabel="Delete"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
