import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Bookmark,
  Clock,
  Compass,
  Copy,
  GitFork,
  Heart,
  LayoutGrid,
  List,
  MessageSquare,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { RoadmapCard, type RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { RoadmapFeedbackModal } from '../components/roadmaps/RoadmapFeedbackModal';
import { RoadmapSubjectIllustration } from '../components/roadmaps/RoadmapSubjectIllustration';
import { RoadmapVisualizer } from '../components/roadmaps/RoadmapVisualizer';
import {
  YouTubeLearningSection,
  type YouTubeExternalSelection,
} from '../components/roadmaps/YouTubeLearningSection';
import { SeoHead } from '../components/seo/SeoHead';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { PandaEmptyState } from '../components/empty-state';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { SITE_URL } from '../lib/seo';
import { DIFFICULTY_LABELS, cn } from '../lib/utils';
import type { RoadmapFull } from './RoadmapDetailPage';

type ExploreLayout = 'grid' | 'grouped' | 'directory';

export function ExploreRoadmapsPage({ standalone = false }: { standalone?: boolean }) {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('q') ?? '';
  const setSearch = useCallback(
    (value: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) {
            next.set('q', value);
          } else {
            next.delete('q');
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );
  const [category, setCategory] = useState('ALL');
  const [layout, setLayout] = useState<ExploreLayout>('directory');
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [previewRoadmapId, setPreviewRoadmapId] = useState<string | null>(null);
  const [feedbackTarget, setFeedbackTarget] = useState<{ id: string; title: string } | null>(null);
  const [externalYouTube, setExternalYouTube] = useState<YouTubeExternalSelection | null>(null);

  const handleOpenYouTube = useCallback((url: string, title?: string) => {
    setExternalYouTube({ url, title, nonce: Date.now() });
  }, []);

  const query = useQuery({
    queryKey: ['roadmaps', 'public'],
    queryFn: () =>
      apiRequest<{ items: RoadmapListItem[]; pagination?: { total: number; totalPages: number } }>(
        '/roadmaps/public?limit=100',
      ),
  });

  const previewQuery = useQuery({
    queryKey: ['roadmap', previewRoadmapId],
    queryFn: () => apiRequest<RoadmapFull>(`/roadmaps/public/${previewRoadmapId}`),
    enabled: Boolean(previewRoadmapId),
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
      setPreviewRoadmapId(null);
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

  const handleClone = useCallback(
    (id: string) => {
      if (!user) {
        toast({
          title: 'Create a free account to clone roadmaps',
          description: 'Sign up to save and track your progress on this roadmap.',
        });
        navigate('/register');
        return;
      }
      setCloningId(id);
      cloneMutation.mutate(id);
    },
    [user, toast, navigate, cloneMutation],
  );

  const allItems = query.data?.items || [];

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of allItems) {
      counts.set(item.category, (counts.get(item.category) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [allItems]);

  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const inTopics = (item.sectionPreviews || [])
          .flatMap((s) => s.topics)
          .some((t) => t.title.toLowerCase().includes(q));
        return (
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          inTopics
        );
      }
      return true;
    });
  }, [allItems, category, search]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, RoadmapListItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.category) || [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [filteredItems]);

  const exploreJsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Explore Public Computer Science & Tech Roadmaps',
      description:
        'Browse free public learning roadmaps for Data Structures & Algorithms (DSA), Computer Organization & Architecture (COA), Operating Systems, AI/ML, and System Design.',
      url: `${SITE_URL}/explore`,
      isPartOf: {
        '@type': 'WebSite',
        name: 'RoadCode',
        url: `${SITE_URL}/`,
      },
    }),
    [],
  );

  const content = (
    <div className="space-y-6">
      <SeoHead
        title="Explore CS, DSA, COA & Tech Roadmaps | RoadCode"
        description="Browse free structured roadmaps for Data Structures & Algorithms (DSA), Computer Organization & Architecture (COA), OS, DBMS, AI/ML, and System Design on RoadCode."
        canonicalPath="/explore"
        jsonLd={exploreJsonLd}
      />
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900 dark:text-slate-100">
            Explore Public Computer Science &amp; Tech Roadmaps
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Browse {query.isLoading ? 'curated' : allItems.length} public roadmaps across CS
            foundations, systems, algorithms, AI, and engineering—preview any node graph or clone in
            one click.
          </p>
        </div>

        {/* Display Method Switcher */}
        <div className="flex rounded-xl border border-slate-200 bg-white p-1 self-start dark:border-slate-800 dark:bg-[#0F172A]">
          {(
            [
              { id: 'directory', label: 'Index List', icon: List },
              { id: 'grid', label: 'Cards', icon: LayoutGrid },
              { id: 'grouped', label: 'By Domain', icon: GitFork },
            ] as Array<{ id: ExploreLayout; label: string; icon: typeof LayoutGrid }>
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLayout(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                  layout === tab.id
                    ? 'roadcode-gradient-bg text-white'
                    : 'text-slate-600 hover:text-navy-900 dark:text-slate-300 dark:hover:text-white',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search + Category Pill Strip */}
      <div className="space-y-3 rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 shadow-2xs dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="relative">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search roadmaps, CS domains, or specific topics (e.g. Raft, Compilers, PyTorch, B-Tree)..."
            className="pl-10"
          />
        </div>

        {categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategory('ALL')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-semibold transition',
                category === 'ALL'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800',
              )}
            >
              All ({allItems.length})
            </button>
            {categories.map(([cat, count]) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-semibold transition',
                  category === cat
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800',
                )}
              >
                {cat} ({count})
              </button>
            ))}
          </div>
        )}
      </div>

      {query.isLoading ? (
        layout === 'directory' ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="p-5">
                  <Skeleton className="h-16 w-full" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-72 w-full" />
            ))}
          </div>
        )
      ) : query.isError ? (
        <Card className="border-red-200 bg-red-50/70 dark:border-red-900/50 dark:bg-red-950/30">
          <CardContent className="flex flex-col items-center justify-between gap-3 p-6 text-center sm:flex-row sm:text-left">
            <div>
              <p className="font-semibold text-red-900 dark:text-red-200">
                Could not load public roadmaps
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
      ) : filteredItems.length === 0 ? (
        <PandaEmptyState
          type="search"
          title="No matching public roadmaps"
          description="Try clearing your search or selecting another Computer Science category."
        />
      ) : layout === 'grid' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {filteredItems.map((rm) => (
            <RoadmapCard
              key={rm.id}
              roadmap={rm}
              isOwner={false}
              cloning={cloningId === rm.id}
              onPreview={(target) => setPreviewRoadmapId(target.id)}
              onClone={(target) => handleClone(target.id)}
            />
          ))}
        </div>
      ) : layout === 'grouped' ? (
        <div className="space-y-8">
          {groupedByCategory.map(([cat, catItems]) => (
            <section key={cat} className="space-y-3">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg font-bold text-[#09090B] dark:text-slate-100">{cat}</h3>
                <Badge variant="blue">{catItems.length}</Badge>
              </div>
              <div className="grid gap-6 lg:grid-cols-2">
                {catItems.map((rm) => (
                  <RoadmapCard
                    key={rm.id}
                    roadmap={rm}
                    isOwner={false}
                    cloning={cloningId === rm.id}
                    onPreview={(target) => setPreviewRoadmapId(target.id)}
                    onClone={(target) => handleClone(target.id)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        /* Directory / Index View */
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredItems.map((rm) => (
              <div
                key={rm.id}
                className="flex flex-col justify-between gap-4 p-5 transition hover:bg-slate-50/70 dark:hover:bg-slate-800/50 md:flex-row md:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <RoadmapSubjectIllustration
                    category={rm.category}
                    title={rm.title}
                    className="hidden h-16 w-20 sm:flex"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="blue">{rm.category}</Badge>
                    <Badge variant="slate">
                      {DIFFICULTY_LABELS[rm.difficulty] || rm.difficulty}
                    </Badge>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {rm.sectionCount || 0} phases · {rm.progress.totalTopics} topics
                    </span>
                  </div>
                  <Link
                    to={`/roadmaps/${rm.id}`}
                    className="block font-display text-base font-bold text-navy-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400"
                  >
                    {rm.title}
                  </Link>
                  <p className="text-xs text-slate-600 line-clamp-1 dark:text-slate-300">{rm.description}</p>
                  {rm.community && (
                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Heart className={cn('h-3 w-3', rm.community.userLiked && 'fill-rose-500 text-rose-500')} />
                        {rm.community.likeCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Bookmark className={cn('h-3 w-3', rm.community.userBookmarked && 'fill-amber-500 text-amber-500')} />
                        {rm.community.bookmarkCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Copy className="h-3 w-3" />
                        {rm.community.cloneCount} clones
                      </span>
                      {rm.community.avgHoursSpent && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          ~{rm.community.avgHoursSpent}h avg
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setFeedbackTarget({ id: rm.id, title: rm.title })}
                        className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
                      >
                        <MessageSquare className="h-3 w-3" />
                        {rm.community.feedbackCount} feedback
                      </button>
                    </div>
                  )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPreviewRoadmapId(rm.id)}
                  >
                    Visual Map
                  </Button>
                  <Link to={`/roadmaps/public/${rm.id}`}>
                    <Button variant="ghost" size="sm">
                      Open Page
                    </Button>
                  </Link>
                  <Button
                    variant="gradient"
                    size="sm"
                    loading={cloningId === rm.id}
                    onClick={() => handleClone(rm.id)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Clone
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Visual Roadmap Preview Modal */}
      <Dialog
        open={Boolean(previewRoadmapId)}
        onClose={() => {
          setPreviewRoadmapId(null);
          setExternalYouTube(null);
        }}
        title={previewQuery.data?.title || 'Roadmap Preview'}
        description={previewQuery.data?.description}
        maxWidth="max-w-5xl"
      >
        {previewQuery.isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : previewQuery.isError ? (
          <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/70 p-6 text-center dark:border-red-900/50 dark:bg-red-950/30 sm:flex-row sm:text-left">
            <div>
              <p className="font-semibold text-red-900 dark:text-red-200">
                Could not load roadmap preview
              </p>
              <p className="text-sm text-red-700 dark:text-red-300">
                {previewQuery.error instanceof Error
                  ? previewQuery.error.message
                  : 'Please try again.'}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => previewQuery.refetch()}>
              Retry
            </Button>
          </div>
        ) : previewQuery.data ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                <Badge variant="blue">{previewQuery.data.category}</Badge>
                <Badge variant="slate">
                  {previewQuery.data.progress.totalTopics} topics
                </Badge>
              </div>
              <Button
                variant="gradient"
                size="sm"
                loading={cloneMutation.isPending}
                onClick={() => handleClone(previewQuery.data!.id)}
              >
                <Copy className="h-3.5 w-3.5" />
                Clone to My Roadmaps
              </Button>
            </div>

            <RoadmapVisualizer
              roadmap={previewQuery.data}
              onStatusChange={() => {}}
              onToggleSubtopic={() => {}}
              onSaveNotes={() => {}}
              onStudyTopic={() => {}}
              onQuizTopic={() => {}}
              onOpenYouTube={handleOpenYouTube}
            />

            <YouTubeLearningSection
              roadmapId={previewQuery.data.id}
              roadmapTitle={previewQuery.data.title}
              isOwner={false}
              trackStudyTime={Boolean(user)}
              externalSelection={externalYouTube}
              topicTitles={previewQuery.data.sections.flatMap((s) =>
                s.topics.map((t) => t.title),
              )}
              resources={[
                ...(previewQuery.data.resources || []),
                ...previewQuery.data.sections.flatMap((s) =>
                  s.topics.flatMap((t) => t.resources || []),
                ),
              ]}
            />
          </div>
        ) : null}
      </Dialog>

      {feedbackTarget && (
        <RoadmapFeedbackModal
          open={Boolean(feedbackTarget)}
          onClose={() => setFeedbackTarget(null)}
          roadmapId={feedbackTarget.id}
          roadmapTitle={feedbackTarget.title}
        />
      )}
    </div>
  );

  if (!standalone) {
    return content;
  }

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-navy-900 dark:bg-[#060A14] dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B101D]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center">
            <RoadcodeLogo />
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#11192C] dark:text-slate-300"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link to="/study-material">
              <Button variant="ghost" size="sm">
                Study Material
              </Button>
            </Link>
            <Link to="/docs">
              <Button variant="ghost" size="sm">
                Docs
              </Button>
            </Link>
            <Link to="/login">
              <Button variant="outline" size="sm">
                Sign In
              </Button>
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{content}</main>
    </div>
  );
}
