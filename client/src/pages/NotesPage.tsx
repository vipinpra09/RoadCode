import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { publicContentQueryOptions } from '../lib/queryClient';
import { NOTE_CATEGORIES, NOTE_CATEGORY_LABELS, type NoteItem } from '@roadcode/shared';
import {
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Lock,
  Moon,
  Search,
  Sun,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { SimpleAnalyticsFooter } from '../components/analytics/SimpleAnalyticsBadge';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { SeoHead } from '../components/seo/SeoHead';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { PandaEmptyState } from '../components/empty-state';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { apiRequest } from '../lib/api';
import { SITE_URL, categoryToSlug, getNoteSubjectSeo, slugToCategory } from '../lib/seo';
import { cn, getSafeUrl } from '../lib/utils';

function formatDate(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function formatDownloadCount(count?: number): string {
  const safe = Number.isFinite(count) && (count ?? 0) > 0 ? Math.floor(count!) : 0;
  return `${safe.toLocaleString()} ${safe === 1 ? 'download' : 'downloads'}`;
}

export function NotesPage({ standalone = false }: { standalone?: boolean }) {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { subject } = useParams<{ subject?: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');

  const categoryFromSlug = useMemo(() => slugToCategory(subject), [subject]);
  const selectedCategory = categoryFromSlug || searchParams.get('category')?.trim() || 'ALL';
  const subjectSeo = useMemo(() => getNoteSubjectSeo(selectedCategory), [selectedCategory]);

  const setSelectedCategory = (nextCategory: string) => {
    const next = new URLSearchParams(searchParams);
    if (!nextCategory || nextCategory === 'ALL') {
      next.delete('category');
    } else {
      next.set('category', nextCategory);
    }
    setSearchParams(next, { replace: true });
  };

  const query = useInfiniteQuery({
    ...publicContentQueryOptions,
    queryKey: ['public-notes', selectedCategory, search.trim()],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({
        category: selectedCategory, search: search.trim(), page: String(pageParam), limit: '24',
      });
      return apiRequest<NoteItem[]>(`/study-material/public?${params}`, { signal });
    },
    getNextPageParam: (last, _pages, page) => last.length === 24 ? page + 1 : undefined,
  });
  const categoriesQuery = useQuery({
    ...publicContentQueryOptions,
    queryKey: ['public-note-categories'],
    queryFn: ({ signal }) => apiRequest<Array<{ category: string; count: number }>>('/study-material/public/categories', { signal }),
  });
  const pdfNotes = query.data?.pages.flat() ?? [];
  const categoryCounts = useMemo(() => new Map(
    categoriesQuery.data?.map(({ category, count }) => [category, count]) ?? [],
  ), [categoriesQuery.data]);
  const filterCategories = useMemo(() => {
    const ordered: string[] = [...NOTE_CATEGORIES];
    const seen = new Set(ordered.map((category) => category.toLowerCase()));
    for (const category of categoryCounts.keys()) {
      if (!seen.has(category.toLowerCase())) ordered.push(category);
    }
    return ordered;
  }, [categoryCounts]);
  const totalNotes = [...categoryCounts.values()].reduce((sum, count) => sum + count, 0);

  const isAdmin = user?.role === 'ADMIN';
  const hasActiveFilter = selectedCategory !== 'ALL' || Boolean(search.trim());

  const canonicalPath = subjectSeo ? `/study-material/${subjectSeo.slug}` : '/study-material';
  const seoTitle =
    subjectSeo?.title ??
    'Study Material — CS PDFs & Excel DSA Sheets | RoadCode';
  const seoDescription =
    subjectSeo?.description ??
    'Browse CS PDF notes and Excel (.xlsx) DSA sheets for DS, COA, OS, CN, DBMS, DAA, and System Design. Sign in free to download.';
  const notesJsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: subjectSeo?.h1 ?? 'Downloadable CS & Tech Study Notes',
      description: seoDescription,
      url: `${SITE_URL}${canonicalPath}`,
      isPartOf: {
        '@type': 'WebSite',
        name: 'RoadCode',
        url: `${SITE_URL}/`,
      },
    }),
    [subjectSeo?.h1, seoDescription, canonicalPath],
  );

  const isEmptySubjectPage =
    Boolean(subjectSeo) &&
    !query.isLoading &&
    !query.isError &&
    !search.trim() &&
    pdfNotes.length === 0;

  const content = (
    <div className="space-y-6">
      <SeoHead
        title={seoTitle}
        description={seoDescription}
        canonicalPath={canonicalPath}
        robots={isEmptySubjectPage ? 'noindex, follow' : 'index, follow'}
        jsonLd={notesJsonLd}
      />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--rc-text)]">
            {subjectSeo ? subjectSeo.h1 : 'Study Material'}
          </h1>
          <p className="mt-1 text-sm text-[var(--rc-text-secondary)]">
            {subjectSeo
              ? subjectSeo.description
              : 'Free CS PDF notes and Excel study sheets for DS, COA, OS, CN, DBMS, DAA, and software engineering — sign in to download any resource.'}
          </p>
          {subjectSeo?.topicsSummary && (
            <p className="mt-1.5 text-xs text-[var(--rc-text-secondary)]">
              {subjectSeo.topicsSummary}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link to="/admin/notes?upload=pdf">
              <Button variant="gradient" size="sm">
                <Upload className="h-4 w-4" />
                Upload PDF Note
              </Button>
            </Link>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--rc-placeholder)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes by title, subject, or filename..."
              className="pl-9"
            />
          </div>
          {hasActiveFilter && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('');
                if (subject) {
                  navigate('/study-material');
                } else {
                  setSelectedCategory('ALL');
                }
              }}
              className="self-start text-xs text-[var(--rc-text-secondary)] sm:self-auto"
            >
              Clear filters
            </Button>
          )}
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          role="navigation"
          aria-label="Filter notes by subject"
        >
          <Link
            to="/study-material"
            onClick={() => setSearch('')}
            aria-current={selectedCategory === 'ALL' ? 'page' : undefined}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
              selectedCategory === 'ALL'
                ? 'border-[var(--rc-button)] bg-[var(--rc-button)] text-[var(--rc-button-text)] shadow-sm'
                : 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-primary)]',
            )}
          >
            <span>All</span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] leading-none',
                selectedCategory === 'ALL'
                  ? 'bg-white/15 text-inherit dark:bg-black/10'
                  : 'bg-[var(--rc-wash)] text-[var(--rc-text-secondary)]',
              )}
            >
              {totalNotes}
            </span>
          </Link>

          {filterCategories.map((cat) => {
            const active = selectedCategory.toLowerCase() === cat.toLowerCase();
            const count =
              categoryCounts.get(cat) ??
              Array.from(categoryCounts.entries()).find(
                ([k]) => k.toLowerCase() === cat.toLowerCase(),
              )?.[1] ??
              0;
            const fullLabel = NOTE_CATEGORY_LABELS[cat] || cat;
            const catSlug = categoryToSlug(cat);
            return (
              <Link
                key={cat}
                to={`/study-material/${catSlug}`}
                title={fullLabel}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                  active
                    ? 'border-[var(--rc-button)] bg-[var(--rc-button)] text-[var(--rc-button-text)] shadow-sm'
                    : count > 0
                      ? 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-primary)]'
                      : 'border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)] hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
                )}
              >
                <span>{cat}</span>
                {count > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] leading-none',
                      active
                        ? 'bg-white/15 text-inherit dark:bg-black/10'
                        : 'bg-[var(--rc-wash)] text-[var(--rc-primary)]',
                    )}
                  >
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      {query.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Card key={idx} className="border-[var(--rc-border)]">
              <CardContent className="space-y-3 p-5">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-9 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : query.isError ? (
        <Card className="border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)]">
          <CardContent className="p-6 text-center">
            <p className="text-sm font-medium text-[var(--rc-danger-text)]">
              Could not load public notes right now. Please try again.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => query.refetch()}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : pdfNotes.length === 0 ? (
        <PandaEmptyState
          type={hasActiveFilter ? 'search' : 'activity'}
          title={
            hasActiveFilter
              ? `No ${selectedCategory !== 'ALL' ? `${selectedCategory} ` : ''}PDF notes found`
              : 'No PDF notes published yet'
          }
          description={
            hasActiveFilter
              ? selectedCategory !== 'ALL'
                ? `No notes have been uploaded under "${NOTE_CATEGORY_LABELS[selectedCategory] || selectedCategory}" yet.`
                : 'Try a different search term to find downloadable PDF notes.'
              : isAdmin
                ? 'Upload your first public PDF note from Admin → Notes so anyone can download it here.'
                : 'Check back soon — downloadable PDF study notes published by RoadCode admins will appear here.'
          }
          action={
            hasActiveFilter ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('ALL');
                }}
              >
                Show all notes
              </Button>
            ) : isAdmin ? (
              <Link to="/admin/notes?upload=pdf">
                <Button variant="gradient" size="sm">
                  <Upload className="h-4 w-4" />
                  Go to Admin Notes
                </Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pdfNotes.map((note) => {
            const safeUrl = getSafeUrl(note.fileUrl, true);
            const dateLabel = formatDate(note.createdAt);
            const sizeLabel = formatFileSize(note.sizeBytes);
            const category = note.category?.trim() || 'General';
            const isXlsx =
              note.fileName.toLowerCase().endsWith('.xlsx') ||
              note.mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
            return (
              <Card
                key={note.id}
                className="flex flex-col border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)] transition-colors hover:border-[var(--rc-primary)]"
              >
                <CardContent className="flex flex-1 flex-col justify-between gap-4 p-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="blue"
                          title={NOTE_CATEGORY_LABELS[category] || category}
                        >
                          {category}
                        </Badge>
                        <Badge
                          variant={isXlsx ? 'green' : 'red'}
                          className="inline-flex items-center gap-1 uppercase"
                        >
                          {isXlsx ? (
                            <FileSpreadsheet className="h-3 w-3" />
                          ) : (
                            <FileText className="h-3 w-3" />
                          )}
                          {isXlsx ? 'XLSX' : 'PDF'}
                        </Badge>
                        {sizeLabel && <Badge variant="slate">{sizeLabel}</Badge>}
                      </div>
                      <div
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                          isXlsx
                            ? 'border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]'
                            : 'border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] text-[var(--rc-danger-text)]',
                        )}
                      >
                        {isXlsx ? (
                          <FileSpreadsheet className="h-4 w-4" />
                        ) : (
                          <FileText className="h-4 w-4" />
                        )}
                      </div>
                    </div>

                    <div>
                      <h2 className="font-bold leading-snug text-[var(--rc-text)]">
                        {note.title}
                      </h2>
                      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--rc-text-secondary)]">
                        <span>
                          {note.ownerUsername ? `Published by @${note.ownerUsername}` : 'RoadCode'}
                          {dateLabel ? ` · ${dateLabel}` : ''}
                        </span>
                        {!note.fileUrl.startsWith('/resources/') && (
                          <span className="inline-flex items-center gap-1 font-medium text-[var(--rc-text)]">
                            · <Download className="h-3 w-3" />
                            {formatDownloadCount(note.downloadCount)}
                          </span>
                        )}
                      </p>
                    </div>

                    {note.description && (
                      <p className="line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-[var(--rc-text-secondary)]">
                        {note.description}
                      </p>
                    )}
                  </div>

                  {safeUrl && (
                    <div className="flex items-center gap-2 border-t border-[var(--rc-border)] pt-3">
                      {user ? (
                        <>
                          <a
                            href={safeUrl}
                            download={note.fileName}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--rc-button)] px-3 py-2 text-xs font-semibold text-[var(--rc-button-text)] transition hover:bg-[var(--rc-button-hover)]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {isXlsx ? 'Download .xlsx Sheet' : 'Download PDF'}
                          </a>
                          <a
                            href={safeUrl.startsWith('/api/') ? `${safeUrl}?inline=true` : safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${note.title} in new tab`}
                            title="Open in new tab"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] transition hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </>
                      ) : (
                        <Link
                          to="/login"
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--rc-button)] px-3 py-2 text-xs font-semibold text-[var(--rc-button-text)] transition hover:bg-[var(--rc-button-hover)]"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Sign in to Download
                        </Link>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      {query.hasNextPage && (
        <div className="flex justify-center">
          <Button variant="outline" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            Load more study material
          </Button>
        </div>
      )}
    </div>
  );

  if (!standalone) {
    return content;
  }

  return (
    <div className="min-h-screen bg-[var(--rc-bg)] text-[var(--rc-text)]">
      <header className="sticky top-0 z-30 border-b border-[var(--rc-border)] bg-[var(--rc-bg)]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center">
            <RoadcodeLogo />
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link to="/explore" className="hidden sm:inline-flex">
              <Button variant="ghost" size="sm">
                Explore
              </Button>
            </Link>
            <Link to="/docs" className="hidden sm:inline-flex">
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
      <SimpleAnalyticsFooter />
    </div>
  );
}
