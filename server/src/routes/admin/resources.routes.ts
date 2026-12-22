import path from 'node:path';
import {
  bulkDeleteAdminResourcesSchema,
  createAdminResourceSchema,
  moderateResourceSchema,
  NOTE_PDF_MAX_FILE_SIZE_BYTES,
  updateAdminResourceSchema,
} from '@roadcode/shared';
import { Router, type NextFunction, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { paramUuid, validateBody } from '../../middleware/validate.js';
import { AppError } from '../../utils/errors.js';
import {
  bulkDeleteAdminResources,
  createAdminResource,
  deleteAdminResource,
  listAdminResources,
  moderateAdminResource,
  updateAdminResource,
} from '../../services/admin/resources.service.js';
import {
  deleteUploadThingFileByUrl,
  isUploadThingConfigured,
  uploadPublicPdfToUploadThing,
} from '../../services/uploadthing.service.js';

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

const uploadPdfMetaSchema = z.object({
  title: z.string().trim().max(200).optional(),
  description: z.string().trim().max(10000).optional().default(''),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).optional().default('PUBLIC'),
  verified: z.preprocess(
    (val) => (val === 'false' ? false : val === 'true' ? true : val),
    z.boolean().optional().default(true),
  ),
  roadmapId: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val ? val : null))
    .pipe(z.string().uuid().nullable()),
});

export const adminResourcesRouter = Router();

adminResourcesRouter.get('/uploadthing-status', (_req, res) => {
  res.json({
    success: true,
    data: {
      configured: isUploadThingConfigured(),
      maxFileSizeBytes: NOTE_PDF_MAX_FILE_SIZE_BYTES,
    },
  });
});

adminResourcesRouter.post(
  '/upload-pdf',
  handlePdfUpload,
  async (req: AuthenticatedRequest, res, next) => {
    const file = req.file;
    if (!file) {
      next(new AppError('Please select a PDF file to upload.', 400, 'FILE_REQUIRED'));
      return;
    }

    const parsedMeta = uploadPdfMetaSchema.safeParse(req.body ?? {});
    if (!parsedMeta.success) {
      next(
        new AppError(
          parsedMeta.error.issues[0]?.message || 'Invalid upload metadata.',
          400,
          'VALIDATION_ERROR',
          parsedMeta.error.flatten(),
        ),
      );
      return;
    }

    let uploadedUrl: string | null = null;
    try {
      const uploaded = await uploadPublicPdfToUploadThing({
        buffer: file.buffer,
        originalFilename: file.originalname,
      });
      uploadedUrl = uploaded.ufsUrl;

      const defaultTitle = uploaded.name.replace(/\.pdf$/i, '').trim() || 'PDF Note';
      const title = parsedMeta.data.title?.trim() || defaultTitle;
      const sizeKb = Math.max(1, Math.round(uploaded.size / 1024));
      const sizeLabel = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;
      const description =
        parsedMeta.data.description?.trim() || `Downloadable PDF note (${sizeLabel}).`;

      const created = await createAdminResource(
        {
          title,
          url: uploaded.ufsUrl,
          description,
          type: 'DOCUMENTATION',
          visibility: parsedMeta.data.visibility,
          verified: parsedMeta.data.verified,
          roadmapId: parsedMeta.data.roadmapId,
        },
        req.user!.id,
        req.ip,
      );

      res.status(201).json({
        success: true,
        data: {
          ...created,
          fileName: uploaded.name,
          fileKey: uploaded.key,
          sizeBytes: uploaded.size,
        },
      });
    } catch (err) {
      if (uploadedUrl) {
        await deleteUploadThingFileByUrl(uploadedUrl);
      }
      next(err);
    }
  },
);

adminResourcesRouter.get('/', async (req, res, next) => {
  try {
    const data = await listAdminResources({
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      type: typeof req.query.type === 'string' ? req.query.type : undefined,
      visibility: typeof req.query.visibility === 'string' ? req.query.visibility : undefined,
      moderationStatus:
        typeof req.query.moderationStatus === 'string' ? req.query.moderationStatus : undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminResourcesRouter.post(
  '/',
  validateBody(createAdminResourceSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await createAdminResource(req.body, req.user!.id, req.ip);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminResourcesRouter.patch(
  '/:id',
  validateBody(updateAdminResourceSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await updateAdminResource(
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

adminResourcesRouter.patch(
  '/:id/moderation',
  validateBody(moderateResourceSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await moderateAdminResource(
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

adminResourcesRouter.post(
  '/bulk-delete',
  validateBody(bulkDeleteAdminResourcesSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await bulkDeleteAdminResources(req.body.ids, req.user!.id, req.ip);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminResourcesRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await deleteAdminResource(paramUuid(req.params.id), req.user!.id, req.ip);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
