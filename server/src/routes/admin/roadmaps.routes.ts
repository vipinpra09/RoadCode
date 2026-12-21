import {
  addAdminRoadmapResourceSchema,
  adminAiApplyRoadmapEditSchema,
  adminAiEditRoadmapSchema,
  adminAiGenerateRoadmapSchema,
  adminAiSaveRoadmapSchema,
  createAdminRoadmapSchema,
  IMPORT_MAX_FILE_SIZE_BYTES,
  moderateRoadmapSchema,
  updateAdminRoadmapSchema,
} from '@roadcode/shared';
import { Router } from 'express';
import multer from 'multer';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { paramUuid, validateBody } from '../../middleware/validate.js';
import { importRateLimiter } from '../../middleware/rateLimit.js';
import { extractDocumentContent } from '../../services/documentExtractor.service.js';
import { AppError } from '../../utils/errors.js';
import {
  addAdminRoadmapResource,
  applyAdminRoadmapAiEdit,
  createAdminRoadmap,
  deleteAdminRoadmapResource,
  generateAdminRoadmapWithAi,
  getAdminRoadmapDetail,
  listAdminRoadmaps,
  moderateAdminRoadmap,
  proposeAdminRoadmapEditWithAi,
  saveAdminAiRoadmap,
  updateAdminRoadmap,
} from '../../services/admin/roadmaps.service.js';

export const adminRoadmapsRouter = Router();
const roadmapAiUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: IMPORT_MAX_FILE_SIZE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    const extension = file.originalname.toLowerCase().split('.').pop();
    if (extension !== 'pdf' && extension !== 'docx') {
      callback(new AppError('Upload a PDF or DOCX file.', 400, 'UNSUPPORTED_FILE_TYPE'));
      return;
    }
    callback(null, true);
  },
});

adminRoadmapsRouter.post('/ai/extract', importRateLimiter, (req, res, next) => {
  roadmapAiUpload.single('file')(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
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
      next(err);
      return;
    }
    if (!req.file) {
      next(new AppError('Select a PDF or DOCX file to extract.', 400, 'FILE_REQUIRED'));
      return;
    }
    try {
      const extracted = await extractDocumentContent(req.file.buffer, req.file.originalname);
      res.json({ success: true, data: { text: extracted.normalizedText } });
    } catch (extractError) {
      next(extractError);
    }
  });
});

adminRoadmapsRouter.get('/', async (req, res, next) => {
  try {
    const data = await listAdminRoadmaps({
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      visibility: typeof req.query.visibility === 'string' ? req.query.visibility : undefined,
      moderationStatus:
        typeof req.query.moderationStatus === 'string' ? req.query.moderationStatus : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRoadmapsRouter.post(
  '/ai/generate',
  validateBody(adminAiGenerateRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await generateAdminRoadmapWithAi(req.user!.id, req.body);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminRoadmapsRouter.post(
  '/ai/save',
  validateBody(adminAiSaveRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await saveAdminAiRoadmap(req.user!.id, req.body, req.ip);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminRoadmapsRouter.post(
  '/:id/ai-edit',
  validateBody(adminAiEditRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await proposeAdminRoadmapEditWithAi(
        paramUuid(req.params.id),
        req.user!.id,
        req.body,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminRoadmapsRouter.put(
  '/:id/ai-edit',
  validateBody(adminAiApplyRoadmapEditSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await applyAdminRoadmapAiEdit(
        paramUuid(req.params.id),
        req.user!.id,
        req.body.proposedRoadmap,
        req.ip,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminRoadmapsRouter.get('/:id', async (req, res, next) => {
  try {
    const data = await getAdminRoadmapDetail(paramUuid(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRoadmapsRouter.put(
  '/:id',
  validateBody(updateAdminRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await updateAdminRoadmap(
        paramUuid(req.params.id),
        req.user!.id,
        req.body,
        req.ip,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminRoadmapsRouter.post(
  '/',
  validateBody(createAdminRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await createAdminRoadmap(req.body, req.user!.id, req.ip);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminRoadmapsRouter.patch(
  '/:id/moderation',
  validateBody(moderateRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await moderateAdminRoadmap(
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

adminRoadmapsRouter.post(
  '/:id/resources',
  validateBody(addAdminRoadmapResourceSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await addAdminRoadmapResource(
        paramUuid(req.params.id),
        req.user!.id,
        req.body,
        req.ip,
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminRoadmapsRouter.delete(
  '/:id/resources/:resourceId',
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await deleteAdminRoadmapResource(
        paramUuid(req.params.id),
        paramUuid(req.params.resourceId),
        req.user!.id,
        req.ip,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);
