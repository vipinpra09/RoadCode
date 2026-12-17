import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  confirmImportedRoadmapSchema,
  IMPORT_ALLOWED_EXTENSIONS,
  IMPORT_MAX_FILE_SIZE_BYTES,
} from '@zuno/shared';
import { Router, type NextFunction, type Response } from 'express';
import multer from 'multer';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { importRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';

const TEMP_IMPORT_DIR = path.join(os.tmpdir(), 'zuno-roadmap-imports');

const storage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    try {
      await fs.mkdir(TEMP_IMPORT_DIR, { recursive: true });
      cb(null, TEMP_IMPORT_DIR);
    } catch (err) {
      cb(err as Error, TEMP_IMPORT_DIR);
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = IMPORT_ALLOWED_EXTENSIONS.includes(ext as '.pdf' | '.docx') ? ext : '.bin';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: IMPORT_MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!IMPORT_ALLOWED_EXTENSIONS.includes(ext as '.pdf' | '.docx')) {
      cb(
        new AppError(
          'Unsupported file format. Please upload a .pdf or .docx file.',
          400,
          'UNSUPPORTED_FILE_TYPE',
        ),
      );
      return;
    }
    cb(null, true);
  },
});

function handleSingleFileUpload(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(
          new AppError(
            `File is too large. Maximum allowed size is ${Math.round(
              IMPORT_MAX_FILE_SIZE_BYTES / (1024 * 1024),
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

export const roadmapImportRouter = Router();

roadmapImportRouter.use(requireAuth, requireCsrf);

roadmapImportRouter.get('/status', async (req: AuthenticatedRequest, res, next) => {
  try {
    const { getMonthlyImportUsage } = await import('../services/roadmapImport.service.js');
    const data = await getMonthlyImportUsage(req.user!.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

roadmapImportRouter.post(
  '/preview',
  importRateLimiter,
  handleSingleFileUpload,
  async (req: AuthenticatedRequest, res, next) => {
    req.setTimeout?.(90_000);
    const uploadedFile = req.file;
    if (!uploadedFile) {
      next(new AppError('Please select a PDF or DOCX file to import.', 400, 'FILE_REQUIRED'));
      return;
    }

    try {
      const buffer = await fs.readFile(uploadedFile.path);
      const model =
        typeof req.body?.model === 'string' && req.body.model.trim()
          ? req.body.model.trim()
          : undefined;

      const { importRoadmapFromDocument } = await import('../services/roadmapImport.service.js');
      const preview = await importRoadmapFromDocument({
        userId: req.user!.id,
        buffer,
        originalFilename: uploadedFile.originalname,
        model,
      });

      res.json({ success: true, data: preview });
    } catch (err) {
      next(err);
    } finally {
      await fs.unlink(uploadedFile.path).catch(() => undefined);
    }
  },
);

roadmapImportRouter.post(
  '/confirm',
  validateBody(confirmImportedRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { confirmImportedRoadmap } = await import('../services/roadmapImport.service.js');
      const roadmap = await confirmImportedRoadmap(req.user!.id, req.body);
      res.status(201).json({ success: true, data: roadmap });
    } catch (err) {
      next(err);
    }
  },
);
