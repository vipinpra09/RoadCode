import { useMutation, useQuery } from '@tanstack/react-query';
import type { ResourceType } from '@zuno/shared';
import {
  AlertTriangle,
  BookMarked,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Globe,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { ConfirmDialog, Dialog } from '../components/ui/dialog';
import { EmptyState } from '../components/ui/empty-state';
import { Input, Label, Select, Textarea } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { RESOURCE_TYPE_LABELS } from '../lib/utils';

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

  const resourcesQuery = useQuery({
    queryKey: ['resources', scope, search, typeFilter, scope === 'mine' ? roadmapFilter : 'ALL'],
    queryFn: () => {
      const params = new URLSearchParams({ scope });
      if (search.trim()) params.set('search', search.trim());
      if (typeFilter !== 'ALL') params.set('type', typeFilter);
      if (scope === 'mine' && roadmapFilter !== 'ALL') params.set('roadmapId', roadmapFilter);
      return apiRequest<ResourceItem[]>(`/resources?${params.toString()}`);
    },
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

  const items = resourcesQuery.data || [];
  const hasActiveFilters =
    Boolean(search.trim()) || typeFilter !== 'ALL' || roadmapFilter !== 'ALL';

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold text-[#09090B] dark:text-white">Resource Library</h2>
            {scope === 'mine' && !hasActiveFilters && !resourcesQuery.isLoading && (
              <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-600 dark:bg-slate-800 dark:text-slate-300">
                {items.length} / 5 saved
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-600 dark:text-slate-400">
            {scope === 'mine'
              ? 'Save up to 5 documentation links, courses, videos, repositories, and personal study notes.'
              : 'Browse community-shared learning resources and save copies to your personal library.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-1 dark:border-slate-800 dark:bg-[#0F172A]">
            <button
              type="button"
              onClick={() => setScope('mine')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                scope === 'mine'
                  ? 'bg-white text-[#09090B] shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-zinc-600 hover:text-[#09090B] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              My Library
            </button>
            <button
              type="button"
              onClick={() => setScope('public')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                scope === 'public'
                  ? 'bg-white text-[#09090B] shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-zinc-600 hover:text-[#09090B] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              Public Community
            </button>
          </div>
          <Link to="/ai?tab=resources">
            <Button variant="outline">
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Find via TinyFish
            </Button>
          </Link>
          <Button variant="gradient" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Resource
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 shadow-2xs dark:border-slate-800 dark:bg-[#0F172A] sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved resources..."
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

      {resourcesQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full" />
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
          <EmptyState
            icon={Search}
            title="No matching resources"
            description="Try clearing your search or changing the type/roadmap filter."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setTypeFilter('ALL');
                  setRoadmapFilter('ALL');
                }}
              >
                Clear Filters
              </Button>
            }
          />
        ) : scope === 'public' ? (
          <EmptyState
            icon={Globe}
            title="No public resources yet"
            description="Share one of your resources publicly so other learners can discover and save it."
            action={
              <Button variant="gradient" onClick={openCreate}>
                Share a Resource
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={BookMarked}
            title="No saved resources yet"
            description="Save documentation, tutorials, or books manually—or discover verified links with Zuno AI Resource Finder."
            action={
              <Button variant="gradient" onClick={openCreate}>
                Add First Resource
              </Button>
            }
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
            return (
              <Card
                key={item.id}
                className="flex flex-col border-[#E4E4E7] bg-[#FAFAFA] transition-colors hover:bg-white dark:border-slate-800 dark:bg-[#0F172A]"
              >
                <CardContent className="flex flex-1 flex-col justify-between gap-4 p-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="blue">{RESOURCE_TYPE_LABELS[item.type] || item.type}</Badge>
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
                      </div>
                      {!item.verified && <Badge variant="amber">Unverified AI</Badge>}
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
                      <div className="rounded-lg border border-[#E4E4E7] bg-white p-2.5 dark:border-slate-800 dark:bg-slate-800/80">
                        <p className="text-xs leading-relaxed text-zinc-600 dark:text-slate-300 line-clamp-3 whitespace-pre-wrap">
                          {item.notes}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-[#E4E4E7] pt-3 dark:border-slate-800">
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
                      {scope === 'mine' || item.isOwner ? (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(item)}
                            aria-label={`Edit ${item.title}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteTarget(item)}
                            aria-label={`Delete ${item.title}`}
                            className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          loading={cloningId === item.id && cloneMutation.isPending}
                          onClick={() => {
                            setCloningId(item.id);
                            cloneMutation.mutate(item.id);
                          }}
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
              <Select
                id="res-rm"
                value={roadmapId}
                onChange={(e) => setRoadmapId(e.target.value)}
              >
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
              <option value="PUBLIC">Public — Shared with the Zuno community</option>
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
            <Textarea
              id="res-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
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
