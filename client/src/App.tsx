import { SeoHead } from './components/seo/SeoHead';
import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, matchPath, useLocation } from 'react-router-dom';
import { PandaMascot } from './components/panda';
import { ConsentBanner } from './components/privacy/ConsentBanner';
import { useAuth } from './hooks/useAuth';
import { useClerkConfig } from './hooks/useClerkConfig';

const StudyPlannerPage = lazy(() => import('./pages/StudyPlannerPage').then((m) => ({ default: m.StudyPlannerPage })));

const AppShell = lazy(() =>
  import('./components/layout/AppShell').then((m) => ({ default: m.AppShell })),
);
const AdminLayout = lazy(() =>
  import('./components/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })),
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const DocsPage = lazy(() => import('./pages/DocsPage').then((m) => ({ default: m.DocsPage })));
const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const SsoCallbackPage = lazy(() =>
  import('./pages/SsoCallbackPage').then((m) => ({ default: m.SsoCallbackPage })),
);
const VerifyClerkPage = lazy(() =>
  import('./pages/VerifyClerkPage').then((m) => ({ default: m.VerifyClerkPage })),
);
const OnboardingPage = lazy(() =>
  import('./pages/OnboardingPage').then((m) => ({ default: m.OnboardingPage })),
);
const RoadmapsPage = lazy(() =>
  import('./pages/RoadmapsPage').then((m) => ({ default: m.RoadmapsPage })),
);

const AdminAIMonitorPage = lazy(() =>
  import('./pages/admin/AdminAIMonitorPage').then((m) => ({ default: m.AdminAIMonitorPage })),
);
const AdminAnalyticsPage = lazy(() =>
  import('./pages/admin/AdminAnalyticsPage').then((m) => ({ default: m.AdminAnalyticsPage })),
);
const AdminOverviewPage = lazy(() =>
  import('./pages/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage })),
);
const AdminNotesPage = lazy(() =>
  import('./pages/admin/AdminNotesPage').then((m) => ({ default: m.AdminNotesPage })),
);
const AdminCompanyPacksPage = lazy(() =>
  import('./pages/admin/AdminCompanyPacksPage').then((m) => ({
    default: m.AdminCompanyPacksPage,
  })),
);
const AdminPrivacyPage = lazy(() =>
  import('./pages/admin/AdminPrivacyPage').then((m) => ({ default: m.AdminPrivacyPage })),
);
const AdminResourcesPage = lazy(() =>
  import('./pages/admin/AdminResourcesPage').then((m) => ({ default: m.AdminResourcesPage })),
);
const AdminRoadmapsPage = lazy(() =>
  import('./pages/admin/AdminRoadmapsPage').then((m) => ({ default: m.AdminRoadmapsPage })),
);
const AdminSecurityPage = lazy(() =>
  import('./pages/admin/AdminSecurityPage').then((m) => ({ default: m.AdminSecurityPage })),
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage })),
);
const AdminUsersPage = lazy(() =>
  import('./pages/admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })),
);
const UnauthorizedPage = lazy(() =>
  import('./pages/admin/UnauthorizedPage').then((m) => ({ default: m.UnauthorizedPage })),
);
const AiWorkspacePage = lazy(() =>
  import('./pages/AiWorkspacePage').then((m) => ({ default: m.AiWorkspacePage })),
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })),
);
const BambooRunPage = lazy(() =>
  import('./pages/BambooRunPage').then((m) => ({ default: m.BambooRunPage })),
);
const GardenPage = lazy(() =>
  import('./pages/GardenPage').then((m) => ({ default: m.GardenPage })),
);
const ExploreRoadmapsPage = lazy(() =>
  import('./pages/ExploreRoadmapsPage').then((m) => ({ default: m.ExploreRoadmapsPage })),
);
const DsaVisualizerPage = lazy(() =>
  import('./pages/DsaVisualizerPage').then((m) => ({ default: m.DsaVisualizerPage })),
);
const ImportRoadmapPage = lazy(() =>
  import('./pages/ImportRoadmapPage').then((m) => ({ default: m.ImportRoadmapPage })),
);
const LeaderboardPage = lazy(() =>
  import('./pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const NotesPage = lazy(() =>
  import('./pages/NotesPage').then((m) => ({ default: m.NotesPage })),
);
const CompanyPacksPage = lazy(() =>
  import('./pages/CompanyPacksPage').then((m) => ({ default: m.CompanyPacksPage })),
);
const JobsPage = lazy(() =>
  import('./pages/JobsPage').then((m) => ({ default: m.JobsPage })),
);
const PlansPage = lazy(() => import('./pages/PlansPage').then((m) => ({ default: m.PlansPage })));
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })),
);
const PublicRoadmapChartPage = lazy(() =>
  import('./pages/PublicRoadmapChartPage').then((m) => ({ default: m.PublicRoadmapChartPage })),
);
const ResourcesPage = lazy(() =>
  import('./pages/ResourcesPage').then((m) => ({ default: m.ResourcesPage })),
);
const RoadmapDetailPage = lazy(() =>
  import('./pages/RoadmapDetailPage').then((m) => ({ default: m.RoadmapDetailPage })),
);
const RoadmapEditorPage = lazy(() =>
  import('./pages/RoadmapEditorPage').then((m) => ({ default: m.RoadmapEditorPage })),
);
const ShareProgressCardPage = lazy(() =>
  import('./pages/ShareProgressCardPage').then((m) => ({ default: m.ShareProgressCardPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const VisualRoadmapBuilderPage = lazy(() =>
  import('./pages/VisualRoadmapBuilderPage').then((m) => ({
    default: m.VisualRoadmapBuilderPage,
  })),
);

function FullScreenLoader() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--rc-bg)]">
      <div
        role="status"
        aria-label="Loading page"
        className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--rc-primary)] border-t-transparent"
      />
    </main>
  );
}

function AuthUnavailableScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--rc-bg)] p-6 text-center">
      <div className="max-w-md space-y-4 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-elevated">
        <h1 className="font-display text-lg font-bold text-[var(--rc-text)]">
          Could not verify your session
        </h1>
        <p className="text-sm text-[var(--rc-text-secondary)]">{message}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg bg-[var(--rc-button)] px-4 py-2 text-sm font-semibold text-[var(--rc-button-text)] transition-colors hover:bg-[var(--rc-button-hover)]"
          >
            Retry
          </button>
        </div>
      </div>
    </main>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, authError, refreshUser } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (authError) {
    return <AuthUnavailableScreen message={authError} onRetry={() => void refreshUser()} />;
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, authError, refreshUser } = useAuth();
  const { ready, restrictedPasswordLogin } = useClerkConfig();
  if (loading || (!ready && !restrictedPasswordLogin)) return <FullScreenLoader />;
  if (authError) {
    return <AuthUnavailableScreen message={authError} onRetry={() => void refreshUser()} />;
  }
  if (!user) return restrictedPasswordLogin ? <LoginPage adminEntry /> : <Navigate to="/login" replace />;
  if (user.role !== 'ADMIN') return <UnauthorizedPage />;
  return <>{children}</>;
}

function PublicAuthRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (user) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function NotesSubjectRedirect() {
  const { pathname } = useLocation();
  const suffix = pathname.replace(/^\/notes/, '');
  return <Navigate to={`/study-material${suffix}`} replace />;
}

function NotesRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <NotesPage standalone />;
  return <AppShell />;
}

function CompanyPacksRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <CompanyPacksPage standalone />;
  return <AppShell />;
}

function JobsRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <JobsPage standalone />;
  return <AppShell />;
}

function BambooRunRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <BambooRunPage standalone />;
  return <AppShell />;
}

function ExploreRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <ExploreRoadmapsPage standalone />;
  return <AppShell />;
}

function DsaVisualizerRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <DsaVisualizerPage standalone />;
  return <AppShell />;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <main className="flex min-h-dvh flex-col items-center justify-center bg-[var(--rc-bg)] p-6 text-center">
          <div className="max-w-md rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-surface)] p-6 shadow-elevated">
            <h1 className="font-display text-lg font-bold text-[var(--rc-text)]">
              Something went wrong rendering this page
            </h1>
            <p className="mt-2 rounded-lg border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] p-3 text-xs text-[var(--rc-danger-text)]">
              Please reload the page. If the problem continues, contact support.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ error: null });
                window.location.reload();
              }}
              className="mt-4 rounded-lg bg-[var(--rc-button)] px-4 py-2 text-sm font-semibold text-[var(--rc-button-text)] transition-colors hover:bg-[var(--rc-button-hover)]"
            >
              Reload Page
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

const ROUTE_TITLES: Array<{ pattern: string; title: string }> = [
  { pattern: '/', title: 'RoadCode — CS Roadmaps, Notes, DSA Visualizer & AI Planner' },
  { pattern: '/docs', title: 'Documentation — RoadCode Guides & Help' },
  { pattern: '/privacy', title: 'Privacy Notice (DPDP) | RoadCode' },
  { pattern: '/login', title: 'Login · RoadCode' },
  { pattern: '/register', title: 'Register · RoadCode' },
  { pattern: '/dashboard', title: 'Dashboard · RoadCode' },
  { pattern: '/roadmaps', title: 'My Roadmaps · RoadCode' },
  { pattern: '/roadmaps/import', title: 'Import Roadmap · RoadCode' },
  { pattern: '/roadmaps/builder', title: 'Visual Builder · RoadCode' },
  { pattern: '/roadmaps/public/:id', title: 'Public Roadmap · RoadCode' },
  { pattern: '/share/:slug', title: 'Shared Progress Card · RoadCode' },
  { pattern: '/roadmaps/:id/builder', title: 'Visual Builder · RoadCode' },
  { pattern: '/roadmaps/:id/edit', title: 'Edit Roadmap · RoadCode' },
  { pattern: '/roadmaps/:id', title: 'Roadmap · RoadCode' },
  { pattern: '/explore', title: 'Explore CS, DSA, COA & Tech Roadmaps | RoadCode' },
  { pattern: '/ai', title: 'Zuno AI · RoadCode' },
  { pattern: '/analytics', title: 'Progress Analytics · RoadCode' },
  { pattern: '/leaderboard', title: 'Leaderboard · RoadCode' },
  { pattern: '/study-material', title: 'Study Material — CS PDFs & Excel DSA Sheets | RoadCode' },
  { pattern: '/study-material/:subject', title: 'Study Material · RoadCode' },
  { pattern: '/notes', title: 'Study Material — CS PDFs & Excel DSA Sheets | RoadCode' },
  { pattern: '/company-packs', title: 'Company Packs — Interview Question PDFs | RoadCode' },
  { pattern: '/company-packs/:company', title: 'Company Packs — Interview Question PDFs | RoadCode' },
  { pattern: '/jobs', title: 'Latest Tech Jobs — Software & AI Roles | RoadCode' },
  { pattern: '/bamboo-run', title: 'Bamboo Run · RoadCode Study Break Game' },
  { pattern: '/garden', title: 'RoadCode Garden 2.0 · 3D Adventure with Zuno' },
  { pattern: '/resources', title: 'Resources · RoadCode' },
  { pattern: '/plans', title: 'Plans · RoadCode' },
  { pattern: '/settings', title: 'Settings · RoadCode' },
  { pattern: '/admin', title: 'Admin Overview · RoadCode' },
  { pattern: '/admin/users', title: 'Admin Users · RoadCode' },
  { pattern: '/admin/roadmaps', title: 'Admin Roadmaps · RoadCode' },
  { pattern: '/admin/notes', title: 'Admin Study Material · RoadCode' },
  { pattern: '/admin/company-packs', title: 'Admin Company Packs · RoadCode' },
  { pattern: '/admin/resources', title: 'Admin Resources · RoadCode' },
  { pattern: '/admin/ai-monitor', title: 'Admin AI Monitor · RoadCode' },
  { pattern: '/admin/analytics', title: 'Admin Analytics · RoadCode' },
  { pattern: '/admin/security', title: 'Admin Security · RoadCode' },
  { pattern: '/admin/privacy', title: 'Admin Privacy · RoadCode' },
  { pattern: '/admin/settings', title: 'Admin Settings · RoadCode' },
];

function PrivateRouteMetadata() {
  const { pathname } = useLocation();
  const privateRoute =
    /^\/(?:admin|dashboard|ai|planner|analytics|leaderboard|resources|plans|settings|share)(?:\/|$)/i.test(pathname) ||
    (/^\/roadmaps(?:\/|$)/i.test(pathname) && !/^\/roadmaps\/public(?:\/|$)/i.test(pathname));
  if (!privateRoute) return null;

  const matched = ROUTE_TITLES.find((entry) => matchPath({ path: entry.pattern, end: true }, pathname));
  return (
    <SeoHead
      title={matched?.title ?? 'RoadCode'}
      description="Your RoadCode workspace."
      canonicalPath={pathname}
      noindex
    />
  );
}

export function App() {
  return (
    <AppErrorBoundary>
      <PrivateRouteMetadata />
      <ConsentBanner />
      <Suspense fallback={<FullScreenLoader />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/roadmaps/public/:id" element={<PublicRoadmapChartPage />} />
          <Route path="/share/:slug" element={<ShareProgressCardPage />} />
          <Route element={<NotesRoute />}>
            <Route path="/study-material" element={<NotesPage />} />
            <Route path="/study-material/:subject" element={<NotesPage />} />
          </Route>
          <Route path="/notes" element={<Navigate to="/study-material" replace />} />
          <Route path="/notes/:subject" element={<NotesSubjectRedirect />} />
          <Route element={<CompanyPacksRoute />}>
            <Route path="/company-packs" element={<CompanyPacksPage />} />
            <Route path="/company-packs/:company" element={<CompanyPacksPage />} />
          </Route>
          <Route element={<JobsRoute />}>
            <Route path="/jobs" element={<JobsPage />} />
          </Route>
          <Route element={<BambooRunRoute />}>
            <Route path="/bamboo-run" element={<BambooRunPage />} />
          </Route>
          <Route path="/garden" element={<GardenPage />} />
          <Route element={<ExploreRoute />}>
            <Route path="/explore" element={<ExploreRoadmapsPage />} />
          </Route>
          <Route element={<DsaVisualizerRoute />}>
            <Route path="/dsa-visualizer" element={<DsaVisualizerPage />} />
          </Route>
          <Route
            path="/register"
            element={
              <PublicAuthRoute>
                <RegisterPage />
              </PublicAuthRoute>
            }
          />
          <Route
            path="/login"
            element={
              <PublicAuthRoute>
                <LoginPage />
              </PublicAuthRoute>
            }
          />
          <Route path="/sso-callback" element={<SsoCallbackPage />} />
          <Route path="/verify-clerk" element={<VerifyClerkPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />

          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/roadmaps" element={<RoadmapsPage />} />
            <Route path="/roadmaps/import" element={<ImportRoadmapPage />} />
            <Route path="/roadmaps/builder" element={<VisualRoadmapBuilderPage />} />
            <Route path="/roadmaps/:id" element={<RoadmapDetailPage />} />
            <Route path="/roadmaps/:id/builder" element={<VisualRoadmapBuilderPage />} />
            <Route path="/roadmaps/:id/edit" element={<RoadmapEditorPage />} />
            <Route path="/ai" element={<AiWorkspacePage />} />
            <Route path="/planner" element={<StudyPlannerPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="/resources" element={<ResourcesPage />} />
            <Route path="/plans" element={<PlansPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>

          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminLayout />
              </AdminRoute>
            }
          >
            <Route index element={<AdminOverviewPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="roadmaps" element={<AdminRoadmapsPage />} />
            <Route path="notes" element={<AdminNotesPage />} />
            <Route path="company-packs" element={<AdminCompanyPacksPage />} />
            <Route path="resources" element={<AdminResourcesPage />} />
            <Route path="ai-monitor" element={<AdminAIMonitorPage />} />
            <Route path="analytics" element={<AdminAnalyticsPage />} />
            <Route path="security" element={<AdminSecurityPage />} />
            <Route path="privacy" element={<AdminPrivacyPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
      <PandaMascot />
    </AppErrorBoundary>
  );
}

export default App;
