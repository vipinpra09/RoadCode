import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { publicContentQueryOptions } from '../lib/queryClient';
import {
  COMPANY_CATEGORIES,
  COMPANY_PACK_ROLES,
  COMPANY_PACK_TIMEFRAMES,
  POPULAR_COMPANIES,
  toCompanySlug,
  type CompanyPackItem,
} from '@roadcode/shared';
import {
  Briefcase,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Lock,
  Moon,
  Search,
  Sun,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
import { SITE_URL } from '../lib/seo';
import { DIFFICULTY_LABELS, cn, getSafeUrl } from '../lib/utils';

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

function companyInitials(company: string): string {
  const words = company.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'CP';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function CompanyPacksPage({ standalone = false }: { standalone?: boolean }) {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { company: companyParam } = useParams<{ company?: string }>();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [companyCategory, setCompanyCategory] = useState('ALL');
  const [showAllCompanies, setShowAllCompanies] = useState(false);
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [timeframeFilter, setTimeframeFilter] = useState('ALL');
  const [difficultyFilter, setDifficultyFilter] = useState('ALL');

  const selectedSlug = companyParam ? toCompanySlug(companyParam) : 'all';
  const isAdmin = user?.role === 'ADMIN';

  const query = useInfiniteQuery({
    ...publicContentQueryOptions,
    queryKey: ['company-packs', 'public', selectedSlug, companyCategory, search.trim(), roleFilter, timeframeFilter, difficultyFilter],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({
        company: selectedSlug, companyGroup: companyCategory, search: search.trim(),
        role: roleFilter, timeframe: timeframeFilter, difficulty: difficultyFilter,
        page: String(pageParam), limit: '24',
      });
      return apiRequest<CompanyPackItem[]>(`/company-packs/public?${params}`, { signal });
    },
    getNextPageParam: (last, _pages, page) => last.length === 24 ? page + 1 : undefined,
  });
  const directoryQuery = useQuery({
    ...publicContentQueryOptions,
    queryKey: ['company-packs', 'directory'],
    queryFn: ({ signal }) => apiRequest<Array<{ slug: string; name: string; count: number }>>('/company-packs/public/companies', { signal }),
  });
  const companies = useMemo(() => directoryQuery.data ?? [], [directoryQuery.data]);
  const companyCountsBySlug = useMemo(() => new Map(
    companies.map(({ slug, count }) => [slug, count]),
  ), [companies]);

  const directoryCompanies = useMemo(() => {
    const base =
      companyCategory === 'ALL'
        ? Array.from(POPULAR_COMPANIES)
        : Array.from(
            COMPANY_CATEGORIES.find((cat) => cat.name === companyCategory)?.companies ?? [],
          );
    // Include any custom uploaded company not in the preset Top 50 list
    const seen = new Set(base.map((name) => toCompanySlug(name)));
    const extras =
      companyCategory === 'ALL'
        ? companies.filter((c) => !seen.has(c.slug)).map((c) => c.name)
        : [];
    return [...base, ...extras].map((name) => {
      const slug = toCompanySlug(name);
      return { name, slug, count: companyCountsBySlug.get(slug) ?? 0 };
    });
  }, [companies, companyCategory, companyCountsBySlug]);

  const selectedCompanyName = useMemo(() => {
    if (selectedSlug === 'all') return null;
    return (
      companies.find((c) => c.slug === selectedSlug)?.name ??
      POPULAR_COMPANIES.find((c) => toCompanySlug(c) === selectedSlug) ??
      companyParam ??
      null
    );
  }, [companies, companyParam, selectedSlug]);

  const filteredPacks = query.data?.pages.flat() ?? [];
  const totalPacks = companies.reduce((sum, company) => sum + company.count, 0);

  const hasActiveFilter =
    Boolean(search.trim()) ||
    selectedSlug !== 'all' ||
    companyCategory !== 'ALL' ||
    roleFilter !== 'ALL' ||
    timeframeFilter !== 'ALL' ||
    difficultyFilter !== 'ALL';

  const seoTitle = selectedCompanyName
    ? `${selectedCompanyName} Interview Questions PDF | RoadCode`
    : 'Company Packs — Interview Question PDFs | RoadCode';
  const seoDescription = selectedCompanyName
    ? `Curated ${selectedCompanyName} interview question PDF packs by role, timeframe, and difficulty on RoadCode. Sign in free to download.`
    : 'Browse company-wise interview question PDF packs for Google, Amazon, Microsoft, Meta, Flipkart, and top tech firms. Sign in free to download.';
  const canonicalPath =
    selectedSlug !== 'all' ? `/company-packs/${selectedSlug}` : '/company-packs';

  const content = (
    <div className="space-y-6">
      <SeoHead
        title={seoTitle}
        description={seoDescription}
        canonicalPath={canonicalPath}
        noindex={selectedSlug !== 'all' && !companyCountsBySlug.has(selectedSlug)}
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: selectedCompanyName ? `${selectedCompanyName} Company Packs` : 'Company Packs',
            description: seoDescription,
            url: `${SITE_URL}${canonicalPath}`,
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
              {
                '@type': 'ListItem',
                position: 2,
                name: 'Company Packs',
                item: `${SITE_URL}/company-packs`,
              },
              ...(selectedCompanyName
                ? [
                    {
                      '@type': 'ListItem',
                      position: 3,
                      name: selectedCompanyName,
                      item: `${SITE_URL}${canonicalPath}`,
                    },
                  ]
                : []),
            ],
          },
        ]}
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rc-border)] bg-[var(--rc-wash)] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--rc-primary)]">
            <Briefcase className="h-3 w-3" />
            Company-Wise Interview PDFs
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-[var(--rc-text)]">
            {selectedCompanyName ? `${selectedCompanyName} Packs` : 'Company Packs'}
          </h1>
          <p className="mt-1 text-sm text-[var(--rc-text-secondary)]">
            Download curated company-wise interview question PDFs sorted by popularity, role,
            and recency.
          </p>
        </div>

        {isAdmin && (
          <Link to="/admin/company-packs?upload=pdf">
            <Button variant="gradient" size="sm">
              <Upload className="h-4 w-4" />
              Upload Company Pack
            </Button>
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1 lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--rc-placeholder)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, role, or title..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-9 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 text-xs font-medium text-[var(--rc-text)] transition-colors focus:border-[var(--rc-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--rc-primary)]"
            >
              <option value="ALL">All Roles</option>
              {COMPANY_PACK_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by timeframe"
              value={timeframeFilter}
              onChange={(e) => setTimeframeFilter(e.target.value)}
              className="h-9 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 text-xs font-medium text-[var(--rc-text)] transition-colors focus:border-[var(--rc-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--rc-primary)]"
            >
              <option value="ALL">All Timeframes</option>
              {COMPANY_PACK_TIMEFRAMES.map((tf) => (
                <option key={tf} value={tf}>
                  {tf}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by difficulty"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="h-9 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 text-xs font-medium text-[var(--rc-text)] transition-colors focus:border-[var(--rc-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--rc-primary)]"
            >
              <option value="ALL">All Levels</option>
              <option value="BEGINNER">Beginner</option>
              <option value="INTERMEDIATE">Intermediate</option>
              <option value="ADVANCED">Advanced</option>
              <option value="EXPERT">Expert</option>
            </select>

            {hasActiveFilter && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setCompanyCategory('ALL');
                  setRoleFilter('ALL');
                  setTimeframeFilter('ALL');
                  setDifficultyFilter('ALL');
                  if (companyParam) navigate('/company-packs');
                }}
                className="text-xs text-[var(--rc-text-secondary)]"
              >
                Clear filters
              </Button>
            )}
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div
          className="flex flex-wrap items-center gap-2"
          role="navigation"
          aria-label="Filter companies by category"
        >
          <button
            type="button"
            onClick={() => {
              setCompanyCategory('ALL');
              if (companyParam) navigate('/company-packs');
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors',
              companyCategory === 'ALL'
                ? 'border-[var(--rc-button)] bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                : 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
            )}
          >
            All Categories ({POPULAR_COMPANIES.length})
          </button>
          {COMPANY_CATEGORIES.map((cat) => {
            const active = companyCategory === cat.name;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => {
                  setCompanyCategory(cat.name);
                  if (companyParam) navigate('/company-packs');
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                  active
                    ? 'border-[var(--rc-button)] bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                    : 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
                )}
              >
                {cat.name}
                <span className="opacity-70">{cat.companies.length}</span>
              </button>
            );
          })}
        </div>

        {/* Top 50 Companies Filter Chips */}
        <div
          className="flex flex-wrap items-center gap-2"
          role="navigation"
          aria-label="Filter packs by company"
        >
          <Link
            to="/company-packs"
            aria-current={selectedSlug === 'all' ? 'page' : undefined}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
              selectedSlug === 'all'
                ? 'border-[var(--rc-button)] bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                : 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-primary)]',
            )}
          >
            All Companies
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] leading-none',
                selectedSlug === 'all'
                  ? 'bg-white/15 text-inherit dark:bg-black/10'
                  : 'bg-[var(--rc-wash)] text-[var(--rc-text-secondary)]',
              )}
            >
              {totalPacks}
            </span>
          </Link>
          {(showAllCompanies || companyCategory !== 'ALL'
            ? directoryCompanies
            : directoryCompanies.slice(0, 18)
          ).map((c) => {
            const active = selectedSlug === c.slug;
            return (
              <Link
                key={c.slug}
                to={`/company-packs/${c.slug}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                  active
                    ? 'border-[var(--rc-button)] bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                    : c.count > 0
                      ? 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-primary)]'
                      : 'border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)] hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-primary)]',
                )}
              >
                {c.name}
                {c.count > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] leading-none',
                      active
                        ? 'bg-white/15 text-inherit dark:bg-black/10'
                        : 'bg-[var(--rc-wash)] text-[var(--rc-primary)]',
                    )}
                  >
                    {c.count}
                  </span>
                )}
              </Link>
            );
          })}
          {companyCategory === 'ALL' && directoryCompanies.length > 18 && (
            <button
              type="button"
              onClick={() => setShowAllCompanies((v) => !v)}
              className="inline-flex items-center rounded-full border border-dashed border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-1 text-xs font-semibold text-[var(--rc-primary)] transition-colors hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)]"
            >
              {showAllCompanies
                ? 'Show less'
                : `+${directoryCompanies.length - 18} more companies`}
            </button>
          )}
        </div>
      </div>

      {/* Content Grid */}
      {query.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-52 w-full rounded-xl" />
          ))}
        </div>
      ) : query.isError ? (
        <Card className="border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)]">
          <CardContent className="p-8 text-center text-sm text-[var(--rc-danger-text)]">
            Could not load Company Packs right now. Please refresh and try again.
          </CardContent>
        </Card>
      ) : filteredPacks.length === 0 ? (
        <PandaEmptyState
          type={hasActiveFilter ? 'search' : 'generic'}
          title={hasActiveFilter ? 'No matching Company Packs' : 'No Company Packs published yet'}
          description={
            hasActiveFilter
              ? 'Try clearing filters or searching for another company or role.'
              : isAdmin
                ? 'Upload your first company-wise interview question PDF from Admin → Company Packs.'
                : 'Curated company-wise interview question PDF packs will appear here soon.'
          }
          action={
            isAdmin ? (
              <Link to="/admin/company-packs?upload=pdf">
                <Button variant="gradient" size="sm">
                  <Upload className="h-4 w-4" />
                  Upload Company Pack
                </Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPacks.map((pack) => {
            const safeUrl = getSafeUrl(pack.fileUrl, true);
            const sizeLabel = formatFileSize(pack.sizeBytes);
            return (
              <Card
                key={pack.id}
                className="flex flex-col border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)] transition-colors hover:border-[var(--rc-primary)]"
              >
                <CardContent className="flex flex-1 flex-col justify-between gap-4 p-5">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--rc-button)] text-xs font-extrabold text-[var(--rc-button-text)]">
                          {companyInitials(pack.company)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold uppercase tracking-wider text-[var(--rc-primary)]">
                            {pack.company}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            <Badge variant="slate" className="text-[10px]">
                              {pack.role}
                            </Badge>
                            <Badge variant="blue" className="text-[10px]">
                              {DIFFICULTY_LABELS[pack.difficulty] || pack.difficulty}
                            </Badge>
                          </div>
                        </div>
                      </div>
                      <Badge variant="red" className="inline-flex shrink-0 items-center gap-1 uppercase">
                        <FileText className="h-3 w-3" />
                        PDF
                      </Badge>
                    </div>

                    <div>
                      <h2 className="font-bold leading-snug text-[var(--rc-text)]">
                        {pack.title}
                      </h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--rc-text-secondary)]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {pack.timeframe}
                        </span>
                        {pack.questionCount && <span>· {pack.questionCount} questions</span>}
                        {sizeLabel && <span>· {sizeLabel}</span>}
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--rc-text)]">
                          · <Download className="h-3 w-3" />
                          {formatDownloadCount(pack.downloadCount)}
                        </span>
                      </div>
                    </div>

                    {pack.description && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-[var(--rc-text-secondary)]">
                        {pack.description}
                      </p>
                    )}
                  </div>

                  {safeUrl && (
                    <div className="flex items-center gap-2 border-t border-[var(--rc-border)] pt-3">
                      {user ? (
                        <>
                          <a
                            href={safeUrl}
                            download={pack.fileName}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--rc-button)] px-3 py-2 text-xs font-semibold text-[var(--rc-button-text)] transition hover:bg-[var(--rc-button-hover)]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download PDF Pack
                          </a>
                          <a
                            href={`${safeUrl}?inline=true`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${pack.title} in new tab`}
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
            Load more packs
          </Button>
        </div>
      )}
    </div>
  );

  if (!standalone) return content;

  return (
    <div className="min-h-screen bg-[var(--rc-bg)]">
      <header className="sticky top-0 z-30 border-b border-[var(--rc-border)] bg-[var(--rc-bg)]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <RoadcodeLogo />
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link to="/explore" className="hidden sm:inline-flex">
              <Button variant="ghost" size="sm">
                Explore
              </Button>
            </Link>
            <Link to="/study-material" className="hidden sm:inline-flex">
              <Button variant="ghost" size="sm">
                Study Material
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
