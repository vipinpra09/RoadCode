import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import type { RoadmapCommunitySummary } from '@roadcode/shared';
import { GitFork, LayoutGrid, List, Moon, Search, SlidersHorizontal, Sun } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { SimpleAnalyticsFooter } from '../components/analytics/SimpleAnalyticsBadge';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import {
  DiscoveryRoadmapCard,
  publicRoadmapPath,
} from '../components/roadmaps/DiscoveryRoadmapCard';
import { DiscoveryRoadmapPreview } from '../components/roadmaps/DiscoveryRoadmapPreview';
import type { RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { RoadmapFeedbackModal } from '../components/roadmaps/RoadmapFeedbackModal';
import { SeoHead } from '../components/seo/SeoHead';
import { Button, buttonVariants } from '../components/ui/button';
import { Dialog } from '../components/ui/dialog';
import { Input, Select } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient, publicContentQueryOptions } from '../lib/queryClient';
import { SITE_URL } from '../lib/seo';
import { cn, DIFFICULTY_LABELS } from '../lib/utils';

const layouts = [
  { id: 'grid', label: 'Cards', icon: LayoutGrid },
  { id: 'directory', label: 'Index List', icon: List },
  { id: 'grouped', label: 'By Domain', icon: GitFork },
] as const;
const publishDate = (item: RoadmapListItem) => Date.parse(item.createdAt ?? '') || 0;
const popularity = (item: RoadmapListItem) => {
  const community = item.community;
  return community ? community.cloneCount + community.bookmarkCount + community.likeCount : 0;
};
const pageSize = 18;
const cardGrid = 'grid min-w-0 gap-3 sm:grid-cols-2 2xl:grid-cols-3';
const borders = 'border-[var(--rc-border)]';
const description =
  'Browse structured roadmaps for DSA, COA, OS, DBMS, AI/ML, and System Design. Preview syllabi and track your progress on RoadCode.';
const exploreJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: 'Explore Public Computer Science & Tech Roadmaps',
  description,
  url: `${SITE_URL}/explore`,
  isPartOf: { '@type': 'WebSite', name: 'RoadCode', url: `${SITE_URL}/` },
};

interface CatalogPage {
  items: RoadmapListItem[];
  pagination: { total: number; page: number; totalPages: number };
}

function score(item: RoadmapListItem, term: string) {
  if (!term) return 1;
  const title = item.title.toLowerCase();
  if (title === term) return 5;
  if (title.includes(term)) return 4;
  if (item.category.toLowerCase().includes(term)) return 3;
  if (
    item.sectionPreviews?.some(
      (phase) =>
        phase.title.toLowerCase().includes(term) ||
        phase.topics.some((topic) => topic.title.toLowerCase().includes(term)),
    )
  )
    return 2;
  return item.description?.toLowerCase().includes(term) ? 1 : 0;
}

export function ExploreRoadmapsPage({ standalone = false }: { standalone?: boolean }) {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => setSearchInput(search), [search]);
  const term = search.trim().toLowerCase();
  const category = params.get('category') ?? '';
  const difficulty = params.get('difficulty') ?? '';
  const duration = params.get('duration') ?? '';
  const sort = params.get('sort') ?? 'relevance';
  const layout = layouts.find((option) => option.id === params.get('layout'))?.id ?? 'grid';
  const [shown, setShown] = useState(pageSize);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [preview, setPreview] = useState<RoadmapListItem>();
  const [feedback, setFeedback] = useState<RoadmapListItem>();
  const [share, setShare] = useState<RoadmapListItem>();

  function updateParams(values: Record<string, string>, replace = false) {
    setShown(pageSize);
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        for (const [key, value] of Object.entries(values)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace },
    );
  }

  const reset = () => updateParams({ q: '', category: '', difficulty: '', duration: '', sort: '' });
  const catalogKey = ['roadmaps', 'explore-catalog', user?.id ?? 'guest'] as const;
  const catalog = useInfiniteQuery({
    ...publicContentQueryOptions,
    queryKey: catalogKey,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      apiRequest<CatalogPage>(
        `/roadmaps${user ? '?scope=public&' : '/public?'}limit=40&page=${pageParam}`,
        { signal },
      ),
    getNextPageParam: ({ pagination }) =>
      pagination.page < pagination.totalPages ? pagination.page + 1 : undefined,
  });
  const { fetchNextPage, hasNextPage, isFetching, isError } = catalog;
  useEffect(() => {
    if (hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetching, isError]);

  const items = useMemo(
    () => [
      ...new Map(
        catalog.data?.pages.flatMap((page) => page.items.map((item) => [item.id, item] as const)),
      ).values(),
    ],
    [catalog.data],
  );
  const categories = useMemo(
    () =>
      [...new Set(items.map((item) => item.category).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [items],
  );
  const durationsAvailable = items.some((item) => item.progress.totalEstimatedMinutes > 0);
  const matches = useMemo(() => {
    const maxMinutes = Number(duration);
    return items
      .flatMap((item) => {
        if (category && item.category !== category) return [];
        if (difficulty && item.difficulty !== difficulty) return [];
        const minutes = item.progress.totalEstimatedMinutes;
        if (maxMinutes > 0 && (!(minutes > 0) || minutes > maxMinutes)) return [];
        const relevance = score(item, term);
        return relevance ? [{ item, relevance }] : [];
      })
      .sort((a, b) => {
        if (sort === 'newest') return publishDate(b.item) - publishDate(a.item);
        if (sort === 'popularity') return popularity(b.item) - popularity(a.item);
        return b.relevance - a.relevance;
      })
      .map(({ item }) => item);
  }, [items, category, difficulty, duration, term, sort]);

  const clone = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ id: string }>(`/roadmaps/${id}/clone`, { method: 'POST' }),
    onSuccess: (result) => {
      toast({
        variant: 'success',
        title: 'Roadmap cloned',
        description: 'Added to your private workspace.',
      });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      navigate(`/roadmaps/${result.id}`);
    },
    onError: (error) =>
      toast({ variant: 'error', title: 'Clone failed', description: error.message }),
  });
  const bookmark = useMutation({
    mutationFn: (id: string) =>
      apiRequest<RoadmapCommunitySummary>(`/roadmaps/${id}/bookmark`, { method: 'POST' }),
    onSuccess: (summary) => {
      toast({ title: summary.userBookmarked ? 'Roadmap bookmarked' : 'Bookmark removed' });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    },
    onError: (error) =>
      toast({ variant: 'error', title: 'Could not update bookmark', description: error.message }),
  });
  function startLearning(id: string) {
    if (clone.isPending) return;
    if (!user) {
      toast({
        title: 'Create a free account to start learning',
        description: 'Sign up to save and track your progress on this roadmap.',
      });
      navigate('/register');
      return;
    }
    clone.mutate(id);
  }
  function bookmarkRoadmap(id: string) {
    if (bookmark.isPending) return;
    if (!user) {
      navigate('/login');
      return;
    }
    bookmark.mutate(id);
  }

  const visible = matches.slice(0, shown);
  const groups = new Map<string, RoadmapListItem[]>();
  if (layout === 'grouped') {
    for (const item of visible) {
      const group = groups.get(item.category) ?? [];
      group.push(item);
      groups.set(item.category, group);
    }
  }
  const renderCard = (item: RoadmapListItem) => (
    <DiscoveryRoadmapCard
      key={item.id}
      roadmap={item}
      row={layout === 'directory'}
      cloning={clone.isPending && clone.variables === item.id}
      bookmarkPending={bookmark.isPending && bookmark.variables === item.id}
      onStart={() => startLearning(item.id)}
      onPreview={() => setPreview(item)}
      onBookmark={() => bookmarkRoadmap(item.id)}
      onFeedback={() => setFeedback(item)}
      onShare={() => setShare(item)}
    />
  );

  const filterControls = (
    <div className="space-y-4">
      <label className="block space-y-1.5 text-sm font-medium">
        <span>Category</span>
        <Select
          value={category}
          onChange={(event) => updateParams({ category: event.target.value })}
          className="min-h-11"
        >
          <option value="">All categories</option>
          {category && !categories.includes(category) && (
            <option value={category}>{category}</option>
          )}
          {categories.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
      </label>
      <label className="block space-y-1.5 text-sm font-medium">
        <span>Difficulty</span>
        <Select
          value={difficulty}
          onChange={(event) => updateParams({ difficulty: event.target.value })}
          className="min-h-11"
        >
          <option value="">All levels</option>
          {Object.entries(DIFFICULTY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </label>
      {(durationsAvailable || duration) && (
        <label className="block space-y-1.5 text-sm font-medium">
          <span>Estimated study time</span>
          <Select
            value={duration}
            onChange={(event) => updateParams({ duration: event.target.value })}
            className="min-h-11"
          >
            <option value="">Any duration</option>
            <option value="300">Up to 5 hours</option>
            <option value="1200">Up to 20 hours</option>
            <option value="3000">Up to 50 hours</option>
          </Select>
        </label>
      )}
      <label className="block space-y-1.5 text-sm font-medium">
        <span>Sort by</span>
        <Select
          value={sort}
          onChange={(event) =>
            updateParams({ sort: event.target.value === 'relevance' ? '' : event.target.value })
          }
          className="min-h-11"
        >
          <option value="relevance">Relevance</option>
          <option value="popularity">Popularity</option>
          <option value="newest">Newest</option>
        </Select>
      </label>
      <Button variant="outline" onClick={reset} className="w-full">
        Clear filters
      </Button>
    </div>
  );

  const total = catalog.data?.pages[0]?.pagination.total;
  const isPartial = Boolean(total !== undefined && (hasNextPage || items.length < total));
  const hasFilters = Boolean(term || category || difficulty || duration);
  const resultTotal = isPartial ? total : matches.length;
  const resultCount = catalog.isPending
    ? 'Loading roadmaps…'
    : !catalog.data
      ? 'Catalog unavailable'
      : isPartial && hasFilters
        ? `${matches.length} matches across ${items.length} of ${total} roadmaps checked`
        : `${resultTotal} ${hasFilters ? 'matching ' : 'public '}${resultTotal === 1 ? 'roadmap' : 'roadmaps'}`;

  const content = (
    <div className="min-w-0 space-y-5 text-[var(--rc-text)]">
      <SeoHead
        title="Explore CS, DSA, COA & Tech Roadmaps | RoadCode"
        description={description}
        canonicalPath="/explore"
        jsonLd={exploreJsonLd}
      />
      <section className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-4 sm:p-6">
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
          Explore Roadmaps
        </h1>
        <p className="mt-1.5 text-sm text-[var(--rc-text-secondary)]">
          Find a learning path, preview the syllabus, and start at your own pace.
        </p>
        <div className="relative mt-4 max-w-2xl">
          <Search
            size={18}
            className="pointer-events-none absolute left-3.5 top-3.5 text-[var(--rc-placeholder)]"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search roadmaps"
            value={searchInput}
            onChange={(event) => {
              const value = event.target.value;
              setSearchInput(value);
              updateParams({ q: value }, true);
            }}
            placeholder="Search roadmaps, domains, or topics"
            className="h-12 pl-10 text-base"
          />
        </div>
        <p
          role="status"
          className="mt-2 text-sm font-medium tabular-nums text-[var(--rc-text-secondary)]"
        >
          {resultCount}
        </p>
      </section>

      {categories.length > 0 && (
        <nav
          aria-label="Roadmap categories"
          className="flex min-w-0 gap-2 overflow-x-auto px-1 py-1.5"
        >
          {['', ...categories].map((value) => (
            <Button
              key={value}
              size="sm"
              variant={category === value ? 'primary' : 'outline'}
              aria-pressed={category === value}
              onClick={() => updateParams({ category: value })}
              className="h-11 shrink-0 rounded-full"
            >
              {value || 'All categories'}
            </Button>
          ))}
        </nav>
      )}

      <div className="grid min-w-0 gap-4 lg:grid-cols-[12.5rem_minmax(0,1fr)]">
        <aside
          aria-label="Roadmap filters"
          className={cn(
            'hidden self-start rounded-xl border bg-[var(--rc-surface)] p-4 lg:block',
            borders,
          )}
        >
          <h2 className="mb-4 flex items-center gap-2 font-bold">
            <SlidersHorizontal size={17} /> Filters
          </h2>
          {filterControls}
        </aside>
        <section aria-label="Roadmap results" className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold">Learning paths</h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-11 lg:hidden"
                onClick={() => setFiltersOpen(true)}
              >
                <SlidersHorizontal size={15} /> Filters
              </Button>
              <div role="group" aria-label="Results layout" className="flex flex-wrap gap-1">
                {layouts.map(({ id, label, icon: Icon }) => (
                  <Button
                    key={id}
                    size="sm"
                    variant={layout === id ? 'secondary' : 'ghost'}
                    className="h-11 gap-1 px-1.5 sm:px-2.5"
                    aria-pressed={layout === id}
                    onClick={() => updateParams({ layout: id === 'grid' ? '' : id })}
                  >
                    <Icon size={15} aria-hidden="true" />
                    {label}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          {catalog.isPending ? (
            <div
              role="status"
              aria-label="Loading roadmaps"
              className={layout === 'directory' ? 'space-y-3' : cardGrid}
            >
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton key={index} className={layout === 'directory' ? 'h-24' : 'h-56'} />
              ))}
            </div>
          ) : visible.length > 0 ? (
            layout === 'grouped' ? (
              <div className="space-y-5">
                {[...groups].map(([domain, group]) => (
                  <section key={domain} className="space-y-2">
                    <h3 className="font-bold">{domain}</h3>
                    <div className={cardGrid}>{group.map(renderCard)}</div>
                  </section>
                ))}
              </div>
            ) : (
              <div className={layout === 'directory' ? 'space-y-3' : cardGrid}>
                {visible.map(renderCard)}
              </div>
            )
          ) : (
            !catalog.isError &&
            !hasNextPage && (
              <div
                className={cn(
                  'space-y-3 rounded-xl border bg-[var(--rc-surface)] p-6 text-center',
                  borders,
                )}
              >
                <h3 className="font-bold">
                  {hasFilters ? 'No matching roadmaps' : 'No public roadmaps yet'}
                </h3>
                {hasFilters && (
                  <Button variant="outline" onClick={reset}>
                    Clear filters
                  </Button>
                )}
              </div>
            )
          )}
          {catalog.isError && (
            <div
              role="alert"
              className="space-y-2 rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] p-4 text-[var(--rc-danger-text)]"
            >
              <p className="text-sm font-semibold">
                {catalog.data
                  ? 'Could not load the rest of the catalog'
                  : 'Could not load public roadmaps'}
              </p>
              <p className="text-sm">{catalog.error.message}</p>
              <Button
                variant="outline"
                onClick={() => (catalog.isFetchNextPageError ? fetchNextPage() : catalog.refetch())}
              >
                Retry catalog
              </Button>
            </div>
          )}
          {hasNextPage && !isError && (
            <p className="py-1 text-sm text-[var(--rc-text-secondary)]">
              Checking more roadmaps…
            </p>
          )}
          {matches.length > visible.length && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => setShown((count) => count + pageSize)}>
                Show more roadmaps
              </Button>
            </div>
          )}
        </section>
      </div>
      <Dialog
        open={filtersOpen}
        title="Filter roadmaps"
        sidePanel
        maxWidth="max-w-none sm:max-w-sm"
        onClose={() => setFiltersOpen(false)}
      >
        {filterControls}
        <Button className="mt-4 w-full" onClick={() => setFiltersOpen(false)}>
          Show results
        </Button>
      </Dialog>
      {preview && (
        <DiscoveryRoadmapPreview
          key={preview.id}
          item={preview}
          onClose={() => setPreview(undefined)}
          onStart={() => startLearning(preview.id)}
          cloning={clone.isPending && clone.variables === preview.id}
        />
      )}
      {feedback && (
        <RoadmapFeedbackModal
          key={feedback.id}
          open
          roadmapId={feedback.id}
          roadmapTitle={feedback.title}
          onClose={() => setFeedback(undefined)}
        />
      )}
      {share && (
        <Dialog open title="Share roadmap" onClose={() => setShare(undefined)}>
          <Input
            readOnly
            aria-label="Public roadmap link"
            value={`${SITE_URL}${publicRoadmapPath(share.id)}`}
            onFocus={(event) => event.target.select()}
          />
          <Button
            className="mt-3"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(`${SITE_URL}${publicRoadmapPath(share.id)}`);
                toast({ title: 'Link copied' });
              } catch {
                toast({ title: 'Select the link to copy it manually' });
              }
            }}
          >
            Copy link
          </Button>
        </Dialog>
      )}
    </div>
  );
  if (!standalone) return content;

  return (
    <div className="min-h-screen bg-[var(--rc-bg)]">
      <header className={cn('sticky top-0 z-30 border-b bg-[var(--rc-bg)]', borders)}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <Link to="/" aria-label="RoadCode home">
            <RoadcodeLogo />
          </Link>
          <div className="flex flex-wrap items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </Button>
            <Link
              className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'h-11 px-1.5')}
              to="/study-material"
            >
              Study Material
            </Link>
            <Link
              className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'h-11 px-1.5')}
              to="/docs"
            >
              Docs
            </Link>
            <Link
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-11')}
              to="/login"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">{content}</main>
      <SimpleAnalyticsFooter />
    </div>
  );
}
