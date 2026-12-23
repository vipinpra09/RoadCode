import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearJobsCache, listTechJobs } from '../src/services/jobs.service.js';

describe('jobs.service', () => {
  beforeEach(() => {
    clearJobsCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('aggregates, filters tech roles, sanitizes URLs, deduplicates, and sorts newest first', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('himalayas.app')) {
        return new Response(
          JSON.stringify({
            jobs: [
              {
                guid: 'h1',
                title: 'Senior Backend Engineer',
                companyName: 'Acme Cloud',
                locationRestrictions: ['US', 'Canada'],
                minSalary: 140000,
                maxSalary: 180000,
                currency: 'USD',
                salaryPeriod: 'year',
                categories: ['Engineering', 'Node.js'],
                pubDate: 1766500000,
                applicationLink: 'https://himalayas.app/jobs/acme-backend',
              },
              {
                guid: 'h2-unsafe',
                title: 'Frontend Developer',
                companyName: 'BadLink Inc',
                pubDate: 1766500100,
                applicationLink: 'javascript:alert(1)',
              },
            ],
          }),
          { status: 200 },
        );
      }

      if (url.includes('arbeitnow.com')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                slug: 'a1',
                title: 'DevOps Engineer',
                company_name: 'EuroTech',
                location: 'Berlin, Germany',
                remote: false,
                tags: ['Kubernetes', 'AWS'],
                created_at: 1766510000,
                url: 'https://www.arbeitnow.com/jobs/eurotech-devops',
              },
              {
                slug: 'a2-nontech',
                title: 'Office Receptionist',
                company_name: 'Local Office',
                location: 'Munich',
                remote: false,
                tags: ['Reception'],
                created_at: 1766520000,
                url: 'https://www.arbeitnow.com/jobs/receptionist',
              },
            ],
          }),
          { status: 200 },
        );
      }

      if (url.includes('remoteok.com')) {
        return new Response(
          JSON.stringify([
            { legal: 'Notice: RemoteOK API terms' },
            {
              id: 'r1',
              position: 'Senior Backend Engineer',
              company: 'Acme Cloud',
              tags: ['TypeScript'],
              date: '2025-12-20T10:00:00Z',
              url: 'https://remoteok.com/remote-jobs/acme-backend',
            },
            {
              id: 'r2',
              position: 'Full Stack React Developer',
              company: 'ShipFast',
              tags: ['React', 'TypeScript'],
              salary_min: 110000,
              salary_max: 140000,
              date: '2026-12-23T12:00:00Z',
              url: 'https://remoteok.com/remote-jobs/shipfast-fs',
            },
          ]),
          { status: 200 },
        );
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const res = await listTechJobs();

    // Office Receptionist and javascript: URL should be excluded; Acme Cloud duplicate removed
    expect(res.jobs.map((j) => j.title)).toEqual([
      'Full Stack React Developer',
      'DevOps Engineer',
      'Senior Backend Engineer',
    ]);
    expect(res.sources).toEqual(['himalayas', 'arbeitnow', 'remoteok']);

    // Search & remote filters work
    const remoteOnly = await listTechJobs({ remote: true });
    expect(remoteOnly.jobs.every((j) => j.remote)).toBe(true);
    expect(remoteOnly.jobs).toHaveLength(2);

    const searchReact = await listTechJobs({ search: 'react' });
    expect(searchReact.jobs).toHaveLength(1);
    expect(searchReact.jobs[0].company).toBe('ShipFast');
  });

  it('still returns jobs when one upstream fails', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('himalayas.app')) {
        return new Response('Server Error', { status: 500 });
      }
      if (url.includes('arbeitnow.com')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                slug: 'a1',
                title: 'Software Engineer',
                company_name: 'Berlin Labs',
                location: 'Berlin',
                remote: true,
                tags: ['TypeScript'],
                created_at: 1766510000,
                url: 'https://www.arbeitnow.com/jobs/berlin-labs',
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify([{ legal: 'Notice' }]), { status: 200 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const res = await listTechJobs();
    expect(res.jobs).toHaveLength(1);
    expect(res.jobs[0].title).toBe('Software Engineer');
    expect(res.sources).toEqual(['arbeitnow']);
  });
});
