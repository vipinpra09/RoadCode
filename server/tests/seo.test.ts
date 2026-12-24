import { describe, expect, it } from 'vitest';
import {
  getStaticRouteSeo,
  injectSeoMetaIntoHtml,
  isEdgeSeoRoute,
  isKnownSpaRoute,
} from '../src/utils/seoMeta.js';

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
  });

  it('injects meta tags, ogImage, JSON-LD, and noscript fallback into HTML', () => {
    const template = `<!doctype html><html><head><title>Old</title><meta name="description" content="Old" /><meta name="robots" content="index, follow" /><link rel="canonical" href="https://roadcode.xyz/" /><meta property="og:url" content="https://roadcode.xyz/" /><meta property="og:title" content="Old" /><meta property="og:description" content="Old" /><meta property="og:image" content="https://roadcode.xyz/images/roadcode-og.png" /><meta name="twitter:title" content="Old" /><meta name="twitter:description" content="Old" /><meta name="twitter:image" content="https://roadcode.xyz/images/roadcode-og.png" /></head><body><div id="root"></div></body></html>`;

    const html = injectSeoMetaIntoHtml(template, {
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
    const template = `<!doctype html><html><head><title>Old</title><meta name="description" content="Old" /><meta name="robots" content="index, follow" /><link rel="canonical" href="https://roadcode.xyz/" /><meta property="og:url" content="https://roadcode.xyz/" /><meta property="og:title" content="Old" /><meta property="og:description" content="Old" /><meta name="twitter:title" content="Old" /><meta name="twitter:description" content="Old" /></head><body><div id="root"></div></body></html>`;

    const html = injectSeoMetaIntoHtml(template, {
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
});
