import { useMutation, useQuery } from '@tanstack/react-query';
import type { RoadmapProgressSummary, SubtopicItem, TopicStatus } from '@zuno/shared';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Play,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, statusBadgeVariant } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Select, Textarea } from '../components/ui/input';
import { Progress } from '../components/ui/progress';
import { Skeleton } from '../components/ui/skeleton';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import {
  DIFFICULTY_LABELS,
  RESOURCE_TYPE_LABELS,
  STATUS_LABELS,
  formatMinutes,
} from '../lib/utils';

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
  resources: Array<{
    id: string;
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
  sections: Array<{
    id: string;
    title: string;
    description: string;
    phaseLabel: string | null;
    orderIndex: number;
    topics: TopicDetail[];
  }>;
}

export function RoadmapDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<string>('');
  const [editingNotesTopicId, setEditingNotesTopicId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['roadmap', id],
    queryFn: () => apiRequest<RoadmapFull>(`/roadmaps/${id}`),
    enabled: Boolean(id),
  });

  const statusMutation = useMutation({
    mutationFn: ({ topicId, status }: { topicId: string; status: TopicStatus }) =>
      apiRequest(`/topics/${topicId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roadmap', id] });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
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
      apiRequest(`/topics/${topicId}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Topic updated' });
      setEditingNotesTopicId(null);
      queryClient.invalidateQueries({ queryKey: ['roadmap', id] });
    },
  });

  const cloneMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ id: string }>(`/roadmaps/${id}/clone`, { method: 'POST' }),
    onSuccess: (cloned) => {
      toast({ variant: 'success', title: 'Cloned to your roadmaps' });
      navigate(`/roadmaps/${cloned.id}`);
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
              to="/roadmaps"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-navy-900"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Roadmaps
            </Link>

            <div className="flex flex-wrap gap-2">
              {roadmap.isOwner ? (
                <>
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

      {/* Sections & Topics */}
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
        <div className="space-y-6">
          {roadmap.sections.map((section, idx) => (
            <Card key={section.id}>
              <CardHeader className="border-b border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                      {section.phaseLabel || `Section ${idx + 1}`}
                    </span>
                    <CardTitle className="mt-0.5 text-xl">{section.title}</CardTitle>
                    {section.description && (
                      <p className="mt-1 text-sm text-slate-500">{section.description}</p>
                    )}
                  </div>
                  <Badge variant="slate">
                    {section.topics.filter((t) => t.status === 'COMPLETED').length} /{' '}
                    {section.topics.length} completed
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="divide-y divide-slate-100 p-0">
                {section.topics.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">No topics in this section.</p>
                ) : (
                  section.topics.map((topic) => {
                    const expanded = selectedTopicId === topic.id;
                    return (
                      <div key={topic.id} className="p-5 transition hover:bg-slate-50/60">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedTopicId(expanded ? null : topic.id)
                            }
                            className="flex flex-1 items-start gap-3 text-left"
                          >
                            <CheckCircle2
                              className={`mt-0.5 h-5 w-5 shrink-0 ${
                                topic.status === 'COMPLETED'
                                  ? 'text-emerald-600'
                                  : topic.status === 'IN_PROGRESS'
                                    ? 'text-blue-600'
                                    : 'text-slate-300'
                              }`}
                            />
                            <div>
                              <h4 className="font-semibold text-navy-900">
                                {topic.title}
                              </h4>
                              {topic.description && (
                                <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                                  {topic.description}
                                </p>
                              )}
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3.5 w-3.5" />
                                  {formatMinutes(topic.actualMinutes)} /{' '}
                                  {formatMinutes(topic.estimatedMinutes)}
                                </span>
                                <span>· {DIFFICULTY_LABELS[topic.difficulty]}</span>
                                <span>· Priority: {topic.priority}</span>
                              </div>
                            </div>
                          </button>

                          <div className="flex flex-wrap items-center gap-2">
                            {roadmap.isOwner && (
                              <>
                                <Select
                                  value={topic.status}
                                  onChange={(e) =>
                                    statusMutation.mutate({
                                      topicId: topic.id,
                                      status: e.target.value as TopicStatus,
                                    })
                                  }
                                  className="h-9 w-36 text-xs"
                                  aria-label={`Status for ${topic.title}`}
                                >
                                  <option value="NOT_STARTED">Not Started</option>
                                  <option value="IN_PROGRESS">In Progress</option>
                                  <option value="COMPLETED">Completed</option>
                                  <option value="ON_HOLD">On Hold</option>
                                </Select>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    navigate(
                                      `/planner?roadmapId=${roadmap.id}&topicId=${topic.id}`,
                                    )
                                  }
                                >
                                  <Play className="h-3.5 w-3.5 text-blue-600" />
                                  Study
                                </Button>
                              </>
                            )}
                          </div>
                        </div>

                        {expanded && (
                          <div className="mt-4 ml-8 space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
                            {topic.learningObjectives?.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                  Learning Objectives
                                </p>
                                <ul className="mt-1.5 list-disc pl-4 text-sm text-slate-700 space-y-1">
                                  {topic.learningObjectives.map((obj, i) => (
                                    <li key={i}>{obj}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {topic.subtopics?.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                  Subtopics
                                </p>
                                <div className="mt-2 space-y-1.5">
                                  {topic.subtopics.map((st) => (
                                    <label
                                      key={st.id}
                                      className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={st.completed}
                                        disabled={!roadmap.isOwner}
                                        onChange={() => toggleSubtopic(topic, st.id)}
                                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                                      />
                                      <span
                                        className={
                                          st.completed ? 'line-through text-slate-400' : ''
                                        }
                                      >
                                        {st.title}
                                      </span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Personal Notes */}
                            <div>
                              <div className="flex items-center justify-between">
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                  Personal Notes
                                </p>
                                {roadmap.isOwner && editingNotesTopicId !== topic.id && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingNotesTopicId(topic.id);
                                      setNotesDraft(topic.notes || '');
                                    }}
                                    className="text-xs font-medium text-blue-600 hover:underline"
                                  >
                                    Edit notes
                                  </button>
                                )}
                              </div>
                              {editingNotesTopicId === topic.id ? (
                                <div className="mt-2 space-y-2">
                                  <Textarea
                                    value={notesDraft}
                                    onChange={(e) => setNotesDraft(e.target.value)}
                                    placeholder="Write takeaways, formulas, or links..."
                                  />
                                  <div className="flex justify-end gap-2">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => setEditingNotesTopicId(null)}
                                    >
                                      Cancel
                                    </Button>
                                    <Button
                                      variant="primary"
                                      size="sm"
                                      loading={updateTopicMutation.isPending}
                                      onClick={() =>
                                        updateTopicMutation.mutate({
                                          topicId: topic.id,
                                          body: { notes: notesDraft },
                                        })
                                      }
                                    >
                                      Save Notes
                                    </Button>
                                  </div>
                                </div>
                              ) : (
                                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
                                  {topic.notes || 'No personal notes recorded yet.'}
                                </p>
                              )}
                            </div>

                            {/* Topic Resources */}
                            {topic.resources?.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                  Attached Resources
                                </p>
                                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                  {topic.resources.map((res) => (
                                    <div
                                      key={res.id}
                                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                                    >
                                      <div className="min-w-0">
                                        <p className="truncate font-semibold text-navy-900">
                                          {res.title}
                                        </p>
                                        <span className="text-slate-500">
                                          {RESOURCE_TYPE_LABELS[res.type] || res.type}
                                          {!res.verified && ' · Unverified AI suggestion'}
                                        </span>
                                      </div>
                                      {res.url && (
                                        <a
                                          href={res.url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="ml-2 text-blue-600 hover:text-blue-700"
                                          aria-label={`Open ${res.title}`}
                                        >
                                          <ExternalLink className="h-3.5 w-3.5" />
                                        </a>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {roadmap.isOwner && (
                              <div className="flex justify-end pt-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    navigate(`/ai?tab=quiz&topicId=${topic.id}`)
                                  }
                                >
                                  <BookOpen className="h-3.5 w-3.5 text-violet-600" />
                                  Quiz me on this topic
                                </Button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
