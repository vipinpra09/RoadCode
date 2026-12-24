import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toCompanySlug, updateCompanyPackSchema } from '@roadcode/shared';
import { prisma } from '../src/db/prisma.js';
import {
  getPublicCompanyPackDownloadUrl,
  incrementPublicCompanyPackDownloadCount,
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

  it('resolves a public pack download URL without mutating its download count', async () => {
    const findFirstSpy = vi.spyOn(prisma.companyPack, 'findFirst').mockResolvedValue({
      fileUrl: 'https://files.example/pack.pdf',
    } as never);
    const updateSpy = vi.spyOn(prisma.companyPack, 'update');

    await expect(getPublicCompanyPackDownloadUrl('pack-1')).resolves.toBe(
      'https://files.example/pack.pdf',
    );
    expect(findFirstSpy).toHaveBeenCalledWith({
      where: { id: 'pack-1', visibility: 'PUBLIC' },
      select: { fileUrl: true },
    });
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('atomically increments downloadCount for a public company pack', async () => {
    const findFirstSpy = vi.spyOn(prisma.companyPack, 'findFirst').mockResolvedValue({
      id: 'pack-1',
    } as never);
    const updateSpy = vi.spyOn(prisma.companyPack, 'update').mockResolvedValue({
      id: 'pack-1',
      downloadCount: 12,
      fileUrl: 'https://example.com/google-sde.pdf',
    } as never);

    const res = await incrementPublicCompanyPackDownloadCount('pack-1');

    expect(findFirstSpy).toHaveBeenCalledWith({
      where: { id: 'pack-1', visibility: 'PUBLIC' },
      select: { id: true },
    });
    expect(updateSpy).toHaveBeenCalledWith({
      where: { id: 'pack-1' },
      data: { downloadCount: { increment: 1 } },
      select: { id: true, downloadCount: true, fileUrl: true },
    });
    expect(res.downloadCount).toBe(12);
  });

  it('rejects private or missing company packs with NotFoundError', async () => {
    vi.spyOn(prisma.companyPack, 'findFirst').mockResolvedValue(null);
    const updateSpy = vi.spyOn(prisma.companyPack, 'update');

    await expect(incrementPublicCompanyPackDownloadCount('pack-private')).rejects.toThrowError(
      /Company pack not found/i,
    );
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('registers /company-packs and /company-packs/:slug as edge SEO SPA routes', () => {
    expect(isEdgeSeoRoute('/company-packs')).toBe(true);
    expect(isEdgeSeoRoute('/company-packs/')).toBe(true);
    expect(isEdgeSeoRoute('/company-packs/google')).toBe(true);
    expect(getStaticRouteSeo('/company-packs')?.title).toContain('Company Packs');
  });
});
