import { streamStoredDownload } from '../../utils/storageDownload.js';
import { getNoteDownload } from '../../services/notes.service.js';
import path from 'node:path';
import { NOTE_PDF_MAX_FILE_SIZE_BYTES, updateNoteSchema } from '@roadcode/shared';
import { Router, type NextFunction, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { paramUuid, validateBody } from '../../middleware/validate.js';
import {
  createAdminNote,
  deleteAdminNote,
  listAdminNotes,
  updateAdminNote,
} from '../../services/notes.service.js';
import {
  isUploadThingConfigured,
  uploadAttachmentToUploadThing,
  uploadPdfToUploadThing,
} from '../../services/uploadthing.service.js';
import { validateAttachmentFile } from '../../services/roadmapAttachment.service.js';
import { AppError } from '../../utils/errors.js';

const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: NOTE_PDF_MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.pdf' && ext !== '.xlsx') {
      cb(
        new AppError(
          'Unsupported file format. Upload a .pdf note or a .xlsx sheet only.',
          400,
          'UNSUPPORTED_FILE_TYPE',
        ),
      );
      return;
    }
    cb(null, true);
  },
});

function handlePdfUpload(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  pdfUpload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(
          new AppError(
            `PDF is too large. Maximum allowed size is ${Math.round(
              NOTE_PDF_MAX_FILE_SIZE_BYTES / (1024 * 1024),
            )} MB.`,
            413,
            'FILE_TOO_LARGE',
          ),
        );
        return;
      }
      next(new AppError(`Upload error: ${err.message}`, 400, 'UPLOAD_ERROR'));
      return;
    }
    next(err);
  });
}

const uploadNoteMetaSchema = z.object({
  title: z.string().trim().max(200).optional(),
  description: z.string().trim().max(10000).optional().default(''),
  category: z.string().trim().min(1).max(60).optional().default('General'),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).optional().default('PUBLIC'),
});

export const adminNotesRouter = Router();

adminNotesRouter.get('/:id/download', async (req, res, next) => {
  try {
    const file = await getNoteDownload(paramUuid(req.params.id), false);
    await streamStoredDownload(req, res, file);
  } catch (error) {
    next(error);
  }
});


adminNotesRouter.get('/uploadthing-status', (_req, res) => {
  res.json({
    success: true,
    data: {
      configured: isUploadThingConfigured(),
      maxFileSizeBytes: NOTE_PDF_MAX_FILE_SIZE_BYTES,
    },
  });
});

adminNotesRouter.get('/', async (req, res, next) => {
  try {
    const data = await listAdminNotes({
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      visibility: typeof req.query.visibility === 'string' ? req.query.visibility : undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminNotesRouter.post(
  '/upload',
  handlePdfUpload,
  async (req: AuthenticatedRequest, res, next) => {
    const file = req.file;
    if (!file) {
      next(new AppError('Please select a PDF file to upload.', 400, 'FILE_REQUIRED'));
      return;
    }

    const parsedMeta = uploadNoteMetaSchema.safeParse(req.body ?? {});
    if (!parsedMeta.success) {
      next(
        new AppError(
          parsedMeta.error.issues[0]?.message || 'Invalid note metadata.',
          400,
          'VALIDATION_ERROR',
          parsedMeta.error.flatten(),
        ),
      );
      return;
    }

    try {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const isXlsx = ext === '.xlsx';
      let uploaded: Awaited<ReturnType<typeof uploadAttachmentToUploadThing>>;
      let mimeType: string;

      if (isXlsx) {
        const validated = validateAttachmentFile(file.buffer, file.originalname);
        uploaded = await uploadAttachmentToUploadThing({
          buffer: file.buffer,
          fileName: validated.fileName,
          mimeType: validated.mimeType,
        });
        mimeType = validated.mimeType;
      } else {
        uploaded = await uploadPdfToUploadThing({
          buffer: file.buffer,
          originalFilename: file.originalname,
        });
        mimeType = 'application/pdf';
      }

      const defaultTitle =
        uploaded.name.replace(/\.(pdf|xlsx)$/i, '').trim() ||
        (isXlsx ? 'Study Sheet' : 'PDF Note');
      const title = parsedMeta.data.title?.trim() || defaultTitle;
      const category = isXlsx
        ? parsedMeta.data.category?.trim() && parsedMeta.data.category !== 'General'
          ? parsedMeta.data.category.trim()
          : 'Sheets'
        : parsedMeta.data.category?.trim() || 'General';

      const created = await createAdminNote(
        {
          title,
          description: parsedMeta.data.description?.trim() || '',
          category,
          fileName: uploaded.name,
          fileKey: uploaded.key,
          uploadId: uploaded.uploadId,
          fileUrl: uploaded.ufsUrl,
          mimeType,
          sizeBytes: uploaded.size,
          visibility: parsedMeta.data.visibility,
        },
        req.user!.id,
        req.ip,
      );

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  },
);

adminNotesRouter.patch(
  '/:id',
  validateBody(updateNoteSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await updateAdminNote(
        paramUuid(req.params.id),
        req.body,
        req.user!.id,
        req.ip,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminNotesRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await deleteAdminNote(paramUuid(req.params.id), req.user!.id, req.ip);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
