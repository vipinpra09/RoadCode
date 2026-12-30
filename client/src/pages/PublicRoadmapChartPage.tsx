import { useQuery } from '@tanstack/react-query';
import { publicContentQueryOptions } from '../lib/queryClient';
import { ArrowLeft, GitFork, Lock, Moon, Sun } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { SimpleAnalyticsFooter } from '../components/analytics/SimpleAnalyticsBadge';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { RoadmapVisualizer } from '../components/roadmaps/RoadmapVisualizer';
import {
  YouTubeLearningSection,
  type YouTubeExternalSelection,
} from '../components/roadmaps/YouTubeLearningSection';
import { RoadmapSubjectIllustration } from '../components/roadmaps/RoadmapSubjectIllustration';
import { SeoHead } from '../components/seo/SeoHead';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { SITE_URL } from '../lib/seo';
import { DIFFICULTY_LABELS } from '../lib/utils';
import type { RoadmapFull } from './RoadmapDetailPage';

export function PublicRoadmapChartPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [externalYouTube, setExternalYouTube] = useState<YouTubeExternalSelection | null>(null);

  const handleOpenYouTube = useCallback((url: string, title?: string) => {
    setExternalYouTube({ url, title, nonce: Date.now() });
  }, []);

  const query = useQuery({
    ...publicContentQueryOptions,
    queryKey: ['public-roadmap-detail', id],
    queryFn: () => apiRequest<RoadmapFull>(`/roadmaps/public/${id}`),
    enabled: Boolean(id),
  });

  const roadmap = query.isError ? undefined : query.data;
  const canonicalPath = id ? `/roadmaps/public/${id}` : '/explore';
  const seoTitle = roadmap
    ? `${roadmap.title} (${roadmap.category}) Roadmap | RoadCode`
    : 'Public Learning Roadmap | RoadCode';
  const seoDescription = roadmap?.description?.trim()
    ? `${roadmap.description.trim().slice(0, 155)}`
    : 'Explore this structured computer science and technology learning roadmap on RoadCode.';
  const roadmapJsonLd = useMemo(
    () =>
      roadmap
        ? {
            '@context': 'https://schema.org',
            '@type': 'LearningResource',
            name: roadmap.title,
            description: seoDescription,
            educationalLevel: DIFFICULTY_LABELS[roadmap.difficulty] || roadmap.difficulty,
            learningResourceType: 'Learning Roadmap',
            about: roadmap.category,
            url: `${SITE_URL}${canonicalPath}`,
            isPartOf: {
              '@type': 'WebSite',
              name: 'RoadCode',
              url: `${SITE_URL}/`,
            },
          }
        : undefined,
    [roadmap, seoDescription, canonicalPath],
  );

  const promptAuth = (actionLabel: string) => {
    toast({
      title: `Create a free account to ${actionLabel}`,
      description: 'You are previewing this public visual chart without signing in.',
    });
  };

  return (
    <div className="min-h-screen bg-[var(--rc-bg)] text-[var(--rc-text)]">
      <SeoHead
        title={seoTitle}
        description={seoDescription}
        canonicalPath={canonicalPath}
        noindex={query.isError}
        jsonLd={roadmapJsonLd}
      />
      <header className="sticky top-0 z-40 border-b border-[var(--rc-border)] bg-[var(--rc-bg)]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/" className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]">
              <RoadcodeLogo />
            </Link>
            <Badge variant="slate" className="hidden sm:inline-flex">
              Public Visual Preview
            </Badge>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-xs font-semibold text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
            >
              {isDark ? (
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <Link to="/">
              <Button variant="ghost" size="sm" aria-label="Back to home" className="px-2 sm:px-3">
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back</span>
              </Button>
            </Link>

            {user ? (
              <Link to={`/roadmaps/${id}`}>
                <Button variant="gradient" size="sm">
                  Open in Workspace
                </Button>
              </Link>
            ) : (
              <Link to="/register">
                <Button variant="gradient" size="sm">
                  <Lock className="h-3.5 w-3.5" />
                  Clone Free
                </Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {query.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-[520px] w-full" />
          </div>
        ) : query.isError || !query.data ? (
          <Card>
            <CardContent className="p-8 text-center">
              <h1 className="text-xl font-bold text-[var(--rc-text)]">
                Public roadmap not found
              </h1>
              <p className="mt-2 text-sm text-[var(--rc-text-secondary)]">
                This roadmap may be private or no longer available.
              </p>
              <Button className="mt-4" onClick={() => navigate('/')}>
                Return to Home
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-[var(--rc-shadow)] sm:flex-row sm:items-center">
              <div className="flex items-start gap-4">
                <RoadmapSubjectIllustration
                  category={query.data.category}
                  title={query.data.title}
                  className="hidden sm:flex"
                />
                <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="blue">{query.data.category}</Badge>
                  <Badge variant="slate">
                    {DIFFICULTY_LABELS[query.data.difficulty] || query.data.difficulty}
                  </Badge>
                  <span className="text-xs text-[var(--rc-text-secondary)]">
                    {query.data.sections.length} phases · {query.data.progress.totalTopics} topics
                  </span>
                </div>
                <h1 className="mt-2 font-display text-2xl font-bold text-[var(--rc-text)]">
                  {query.data.title}
                </h1>
                <p className="mt-1 max-w-3xl text-sm text-[var(--rc-text-secondary)]">
                  {query.data.description}
                </p>
                </div>
              </div>
              {!user && (
                <Link to="/register" className="shrink-0">
                  <Button variant="gradient">
                    <GitFork className="h-4 w-4" />
                    Clone & Track Progress
                  </Button>
                </Link>
              )}
            </div>

            <RoadmapVisualizer
              roadmap={query.data}
              onStatusChange={() => promptAuth('track topic status')}
              onToggleSubtopic={() => promptAuth('check off subtopics')}
              onSaveNotes={() => promptAuth('save study notes')}
              onStudyTopic={() => promptAuth('log study sessions')}
              onQuizTopic={() => promptAuth('take AI quizzes')}
              onOpenYouTube={handleOpenYouTube}
            />

            <YouTubeLearningSection
              roadmapId={query.data.id}
              roadmapTitle={query.data.title}
              isOwner={false}
              trackStudyTime={Boolean(user)}
              enableAiChat={Boolean(user)}
              externalSelection={externalYouTube}
              topicTitles={query.data.sections.flatMap((s) => s.topics.map((t) => t.title))}
              resources={[
                ...(query.data.resources || []),
                ...query.data.sections.flatMap((s) => s.topics.flatMap((t) => t.resources || [])),
              ]}
            />
          </div>
        )}
      </main>
      <SimpleAnalyticsFooter />
    </div>
  );
}
