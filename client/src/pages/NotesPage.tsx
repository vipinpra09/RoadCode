import { useQuery } from '@tanstack/react-query';
import { NOTE_CATEGORIES, NOTE_CATEGORY_LABELS, type NoteItem } from '@roadcode/shared';
import {
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Moon,
  Search,
  Sun,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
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
import { queryClient } from '../lib/queryClient';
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

  const trackDownload = (noteId: string) => {
    // Optimistically bump the count in cached public notes lists
    queryClient.setQueriesData<NoteItem[]>({ queryKey: ['notes', 'public'] }, (prev) => {
      if (!Array.isArray(prev)) return prev;
      return prev.map((item) =>
        item.id === noteId
          ? { ...item, downloadCount: (item.downloadCount ?? 0) + 1 }
          : item,
      );
    });

    void apiRequest<{ id: string; downloadCount: number }>(
      `/study-material/public/${noteId}/download`,
      { method: 'POST' },
    )
      .then((res) => {
        queryClient.setQueriesData<NoteItem[]>({ queryKey: ['notes', 'public'] }, (prev) => {
          if (!Array.isArray(prev)) return prev;
          return prev.map((item) =>
            item.id === res.id ? { ...item, downloadCount: res.downloadCount } : item,
          );
        });
      })
      .catch(() => {
        // Ignore transient tracking failures so the PDF download is never blocked
      });
  };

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

  const query = useQuery({
    queryKey: ['public-notes'],
    queryFn: () => apiRequest<NoteItem[]>('/study-material/public'),
    staleTime: 30_000,
  });

  const allNotes = useMemo(() => query.data ?? [], [query.data]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const note of allNotes) {
      const cat = note.category?.trim() || 'General';
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
    return map;
  }, [allNotes]);

  const filterCategories = useMemo(() => {
    const ordered: string[] = [...NOTE_CATEGORIES];
    const seen = new Set(ordered.map((c) => c.toLowerCase()));
    for (const cat of categoryCounts.keys()) {
      if (!seen.has(cat.toLowerCase())) {
        ordered.push(cat);
        seen.add(cat.toLowerCase());
      }
    }
    return ordered;
  }, [categoryCounts]);

  const pdfNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const catLower = selectedCategory.toLowerCase();
    return allNotes.filter((item) => {
      const itemCat = (item.category?.trim() || 'General').toLowerCase();
      if (catLower !== 'all' && itemCat !== catLower) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        itemCat.includes(q)
      );
    });
  }, [allNotes, search, selectedCategory]);

  const isAdmin = user?.role === 'ADMIN';
  const hasActiveFilter = selectedCategory !== 'ALL' || Boolean(search.trim());

  const canonicalPath = subjectSeo ? `/study-material/${subjectSeo.slug}` : '/study-material';
  const seoTitle =
    subjectSeo?.title ??
    'Study Material — Free CS, DS, COA & Tech PDFs | RoadCode';
  const seoDescription =
    subjectSeo?.description ??
    'Download free computer science and technology PDF study notes for Data Structures (DS), COA, OS, CN, DBMS, DAA, and System Design on RoadCode.';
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
          <h1 className="font-display text-2xl font-bold tracking-tight text-navy-900 dark:text-white">
            {subjectSeo ? subjectSeo.h1 : 'Study Material'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {subjectSeo
              ? subjectSeo.description
              : 'Free public PDF study notes for DS, COA, OS, CN, DBMS, DAA, and software engineering — anyone can download them directly.'}
          </p>
          {subjectSeo?.topicsSummary && (
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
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
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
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
              className="self-start text-xs text-slate-600 dark:text-slate-300 sm:self-auto"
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
                ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-blue-500/60',
            )}
          >
            <span>All</span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] leading-none',
                selectedCategory === 'ALL'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
              )}
            >
              {allNotes.length}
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
                    ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                    : count > 0
                      ? 'border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:border-blue-500/60'
                      : 'border-slate-200/80 bg-slate-50 text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-500 dark:hover:border-slate-700 dark:hover:text-slate-300',
                )}
              >
                <span>{cat}</span>
                {count > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] leading-none',
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300',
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
            <Card key={idx} className="border-slate-200 dark:border-slate-800">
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
        <Card className="border-rose-200 bg-rose-50/60 dark:border-rose-900/50 dark:bg-rose-950/20">
          <CardContent className="p-6 text-center">
            <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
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
                className="flex flex-col border-slate-200 bg-white shadow-soft transition-all hover:border-blue-300 hover:shadow-elevated dark:border-slate-800 dark:bg-[#0F172A]"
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
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                          isXlsx
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                            : 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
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
                      <h2 className="font-bold leading-snug text-navy-900 dark:text-slate-100">
                        {note.title}
                      </h2>
                      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          {note.ownerUsername ? `Published by @${note.ownerUsername}` : 'RoadCode'}
                          {dateLabel ? ` · ${dateLabel}` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                          · <Download className="h-3 w-3" />
                          {formatDownloadCount(note.downloadCount)}
                        </span>
                      </p>
                    </div>

                    {note.description && (
                      <p className="line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {note.description}
                      </p>
                    )}
                  </div>

                  {safeUrl && (
                    <div className="flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <a
                        href={safeUrl}
                        download={note.fileName}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackDownload(note.id)}
                        className={cn(
                          'inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-white transition',
                          isXlsx
                            ? 'bg-emerald-600 hover:bg-emerald-700'
                            : 'bg-blue-600 hover:bg-blue-700',
                        )}
                      >
                        <Download className="h-3.5 w-3.5" />
                        {isXlsx ? 'Download .xlsx Sheet' : 'Download PDF'}
                      </a>
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${note.title} in new tab`}
                        title="Open in new tab"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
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
            <Link to="/explore">
              <Button variant="ghost" size="sm">
                Explore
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
