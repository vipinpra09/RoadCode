import { useMutation, useQuery } from '@tanstack/react-query';
import type {
  GraphEdgeInput,
  GraphNodeInput,
  RoadmapAttachmentItem,
  RoadmapProgressSummary,
  SubtopicItem,
  TopicStatus,
} from '@roadcode/shared';
import { ArrowLeft, Copy, Download, Edit3, FileText, GitFork, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { RoadmapVisualizer } from '../components/roadmaps/RoadmapVisualizer';
import {
  YouTubeLearningSection,
  type YouTubeExternalSelection,
} from '../components/roadmaps/YouTubeLearningSection';
import { Badge, statusBadgeVariant } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Progress } from '../components/ui/progress';
import { Skeleton } from '../components/ui/skeleton';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { DIFFICULTY_LABELS, STATUS_LABELS, formatMinutes } from '../lib/utils';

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
  const [externalYouTube, setExternalYouTube] = useState<YouTubeExternalSelection | null>(null);

  const handleOpenYouTube = useCallback((url: string, title?: string) => {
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
    onSuccess: (updatedTopic, { topicId }) => {
      queryClient.setQueryData<RoadmapFull>(['roadmap', id], (current) =>
        current ? patchTopicInRoadmap(current, topicId, updatedTopic) : current,
      );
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

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <Card>
        <CardContent className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Link
              to={roadmap.isOwner ? '/roadmaps' : '/explore'}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-navy-900"
            >
              <ArrowLeft className="h-4 w-4" />
              {roadmap.isOwner ? 'Back to My Roadmaps' : 'Back to Explore Roadmaps'}
            </Link>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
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
                }}
              >
                <Download className="h-4 w-4" />
                Export JSON
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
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
                }}
              >
                <FileText className="h-4 w-4" />
                Export MD
              </Button>
              {roadmap.isOwner ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/roadmaps/${roadmap.id}/builder`)}
                  >
                    <GitFork className="h-4 w-4 text-blue-600" />
                    Edit Arrow Graph
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/ai?tab=improve&roadmapId=${roadmap.id}`)}
                  >
                    <Sparkles className="h-4 w-4 text-violet-600" />
                    Improve with AI
                  </Button>
                  <Button
                    variant="gradient"
                    size="sm"
                    onClick={() => navigate(`/roadmaps/${roadmap.id}/edit`)}
                  >
                    <Edit3 className="h-4 w-4" />
                    Edit Roadmap
                  </Button>
                </>
              ) : (
                <Button
                  variant="gradient"
                  size="sm"
                  loading={cloneMutation.isPending}
                  onClick={() => cloneMutation.mutate()}
                >
                  <Copy className="h-4 w-4" />
                  Clone to My Roadmaps
                </Button>
              )}
            </div>
          </div>

          <div className="mt-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="blue">{roadmap.category}</Badge>
              <Badge variant={statusBadgeVariant(roadmap.status)}>
                {STATUS_LABELS[roadmap.status]}
              </Badge>
              <Badge variant="slate">{DIFFICULTY_LABELS[roadmap.difficulty]}</Badge>
            </div>
            <h2 className="mt-3 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
              {roadmap.title}
            </h2>
            {roadmap.description && (
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
                {roadmap.description}
              </p>
            )}
          </div>

          <div className="mt-6 grid gap-4 rounded-2xl bg-slate-50 p-4 sm:grid-cols-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Overall Progress</p>
              <p className="mt-1 font-display text-2xl font-bold text-navy-900">
                {roadmap.progress.percentage}%
              </p>
              <Progress value={roadmap.progress.percentage} className="mt-2" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Topics Completed</p>
              <p className="mt-1 font-display text-xl font-bold text-navy-900">
                {roadmap.progress.completedTopics} / {roadmap.progress.totalTopics}
              </p>
              <p className="text-xs text-slate-500">
                {roadmap.progress.inProgressTopics} in progress
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Time Logged</p>
              <p className="mt-1 font-display text-xl font-bold text-navy-900">
                {formatMinutes(roadmap.progress.totalActualMinutes)}
              </p>
              <p className="text-xs text-slate-500">
                Est. {formatMinutes(roadmap.progress.totalEstimatedMinutes)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Target Pace</p>
              <p className="mt-1 font-display text-xl font-bold text-navy-900">
                {roadmap.dailyStudyMinutes ? `${roadmap.dailyStudyMinutes}m / day` : 'Flexible'}
              </p>
              <p className="text-xs text-slate-500">
                {roadmap.targetDurationDays ? `${roadmap.targetDurationDays} day goal` : 'Self-paced'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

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
          onStudyTopic={(topicId) =>
            navigate(`/planner?roadmapId=${roadmap.id}&topicId=${topicId}`)
          }
          onQuizTopic={(topicId) => navigate(`/ai?tab=quiz&topicId=${topicId}`)}
          onOpenYouTube={handleOpenYouTube}
        />
      )}

      <YouTubeLearningSection
        roadmapId={roadmap.id}
        roadmapTitle={roadmap.title}
        isOwner={roadmap.isOwner}
        trackStudyTime
        externalSelection={externalYouTube}
        topicTitles={roadmap.sections.flatMap((s) => s.topics.map((t) => t.title))}
        topics={roadmap.sections.flatMap((s) =>
          s.topics.map((t) => ({ id: t.id, title: t.title })),
        )}
        resources={[
          ...(roadmap.resources || []),
          ...roadmap.sections.flatMap((s) => s.topics.flatMap((t) => t.resources || [])),
        ]}
      />
    </div>
  );
}
