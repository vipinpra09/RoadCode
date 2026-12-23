import { Router } from 'express';
import { requireCsrf } from '../../middleware/csrf.js';
import { authenticateUser, requireAdmin } from '../../middleware/requireAdmin.js';
import { adminAiMonitorRouter } from './ai-monitor.routes.js';
import { adminAnalyticsRouter } from './analytics.routes.js';
import { adminAuditRouter } from './audit.routes.js';
import { adminDashboardRouter } from './dashboard.routes.js';
import { adminCompanyPacksRouter } from './companyPacks.routes.js';
import { adminNotesRouter } from './notes.routes.js';
import { adminPrivacyRouter } from './privacy.routes.js';
import { adminResourcesRouter } from './resources.routes.js';
import { adminRoadmapsRouter } from './roadmaps.routes.js';
import { adminSettingsRouter } from './settings.routes.js';
import { adminUsersRouter } from './users.routes.js';

export const adminRouter = Router();

// Every admin endpoint requires authenticated session, ADMIN role, and CSRF protection on mutations.
adminRouter.use(authenticateUser, requireAdmin, requireCsrf);

adminRouter.use('/dashboard', adminDashboardRouter);
adminRouter.use('/users', adminUsersRouter);
adminRouter.use('/roadmaps', adminRoadmapsRouter);
adminRouter.use('/resources', adminResourcesRouter);
adminRouter.use('/notes', adminNotesRouter);
adminRouter.use('/company-packs', adminCompanyPacksRouter);
adminRouter.use('/ai-monitor', adminAiMonitorRouter);
adminRouter.use('/analytics', adminAnalyticsRouter);
adminRouter.use('/audit-logs', adminAuditRouter);
adminRouter.use('/privacy', adminPrivacyRouter);
adminRouter.use('/settings', adminSettingsRouter);
