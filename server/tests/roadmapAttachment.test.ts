import { ATTACHMENT_MAX_FILE_SIZE_BYTES, ATTACHMENT_MAX_PER_ROADMAP } from '@roadcode/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db/prisma.js';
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
    it('accepts valid PDF files', () => {
      const buf = makeValidPdfBuffer();
      const result = validateAttachmentFile(buf, 'Study Guide.pdf');
      expect(result).toEqual({
        fileName: 'Study Guide.pdf',
        fileType: 'pdf',
        mimeType: 'application/pdf',
        sizeBytes: buf.length,
      });
    });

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

    it('rejects unsupported extensions', () => {
      expect(() => validateAttachmentFile(makeValidPdfBuffer(), 'notes.docx')).toThrowError(
        /pdf or \.xlsx/i,
      );
      expect(() => validateAttachmentFile(makeValidPdfBuffer(), 'script.exe')).toThrowError(
        /pdf or \.xlsx/i,
      );
    });

    it('rejects spoofed PDF files missing PDF magic bytes', () => {
      expect(() =>
        validateAttachmentFile(Buffer.from('not actually a pdf'), 'fake.pdf'),
      ).toThrowError(/valid PDF signature/i);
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

    it('accepts files strictly smaller than 50 KB and rejects files 50 KB or larger', () => {
      const baseLen = makeValidPdfBuffer().length;
      const justUnder = makeValidPdfBuffer('x'.repeat(ATTACHMENT_MAX_FILE_SIZE_BYTES - baseLen - 1));
      expect(justUnder.length).toBe(ATTACHMENT_MAX_FILE_SIZE_BYTES - 1);
      expect(() => validateAttachmentFile(justUnder, 'ok.pdf')).not.toThrow();

      const exactLimit = Buffer.alloc(ATTACHMENT_MAX_FILE_SIZE_BYTES, 0x20);
      expect(() => validateAttachmentFile(exactLimit, 'exact-50kb.pdf')).toThrowError(/50 KB/i);

      const oversized = Buffer.alloc(ATTACHMENT_MAX_FILE_SIZE_BYTES + 1, 0x20);
      expect(() => validateAttachmentFile(oversized, 'huge.pdf')).toThrowError(/50 KB/i);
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
      expect(ATTACHMENT_MAX_PER_ROADMAP).toBe(2);
      vi.spyOn(prisma.roadmap, 'findUnique').mockResolvedValue({
        id: 'rm-1',
        userId: 'owner-1',
      } as never);
      vi.spyOn(prisma.roadmapAttachment, 'count').mockResolvedValue(ATTACHMENT_MAX_PER_ROADMAP);

      await expect(
        uploadRoadmapAttachment('rm-1', 'owner-1', {
          buffer: makeValidPdfBuffer(),
          originalname: 'extra.pdf',
        }),
      ).rejects.toThrowError(/Maximum limit of 2/i);
    });
  });
});
