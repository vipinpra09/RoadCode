import { Router } from 'express';
import { aiRouter } from './ai.routes.js';
import { analyticsRouter } from './analytics.routes.js';
import { authRouter } from './auth.routes.js';
import { healthRouter } from './health.routes.js';
import { integrationsRouter } from './integrations.routes.js';
import { privacyRouter } from './privacy.routes.js';
import { resourceRouter } from './resource.routes.js';
import { roadmapRouter } from './roadmap.routes.js';
import { sectionRouter } from './section.routes.js';
import { settingsRouter } from './settings.routes.js';
import { studyPlansRouter, studySessionsRouter } from './study.routes.js';
import { topicRouter } from './topic.routes.js';

export const apiV1Router = Router();

apiV1Router.use('/health', healthRouter);
apiV1Router.use('/auth', authRouter);
apiV1Router.use('/roadmaps', roadmapRouter);
apiV1Router.use('/sections', sectionRouter);
apiV1Router.use('/topics', topicRouter);
apiV1Router.use('/ai', aiRouter);
apiV1Router.use('/study-sessions', studySessionsRouter);
apiV1Router.use('/study-plans', studyPlansRouter);
apiV1Router.use('/analytics', analyticsRouter);
apiV1Router.use('/resources', resourceRouter);
apiV1Router.use('/users', settingsRouter);
apiV1Router.use('/integrations', integrationsRouter);
apiV1Router.use('/privacy', privacyRouter);
