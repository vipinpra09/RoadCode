import { ATTACHMENT_MAX_FILE_SIZE_BYTES, ATTACHMENT_MAX_PER_ROADMAP } from '@roadcode/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db/prisma.js';
import * as uploadthing from '../src/services/uploadthing.service.js';
import {
  buildContentDisposition,
  deleteRoadmapAttachment,
  getRoadmapAttachmentFile,
  listRoadmapAttachments,
  sanitizeAttachmentFilename,
  uploadRoadmapAttachment,
  validateAttachmentFile,
} from '../src/services/roadmapAttachment.service.js';

function makeValidPdfBuffer(extra = ''): Buffer {
  return Buffer.from(`%PDF-1.4\n1 0 obj <<>> endobj\n${extra}\n%%EOF`);
}

function makeValidXlsxBuffer(): Buffer {
  return Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from('fake-header[Content_Types].xml_and_xl/workbook.xml'),
  ]);
}

describe('roadmapAttachment.service', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('sanitizeAttachmentFilename', () => {
    it('strips directory traversal, quotes, and control chars', () => {
      expect(sanitizeAttachmentFilename('../../dir/my "sheet"\r\n?.xlsx', '.xlsx')).toBe(
        'my _sheet_.xlsx',
      );
    });

    it('falls back to attachment name if empty after sanitization', () => {
      expect(sanitizeAttachmentFilename('///', '.pdf')).toBe('attachment.pdf');
    });
  });

  describe('validateAttachmentFile', () => {
    it('accepts valid XLSX files', () => {
      const buf = makeValidXlsxBuffer();
      const result = validateAttachmentFile(buf, 'Tracker.xlsx');
      expect(result).toEqual({
        fileName: 'Tracker.xlsx',
        fileType: 'xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        sizeBytes: buf.length,
      });
    });

    it('rejects empty files', () => {
      expect(() => validateAttachmentFile(Buffer.alloc(0), 'empty.pdf')).toThrowError(/empty/i);
    });

    it('rejects non-xlsx extensions including .pdf, .xls, and .docx', () => {
      expect(() => validateAttachmentFile(makeValidPdfBuffer(), 'notes.pdf')).toThrowError(
        /\.xlsx format only/i,
      );
      expect(() => validateAttachmentFile(makeValidXlsxBuffer(), 'old.xls')).toThrowError(
        /\.xlsx format only/i,
      );
      expect(() => validateAttachmentFile(makeValidPdfBuffer(), 'notes.docx')).toThrowError(
        /\.xlsx format only/i,
      );
      expect(() => validateAttachmentFile(makeValidPdfBuffer(), 'script.exe')).toThrowError(
        /\.xlsx format only/i,
      );
    });

    it('rejects spoofed XLSX files missing OOXML xl/ marker (e.g. renamed docx or zip)', () => {
      const fakeDocx = Buffer.concat([
        Buffer.from([0x50, 0x4b, 0x03, 0x04]),
        Buffer.from('[Content_Types].xml_and_word/document.xml'),
      ]);
      expect(() => validateAttachmentFile(fakeDocx, 'fake.xlsx')).toThrowError(
        /valid Excel workbook/i,
      );
    });

    it('accepts valid XLSX files up to 10 MB and rejects files larger than 10 MB', () => {
      const small = makeValidXlsxBuffer();
      expect(() => validateAttachmentFile(small, 'ok.xlsx')).not.toThrow();

      const oversized = Buffer.alloc(ATTACHMENT_MAX_FILE_SIZE_BYTES + 1, 0x20);
      expect(() => validateAttachmentFile(oversized, 'huge.xlsx')).toThrowError(/10 MB/i);
    });
  });

  describe('buildContentDisposition', () => {
    it('encodes UTF-8 filenames safely', () => {
      const header = buildContentDisposition('DSA Roadmap — 2026.pdf', 'inline');
      expect(header).toContain('inline; filename="DSA Roadmap _ 2026.pdf"');
      expect(header).toContain("filename*=UTF-8''DSA%20Roadmap%20%E2%80%94%202026.pdf");
    });
  });

  describe('service access control & persistence', () => {
    it('allows guests to list and download attachments on public roadmaps', async () => {
      vi.spyOn(prisma.roadmap, 'findUnique').mockResolvedValue({
        id: 'rm-1',
        userId: 'owner-1',
        visibility: 'PUBLIC',
        status: 'ACTIVE',
        moderationStatus: 'APPROVED',
      } as never);
      vi.spyOn(prisma.roadmapAttachment, 'findMany').mockResolvedValue([
        {
          id: 'att-1',
          roadmapId: 'rm-1',
          fileName: 'guide.pdf',
          fileType: 'pdf',
          mimeType: 'application/pdf',
          sizeBytes: 42,
          createdAt: new Date('2026-12-20T00:00:00.000Z'),
        },
      ] as never);

      const list = await listRoadmapAttachments('rm-1', '');
      expect(list).toHaveLength(1);
      expect(list[0].fileName).toBe('guide.pdf');

      const pdfBytes = makeValidPdfBuffer();
      vi.spyOn(prisma.roadmapAttachment, 'findFirst').mockResolvedValue({
        fileName: 'guide.pdf',
        fileType: 'pdf',
        mimeType: 'application/pdf',
        sizeBytes: pdfBytes.length,
        data: new Uint8Array(pdfBytes),
      } as never);

      const file = await getRoadmapAttachmentFile('rm-1', 'att-1', '');
      expect(Buffer.isBuffer(file.data)).toBe(true);
      expect(file.isPublic).toBe(true);
      expect(file.data.toString('utf8')).toContain('%PDF-1.4');
    });

    it('blocks non-owners from listing private roadmap attachments', async () => {
      vi.spyOn(prisma.roadmap, 'findUnique').mockResolvedValue({
        id: 'rm-private',
        userId: 'owner-1',
        visibility: 'PRIVATE',
        status: 'ACTIVE',
        moderationStatus: 'NONE',
      } as never);

      await expect(listRoadmapAttachments('rm-private', 'other-user')).rejects.toThrowError(
        /do not have access/i,
      );
    });

    it('blocks non-owners from uploading or deleting attachments', async () => {
      vi.spyOn(prisma.roadmap, 'findUnique').mockResolvedValue({
        id: 'rm-1',
        userId: 'owner-1',
      } as never);

      await expect(
        uploadRoadmapAttachment('rm-1', 'other-user', {
          buffer: makeValidPdfBuffer(),
          originalname: 'guide.pdf',
        }),
      ).rejects.toThrowError(/Only the roadmap owner/i);

      await expect(deleteRoadmapAttachment('rm-1', 'att-1', 'other-user')).rejects.toThrowError(
        /Only the roadmap owner/i,
      );
    });

    it('enforces max attachment limit per roadmap', async () => {
      expect(ATTACHMENT_MAX_PER_ROADMAP).toBe(5);
      vi.spyOn(prisma.roadmap, 'findUnique').mockResolvedValue({
        id: 'rm-1',
        userId: 'owner-1',
      } as never);
      vi.spyOn(prisma.roadmapAttachment, 'count').mockResolvedValue(ATTACHMENT_MAX_PER_ROADMAP);

      await expect(
        uploadRoadmapAttachment('rm-1', 'owner-1', {
          buffer: makeValidXlsxBuffer(),
          originalname: 'extra.xlsx',
        }),
      ).rejects.toThrowError(/Maximum limit of 5/i);
    });

    it('re-checks attachment quota inside the transaction and reconciles failed external uploads', async () => {
      vi.spyOn(prisma.roadmap, 'findUnique').mockResolvedValue({
        id: 'rm-race',
        userId: 'owner-1',
      } as never);
      // Pre-check passes with 4, transactional re-check sees 5
      vi.spyOn(prisma.roadmapAttachment, 'count').mockResolvedValue(4);
      vi.spyOn(uploadthing, 'isUploadThingConfigured').mockReturnValue(true);
      vi.spyOn(uploadthing, 'uploadAttachmentToUploadThing').mockResolvedValue({
        key: 'ut-orphan-key',
        ufsUrl: 'https://utfs.io/f/ut-orphan-key',
        uploadId: 'upload-uuid-1',
        name: 'extra.xlsx',
        size: 64,
      });
      const deleteSpy = vi
        .spyOn(uploadthing, 'deleteUploadThingFileByKey')
        .mockResolvedValue({ deleted: true });
      const cleanupDeleteSpy = vi
        .spyOn(prisma.storageCleanupJob, 'deleteMany')
        .mockResolvedValue({ count: 1 } as never);
      const txCount = vi.fn().mockResolvedValue(ATTACHMENT_MAX_PER_ROADMAP);
      const txCreate = vi.fn();
      vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
        if (typeof fn === 'function') {
          return fn({
            roadmapAttachment: { count: txCount, create: txCreate },
          });
        }
        throw new Error('Unexpected transaction call');
      });

      await expect(
        uploadRoadmapAttachment('rm-race', 'owner-1', {
          buffer: makeValidXlsxBuffer(),
          originalname: 'extra.xlsx',
        }),
      ).rejects.toThrowError(/Maximum limit of 5/i);

      expect(txCount).toHaveBeenCalledTimes(1);
      expect(txCreate).not.toHaveBeenCalled();
      expect(deleteSpy).toHaveBeenCalledWith('ut-orphan-key');
      expect(cleanupDeleteSpy).toHaveBeenCalledWith({
        where: { fileKey: 'upload-uuid-1', action: 'STAGED' },
      });
    });

    it('expedites staged cleanup when immediate deletion fails after transactional quota rejection', async () => {
      vi.spyOn(prisma.roadmap, 'findUnique').mockResolvedValue({
        id: 'rm-race-2',
        userId: 'owner-1',
      } as never);
      vi.spyOn(prisma.roadmapAttachment, 'count').mockResolvedValue(4);
      vi.spyOn(uploadthing, 'isUploadThingConfigured').mockReturnValue(true);
      vi.spyOn(uploadthing, 'uploadAttachmentToUploadThing').mockResolvedValue({
        key: 'ut-orphan-key-2',
        ufsUrl: 'https://utfs.io/f/ut-orphan-key-2',
        uploadId: 'upload-uuid-2',
        name: 'extra.xlsx',
        size: 64,
      });
      vi.spyOn(uploadthing, 'deleteUploadThingFileByKey').mockResolvedValue({
        deleted: false,
        error: 'timeout',
      });
      const updateCleanupSpy = vi
        .spyOn(prisma.storageCleanupJob, 'updateMany')
        .mockResolvedValue({ count: 1 } as never);
      vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
        if (typeof fn === 'function') {
          return fn({
            roadmapAttachment: {
              count: vi.fn().mockResolvedValue(ATTACHMENT_MAX_PER_ROADMAP),
              create: vi.fn(),
            },
          });
        }
        throw new Error('Unexpected transaction call');
      });

      await expect(
        uploadRoadmapAttachment('rm-race-2', 'owner-1', {
          buffer: makeValidXlsxBuffer(),
          originalname: 'extra.xlsx',
        }),
      ).rejects.toThrowError(/Maximum limit of 5/i);

      expect(updateCleanupSpy).toHaveBeenCalledWith({
        where: { fileKey: 'upload-uuid-2', action: 'STAGED' },
        data: { nextAttemptAt: expect.any(Date) },
      });
    });

    it('queues remote fileKey for storage deletion inside a transaction when deleting an attachment', async () => {
      vi.spyOn(prisma.roadmap, 'findUnique').mockResolvedValue({
        id: 'rm-1',
        userId: 'owner-1',
      } as never);
      const txFindFirst = vi.fn().mockResolvedValue({
        id: 'att-cloud-1',
        fileKey: 'ut-file-key-delete-1',
      });
      const txQueueCreateMany = vi.fn().mockResolvedValue({ count: 1 });
      const txDelete = vi.fn().mockResolvedValue({ id: 'att-cloud-1' });
      vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
        if (typeof fn === 'function') {
          return fn({
            roadmapAttachment: { findFirst: txFindFirst, delete: txDelete },
            storageCleanupJob: { createMany: txQueueCreateMany },
          });
        }
        throw new Error('Unexpected transaction call');
      });

      await deleteRoadmapAttachment('rm-1', 'att-cloud-1', 'owner-1');

      expect(txFindFirst).toHaveBeenCalledWith({
        where: { id: 'att-cloud-1', roadmapId: 'rm-1' },
        select: { id: true, fileKey: true },
      });
      expect(txQueueCreateMany).toHaveBeenCalledWith({
        data: [
          {
            fileKey: 'ut-file-key-delete-1',
            action: 'DELETE',
            nextAttemptAt: expect.any(Date),
          },
        ],
        skipDuplicates: true,
      });
      expect(txDelete).toHaveBeenCalledWith({ where: { id: 'att-cloud-1' } });
    });

    it('deletes legacy in-DB attachment without queuing storage cleanup when fileKey is null', async () => {
      vi.spyOn(prisma.roadmap, 'findUnique').mockResolvedValue({
        id: 'rm-1',
        userId: 'owner-1',
      } as never);
      const txQueueCreateMany = vi.fn();
      const txDelete = vi.fn().mockResolvedValue({ id: 'att-legacy-1' });
      vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
        if (typeof fn === 'function') {
          return fn({
            roadmapAttachment: {
              findFirst: vi.fn().mockResolvedValue({ id: 'att-legacy-1', fileKey: null }),
              delete: txDelete,
            },
            storageCleanupJob: { createMany: txQueueCreateMany },
          });
        }
        throw new Error('Unexpected transaction call');
      });

      await deleteRoadmapAttachment('rm-1', 'att-legacy-1', 'owner-1');

      expect(txQueueCreateMany).not.toHaveBeenCalled();
      expect(txDelete).toHaveBeenCalledWith({ where: { id: 'att-legacy-1' } });
    });

    it('cleans up uploaded external file when parent roadmap row disappears before upload lock is acquired', async () => {
      const roadmapId = '00000000-0000-4000-8000-000000000123';
      vi.spyOn(prisma.roadmap, 'findUnique').mockResolvedValue({
        id: roadmapId,
        userId: 'owner-1',
      } as never);
      vi.spyOn(prisma.roadmapAttachment, 'count').mockResolvedValue(0);
      vi.spyOn(uploadthing, 'isUploadThingConfigured').mockReturnValue(true);
      vi.spyOn(uploadthing, 'uploadAttachmentToUploadThing').mockResolvedValue({
        key: 'ut-deleted-parent-key',
        ufsUrl: 'https://utfs.io/f/ut-deleted-parent-key',
        uploadId: 'upload-deleted-parent',
        name: 'race.xlsx',
        size: 64,
      });
      const deleteSpy = vi
        .spyOn(uploadthing, 'deleteUploadThingFileByKey')
        .mockResolvedValue({ deleted: true });
      const cleanupDeleteSpy = vi
        .spyOn(prisma.storageCleanupJob, 'deleteMany')
        .mockResolvedValue({ count: 1 } as never);
      const txQueryRaw = vi.fn().mockResolvedValue([]);
      const txCreate = vi.fn();
      vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
        if (typeof fn === 'function') {
          return fn({
            $queryRaw: txQueryRaw,
            roadmapAttachment: { count: vi.fn(), create: txCreate },
          });
        }
        throw new Error('Unexpected transaction call');
      });

      await expect(
        uploadRoadmapAttachment(roadmapId, 'owner-1', {
          buffer: makeValidXlsxBuffer(),
          originalname: 'race.xlsx',
        }),
      ).rejects.toThrowError(/Roadmap not found/i);

      expect(txQueryRaw).toHaveBeenCalledTimes(1);
      expect(txCreate).not.toHaveBeenCalled();
      expect(deleteSpy).toHaveBeenCalledWith('ut-deleted-parent-key');
      expect(cleanupDeleteSpy).toHaveBeenCalledWith({
        where: { fileKey: 'upload-deleted-parent', action: 'STAGED' },
      });
    });

    it('acquires parent roadmap FOR UPDATE lock when deleting an attachment', async () => {
      const roadmapId = '00000000-0000-4000-8000-000000000456';
      vi.spyOn(prisma.roadmap, 'findUnique').mockResolvedValue({
        id: roadmapId,
        userId: 'owner-1',
      } as never);
      const txQueryRaw = vi.fn().mockResolvedValue([{ id: roadmapId, userId: 'owner-1' }]);
      const txDelete = vi.fn().mockResolvedValue({ id: 'att-1' });
      vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
        if (typeof fn === 'function') {
          return fn({
            $queryRaw: txQueryRaw,
            roadmapAttachment: {
              findFirst: vi.fn().mockResolvedValue({ id: 'att-1', fileKey: 'ut-lock-key' }),
              delete: txDelete,
            },
            storageCleanupJob: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
          });
        }
        throw new Error('Unexpected transaction call');
      });

      await deleteRoadmapAttachment(roadmapId, 'att-1', 'owner-1');

      expect(txQueryRaw).toHaveBeenCalledTimes(1);
      expect(txDelete).toHaveBeenCalledWith({ where: { id: 'att-1' } });
    });
  });
});
