import path from 'node:path';
import {
  ATTACHMENT_ALLOWED_EXTENSIONS,
  ATTACHMENT_MAX_FILE_SIZE_BYTES,
  createRoadmapFromGraphSchema,
  createRoadmapSchema,
  createSectionSchema,
  roadmapFeedbackInputSchema,
  toggleShareCardSchema,
  updateRoadmapGraphSchema,
  updateRoadmapSchema,
} from '@roadcode/shared';
import { Router, type NextFunction, type Response } from 'express';
import multer from 'multer';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { paramUuid, validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';
import {
  buildContentDisposition,
  deleteRoadmapAttachment,
  getRoadmapAttachmentFile,
  listRoadmapAttachments,
  uploadRoadmapAttachment,
} from '../services/roadmapAttachment.service.js';
import {
  listRoadmapFeedback,
  syncRoadmapFromUpstream,
  toggleRoadmapBookmark,
  toggleRoadmapLike,
  upsertRoadmapFeedback,
} from '../services/roadmapCommunity.service.js';
import {
  getShareProgressCardBySlug,
  renderShareProgressBadgeSvg,
  toggleRoadmapShareCard,
} from '../services/roadmapShare.service.js';
import {
  clonePublicRoadmap,
  createRoadmap,
  createRoadmapFromGraph,
  createSection,
  deleteRoadmap,
  exportRoadmapData,
  getRoadmapById,
  listRoadmaps,
  updateRoadmap,
  updateRoadmapGraph,
} from '../services/roadmap.service.js';

const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: ATTACHMENT_MAX_FILE_SIZE_BYTES - 1,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (
      !ATTACHMENT_ALLOWED_EXTENSIONS.includes(
        ext as (typeof ATTACHMENT_ALLOWED_EXTENSIONS)[number],
      )
    ) {
      cb(
        new AppError(
          'Unsupported file format. Sheets can be uploaded in .xlsx format only.',
          400,
          'UNSUPPORTED_FILE_TYPE',
        ),
      );
      return;
    }
    cb(null, true);
  },
});

function handleAttachmentUpload(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  attachmentUpload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(
          new AppError(
            `File is too large. Each attachment must be ${Math.round(
              ATTACHMENT_MAX_FILE_SIZE_BYTES / (1024 * 1024),
            )} MB or smaller.`,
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

function sendAttachmentResponse(
  res: Response,
  file: {
    fileName: string;
    fileType: 'pdf' | 'xlsx';
    mimeType: string;
    sizeBytes: number;
    data: Buffer;
    isPublic: boolean;
  },
  inlineRequested: boolean,
) {
  const mode: 'inline' | 'attachment' =
    inlineRequested && file.fileType === 'pdf' ? 'inline' : 'attachment';
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Length', String(file.data.length));
  res.setHeader('Content-Disposition', buildContentDisposition(file.fileName, mode));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Cache-Control',
    file.isPublic ? 'public, max-age=300' : 'private, max-age=300',
  );
  if (mode === 'inline') {
    // Allow same-origin iframe preview beside the roadmap card for PDFs
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'self'; object-src 'self'",
    );
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  }
  res.send(file.data);
}

export const roadmapRouter = Router();

// Public unauthenticated catalog for Landing Page & preview discovery
roadmapRouter.get('/public', async (req, res, next) => {
  try {
    const data = await listRoadmaps('', {
      scope: 'public',
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 50,
    });
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// Public unauthenticated single-roadmap detail for visual chart preview
roadmapRouter.get('/public/:id', async (req, res, next) => {
  try {
    const roadmap = await getRoadmapById(paramUuid(req.params.id), '');
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
    res.json({ success: true, data: roadmap });
  } catch (err) {
    next(err);
  }
});

// Public unauthenticated attachment listing & download for public roadmaps
roadmapRouter.get('/public/:id/attachments', async (req, res, next) => {
  try {
    const attachments = await listRoadmapAttachments(paramUuid(req.params.id), '');
    res.json({ success: true, data: attachments });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.get('/public/:id/attachments/:attachmentId/download', async (req, res, next) => {
  try {
    const file = await getRoadmapAttachmentFile(
      paramUuid(req.params.id),
      paramUuid(req.params.attachmentId),
      '',
    );
    sendAttachmentResponse(res, file, req.query.inline === '1');
  } catch (err) {
    next(err);
  }
});

// Public community feedback listing for public roadmaps
roadmapRouter.get('/public/:id/feedback', async (req, res, next) => {
  try {
    const data = await listRoadmapFeedback(paramUuid(req.params.id), '');
    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30');
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// Public shareable progress snapshot & SVG badge
roadmapRouter.get('/share/:slug/badge.svg', async (req, res, next) => {
  try {
    const card = await getShareProgressCardBySlug(String(req.params.slug || ''));
    const svg = renderShareProgressBadgeSvg(card);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    );
    res.send(svg);
  } catch (err) {
    next(err);
  }
});

roadmapRouter.get('/share/:slug', async (req, res, next) => {
  try {
    const card = await getShareProgressCardBySlug(String(req.params.slug || ''));
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60');
    res.json({ success: true, data: card });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.use(requireAuth, requireCsrf);

roadmapRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await listRoadmaps(req.user!.id, {
      scope: req.query.scope === 'public' ? 'public' : 'mine',
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.post(
  '/',
  validateBody(createRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const roadmap = await createRoadmap(req.user!.id, req.body);
      res.status(201).json({ success: true, data: roadmap });
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.post(
  '/from-graph',
  validateBody(createRoadmapFromGraphSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const roadmap = await createRoadmapFromGraph(req.user!.id, req.body);
      res.status(201).json({ success: true, data: roadmap });
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.put(
  '/:id/graph',
  validateBody(updateRoadmapGraphSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const roadmap = await updateRoadmapGraph(
        paramUuid(req.params.id),
        req.user!.id,
        req.body,
      );
      res.json({ success: true, data: roadmap });
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.get('/:id/attachments', async (req: AuthenticatedRequest, res, next) => {
  try {
    const attachments = await listRoadmapAttachments(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: attachments });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.post(
  '/:id/attachments',
  handleAttachmentUpload,
  async (req: AuthenticatedRequest, res, next) => {
    const uploadedFile = req.file;
    if (!uploadedFile) {
      next(new AppError('Please select a PDF or XLSX file to attach.', 400, 'FILE_REQUIRED'));
      return;
    }
    try {
      const attachment = await uploadRoadmapAttachment(paramUuid(req.params.id), req.user!.id, {
        buffer: uploadedFile.buffer,
        originalname: uploadedFile.originalname,
      });
      res.status(201).json({ success: true, data: attachment });
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.get(
  '/:id/attachments/:attachmentId/download',
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const file = await getRoadmapAttachmentFile(
        paramUuid(req.params.id),
        paramUuid(req.params.attachmentId),
        req.user!.id,
      );
      sendAttachmentResponse(res, file, req.query.inline === '1');
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.delete(
  '/:id/attachments/:attachmentId',
  async (req: AuthenticatedRequest, res, next) => {
    try {
      await deleteRoadmapAttachment(
        paramUuid(req.params.id),
        paramUuid(req.params.attachmentId),
        req.user!.id,
      );
      res.json({ success: true, data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.get('/:id/export', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await exportRoadmapData(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.get('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const roadmap = await getRoadmapById(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: roadmap });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.put(
  '/:id',
  validateBody(updateRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const roadmap = await updateRoadmap(paramUuid(req.params.id), req.user!.id, req.body);
      res.json({ success: true, data: roadmap });
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    await deleteRoadmap(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.post('/:id/clone', async (req: AuthenticatedRequest, res, next) => {
  try {
    const cloned = await clonePublicRoadmap(paramUuid(req.params.id), req.user!.id);
    res.status(201).json({ success: true, data: cloned });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.post('/:id/like', async (req: AuthenticatedRequest, res, next) => {
  try {
    const summary = await toggleRoadmapLike(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.post('/:id/bookmark', async (req: AuthenticatedRequest, res, next) => {
  try {
    const summary = await toggleRoadmapBookmark(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.get('/:id/feedback', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await listRoadmapFeedback(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.put(
  '/:id/feedback',
  validateBody(roadmapFeedbackInputSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await upsertRoadmapFeedback(paramUuid(req.params.id), req.user!.id, req.body);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.post('/:id/sync-upstream', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await syncRoadmapFromUpstream(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.post(
  '/:id/share-card',
  validateBody(toggleShareCardSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await toggleRoadmapShareCard(
        paramUuid(req.params.id),
        req.user!.id,
        req.body.enabled,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.post(
  '/:id/sections',
  validateBody(createSectionSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const section = await createSection(paramUuid(req.params.id), req.user!.id, req.body);
      res.status(201).json({ success: true, data: section });
    } catch (err) {
      next(err);
    }
  },
);
