import { streamStoredDownload } from '../../utils/storageDownload.js';
import { getCompanyPackDownload } from '../../services/companyPacks.service.js';
import path from 'node:path';
import {
  DifficultyEnum,
  NOTE_PDF_MAX_FILE_SIZE_BYTES,
  updateCompanyPackSchema,
} from '@roadcode/shared';
import { Router, type NextFunction, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { paramUuid, validateBody } from '../../middleware/validate.js';
import {
  createAdminCompanyPack,
  deleteAdminCompanyPack,
  listAdminCompanyPacks,
  updateAdminCompanyPack,
} from '../../services/companyPacks.service.js';
import {
  isUploadThingConfigured,
  uploadPdfToUploadThing,
} from '../../services/uploadthing.service.js';
import { AppError } from '../../utils/errors.js';

const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: NOTE_PDF_MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.pdf') {
      cb(
        new AppError(
          'Unsupported file format. Please upload a .pdf file.',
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

const uploadCompanyPackMetaSchema = z.object({
  company: z.string().trim().min(1, 'Company name is required').max(80),
  title: z.string().trim().max(200).optional(),
  description: z.string().trim().max(5000).optional().default(''),
  role: z.string().trim().min(1).max(60).optional().default('SDE'),
  timeframe: z.string().trim().min(1).max(40).optional().default('All Time'),
  difficulty: DifficultyEnum.optional().default('INTERMEDIATE'),
  questionCount: z
    .union([z.string(), z.number()])
    .optional()
    .transform((val) => {
      if (val === undefined || val === null || String(val).trim() === '') return null;
      const num = Number(val);
      return Number.isInteger(num) && num > 0 && num <= 10000 ? num : null;
    }),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).optional().default('PUBLIC'),
});

export const adminCompanyPacksRouter = Router();

adminCompanyPacksRouter.get('/:id/download', async (req, res, next) => {
  try {
    const file = await getCompanyPackDownload(paramUuid(req.params.id), false);
    await streamStoredDownload(req, res, file);
  } catch (error) {
    next(error);
  }
});


adminCompanyPacksRouter.get('/uploadthing-status', (_req, res) => {
  res.json({
    success: true,
    data: {
      configured: isUploadThingConfigured(),
      maxFileSizeBytes: NOTE_PDF_MAX_FILE_SIZE_BYTES,
    },
  });
});

adminCompanyPacksRouter.get('/', async (req, res, next) => {
  try {
    const data = await listAdminCompanyPacks({
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      company: typeof req.query.company === 'string' ? req.query.company : undefined,
      role: typeof req.query.role === 'string' ? req.query.role : undefined,
      visibility: typeof req.query.visibility === 'string' ? req.query.visibility : undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminCompanyPacksRouter.post(
  '/upload',
  handlePdfUpload,
  async (req: AuthenticatedRequest, res, next) => {
    const file = req.file;
    if (!file) {
      next(new AppError('Please select a PDF file to upload.', 400, 'FILE_REQUIRED'));
      return;
    }

    const parsedMeta = uploadCompanyPackMetaSchema.safeParse(req.body ?? {});
    if (!parsedMeta.success) {
      next(
        new AppError(
          parsedMeta.error.issues[0]?.message || 'Invalid company pack metadata.',
          400,
          'VALIDATION_ERROR',
          parsedMeta.error.flatten(),
        ),
      );
      return;
    }

    try {
      const uploaded = await uploadPdfToUploadThing({
        buffer: file.buffer,
        originalFilename: file.originalname,
      });

      const defaultTitle =
        [parsedMeta.data.company, parsedMeta.data.role, 'Interview Questions']
          .filter(Boolean)
          .join(' ')
          .trim() || uploaded.name.replace(/\.pdf$/i, '').trim();
      const title = parsedMeta.data.title?.trim() || defaultTitle;

      const created = await createAdminCompanyPack(
        {
          company: parsedMeta.data.company,
          title,
          description: parsedMeta.data.description,
          role: parsedMeta.data.role,
          timeframe: parsedMeta.data.timeframe,
          difficulty: parsedMeta.data.difficulty,
          questionCount: parsedMeta.data.questionCount,
          fileName: uploaded.name,
          fileKey: uploaded.key,
          uploadId: uploaded.uploadId,
          fileUrl: uploaded.ufsUrl,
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

adminCompanyPacksRouter.patch(
  '/:id',
  validateBody(updateCompanyPackSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await updateAdminCompanyPack(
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

adminCompanyPacksRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await deleteAdminCompanyPack(paramUuid(req.params.id), req.user!.id, req.ip);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
