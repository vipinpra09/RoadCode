import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  NOTE_SUBJECT_SEO,
  getLegacyRedirectTarget,
  getStaticRouteSeo,
  injectSeoMetaIntoHtml,
  isEdgeSeoRoute,
  isKnownSpaRoute,
} from '../src/utils/seoMeta.js';

vi.mock('cloudflare:node', () => ({
  httpServerHandler: () => ({
    fetch: async () => new Response('ok', { status: 200 }),
  }),
}));

const BASE_HTML = `<!doctype html><html><head><title>Old</title><meta name="description" content="Old" /><meta name="robots" content="index, follow" /><link rel="canonical" href="https://roadcode.xyz/" /><meta property="og:url" content="https://roadcode.xyz/" /><meta property="og:title" content="Old" /><meta property="og:description" content="Old" /><meta property="og:image" content="https://roadcode.xyz/images/roadcode-og.png" /><meta name="twitter:title" content="Old" /><meta name="twitter:description" content="Old" /><meta name="twitter:image" content="https://roadcode.xyz/images/roadcode-og.png" /></head><body><div id="root"></div></body></html>`;

function createMockAssets() {
  return {
    fetch: vi.fn(async (req: Request) => {
      const { pathname } = new URL(req.url);
      if (pathname === '/index.html' || pathname === '/') {
        return new Response(BASE_HTML, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      }
      // Mirrors Cloudflare Workers Static Assets with not_found_handling: "none"
      return new Response(null, { status: 404 });
    }),
  };
}

describe('SEO Edge Meta Utilities', () => {
  it('recognizes /jobs and public SEO routes in isEdgeSeoRoute and getStaticRouteSeo', () => {
    expect(isEdgeSeoRoute('/jobs')).toBe(true);
    expect(isEdgeSeoRoute('/jobs/')).toBe(true);
    expect(isEdgeSeoRoute('/company-packs/google')).toBe(true);
    expect(isEdgeSeoRoute('/study-material/ds')).toBe(true);

    const jobsMeta = getStaticRouteSeo('/jobs');
    expect(jobsMeta).not.toBeNull();
    expect(jobsMeta?.canonicalPath).toBe('/jobs');
    expect(jobsMeta?.robots).toBe('index, follow');

    expect(isEdgeSeoRoute('/')).toBe(true);
    const homeMeta = getStaticRouteSeo('/');
    expect(homeMeta?.canonicalPath).toBe('/');
    expect(homeMeta?.robots).toBe('index, follow');
    expect(NOTE_SUBJECT_SEO.sheets?.category).toBe('Sheets');
  });

  it('keeps auth and public SEO copy free of outdated auth-only and retired schema claims', () => {
    const loginMeta = getStaticRouteSeo('/login');
    const registerMeta = getStaticRouteSeo('/register');
    expect(loginMeta?.description).not.toMatch(/with your username and password to track/i);
    expect(loginMeta?.description).toMatch(/Google/i);
    expect(loginMeta?.description).toMatch(/GitHub/i);
    expect(registerMeta?.description).not.toMatch(/no email or phone/i);
    expect(registerMeta?.description).toMatch(/email verification/i);

    const privacyMeta = getStaticRouteSeo('/privacy');
    expect(privacyMeta?.title).toBe('Privacy Notice (DPDP) | RoadCode');

    const gardenMeta = getStaticRouteSeo('/garden');
    expect(gardenMeta?.title).toBe('RoadCode Garden 2.0 · 3D Adventure with Zuno');

    for (const [slug, subject] of Object.entries(NOTE_SUBJECT_SEO)) {
      expect(subject.description, `subject ${slug}`).toMatch(/sign in free to download/i);
    }

    const llmsTxt = readFileSync(resolve(process.cwd(), '../client/public/llms.txt'), 'utf8');
    expect(llmsTxt).not.toMatch(/no email, phone, OTP, or OAuth/i);
    expect(llmsTxt).not.toMatch(/Username and password only/i);
    expect(llmsTxt).toMatch(/30 coding interview patterns/i);
    expect(llmsTxt).toMatch(/Google, or GitHub/i);

    const indexHtml = readFileSync(resolve(process.cwd(), '../client/index.html'), 'utf8');
    expect(indexHtml).not.toContain('SearchAction');
    expect(indexHtml).not.toMatch(/"description":\s*"Free computer science roadmaps/i);
  });

  it('normalizes trailing slashes in canonical and og:url tags', () => {
    const html = injectSeoMetaIntoHtml(BASE_HTML, {
      title: 'Explore | RoadCode',
      description: 'Browse roadmaps.',
      canonicalPath: '/explore/',
      robots: 'index, follow',
    });

    expect(html).toContain('<link rel="canonical" href="https://roadcode.xyz/explore" />');
    expect(html).toContain('<meta property="og:url" content="https://roadcode.xyz/explore" />');
  });

  it('maps legacy /notes URLs to /study-material 301 targets', () => {
    expect(getLegacyRedirectTarget('/notes')).toBe('/study-material');
    expect(getLegacyRedirectTarget('/notes/')).toBe('/study-material');
    expect(getLegacyRedirectTarget('/notes/general')).toBe('/study-material/general');
    expect(getLegacyRedirectTarget('/notes/ai-ml')).toBe('/study-material/ai-ml');
    expect(getLegacyRedirectTarget('/notes/sheets')).toBe('/study-material/sheets');
    expect(getLegacyRedirectTarget('/notes/does-not-exist')).toBeNull();
    expect(getLegacyRedirectTarget('/study-material/ds')).toBeNull();
  });

  it('injects meta tags, ogImage, JSON-LD, and noscript fallback into HTML', () => {
    const html = injectSeoMetaIntoHtml(BASE_HTML, {
      title: 'Latest Tech Jobs | RoadCode',
      description: 'Fresh engineering roles.',
      canonicalPath: '/jobs',
      robots: 'index, follow',
      ogImage: 'https://roadcode.xyz/images/jobs-og.png',
    });

    expect(html).toContain('<title>Latest Tech Jobs | RoadCode</title>');
    expect(html).toContain('<link rel="canonical" href="https://roadcode.xyz/jobs" />');
    expect(html).toContain('<meta property="og:image" content="https://roadcode.xyz/images/jobs-og.png" />');
    expect(html).toContain('<meta name="twitter:image" content="https://roadcode.xyz/images/jobs-og.png" />');
    expect(html).toContain('<script type="application/ld+json" data-seo-jsonld="true">');
    expect(html).toContain('<noscript><main><h1>Latest Tech Jobs | RoadCode</h1>');
  });

  it('omits JSON-LD and noscript fallback for noindex routes', () => {
    const html = injectSeoMetaIntoHtml(BASE_HTML, {
      title: 'Login · RoadCode',
      description: 'Sign in',
      canonicalPath: '/login',
      robots: 'noindex, follow',
    });

    expect(html).toContain('<meta name="robots" content="noindex, follow" />');
    expect(html).not.toContain('data-seo-jsonld="true"');
    expect(html).not.toContain('<noscript>');
  });

  it('distinguishes known SPA routes from unknown 404 paths', () => {
    expect(isKnownSpaRoute('/')).toBe(true);
    expect(isKnownSpaRoute('/dashboard')).toBe(true);
    expect(isKnownSpaRoute('/roadmaps/abc-123/edit')).toBe(true);
    expect(isKnownSpaRoute('/share/my-card')).toBe(true);
    expect(isKnownSpaRoute('/admin/users')).toBe(true);
    expect(isKnownSpaRoute('/this-page-does-not-exist')).toBe(false);
    expect(isKnownSpaRoute('/random/nested/unknown')).toBe(false);
  });

  it('serves 200 HTML with edge SEO meta on non-file routes when ASSETS returns 404', async () => {
    const { default: worker } = await import('../src/worker.js');
    const ASSETS = createMockAssets();
    const env = {
      ASSETS,
      AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
    };

    const exploreRes = await worker.fetch(new Request('https://roadcode.xyz/explore'), env, {});
    expect(exploreRes.status).toBe(200);
    const exploreHtml = await exploreRes.text();
    expect(exploreHtml).toContain('<title>Explore CS, DSA, COA &amp; Tech Roadmaps | RoadCode</title>');
    expect(exploreHtml).toContain('<link rel="canonical" href="https://roadcode.xyz/explore" />');
    expect(exploreHtml).toContain('<meta name="robots" content="index, follow" />');

    const loginRes = await worker.fetch(new Request('https://roadcode.xyz/login'), env, {});
    expect(loginRes.status).toBe(200);
    const loginHtml = await loginRes.text();
    expect(loginHtml).toContain('<meta name="robots" content="noindex, follow" />');
    expect(loginHtml).not.toContain('data-seo-jsonld="true"');

    const jobsHeadRes = await worker.fetch(
      new Request('https://roadcode.xyz/jobs', { method: 'HEAD' }),
      env,
      {},
    );
    expect(jobsHeadRes.status).toBe(200);
    expect(await jobsHeadRes.text()).toBe('');

    const missingSubjectRes = await worker.fetch(
      new Request('https://roadcode.xyz/study-material/does-not-exist'),
      env,
      {},
    );
    expect(missingSubjectRes.status).toBe(404);
    const missingSubjectHtml = await missingSubjectRes.text();
    expect(missingSubjectHtml).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(missingSubjectHtml).not.toContain('rel="canonical"');

    const sheetsRes = await worker.fetch(
      new Request('https://roadcode.xyz/study-material/sheets'),
      env,
      {},
    );
    expect(sheetsRes.status).toBe(200);
    const sheetsHtml = await sheetsRes.text();
    expect(sheetsHtml).toContain('Excel DSA Sheets (.xlsx) — Striver &amp; NeetCode | RoadCode');
    expect(sheetsHtml).toContain('BreadcrumbList');

    const unknownRes = await worker.fetch(
      new Request('https://roadcode.xyz/this-page-does-not-exist'),
      env,
      {},
    );
    expect(unknownRes.status).toBe(404);
    const unknownHtml = await unknownRes.text();
    expect(unknownHtml).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(unknownHtml).not.toContain('rel="canonical"');
  });

  it('returns 301 permanent redirects for legacy /notes URLs', async () => {
    const { default: worker } = await import('../src/worker.js');
    const ASSETS = createMockAssets();
    const env = {
      ASSETS,
      AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
    };

    const notesRes = await worker.fetch(new Request('https://roadcode.xyz/notes'), env, {});
    expect(notesRes.status).toBe(301);
    expect(notesRes.headers.get('location')).toBe('https://roadcode.xyz/study-material');

    const generalRes = await worker.fetch(
      new Request('https://roadcode.xyz/notes/general?ref=google'),
      env,
      {},
    );
    expect(generalRes.status).toBe(301);
    expect(generalRes.headers.get('location')).toBe(
      'https://roadcode.xyz/study-material/general?ref=google',
    );

    const invalidNotesRes = await worker.fetch(
      new Request('https://roadcode.xyz/notes/does-not-exist'),
      env,
      {},
    );
    expect(invalidNotesRes.status).toBe(404);
    expect(await invalidNotesRes.text()).toContain('<meta name="robots" content="noindex, nofollow" />');
  });
});
