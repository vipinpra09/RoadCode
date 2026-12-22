import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, GitFork, Lock, Moon, Sun } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
    queryKey: ['public-roadmap-detail', id],
    queryFn: () => apiRequest<RoadmapFull>(`/roadmaps/public/${id}`),
    enabled: Boolean(id),
  });

  const roadmap = query.data;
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
    <div className="min-h-screen bg-[#F7F9FC] text-navy-900 dark:bg-[#060A14] dark:text-slate-100">
      <SeoHead
        title={seoTitle}
        description={seoDescription}
        canonicalPath={canonicalPath}
        noindex={query.isError}
        jsonLd={roadmapJsonLd}
      />
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0B101D]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link to="/" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
              <RoadcodeLogo />
            </Link>
            <Badge variant="slate" className="hidden sm:inline-flex">
              Public Visual Preview
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700/80 dark:bg-[#11192C] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {isDark ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
              )}
            </button>

            <Link to="/">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Back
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
              <h1 className="text-xl font-bold text-navy-900 dark:text-white">
                Public roadmap not found
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                This roadmap may be private or no longer available.
              </p>
              <Button className="mt-4" onClick={() => navigate('/')}>
                Return to Home
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-soft dark:border-slate-800 dark:bg-[#0D1424] sm:flex-row sm:items-center">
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
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {query.data.sections.length} phases · {query.data.progress.totalTopics} topics
                  </span>
                </div>
                <h1 className="mt-2 font-display text-2xl font-bold text-navy-900 dark:text-white">
                  {query.data.title}
                </h1>
                <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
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
    </div>
  );
}
