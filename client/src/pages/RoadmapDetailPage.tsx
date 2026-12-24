import { useMutation, useQuery } from '@tanstack/react-query';
import type {
  GraphEdgeInput,
  GraphNodeInput,
  RoadmapAttachmentItem,
  RoadmapCommunitySummary,
  RoadmapProgressSummary,
  RoadmapUpstreamUpdateInfo,
  SubtopicItem,
  TopicStatus,
} from '@roadcode/shared';
import {
  ArrowLeft,
  Bookmark,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  FileText,
  GitFork,
  Heart,
  MessageSquare,
  Printer,
  RefreshCw,
  Share2,
  Sparkles,
  Youtube,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { usePandaMascot } from '../components/panda';
import { RoadmapFeedbackModal } from '../components/roadmaps/RoadmapFeedbackModal';
import { RoadmapVisualizer } from '../components/roadmaps/RoadmapVisualizer';
import { ShareProgressModal } from '../components/roadmaps/ShareProgressModal';
import {
  YouTubeLearningSection,
  type YouTubeExternalSelection,
} from '../components/roadmaps/YouTubeLearningSection';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Progress } from '../components/ui/progress';
import { Skeleton } from '../components/ui/skeleton';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { exportRoadmapAsPrintablePdf } from '../lib/roadmapPdfExport';

export interface TopicDetail {
  id: string;
  sectionId: string;
  title: string;
  description: string;
  notes: string;
  learningObjectives: string[];
  subtopics: SubtopicItem[];
  prerequisites: string[];
  difficulty: string;
  priority: string;
  estimatedMinutes: number;
  actualMinutes: number;
  status: TopicStatus;
  startedAt?: string | null;
  completedAt?: string | null;
  resources: Array<{
    id: string;
    sectionId?: string | null;
    topicId?: string | null;
    title: string;
    url: string | null;
    type: string;
    description: string;
    verified: boolean;
  }>;
}

export interface RoadmapFull {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: string;
  targetDurationDays: number | null;
  dailyStudyMinutes: number | null;
  visibility: string;
  status: string;
  ownerUsername: string;
  isOwner: boolean;
  clonedFromId?: string | null;
  shareSlug?: string | null;
  shareProgressEnabled?: boolean;
  community?: RoadmapCommunitySummary;
  upstreamUpdate?: RoadmapUpstreamUpdateInfo | null;
  progress: RoadmapProgressSummary;
  attachments?: RoadmapAttachmentItem[];
  graphData?: {
    nodes: GraphNodeInput[];
    edges: GraphEdgeInput[];
    topicNodeMap?: Record<string, string>;
  } | null;
  sections: Array<{
    id: string;
    title: string;
    description: string;
    phaseLabel: string | null;
    orderIndex: number;
    topics: TopicDetail[];
  }>;
  resources?: Array<{
    id: string;
    sectionId?: string | null;
    topicId?: string | null;
    title: string;
    url: string | null;
    type: string;
    description: string;
    verified: boolean;
  }>;
}

function recomputeRoadmapProgress(
  roadmap: RoadmapFull,
  sections: RoadmapFull['sections'],
): RoadmapFull {
  const topics = sections.flatMap((s) => s.topics);
  let completedTopics = 0;
  let inProgressTopics = 0;
  let onHoldTopics = 0;
  let notStartedTopics = 0;
  let totalEstimatedMinutes = 0;
  let totalActualMinutes = 0;

  for (const t of topics) {
    totalEstimatedMinutes += t.estimatedMinutes || 0;
    totalActualMinutes += t.actualMinutes || 0;
    switch (t.status) {
      case 'COMPLETED':
        completedTopics += 1;
        break;
      case 'IN_PROGRESS':
        inProgressTopics += 1;
        break;
      case 'ON_HOLD':
        onHoldTopics += 1;
        break;
      default:
        notStartedTopics += 1;
        break;
    }
  }

  const totalTopics = topics.length;
  return {
    ...roadmap,
    sections,
    progress: {
      totalTopics,
      completedTopics,
      inProgressTopics,
      onHoldTopics,
      notStartedTopics,
      percentage: totalTopics === 0 ? 0 : Math.round((completedTopics / totalTopics) * 100),
      totalEstimatedMinutes,
      totalActualMinutes,
    },
  };
}

function patchTopicInRoadmap(
  roadmap: RoadmapFull,
  topicId: string,
  patch: Partial<TopicDetail>,
): RoadmapFull {
  const nextSections = roadmap.sections.map((section) => ({
    ...section,
    topics: section.topics.map((topic) =>
      topic.id === topicId ? { ...topic, ...patch } : topic,
    ),
  }));
  return recomputeRoadmapProgress(roadmap, nextSections);
}

export function RoadmapDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { triggerEvent: triggerPandaEvent, progress: pandaProgress } = usePandaMascot();
  const [externalYouTube, setExternalYouTube] = useState<YouTubeExternalSelection | null>(null);
  const [mainMode, setMainMode] = useState<'roadmap' | 'youtube'>('roadmap');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [exportMenuOpen]);

  const handleOpenYouTube = useCallback((url: string, title?: string) => {
    setMainMode('youtube');
    setExternalYouTube({ url, title, nonce: Date.now() });
  }, []);

  const query = useQuery({
    queryKey: ['roadmap', id],
    queryFn: () => apiRequest<RoadmapFull>(`/roadmaps/${id}`),
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (query.data?.title) {
      document.title = `${query.data.title} · RoadCode`;
    }
  }, [query.data?.title]);

  const statusMutation = useMutation({
    mutationFn: ({ topicId, status }: { topicId: string; status: TopicStatus }) =>
      apiRequest<TopicDetail>(`/topics/${topicId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onMutate: async ({ topicId, status }) => {
      await queryClient.cancelQueries({ queryKey: ['roadmap', id] });
      const previous = queryClient.getQueryData<RoadmapFull>(['roadmap', id]);
      if (previous) {
        const nowIso = new Date().toISOString();
        const existingTopic = previous.sections
          .flatMap((s) => s.topics)
          .find((t) => t.id === topicId);
        const patch: Partial<TopicDetail> = { status };
        if (status === 'IN_PROGRESS' && !existingTopic?.startedAt) {
          patch.startedAt = nowIso;
        }
        if (status === 'COMPLETED') {
          if (!existingTopic?.startedAt) patch.startedAt = nowIso;
          patch.completedAt = nowIso;
        } else if (existingTopic?.status === 'COMPLETED') {
          patch.completedAt = null;
        }
        queryClient.setQueryData<RoadmapFull>(
          ['roadmap', id],
          patchTopicInRoadmap(previous, topicId, patch),
        );
      }
      return { previous };
    },
    onSuccess: (updatedTopic, { topicId, status }) => {
      let nextRoadmap: RoadmapFull | undefined;
      queryClient.setQueryData<RoadmapFull>(['roadmap', id], (current) => {
        if (!current) return current;
        nextRoadmap = patchTopicInRoadmap(current, topicId, updatedTopic);
        return nextRoadmap;
      });
      if (status === 'COMPLETED' && nextRoadmap) {
        const { totalTopics, completedTopics } = nextRoadmap.progress;
        if (totalTopics > 0 && completedTopics >= totalTopics) {
          triggerPandaEvent({
            type: 'ROADMAP_COMPLETED',
            dedupeKey: `roadmap-complete:${nextRoadmap.id}`,
            contextTitle: nextRoadmap.title,
            badge: 'Roadmap Completed',
          });
        } else {
          const newTotalCompleted = (pandaProgress?.completedTopics ?? 0) + 1;
          if (newTotalCompleted > 0 && newTotalCompleted % 5 === 0) {
            triggerPandaEvent({
              type: 'MILESTONE_5',
              dedupeKey: `milestone-5:${newTotalCompleted}`,
              badge: `${newTotalCompleted} Topics`,
            });
          } else {
            triggerPandaEvent({
              type: 'TOPIC_COMPLETED',
              dedupeKey: `topic-complete:${topicId}`,
              contextTitle: updatedTopic.title,
            });
          }
        }
      }
      queryClient.invalidateQueries({ queryKey: ['roadmaps'], refetchType: 'none' });
      queryClient.invalidateQueries({ queryKey: ['analytics'], refetchType: 'none' });
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['roadmap', id], context.previous);
      }
      toast({
        variant: 'error',
        title: 'Could not update topic status',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const updateTopicMutation = useMutation({
    mutationFn: ({
      topicId,
      body,
    }: {
      topicId: string;
      body: Record<string, unknown>;
    }) =>
      apiRequest<TopicDetail>(`/topics/${topicId}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    onMutate: async ({ topicId, body }) => {
      await queryClient.cancelQueries({ queryKey: ['roadmap', id] });
      const previous = queryClient.getQueryData<RoadmapFull>(['roadmap', id]);
      if (previous) {
        queryClient.setQueryData<RoadmapFull>(
          ['roadmap', id],
          patchTopicInRoadmap(previous, topicId, body as Partial<TopicDetail>),
        );
      }
      return { previous };
    },
    onSuccess: (updatedTopic, { topicId, body }) => {
      queryClient.setQueryData<RoadmapFull>(['roadmap', id], (current) =>
        current ? patchTopicInRoadmap(current, topicId, updatedTopic) : current,
      );
      if ('status' in body) {
        queryClient.invalidateQueries({ queryKey: ['roadmaps'], refetchType: 'none' });
        queryClient.invalidateQueries({ queryKey: ['analytics'], refetchType: 'none' });
      }
      toast({ variant: 'success', title: 'Topic updated' });
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['roadmap', id], context.previous);
      }
      toast({
        variant: 'error',
        title: 'Could not update topic',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const cloneMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ id: string }>(`/roadmaps/${id}/clone`, { method: 'POST' }),
    onSuccess: (cloned) => {
      toast({ variant: 'success', title: 'Cloned to your roadmaps' });
      triggerPandaEvent({
        type: 'ROADMAP_STARTED',
        dedupeKey: `roadmap-start:${cloned.id}`,
        contextTitle: query.data?.title,
      });
      navigate(`/roadmaps/${cloned.id}`);
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Clone failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const syncUpstreamMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ addedSections: number; addedTopics: number }>(
        `/roadmaps/${id}/sync-upstream`,
        { method: 'POST' },
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['roadmap', id] });
      toast({
        variant: 'success',
        title: 'Roadmap synced',
        description:
          res.addedTopics > 0 || res.addedSections > 0
            ? `Added ${res.addedSections} section(s) and ${res.addedTopics} new topic(s). Existing progress preserved.`
            : 'Already up to date with the upstream roadmap.',
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Sync failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const likeMutation = useMutation({
    mutationFn: () => apiRequest<RoadmapCommunitySummary>(`/roadmaps/${id}/like`, { method: 'POST' }),
    onSuccess: (community) => {
      queryClient.setQueryData<RoadmapFull | undefined>(['roadmap', id], (prev) =>
        prev ? { ...prev, community } : prev,
      );
      queryClient.invalidateQueries({ queryKey: ['roadmaps', 'public'] });
    },
  });

  const bookmarkMutation = useMutation({
    mutationFn: () =>
      apiRequest<RoadmapCommunitySummary>(`/roadmaps/${id}/bookmark`, { method: 'POST' }),
    onSuccess: (community) => {
      queryClient.setQueryData<RoadmapFull | undefined>(['roadmap', id], (prev) =>
        prev ? { ...prev, community } : prev,
      );
      queryClient.invalidateQueries({ queryKey: ['roadmaps', 'public'] });
    },
  });

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="text-center py-12 space-y-3">
        <p className="text-slate-700 font-medium">
          {query.error instanceof Error ? query.error.message : 'Unable to load roadmap.'}
        </p>
        <div className="flex items-center justify-center gap-3">
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            Retry
          </Button>
          <Link to="/roadmaps" className="text-sm text-blue-600 underline">
            Back to My Roadmaps
          </Link>
        </div>
      </div>
    );
  }

  const roadmap = query.data;
  if (!roadmap) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-600">Roadmap not found.</p>
        <Link to="/roadmaps" className="mt-3 inline-block text-blue-600 underline">
          Back to My Roadmaps
        </Link>
      </div>
    );
  }

  const toggleSubtopic = (topic: TopicDetail, subtopicId: string) => {
    if (!roadmap.isOwner) return;
    const nextSubtopics = (topic.subtopics || []).map((st) =>
      st.id === subtopicId ? { ...st, completed: !st.completed } : st,
    );
    updateTopicMutation.mutate({
      topicId: topic.id,
      body: { subtopics: nextSubtopics },
    });
  };

  const isClonedTitle = /\s*\(Copy\)$/i.test(roadmap.title);
  const displayTitle = isClonedTitle
    ? roadmap.title.replace(/\s*\(Copy\)$/i, '')
    : roadmap.title;

  const handleExportJson = () => {
    const payload = {
      title: roadmap.title,
      description: roadmap.description,
      category: roadmap.category,
      difficulty: roadmap.difficulty,
      sections: roadmap.sections,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${roadmap.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  const handleExportMd = () => {
    const lines = [
      `# ${roadmap.title}`,
      '',
      roadmap.description || '',
      '',
      `**Category:** ${roadmap.category} | **Difficulty:** ${roadmap.difficulty} | **Progress:** ${roadmap.progress.percentage}%`,
      '',
      ...roadmap.sections.flatMap((s) => [
        `## ${s.title}`,
        s.description ? s.description : '',
        '',
        ...s.topics.map(
          (t) =>
            `- [${t.status === 'COMPLETED' ? 'x' : ' '}] **${t.title}** (${t.estimatedMinutes}m)`,
        ),
        '',
      ]),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${roadmap.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  return (
    <div className="space-y-3">
      {/* Ultra-Compact Header Strip */}
      <Card>
        <CardContent className="px-3.5 py-2 sm:px-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <Link
                to={roadmap.isOwner ? '/roadmaps' : '/explore'}
                title={roadmap.isOwner ? 'Back to My Roadmaps' : 'Back to Explore'}
                aria-label={roadmap.isOwner ? 'Back to My Roadmaps' : 'Back to Explore'}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-navy-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </Link>
              <h2
                className="truncate font-display text-base font-extrabold text-navy-900 dark:text-white sm:text-lg"
                title={roadmap.description || displayTitle}
              >
                {displayTitle}
              </h2>
              <Badge variant="blue" className="hidden sm:inline-flex">
                {roadmap.category}
              </Badge>
              {isClonedTitle && <Badge variant="slate">Cloned</Badge>}

              <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1 text-xs dark:bg-[#0B1221]">
                <Progress value={roadmap.progress.percentage} className="h-1.5 w-14" />
                <span className="font-bold text-navy-900 dark:text-white">
                  {roadmap.progress.percentage}%
                </span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className="text-slate-600 dark:text-slate-300">
                  <strong className="font-semibold text-navy-900 dark:text-white">
                    {roadmap.progress.completedTopics}/{roadmap.progress.totalTopics}
                  </strong>
                </span>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              <Button
                variant={mainMode === 'youtube' ? 'primary' : 'outline'}
                size="sm"
                onClick={() =>
                  setMainMode((prev) => (prev === 'youtube' ? 'roadmap' : 'youtube'))
                }
                className={
                  mainMode === 'youtube'
                    ? 'border-red-600 bg-red-600 text-white hover:bg-red-700'
                    : 'border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-950/30'
                }
              >
                {mainMode === 'youtube' ? (
                  <>
                    <GitFork className="h-3.5 w-3.5" />
                    Roadmap
                  </>
                ) : (
                  <>
                    <Youtube className="h-3.5 w-3.5" />
                    YouTube
                  </>
                )}
              </Button>

              <div ref={exportMenuRef} className="relative">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setExportMenuOpen((v) => !v)}
                  aria-expanded={exportMenuOpen}
                >
                  <Download className="h-3.5 w-3.5" />
                  Export
                  <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                </Button>
                {exportMenuOpen && (
                  <div className="absolute right-0 z-30 mt-1.5 w-40 rounded-xl border border-slate-200 bg-white p-1 shadow-elevated dark:border-slate-700 dark:bg-[#0F172A]">
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export JSON
                    </button>
                    <button
                      type="button"
                      onClick={handleExportMd}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Export Markdown
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        const opened = exportRoadmapAsPrintablePdf(roadmap);
                        if (!opened) {
                          toast({
                            variant: 'error',
                            title: 'Popup blocked',
                            description: 'Allow popups to open the printable PDF view.',
                          });
                        }
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Export PDF
                    </button>
                  </div>
                )}
              </div>

              {roadmap.isOwner && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShareModalOpen(true)}
                >
                  <Share2 className="h-3.5 w-3.5 text-blue-600" />
                  Share
                </Button>
              )}

              {(roadmap.visibility === 'PUBLIC' || roadmap.community) && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => likeMutation.mutate()}
                    className={
                      roadmap.community?.userLiked
                        ? 'border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-500/40 dark:bg-rose-950/30 dark:text-rose-300'
                        : ''
                    }
                    aria-label="Like roadmap"
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${roadmap.community?.userLiked ? 'fill-current' : ''}`}
                    />
                    {roadmap.community?.likeCount ?? 0}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => bookmarkMutation.mutate()}
                    className={
                      roadmap.community?.userBookmarked
                        ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-300'
                        : ''
                    }
                    aria-label="Bookmark roadmap"
                  >
                    <Bookmark
                      className={`h-3.5 w-3.5 ${roadmap.community?.userBookmarked ? 'fill-current' : ''}`}
                    />
                    {roadmap.community?.bookmarkCount ?? 0}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setFeedbackModalOpen(true)}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    {roadmap.community?.feedbackCount ?? 0}
                  </Button>
                </>
              )}

              {roadmap.isOwner ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/roadmaps/${roadmap.id}/builder`)}
                  >
                    <GitFork className="h-3.5 w-3.5 text-blue-600" />
                    Graph
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/ai?tab=improve&roadmapId=${roadmap.id}`)}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                    AI Improve
                  </Button>
                  <Button
                    variant="gradient"
                    size="sm"
                    onClick={() => navigate(`/roadmaps/${roadmap.id}/edit`)}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                </>
              ) : (
                <Button
                  variant="gradient"
                  size="sm"
                  loading={cloneMutation.isPending}
                  onClick={() => cloneMutation.mutate()}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Clone
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {roadmap.isOwner && roadmap.upstreamUpdate?.available && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-sm dark:border-blue-500/40 dark:bg-blue-950/35">
          <div className="min-w-0">
            <p className="font-semibold text-blue-900 dark:text-blue-200">
              Update available from &ldquo;{roadmap.upstreamUpdate.sourceTitle}&rdquo;
            </p>
            <p className="text-xs text-blue-700/90 dark:text-blue-300/90">
              {roadmap.upstreamUpdate.newTopicsCount} new topic
              {roadmap.upstreamUpdate.newTopicsCount === 1 ? '' : 's'}
              {roadmap.upstreamUpdate.addedSectionTitles.length > 0
                ? ` across ${roadmap.upstreamUpdate.addedSectionTitles.length} new section(s)`
                : ''}
              . Syncing only adds new items and keeps your existing progress intact.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            loading={syncUpstreamMutation.isPending}
            onClick={() => syncUpstreamMutation.mutate()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync Updates
          </Button>
        </div>
      )}

      {roadmap.sections.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center">
            <p className="text-sm text-slate-600">
              This roadmap doesn&apos;t have any sections yet.
            </p>
            {roadmap.isOwner && (
              <Button
                variant="gradient"
                className="mt-4"
                onClick={() => navigate(`/roadmaps/${roadmap.id}/edit`)}
              >
                Open Roadmap Editor
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <RoadmapVisualizer
          roadmap={roadmap}
          savingNotes={updateTopicMutation.isPending}
          onStatusChange={(topicId, status) =>
            statusMutation.mutate({ topicId, status })
          }
          onToggleSubtopic={toggleSubtopic}
          onSaveNotes={(topicId, notes) =>
            updateTopicMutation.mutate({ topicId, body: { notes } })
          }
          onQuizTopic={(topicId) => navigate(`/ai?tab=quiz&topicId=${topicId}`)}
          onOpenYouTube={handleOpenYouTube}
          mainMode={mainMode}
          onMainModeChange={setMainMode}
          renderYoutubePlayer={({ playlistContainer, aiContainer }) => (
            <YouTubeLearningSection
              compact
              roadmapId={roadmap.id}
              roadmapTitle={roadmap.title}
              isOwner={roadmap.isOwner}
              trackStudyTime={true}
              externalSelection={externalYouTube}
              playlistContainer={playlistContainer}
              aiContainer={aiContainer}
              topicTitles={roadmap.sections.flatMap((s) => s.topics.map((t) => t.title))}
              topics={roadmap.sections.flatMap((s) =>
                s.topics.map((t) => ({ id: t.id, title: t.title })),
              )}
              resources={[
                ...(roadmap.resources || []),
                ...roadmap.sections.flatMap((s) => s.topics.flatMap((t) => t.resources || [])),
              ]}
            />
          )}
        />
      )}

      {roadmap.isOwner && (
        <ShareProgressModal
          open={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          roadmapId={roadmap.id}
          roadmapTitle={displayTitle}
          category={roadmap.category}
          difficulty={roadmap.difficulty}
          progressPercentage={roadmap.progress.percentage}
          completedTopics={roadmap.progress.completedTopics}
          totalTopics={roadmap.progress.totalTopics}
          totalActualMinutes={roadmap.progress.totalActualMinutes}
          shareSlug={roadmap.shareSlug}
          shareProgressEnabled={roadmap.shareProgressEnabled}
        />
      )}

      <RoadmapFeedbackModal
        open={feedbackModalOpen}
        onClose={() => setFeedbackModalOpen(false)}
        roadmapId={roadmap.id}
        roadmapTitle={displayTitle}
      />
    </div>
  );
}
