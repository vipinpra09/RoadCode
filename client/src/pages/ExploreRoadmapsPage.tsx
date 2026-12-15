import { useMutation, useQuery } from '@tanstack/react-query';
import { Compass, Search } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RoadmapCard, type RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { EmptyState } from '../components/ui/empty-state';
import { Input, Select } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';

export function ExploreRoadmapsPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [cloningId, setCloningId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['roadmaps', 'public', search, category],
    queryFn: () => {
      const params = new URLSearchParams({ scope: 'public', limit: '50' });
      if (search.trim()) params.set('search', search.trim());
      if (category !== 'ALL') params.set('category', category);
      return apiRequest<{ items: RoadmapListItem[] }>(`/roadmaps?${params.toString()}`);
    },
  });

  const cloneMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ id: string }>(`/roadmaps/${id}/clone`, { method: 'POST' }),
    onSuccess: (cloned) => {
      toast({
        variant: 'success',
        title: 'Roadmap cloned',
        description: 'Added to your private workspace.',
      });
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

  const items = query.data?.items || [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-navy-900">Explore Public Roadmaps</h2>
        <p className="text-sm text-slate-500">
          Discover roadmaps shared publicly by learners on ZUNO and clone any into your
          own workspace.
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search public CS roadmaps..."
            className="pl-10"
          />
        </div>
        <Select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="sm:w-56"
          aria-label="Filter public roadmaps by category"
        >
          <option value="ALL">All CS Categories</option>
          <option value="Core CS">Core CS</option>
          <option value="Algorithms & Theory">Algorithms &amp; Theory</option>
          <option value="Computer Architecture">Computer Architecture</option>
          <option value="Systems Engineering">Systems Engineering</option>
          <option value="Networking">Networking</option>
          <option value="Databases">Databases</option>
          <option value="Compilers & PL">Compilers &amp; PL</option>
          <option value="Distributed Systems">Distributed Systems</option>
          <option value="System Design">System Design</option>
          <option value="Backend Development">Backend Development</option>
          <option value="Frontend Development">Frontend Development</option>
          <option value="Full-Stack Development">Full-Stack Development</option>
          <option value="DevOps & Cloud">DevOps &amp; Cloud</option>
          <option value="Cybersecurity">Cybersecurity</option>
          <option value="Machine Learning">Machine Learning</option>
          <option value="AI & LLM Systems">AI &amp; LLM Systems</option>
          <option value="Data Engineering">Data Engineering</option>
          <option value="Graphics & Games">Graphics &amp; Games</option>
        </Select>
      </div>

      {query.isLoading ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-64 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No public roadmaps found"
          description="When learners set a roadmap's visibility to Public, it appears here for discovery and cloning."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {items.map((rm) => (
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
      )}
    </div>
  );
}
