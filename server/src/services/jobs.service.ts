import type { JobSource, TechJob, TechJobsResponse } from '@roadcode/shared';
import { logger } from '../config/logger.js';

const CACHE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 6000;

interface JobsCacheEntry {
  jobs: TechJob[];
  sources: JobSource[];
  cachedAt: string;
  expiresAt: number;
}

let jobsCache: JobsCacheEntry | null = null;

export function clearJobsCache(): void {
  jobsCache = null;
}

const TECH_PATTERN =
  /\b(software|engineer|developer|frontend|front-end|backend|back-end|fullstack|full-stack|devops|sre|cloud|data|ml|ai|machine learning|deep learning|llm|security|cyber|qa|sdet|test|mobile|ios|android|react|angular|vue|node|python|java|golang|go\b|rust|typescript|javascript|c\+\+|c#|dotnet|\.net|kubernetes|docker|aws|gcp|azure|terraform|platform|infrastructure|architect|embedded|firmware|blockchain|web3|ui|ux|product|database|sql|nosql|linux|sysadmin|network|it\b|tech|technical|programmer|coder)\b/i;

function isTechJob(title: string, tags: string[], category?: string): boolean {
  if (TECH_PATTERN.test(title)) return true;
  if (category && TECH_PATTERN.test(category)) return true;
  return tags.some((tag) => TECH_PATTERN.test(tag));
}

function toSafeHttpUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function toIsoDate(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw > 1e12 ? raw : raw * 1000;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  } else if (typeof raw === 'string' && raw.trim()) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date(0).toISOString();
}

function formatSalaryRange(
  min?: number | null,
  max?: number | null,
  currency = 'USD',
  period?: string,
): string | undefined {
  const safeMin = typeof min === 'number' && Number.isFinite(min) && min > 0 ? min : undefined;
  const safeMax = typeof max === 'number' && Number.isFinite(max) && max > 0 ? max : undefined;
  if (!safeMin && !safeMax) return undefined;

  const fmt = (n: number) =>
    n >= 1000 ? `${Math.round(n / 1000)}k` : n.toLocaleString('en-US');
  const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : `${currency} `;
  const range =
    safeMin && safeMax && safeMin !== safeMax
      ? `${symbol}${fmt(safeMin)} – ${symbol}${fmt(safeMax)}`
      : `${symbol}${fmt(safeMin ?? safeMax!)}`;
  return period ? `${range}/${period.replace(/^per\s+/i, '')}` : range;
}

async function fetchJsonWithTimeout<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'RoadCode-Jobs/1.0 (+https://roadcode.dev)',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Upstream ${url} returned ${res.status}`);
  }
  return (await res.json()) as T;
}

interface HimalayasResponse {
  jobs?: Array<{
    guid?: string;
    title?: string;
    companyName?: string;
    companyLogo?: string;
    locationRestrictions?: string[];
    employmentType?: string;
    minSalary?: number | null;
    maxSalary?: number | null;
    currency?: string;
    salaryPeriod?: string;
    categories?: string[];
    parentCategories?: string[];
    pubDate?: number;
    applicationLink?: string;
  }>;
}

async function fetchHimalayasJobs(): Promise<TechJob[]> {
  const data = await fetchJsonWithTimeout<HimalayasResponse>(
    'https://himalayas.app/jobs/api?limit=40',
  );
  const items = Array.isArray(data?.jobs) ? data.jobs : [];
  const results: TechJob[] = [];

  for (const item of items) {
    const title = item.title?.trim();
    const company = item.companyName?.trim();
    const url = toSafeHttpUrl(item.applicationLink);
    if (!title || !company || !url) continue;

    const tags = Array.isArray(item.categories)
      ? item.categories.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 6)
      : [];
    const category = item.parentCategories?.[0];
    if (!isTechJob(title, tags, category)) continue;

    const locations = Array.isArray(item.locationRestrictions)
      ? item.locationRestrictions.filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
      : [];

    results.push({
      id: `himalayas:${item.guid || `${company}-${title}`}`,
      title,
      company,
      companyLogo: toSafeHttpUrl(item.companyLogo),
      location: locations.length > 0 ? `Remote (${locations.slice(0, 2).join(', ')})` : 'Remote (Worldwide)',
      remote: true,
      jobType: item.employmentType || undefined,
      category,
      tags,
      salary: formatSalaryRange(item.minSalary, item.maxSalary, item.currency || 'USD', item.salaryPeriod),
      publishedAt: toIsoDate(item.pubDate),
      url,
      source: 'himalayas',
      sourceUrl: 'https://himalayas.app/jobs',
    });
  }

  return results;
}

interface ArbeitnowResponse {
  data?: Array<{
    slug?: string;
    title?: string;
    company_name?: string;
    location?: string;
    remote?: boolean;
    tags?: string[];
    job_types?: string[];
    created_at?: number;
    url?: string;
  }>;
}

async function fetchArbeitnowJobs(): Promise<TechJob[]> {
  const data = await fetchJsonWithTimeout<ArbeitnowResponse>(
    'https://www.arbeitnow.com/api/job-board-api',
  );
  const items = Array.isArray(data?.data) ? data.data : [];
  const results: TechJob[] = [];

  for (const item of items) {
    const title = item.title?.trim();
    const company = item.company_name?.trim();
    const url = toSafeHttpUrl(item.url);
    if (!title || !company || !url) continue;

    const tags = Array.isArray(item.tags)
      ? item.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 6)
      : [];
    if (!isTechJob(title, tags)) continue;

    results.push({
      id: `arbeitnow:${item.slug || `${company}-${title}`}`,
      title,
      company,
      location: item.location?.trim() || (item.remote ? 'Remote' : 'Europe'),
      remote: Boolean(item.remote),
      jobType: Array.isArray(item.job_types) && item.job_types[0] ? item.job_types[0] : undefined,
      tags,
      publishedAt: toIsoDate(item.created_at),
      url,
      source: 'arbeitnow',
      sourceUrl: 'https://www.arbeitnow.com',
    });
  }

  return results;
}

type RemoteOkItem = {
  id?: string | number;
  position?: string;
  company?: string;
  company_logo?: string;
  location?: string;
  tags?: string[];
  salary_min?: number;
  salary_max?: number;
  date?: string;
  apply_url?: string;
  url?: string;
};

async function fetchRemoteOkJobs(): Promise<TechJob[]> {
  const data = await fetchJsonWithTimeout<RemoteOkItem[]>('https://remoteok.com/api');
  if (!Array.isArray(data)) return [];
  const results: TechJob[] = [];

  // Index 0 on RemoteOK is a legal notice object without a position
  for (const item of data.slice(1)) {
    const title = item.position?.trim();
    const company = item.company?.trim();
    const url = toSafeHttpUrl(item.url) || toSafeHttpUrl(item.apply_url);
    if (!title || !company || !url) continue;

    const tags = Array.isArray(item.tags)
      ? item.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 6)
      : [];
    if (!isTechJob(title, tags)) continue;

    results.push({
      id: `remoteok:${item.id ?? `${company}-${title}`}`,
      title,
      company,
      companyLogo: toSafeHttpUrl(item.company_logo),
      location: item.location?.trim() || 'Remote',
      remote: true,
      tags,
      salary: formatSalaryRange(item.salary_min, item.salary_max, 'USD', 'yr'),
      publishedAt: toIsoDate(item.date),
      url,
      source: 'remoteok',
      sourceUrl: 'https://remoteok.com',
    });
  }

  return results;
}

async function loadAggregatedJobs(): Promise<JobsCacheEntry> {
  const now = Date.now();
  if (jobsCache && jobsCache.expiresAt > now) {
    return jobsCache;
  }

  const providers: Array<{ name: JobSource; fn: () => Promise<TechJob[]> }> = [
    { name: 'himalayas', fn: fetchHimalayasJobs },
    { name: 'arbeitnow', fn: fetchArbeitnowJobs },
    { name: 'remoteok', fn: fetchRemoteOkJobs },
  ];

  const settled = await Promise.allSettled(providers.map((p) => p.fn()));
  const allJobs: TechJob[] = [];
  const activeSources: JobSource[] = [];

  settled.forEach((result, idx) => {
    const source = providers[idx].name;
    if (result.status === 'fulfilled') {
      if (result.value.length > 0) {
        activeSources.push(source);
        allJobs.push(...result.value);
      }
    } else {
      logger.warn({ source, err: result.reason }, 'Failed to fetch upstream jobs');
    }
  });

  // Sort newest first, then deduplicate by normalized title + company
  allJobs.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

  const seen = new Set<string>();
  const deduped: TechJob[] = [];
  for (const job of allJobs) {
    const key = `${job.title.toLowerCase()}::${job.company.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(job);
  }

  const entry: JobsCacheEntry = {
    jobs: deduped,
    sources: activeSources,
    cachedAt: new Date(now).toISOString(),
    expiresAt: now + CACHE_TTL_MS,
  };

  if (deduped.length > 0) {
    jobsCache = entry;
  }

  return entry;
}

export interface ListTechJobsOptions {
  search?: string;
  remote?: boolean;
  source?: JobSource | 'all';
  limit?: number;
}

export async function listTechJobs(options: ListTechJobsOptions = {}): Promise<TechJobsResponse> {
  const entry = await loadAggregatedJobs();
  let filtered = entry.jobs;

  if (options.source && options.source !== 'all') {
    filtered = filtered.filter((j) => j.source === options.source);
  }

  if (options.remote !== undefined) {
    filtered = filtered.filter((j) => j.remote === options.remote);
  }

  if (options.search?.trim()) {
    const q = options.search.trim().toLowerCase();
    filtered = filtered.filter(
      (j) =>
        j.title.toLowerCase().includes(q) ||
        j.company.toLowerCase().includes(q) ||
        j.location.toLowerCase().includes(q) ||
        j.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }

  const limit = Math.min(Math.max(options.limit ?? 60, 1), 150);

  return {
    jobs: filtered.slice(0, limit),
    total: filtered.length,
    cachedAt: entry.cachedAt,
    sources: entry.sources,
  };
}
