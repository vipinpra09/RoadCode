import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ConsentBanner } from './components/privacy/ConsentBanner';
import { useAuth } from './hooks/useAuth';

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
const ExploreRoadmapsPage = lazy(() =>
  import('./pages/ExploreRoadmapsPage').then((m) => ({ default: m.ExploreRoadmapsPage })),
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
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const StudyPlannerPage = lazy(() =>
  import('./pages/StudyPlannerPage').then((m) => ({ default: m.StudyPlannerPage })),
);
const VisualRoadmapBuilderPage = lazy(() =>
  import('./pages/VisualRoadmapBuilderPage').then((m) => ({
    default: m.VisualRoadmapBuilderPage,
  })),
);

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
      <div className="h-9 w-9 animate-spin rounded-full border-3 border-blue-600 border-t-transparent" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'ADMIN') return <UnauthorizedPage />;
  return <>{children}</>;
}

function PublicAuthRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (user) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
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
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F9FC] p-6 text-center dark:bg-[#060A14]">
          <div className="max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-elevated dark:border-red-500/30 dark:bg-[#0F172A]">
            <h2 className="font-display text-lg font-bold text-navy-900 dark:text-white">
              Something went wrong rendering this page
            </h2>
            <p className="mt-2 rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/50 dark:text-red-300">
              Please reload the page. If the problem continues, contact support.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ error: null });
                window.location.reload();
              }}
              className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <AppErrorBoundary>
      <Suspense fallback={<FullScreenLoader />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/roadmaps/public/:id" element={<PublicRoadmapChartPage />} />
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
            <Route path="/explore" element={<ExploreRoadmapsPage />} />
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
      <ConsentBanner />
    </AppErrorBoundary>
  );
}

export default App;
