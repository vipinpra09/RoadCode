import { useQuery } from '@tanstack/react-query';
import { isPdfNoteUrl } from '@roadcode/shared';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Moon,
  Search,
  Sun,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { EmptyState } from '../components/ui/empty-state';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { apiRequest } from '../lib/api';
import { getSafeUrl } from '../lib/utils';

interface PublicNoteResource {
  id: string;
  title: string;
  url: string | null;
  description: string;
  type: string;
  visibility: 'PRIVATE' | 'PUBLIC';
  verified: boolean;
  ownerUsername?: string;
  createdAt?: string;
  roadmap?: { id: string; title: string } | null;
}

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

export function NotesPage({ standalone = false }: { standalone?: boolean }) {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [search, setSearch] = useState('');

  const query = useQuery({
    queryKey: ['public-notes'],
    queryFn: () => apiRequest<PublicNoteResource[]>('/resources/public'),
    staleTime: 30_000,
  });

  const pdfNotes = useMemo(() => {
    const all = query.data ?? [];
    const q = search.trim().toLowerCase();
    return all.filter((item) => {
      if (!isPdfNoteUrl(item.url)) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.roadmap?.title || '').toLowerCase().includes(q)
      );
    });
  }, [query.data, search]);

  const isAdmin = user?.role === 'ADMIN';

  const content = (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-navy-900 dark:text-white">
            Downloadable Notes
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Free public PDF study notes uploaded by RoadCode — anyone can download them directly.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link to="/admin/resources?upload=pdf">
              <Button variant="gradient" size="sm">
                <Upload className="h-4 w-4" />
                Upload PDF Note
              </Button>
            </Link>
          )}
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search PDF notes by title or description..."
          className="pl-9"
        />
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
        <EmptyState
          icon={FileText}
          title={search.trim() ? 'No matching PDF notes' : 'No PDF notes published yet'}
          description={
            search.trim()
              ? 'Try a different search term to find downloadable PDF notes.'
              : isAdmin
                ? 'Upload your first public PDF note from Admin → Resources so anyone can download it here.'
                : 'Check back soon — downloadable PDF study notes published by RoadCode admins will appear here.'
          }
          action={
            isAdmin && !search.trim() ? (
              <Link to="/admin/resources?upload=pdf">
                <Button variant="gradient" size="sm">
                  <Upload className="h-4 w-4" />
                  Go to Admin Upload
                </Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pdfNotes.map((note) => {
            const safeUrl = getSafeUrl(note.url, true);
            const dateLabel = formatDate(note.createdAt);
            return (
              <Card
                key={note.id}
                className="flex flex-col border-slate-200 bg-white shadow-soft transition-all hover:border-blue-300 hover:shadow-elevated dark:border-slate-800 dark:bg-[#0F172A]"
              >
                <CardContent className="flex flex-1 flex-col justify-between gap-4 p-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="red" className="inline-flex items-center gap-1 uppercase">
                          <FileText className="h-3 w-3" />
                          PDF
                        </Badge>
                        {note.verified && (
                          <Badge variant="green" className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            Verified
                          </Badge>
                        )}
                      </div>
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                        <FileText className="h-4 w-4" />
                      </div>
                    </div>

                    <div>
                      <h2 className="font-bold leading-snug text-navy-900 dark:text-slate-100">
                        {note.title}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {note.ownerUsername ? `Published by @${note.ownerUsername}` : 'RoadCode'}
                        {dateLabel ? ` · ${dateLabel}` : ''}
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
                        download
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download PDF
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
