import { useQuery } from '@tanstack/react-query';
import type { JobSource, TechJob, TechJobsResponse } from '@roadcode/shared';
import {
  Briefcase,
  Building2,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { SeoHead } from '../components/seo/SeoHead';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { PandaEmptyState } from '../components/empty-state';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { useTheme } from '../hooks/useTheme';
import { apiRequest } from '../lib/api';
import { SITE_URL } from '../lib/seo';
import { cn, getSafeUrl } from '../lib/utils';

const QUICK_ROLES = [
  { label: 'All Roles', value: '' },
  { label: 'Frontend', value: 'frontend' },
  { label: 'Backend', value: 'backend' },
  { label: 'Full Stack', value: 'full stack' },
  { label: 'AI / ML', value: 'ai' },
  { label: 'DevOps / Cloud', value: 'devops' },
  { label: 'Data', value: 'data' },
];

const SOURCE_LABELS: Record<JobSource, string> = {
  himalayas: 'Himalayas',
  arbeitnow: 'Arbeitnow',
  remoteok: 'RemoteOK',
};

function formatRelativeTime(isoDate: string): { label: string; isNew: boolean } {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts) || ts <= 0) {
    return { label: 'Recently', isNew: false };
  }
  const diffMs = Math.max(0, Date.now() - ts);
  const diffMins = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (diffMins < 60) {
    return { label: diffMins <= 1 ? 'Just now' : `${diffMins}m ago`, isNew: true };
  }
  if (diffHours < 24) {
    return { label: `${diffHours}h ago`, isNew: true };
  }
  if (diffDays === 1) {
    return { label: '1d ago', isNew: true };
  }
  if (diffDays < 30) {
    return { label: `${diffDays}d ago`, isNew: false };
  }
  return {
    label: new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    isNew: false,
  };
}

function companyInitials(company: string): string {
  const words = company.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'TJ';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function JobCard({ job }: { job: TechJob }) {
  const safeJobUrl = getSafeUrl(job.url);
  const safeSourceUrl = getSafeUrl(job.sourceUrl);
  const safeLogoUrl = job.companyLogo ? getSafeUrl(job.companyLogo) : null;
  const released = formatRelativeTime(job.publishedAt);

  return (
    <Card className="group flex flex-col justify-between transition-all hover:border-blue-300/80 hover:shadow-md dark:hover:border-blue-500/40">
      <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {safeLogoUrl ? (
                <img
                  src={safeLogoUrl}
                  alt={job.company}
                  loading="lazy"
                  className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1 dark:border-slate-700"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-xs font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  {companyInitials(job.company)}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{job.company}</span>
                </div>
                <h2 className="mt-0.5 line-clamp-2 font-display text-base font-bold leading-snug text-navy-900 group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
                  {job.title}
                </h2>
              </div>
            </div>

            {released.isNew && (
              <Badge
                variant="green"
                className="shrink-0 gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase"
              >
                <Sparkles className="h-2.5 w-2.5" />
                New
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-[190px] truncate">{job.location}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              {released.label}
            </span>
            {job.remote && (
              <Badge variant="blue" className="px-1.5 py-0 text-[11px]">
                <Globe className="mr-1 h-2.5 w-2.5" />
                Remote
              </Badge>
            )}
            {job.salary && (
              <Badge variant="green">
                {job.salary}
              </Badge>
            )}
          </div>

          {job.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {job.tags.slice(0, 4).map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800/80">
          {safeSourceUrl ? (
            <a
              href={safeSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
            >
              Via {SOURCE_LABELS[job.source]}
            </a>
          ) : (
            <span className="text-[11px] font-medium text-slate-400">
              Via {SOURCE_LABELS[job.source]}
            </span>
          )}

          {safeJobUrl && (
            <a href={safeJobUrl} target="_blank" rel="noopener noreferrer">
              <Button size="sm" variant="gradient" className="h-8 gap-1.5 px-3 text-xs">
                Apply / View
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </a>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function JobsPage({ standalone = false }: { standalone?: boolean }) {
  const { isDark, toggleTheme } = useTheme();
  const [search, setSearch] = useState('');
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<JobSource | 'all'>('all');

  const query = useQuery({
    queryKey: ['tech-jobs'],
    queryFn: () => apiRequest<TechJobsResponse>('/jobs?limit=120'),
    staleTime: 5 * 60 * 1000,
  });

  const jobs = useMemo(() => query.data?.jobs ?? [], [query.data]);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (remoteOnly && !job.remote) return false;
      if (sourceFilter !== 'all' && job.source !== sourceFilter) return false;
      if (q) {
        const hay = `${job.title} ${job.company} ${job.location} ${job.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jobs, remoteOnly, search, sourceFilter]);

  const content = (
    <div className="space-y-6">
      <SeoHead
        title="Latest Tech Jobs — Recently Released Engineering & Developer Roles | RoadCode"
        description="Browse recently released software engineering, frontend, backend, AI/ML, DevOps, and remote tech jobs with direct application links."
        canonicalPath="/jobs"
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: 'Latest Tech Jobs',
            description:
              'Recently released tech and software engineering jobs aggregated from public job boards.',
            url: `${SITE_URL}/jobs`,
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
              { '@type': 'ListItem', position: 2, name: 'Latest Tech Jobs', item: `${SITE_URL}/jobs` },
            ],
          },
          ...(filteredJobs.length > 0
            ? [
                {
                  '@context': 'https://schema.org',
                  '@type': 'ItemList',
                  itemListElement: filteredJobs.slice(0, 20).map((job, idx) => ({
                    '@type': 'ListItem',
                    position: idx + 1,
                    item: {
                      '@type': 'JobPosting',
                      title: job.title,
                      datePosted: job.publishedAt,
                      hiringOrganization: {
                        '@type': 'Organization',
                        name: job.company,
                      },
                      ...(job.remote ? { jobLocationType: 'TELECOMMUTE' } : {}),
                      url: job.url,
                    },
                  })),
                },
              ]
            : []),
        ]}
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-blue-700 dark:border-blue-500/30 dark:bg-blue-950/50 dark:text-blue-300">
            <Briefcase className="h-3 w-3" />
            Live Tech Feed
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-navy-900 dark:text-white">
            Recently Released Tech Jobs
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Fresh software, AI, cloud, and engineering openings with direct links to apply.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {query.data?.cachedAt && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Updated {formatRelativeTime(query.data.cachedAt).label}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
            className="gap-1.5"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', query.isFetching && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by role, company, skill (e.g. React, Python, DevOps)..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRemoteOnly((prev) => !prev)}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors',
                remoteOnly
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#11192C] dark:text-slate-300',
              )}
            >
              <Globe className="h-3.5 w-3.5" />
              Remote Only
            </button>

            <select
              aria-label="Filter by source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as JobSource | 'all')}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-[#11192C] dark:text-slate-200"
            >
              <option value="all">All Sources</option>
              <option value="himalayas">Himalayas</option>
              <option value="arbeitnow">Arbeitnow</option>
              <option value="remoteok">RemoteOK</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_ROLES.map((role) => {
            const active = search.trim().toLowerCase() === role.value;
            return (
              <button
                key={role.label}
                type="button"
                onClick={() => setSearch(role.value)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                )}
              >
                {role.label}
              </button>
            );
          })}
          <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
            Showing {filteredJobs.length} {filteredJobs.length === 1 ? 'job' : 'jobs'}
          </span>
        </div>
      </div>

      {/* Results */}
      {query.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Card key={idx}>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-4 w-48" />
                  </div>
                </div>
                <Skeleton className="h-3 w-40" />
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-14" />
                  <Skeleton className="h-5 w-16" />
                </div>
                <Skeleton className="h-8 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : query.isError ? (
        <Card className="border-red-200 bg-red-50/70 dark:border-red-900/50 dark:bg-red-950/30">
          <CardContent className="flex flex-col items-center justify-between gap-3 p-6 text-center sm:flex-row sm:text-left">
            <div>
              <p className="font-semibold text-red-900 dark:text-red-200">
                Could not load tech jobs
              </p>
              <p className="text-sm text-red-700 dark:text-red-300">
                {query.error instanceof Error
                  ? query.error.message
                  : 'Upstream job feeds are temporarily unavailable.'}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
              Try Again
            </Button>
          </CardContent>
        </Card>
      ) : filteredJobs.length === 0 ? (
        <PandaEmptyState
          type="search"
          title="Hmm... where did everything go?"
          description="Your panda couldn't find any tech jobs matching your search. Try clearing filters or switching to All Sources."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearch('');
            setRemoteOnly(false);
            setSourceFilter('all');
          }}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredJobs.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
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
            <Link to="/company-packs">
              <Button variant="ghost" size="sm">
                Company Packs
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
