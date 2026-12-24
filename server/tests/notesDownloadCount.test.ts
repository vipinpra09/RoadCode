import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db/prisma.js';
import {
  getPublicNoteDownloadUrl,
  incrementPublicNoteDownloadCount,
  listPublicNotes,
} from '../src/services/notes.service.js';

describe('notes PDF download count', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves a public note download URL without mutating its download count', async () => {
    const findFirstSpy = vi.spyOn(prisma.note, 'findFirst').mockResolvedValue({
      fileUrl: 'https://files.example/note.pdf',
    } as never);
    const updateSpy = vi.spyOn(prisma.note, 'update');

    await expect(getPublicNoteDownloadUrl('note-public-1')).resolves.toBe(
      'https://files.example/note.pdf',
    );
    expect(findFirstSpy).toHaveBeenCalledWith({
      where: { id: 'note-public-1', visibility: 'PUBLIC' },
      select: { fileUrl: true },
    });
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('atomically increments downloadCount for a public PDF note', async () => {
    const findFirstSpy = vi.spyOn(prisma.note, 'findFirst').mockResolvedValue({
      id: 'note-public-1',
    } as never);
    const updateSpy = vi.spyOn(prisma.note, 'update').mockResolvedValue({
      id: 'note-public-1',
      downloadCount: 7,
      fileUrl: 'https://example.com/os-notes.pdf',
    } as never);

    const result = await incrementPublicNoteDownloadCount('note-public-1');

    expect(findFirstSpy).toHaveBeenCalledWith({
      where: { id: 'note-public-1', visibility: 'PUBLIC' },
      select: { id: true },
    });
    expect(updateSpy).toHaveBeenCalledWith({
      where: { id: 'note-public-1' },
      data: { downloadCount: { increment: 1 } },
      select: { id: true, downloadCount: true, fileUrl: true },
    });
    expect(result).toEqual({
      id: 'note-public-1',
      downloadCount: 7,
      fileUrl: 'https://example.com/os-notes.pdf',
    });
  });

  it('rejects private or missing notes with NotFoundError', async () => {
    vi.spyOn(prisma.note, 'findFirst').mockResolvedValue(null);
    const updateSpy = vi.spyOn(prisma.note, 'update');

    await expect(incrementPublicNoteDownloadCount('note-private-1')).rejects.toThrowError(
      /Note not found/i,
    );
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('orders public notes with most downloaded first', async () => {
    const findManySpy = vi.spyOn(prisma.note, 'findMany').mockResolvedValue([]);

    await listPublicNotes();

    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { visibility: 'PUBLIC' },
        orderBy: [{ downloadCount: 'desc' }, { createdAt: 'desc' }],
      }),
    );
  });
});
