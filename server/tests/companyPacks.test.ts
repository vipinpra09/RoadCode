import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toCompanySlug, updateCompanyPackSchema } from '@roadcode/shared';
import { prisma } from '../src/db/prisma.js';
import {
  getCompanyPackDownload,
  recordPublicCompanyPackDownload,
} from '../src/services/companyPacks.service.js';
import { getStaticRouteSeo, isEdgeSeoRoute } from '../src/utils/seoMeta.js';

describe('Company Packs', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes company names into clean URL slugs', () => {
    expect(toCompanySlug('Goldman Sachs')).toBe('goldman-sachs');
    expect(toCompanySlug('  Meta / Facebook  ')).toBe('meta-facebook');
    expect(toCompanySlug('Amazon')).toBe('amazon');
  });

  it('validates updateCompanyPackSchema payloads', () => {
    expect(
      updateCompanyPackSchema.safeParse({
        company: 'Google',
        role: 'SDE',
        difficulty: 'ADVANCED',
        questionCount: 150,
      }).success,
    ).toBe(true);

    expect(
      updateCompanyPackSchema.safeParse({
        questionCount: -5,
      }).success,
    ).toBe(false);
  });

  it('looks up metadata for a public file without recording a download', async () => {
    const file = { fileKey: 'private-key', fileName: 'study.pdf', mimeType: 'application/pdf', sizeBytes: 1024 };
    const findFirst = vi.spyOn(prisma.companyPack, 'findFirst').mockResolvedValue(file as never);
    const updateMany = vi.spyOn(prisma.companyPack, 'updateMany');

    await expect(getCompanyPackDownload('public-id')).resolves.toEqual(file);
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'public-id', visibility: 'PUBLIC' },
      select: { fileKey: true, fileName: true, mimeType: true, sizeBytes: true },
    });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('records a download atomically while the file is public', async () => {
    const updateMany = vi.spyOn(prisma.companyPack, 'updateMany').mockResolvedValue({ count: 1 });
    await recordPublicCompanyPackDownload('public-id');
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'public-id', visibility: 'PUBLIC' },
      data: { downloadCount: { increment: 1 } },
    });
  });

  it('rejects private or missing downloads', async () => {
    vi.spyOn(prisma.companyPack, 'findFirst').mockResolvedValue(null);
    await expect(getCompanyPackDownload('missing-id')).rejects.toThrowError(/File not found/i);
  });

  it('registers /company-packs and /company-packs/:slug as edge SEO SPA routes', () => {
    expect(isEdgeSeoRoute('/company-packs')).toBe(true);
    expect(isEdgeSeoRoute('/company-packs/')).toBe(true);
    expect(isEdgeSeoRoute('/company-packs/google')).toBe(true);
    expect(getStaticRouteSeo('/company-packs')?.title).toContain('Company Packs');
  });
});
