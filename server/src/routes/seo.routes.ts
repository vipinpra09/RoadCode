import { Router } from 'express';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';

import { publicRoadmapWhere } from '../utils/publicRoadmap.js';
import { NOTE_SUBJECT_SEO } from '../utils/seoMeta.js';

export const seoRouter = Router();

interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function categoryToSlug(category: string): string {
  return category
    .trim()
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

seoRouter.get('/sitemap.xml', async (_req, res) => {
  const baseUrl = (env.clientUrl || 'https://roadcode.xyz').replace(/\/+$/, '');

  const entries: SitemapEntry[] = [
    { loc: `${baseUrl}/`, changefreq: 'weekly', priority: '1.0' },
    { loc: `${baseUrl}/explore`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/study-material`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/study-material/sheets`, changefreq: 'weekly', priority: '0.85' },
    { loc: `${baseUrl}/company-packs`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/jobs`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/docs`, changefreq: 'monthly', priority: '0.8' },
    { loc: `${baseUrl}/dsa-visualizer`, changefreq: 'weekly', priority: '0.9' },
    { loc: `${baseUrl}/garden`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/bamboo-run`, changefreq: 'monthly', priority: '0.6' },
    { loc: `${baseUrl}/privacy`, changefreq: 'yearly', priority: '0.3' },
  ];

  try {
    const publicNotes = await prisma.note.findMany({
      where: { visibility: 'PUBLIC' },
      select: { category: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
    });

    const latestNoteBySlug = new Map<string, string>();
    let latestOverallNote: string | undefined;

    for (const note of publicNotes) {
      const slug = categoryToSlug(note.category || 'General');
      if (!slug || !Object.hasOwn(NOTE_SUBJECT_SEO, slug)) continue;
      const dateStr = note.updatedAt.toISOString().split('T')[0];
      if (!latestOverallNote || dateStr > latestOverallNote) {
        latestOverallNote = dateStr;
      }
      const existing = latestNoteBySlug.get(slug);
      if (!existing || dateStr > existing) {
        latestNoteBySlug.set(slug, dateStr);
      }
    }

    const materialHub = entries.find((e) => e.loc === `${baseUrl}/study-material`);
    if (materialHub && latestOverallNote) {
      materialHub.lastmod = latestOverallNote;
    }

    for (const [slug, lastmod] of latestNoteBySlug.entries()) {
      if (slug === 'sheets') {
        const sheetsEntry = entries.find((e) => e.loc === `${baseUrl}/study-material/sheets`);
        if (sheetsEntry) sheetsEntry.lastmod = lastmod;
        continue;
      }
      entries.push({
        loc: `${baseUrl}/study-material/${encodeURIComponent(slug)}`,
        lastmod,
        changefreq: 'weekly',
        priority: '0.85',
      });
    }
  } catch {
    // Skip dynamic study material category URLs if DB is temporarily unavailable.
  }

  try {
    const publicPacks = await prisma.companyPack.findMany({
      where: { visibility: 'PUBLIC' },
      select: { companySlug: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
    });

    const latestPackBySlug = new Map<string, string>();
    let latestOverallPack: string | undefined;

    for (const pack of publicPacks) {
      const slug = (pack.companySlug || '').trim().toLowerCase();
      if (!slug) continue;
      const dateStr = pack.updatedAt.toISOString().split('T')[0];
      if (!latestOverallPack || dateStr > latestOverallPack) {
        latestOverallPack = dateStr;
      }
      const existing = latestPackBySlug.get(slug);
      if (!existing || dateStr > existing) {
        latestPackBySlug.set(slug, dateStr);
      }
    }

    const packsHub = entries.find((e) => e.loc === `${baseUrl}/company-packs`);
    if (packsHub && latestOverallPack) {
      packsHub.lastmod = latestOverallPack;
    }

    for (const [slug, lastmod] of latestPackBySlug.entries()) {
      entries.push({
        loc: `${baseUrl}/company-packs/${encodeURIComponent(slug)}`,
        lastmod,
        changefreq: 'weekly',
        priority: '0.85',
      });
    }
  } catch {
    // Skip dynamic company pack URLs if DB is temporarily unavailable.
  }

  try {
    const publicRoadmaps = await prisma.roadmap.findMany({
      where: publicRoadmapWhere,
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 5000,
    });

    for (const roadmap of publicRoadmaps) {
      entries.push({
        loc: `${baseUrl}/roadmaps/public/${encodeURIComponent(roadmap.id)}`,
        lastmod: roadmap.updatedAt.toISOString().split('T')[0],
        changefreq: 'weekly',
        priority: '0.8',
      });
    }
  } catch {
    // Serve static + available URLs even if DB is temporarily unavailable.
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map((entry) => {
      const lastmodTag = entry.lastmod
        ? `\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`
        : '';
      return `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>${lastmodTag}\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
    }),
    '</urlset>',
  ].join('\n');

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.status(200).send(xml);
});
