import { useQuery } from '@tanstack/react-query';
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
  Building2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Moon,
  Search,
  Sun,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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

  const query = useQuery({
    queryKey: ['company-packs', 'public'],
    queryFn: () => apiRequest<CompanyPackItem[]>('/company-packs/public'),
  });

  const allPacks = useMemo(() => query.data ?? [], [query.data]);

  const companyCountsBySlug = useMemo(() => {
    const map = new Map<string, number>();
    for (const pack of allPacks) {
      map.set(pack.companySlug, (map.get(pack.companySlug) ?? 0) + 1);
    }
    return map;
  }, [allPacks]);

  const companies = useMemo(() => {
    const map = new Map<string, { name: string; slug: string; count: number }>();
    for (const pack of allPacks) {
      const existing = map.get(pack.companySlug);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(pack.companySlug, { name: pack.company, slug: pack.companySlug, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [allPacks]);

  const categoryCompanySlugs = useMemo(() => {
    if (companyCategory === 'ALL') return null;
    const found = COMPANY_CATEGORIES.find((cat) => cat.name === companyCategory);
    if (!found) return null;
    return new Set(found.companies.map((name) => toCompanySlug(name)));
  }, [companyCategory]);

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

  const filteredPacks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPacks.filter((pack) => {
      if (selectedSlug !== 'all' && pack.companySlug !== selectedSlug) return false;
      if (categoryCompanySlugs && !categoryCompanySlugs.has(pack.companySlug)) return false;
      if (roleFilter !== 'ALL' && pack.role.toLowerCase() !== roleFilter.toLowerCase()) return false;
      if (
        timeframeFilter !== 'ALL' &&
        pack.timeframe.toLowerCase() !== timeframeFilter.toLowerCase()
      ) {
        return false;
      }
      if (difficultyFilter !== 'ALL' && pack.difficulty !== difficultyFilter) return false;
      if (q) {
        const hay = `${pack.company} ${pack.title} ${pack.description} ${pack.role} ${pack.timeframe} ${pack.fileName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allPacks,
    categoryCompanySlugs,
    difficultyFilter,
    roleFilter,
    search,
    selectedSlug,
    timeframeFilter,
  ]);

  const hasActiveFilter =
    Boolean(search.trim()) ||
    selectedSlug !== 'all' ||
    companyCategory !== 'ALL' ||
    roleFilter !== 'ALL' ||
    timeframeFilter !== 'ALL' ||
    difficultyFilter !== 'ALL';

  const trackDownload = (packId: string) => {
    queryClient.setQueriesData<CompanyPackItem[]>({ queryKey: ['company-packs', 'public'] }, (prev) => {
      if (!Array.isArray(prev)) return prev;
      return prev.map((item) =>
        item.id === packId ? { ...item, downloadCount: (item.downloadCount ?? 0) + 1 } : item,
      );
    });

    void apiRequest<{ id: string; downloadCount: number }>(
      `/company-packs/public/${packId}/download`,
      { method: 'POST' },
    )
      .then((res) => {
        queryClient.setQueriesData<CompanyPackItem[]>(
          { queryKey: ['company-packs', 'public'] },
          (prev) => {
            if (!Array.isArray(prev)) return prev;
            return prev.map((item) =>
              item.id === res.id ? { ...item, downloadCount: res.downloadCount } : item,
            );
          },
        );
      })
      .catch(() => {
        // Never block the PDF download if tracking fails
      });
  };

  const seoTitle = selectedCompanyName
    ? `${selectedCompanyName} Interview Questions PDF | Company Packs — RoadCode`
    : 'Company Packs — Free Company-Wise Interview Questions PDF | RoadCode';
  const seoDescription = selectedCompanyName
    ? `Download curated ${selectedCompanyName} interview question PDF packs by role, timeframe, and difficulty on RoadCode.`
    : 'Download free company-wise interview question PDF packs for Google, Amazon, Microsoft, Meta, Flipkart, and more — filtered by role, recency, and difficulty.';
  const canonicalPath =
    selectedSlug !== 'all' ? `/company-packs/${selectedSlug}` : '/company-packs';

  const content = (
    <div className="space-y-6">
      <SeoHead
        title={seoTitle}
        description={seoDescription}
        canonicalPath={canonicalPath}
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
          <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-blue-700 dark:border-blue-500/30 dark:bg-blue-950/50 dark:text-blue-300">
            <Briefcase className="h-3 w-3" />
            Company-Wise Interview PDFs
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-navy-900 dark:text-white">
            {selectedCompanyName ? `${selectedCompanyName} Packs` : 'Company Packs'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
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
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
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
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200"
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
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200"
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
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200"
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
                className="text-xs text-slate-600 dark:text-slate-300"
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
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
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
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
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
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300',
            )}
          >
            All Companies
            <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] leading-none dark:bg-white/10">
              {allPacks.length}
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
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : c.count > 0
                      ? 'border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200'
                      : 'border-slate-200/80 bg-slate-50/70 text-slate-500 hover:border-blue-300 hover:text-blue-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400',
                )}
              >
                {c.name}
                {c.count > 0 && (
                  <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] leading-none dark:bg-white/10">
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
              className="inline-flex items-center rounded-full border border-dashed border-slate-300 px-3 py-1 text-xs font-semibold text-blue-600 hover:border-blue-400 hover:bg-blue-50 dark:border-slate-700 dark:text-blue-400 dark:hover:bg-blue-950/30"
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
            <Skeleton key={idx} className="h-52 w-full rounded-2xl" />
          ))}
        </div>
      ) : query.isError ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-rose-600 dark:text-rose-400">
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
                className="flex flex-col border-slate-200 bg-white shadow-soft transition-all hover:border-blue-300 hover:shadow-elevated dark:border-slate-800 dark:bg-[#0F172A]"
              >
                <CardContent className="flex flex-1 flex-col justify-between gap-4 p-5">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-xs font-extrabold text-white shadow-sm">
                          {companyInitials(pack.company)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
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
                      <h2 className="font-bold leading-snug text-navy-900 dark:text-slate-100">
                        {pack.title}
                      </h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {pack.timeframe}
                        </span>
                        {pack.questionCount && <span>· {pack.questionCount} questions</span>}
                        {sizeLabel && <span>· {sizeLabel}</span>}
                        <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                          · <Download className="h-3 w-3" />
                          {formatDownloadCount(pack.downloadCount)}
                        </span>
                      </div>
                    </div>

                    {pack.description && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {pack.description}
                      </p>
                    )}
                  </div>

                  {safeUrl && (
                    <div className="flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <a
                        href={safeUrl}
                        download={pack.fileName}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackDownload(pack.id)}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download PDF Pack
                      </a>
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${pack.title} in new tab`}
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

  if (!standalone) return content;

  return (
    <div className="min-h-screen bg-[#F7F9FC] dark:bg-[#060A14]">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/85">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <RoadcodeLogo />
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#11192C] dark:text-slate-300"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link to="/explore">
              <Button variant="ghost" size="sm">
                Explore
              </Button>
            </Link>
            <Link to="/study-material">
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
    </div>
  );
}
