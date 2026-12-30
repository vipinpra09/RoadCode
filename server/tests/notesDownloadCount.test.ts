import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db/prisma.js';
import {
  getNoteDownload,
  recordPublicNoteDownload,
  listPublicNotes,
} from '../src/services/notes.service.js';

vi.mock('../src/db/prisma.js', async (importOriginal) => {
  const { prisma } = await importOriginal<typeof import('../src/db/prisma.js')>();
  return { prisma: { note: prisma.note } };
});

describe('notes PDF download count', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('looks up metadata for a public file without recording a download', async () => {
    const file = { fileKey: 'private-key', fileName: 'study.pdf', mimeType: 'application/pdf', sizeBytes: 1024 };
    const findFirst = vi.spyOn(prisma.note, 'findFirst').mockResolvedValue(file as never);
    const updateMany = vi.spyOn(prisma.note, 'updateMany');

    await expect(getNoteDownload('public-id')).resolves.toEqual(file);
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'public-id', visibility: 'PUBLIC' },
      select: { fileKey: true, fileName: true, mimeType: true, sizeBytes: true },
    });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('records a download atomically while the file is public', async () => {
    const updateMany = vi.spyOn(prisma.note, 'updateMany').mockResolvedValue({ count: 1 });
    await recordPublicNoteDownload('public-id');
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'public-id', visibility: 'PUBLIC' },
      data: { downloadCount: { increment: 1 } },
    });
  });

  it('rejects private or missing downloads', async () => {
    vi.spyOn(prisma.note, 'findFirst').mockResolvedValue(null);
    await expect(getNoteDownload('missing-id')).rejects.toThrowError(/File not found/i);
  });

  it('orders public notes with most downloaded first', async () => {
    const findManySpy = vi.spyOn(prisma.note, 'findMany').mockResolvedValue([]);

    await listPublicNotes();

    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { visibility: 'PUBLIC' },
        orderBy: [{ downloadCount: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      }),
    );
  });
});
