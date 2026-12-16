import { useMutation, useQuery } from '@tanstack/react-query';
import type { CreateRoadmapInput } from '@zuno/shared';
import { GitFork, Map as MapIcon, Plus, Search, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CreateRoadmapDialog } from '../components/roadmaps/CreateRoadmapDialog';
import { RoadmapCard, type RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { Button } from '../components/ui/button';
import { ConfirmDialog } from '../components/ui/dialog';
import { EmptyState } from '../components/ui/empty-state';
import { Input, Select } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';

export function RoadmapsPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('ALL');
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

  const roadmaps = query.data?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold text-navy-900">My Roadmaps</h2>
            {!search.trim() && statusFilter === 'ALL' && !query.isLoading && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {roadmaps.length} / 5 saved
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Create, organize, and track up to 5 learning paths in your workspace.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Button variant="outline" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Manually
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

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search roadmaps by title, description, or category..."
            className="pl-10"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sm:w-48"
          aria-label="Filter by roadmap status"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PAUSED">Paused</option>
          <option value="COMPLETED">Completed</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
      </div>

      {query.isLoading ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-64 w-full" />
          ))}
        </div>
      ) : roadmaps.length === 0 ? (
        <EmptyState
          icon={MapIcon}
          title={search || statusFilter !== 'ALL' ? 'No matching roadmaps' : 'Create your first roadmap'}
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
