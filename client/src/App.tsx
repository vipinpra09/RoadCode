import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { useAuth } from './hooks/useAuth';
import { AiWorkspacePage } from './pages/AiWorkspacePage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExploreRoadmapsPage } from './pages/ExploreRoadmapsPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { PublicRoadmapChartPage } from './pages/PublicRoadmapChartPage';
import { RegisterPage } from './pages/RegisterPage';
import { ConsentBanner } from './components/privacy/ConsentBanner';
import { ResourcesPage } from './pages/ResourcesPage';
import { RoadmapDetailPage } from './pages/RoadmapDetailPage';
import { RoadmapEditorPage } from './pages/RoadmapEditorPage';
import { RoadmapsPage } from './pages/RoadmapsPage';
import { SettingsPage } from './pages/SettingsPage';
import { StudyPlannerPage } from './pages/StudyPlannerPage';
import { VisualRoadmapBuilderPage } from './pages/VisualRoadmapBuilderPage';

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
            <p className="mt-2 rounded-lg bg-red-50 p-3 font-mono text-xs text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {this.state.error.message}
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
      <Routes>
      <Route path="/" element={<LandingPage />} />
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
        <Route path="/roadmaps/builder" element={<VisualRoadmapBuilderPage />} />
        <Route path="/roadmaps/:id" element={<RoadmapDetailPage />} />
        <Route path="/roadmaps/:id/builder" element={<VisualRoadmapBuilderPage />} />
        <Route path="/roadmaps/:id/edit" element={<RoadmapEditorPage />} />
        <Route path="/explore" element={<ExploreRoadmapsPage />} />
        <Route path="/ai" element={<AiWorkspacePage />} />
        <Route path="/planner" element={<StudyPlannerPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/resources" element={<ResourcesPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    <ConsentBanner />
    </AppErrorBoundary>
  );
}

export default App;
