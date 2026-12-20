import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQuery } from '@tanstack/react-query';
import type {
  CreateRoadmapInput,
  Difficulty,
  Priority,
  SubtopicItem,
  TopicStatus,
} from '@roadcode/shared';
import {
  ArrowLeft,
  Edit3,
  Eye,
  GripVertical,
  Plus,
  Settings2,
  Trash2,
} from 'lucide-react';
import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CreateRoadmapDialog } from '../components/roadmaps/CreateRoadmapDialog';
import { Badge, statusBadgeVariant } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { ConfirmDialog, Dialog } from '../components/ui/dialog';
import { Input, Label, Select, Textarea } from '../components/ui/input';
import { Progress } from '../components/ui/progress';
import { Skeleton } from '../components/ui/skeleton';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { STATUS_LABELS, getSafeUrl } from '../lib/utils';
import type { RoadmapFull, TopicDetail } from './RoadmapDetailPage';

function SortableTopicRow({
  topic,
  onEdit,
  onDelete,
}: {
  topic: TopicDetail;
  onEdit: (topic: TopicDetail) => void;
  onDelete: (topic: TopicDetail) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: topic.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Reorder topic ${topic.title}`}
          className="cursor-grab rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-navy-900"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-navy-900">{topic.title}</p>
          <p className="text-xs text-slate-500">
            {topic.estimatedMinutes}m · {topic.priority} ·{' '}
            {topic.subtopics?.length || 0} subtopics
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Badge variant={statusBadgeVariant(topic.status)}>
          {STATUS_LABELS[topic.status]}
        </Badge>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onEdit(topic)}
          aria-label={`Edit topic ${topic.title}`}
        >
          <Edit3 className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onDelete(topic)}
          aria-label={`Delete topic ${topic.title}`}
          className="text-red-600 hover:bg-red-50"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function SortableSectionCard({
  section,
  onAddTopic,
  onEditSection,
  onDeleteSection,
  onEditTopic,
  onDeleteTopic,
  onTopicDragEnd,
}: {
  section: RoadmapFull['sections'][number];
  onAddTopic: (sectionId: string) => void;
  onEditSection: (section: RoadmapFull['sections'][number]) => void;
  onDeleteSection: (section: RoadmapFull['sections'][number]) => void;
  onEditTopic: (topic: TopicDetail) => void;
  onDeleteTopic: (topic: TopicDetail) => void;
  onTopicDragEnd: (sectionId: string, event: DragEndEvent) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: section.id });

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.65 : 1,
  };

  return (
    <Card ref={setNodeRef} style={style}>
      <CardHeader className="border-b border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Reorder section ${section.title}`}
              className="cursor-grab rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-navy-900"
            >
              <GripVertical className="h-5 w-5" />
            </button>
            <div>
              {section.phaseLabel && (
                <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                  {section.phaseLabel}
                </span>
              )}
              <CardTitle className="text-lg">{section.title}</CardTitle>
              {section.description && (
                <p className="text-xs text-slate-500 mt-0.5">{section.description}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onAddTopic(section.id)}>
              <Plus className="h-3.5 w-3.5" />
              Add Topic
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onEditSection(section)}
              aria-label="Edit section"
            >
              <Edit3 className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onDeleteSection(section)}
              aria-label="Delete section"
              className="text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="bg-slate-50/50 p-4">
        {section.topics.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            No topics yet. Add a topic to start structuring this section.
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={(e) => onTopicDragEnd(section.id, e)}
          >
            <SortableContext
              items={section.topics.map((t) => t.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-2">
                {section.topics.map((topic) => (
                  <SortableTopicRow
                    key={topic.id}
                    topic={topic}
                    onEdit={onEditTopic}
                    onDelete={onDeleteTopic}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </CardContent>
    </Card>
  );
}

export function RoadmapEditorPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();

  const [metaModalOpen, setMetaModalOpen] = useState(false);

  // Section modal state
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [editingSection, setEditingSection] = useState<
    RoadmapFull['sections'][number] | null
  >(null);
  const [secTitle, setSecTitle] = useState('');
  const [secPhase, setSecPhase] = useState('');
  const [secDesc, setSecDesc] = useState('');
  const [deleteSectionTarget, setDeleteSectionTarget] = useState<
    RoadmapFull['sections'][number] | null
  >(null);

  // Topic modal state
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [targetSectionId, setTargetSectionId] = useState<string | null>(null);
  const [editingTopic, setEditingTopic] = useState<TopicDetail | null>(null);
  const [deleteTopicTarget, setDeleteTopicTarget] = useState<TopicDetail | null>(null);

  const [topTitle, setTopTitle] = useState('');
  const [topDesc, setTopDesc] = useState('');
  const [topUrl, setTopUrl] = useState('');
  const [topNotes, setTopNotes] = useState('');
  const [topDifficulty, setTopDifficulty] = useState<Difficulty>('BEGINNER');
  const [topPriority, setTopPriority] = useState<Priority>('MEDIUM');
  const [topStatus, setTopStatus] = useState<TopicStatus>('NOT_STARTED');
  const [topEst, setTopEst] = useState(60);
  const [topObjectivesText, setTopObjectivesText] = useState('');
  const [topSubtopicsText, setTopSubtopicsText] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const query = useQuery({
    queryKey: ['roadmap', id],
    queryFn: () => apiRequest<RoadmapFull>(`/roadmaps/${id}`),
    enabled: Boolean(id),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['roadmap', id] });
    queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
  };

  const updateMetaMutation = useMutation({
    mutationFn: (values: CreateRoadmapInput) =>
      apiRequest(`/roadmaps/${id}`, {
        method: 'PUT',
        body: JSON.stringify(values),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Roadmap settings updated' });
      setMetaModalOpen(false);
      invalidate();
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not update roadmap settings',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const saveSectionMutation = useMutation({
    mutationFn: () => {
      if (editingSection) {
        return apiRequest(`/sections/${editingSection.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            title: secTitle,
            phaseLabel: secPhase || null,
            description: secDesc,
          }),
        });
      }
      return apiRequest(`/roadmaps/${id}/sections`, {
        method: 'POST',
        body: JSON.stringify({
          title: secTitle,
          phaseLabel: secPhase || null,
          description: secDesc,
        }),
      });
    },
    onSuccess: () => {
      toast({
        variant: 'success',
        title: editingSection ? 'Section updated' : 'Section added',
      });
      setSectionModalOpen(false);
      invalidate();
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save section',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const deleteSectionMutation = useMutation({
    mutationFn: (sectionId: string) =>
      apiRequest(`/sections/${sectionId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Section deleted' });
      setDeleteSectionTarget(null);
      invalidate();
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not delete section',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const saveTopicMutation = useMutation({
    mutationFn: () => {
      const learningObjectives = topObjectivesText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const usedSubtopicIds = new Set<string>();
      const subtopics: SubtopicItem[] = topSubtopicsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((title, idx) => {
          const normalized = title.toLowerCase();
          const matched = editingTopic?.subtopics?.find(
            (st) => !usedSubtopicIds.has(st.id) && st.title.trim().toLowerCase() === normalized,
          );
          if (matched) {
            usedSubtopicIds.add(matched.id);
            return { id: matched.id, title, completed: matched.completed };
          }
          return {
            id: `st-${Date.now()}-${idx}`,
            title,
            completed: false,
          };
        });

      const payload = {
        title: topTitle,
        description: topDesc,
        url: topUrl.trim(),
        notes: topNotes,
        difficulty: topDifficulty,
        priority: topPriority,
        status: topStatus,
        estimatedMinutes: topEst,
        learningObjectives,
        subtopics,
      };

      if (editingTopic) {
        return apiRequest(`/topics/${editingTopic.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }
      return apiRequest(`/sections/${targetSectionId}/topics`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      toast({
        variant: 'success',
        title: editingTopic ? 'Topic updated' : 'Topic added',
      });
      setTopicModalOpen(false);
      invalidate();
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save topic',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const deleteTopicMutation = useMutation({
    mutationFn: (topicId: string) =>
      apiRequest(`/topics/${topicId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Topic deleted' });
      setDeleteTopicTarget(null);
      invalidate();
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not delete topic',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const reorderSectionsMutation = useMutation({
    mutationFn: (sectionIds: string[]) =>
      apiRequest('/sections/reorder', {
        method: 'PATCH',
        body: JSON.stringify({ roadmapId: id, sectionIds }),
      }),
    onError: (err) => {
      queryClient.invalidateQueries({ queryKey: ['roadmap', id] });
      toast({
        variant: 'error',
        title: 'Could not reorder sections',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const reorderTopicsMutation = useMutation({
    mutationFn: (items: Array<{ id: string; sectionId: string; orderIndex: number }>) =>
      apiRequest('/topics/reorder', {
        method: 'PATCH',
        body: JSON.stringify({ roadmapId: id, items }),
      }),
    onError: (err) => {
      queryClient.invalidateQueries({ queryKey: ['roadmap', id] });
      toast({
        variant: 'error',
        title: 'Could not reorder topics',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const roadmap = query.data;

  const openNewSection = () => {
    setEditingSection(null);
    setSecTitle('');
    setSecPhase('');
    setSecDesc('');
    setSectionModalOpen(true);
  };

  const openEditSection = (sec: RoadmapFull['sections'][number]) => {
    setEditingSection(sec);
    setSecTitle(sec.title);
    setSecPhase(sec.phaseLabel || '');
    setSecDesc(sec.description || '');
    setSectionModalOpen(true);
  };

  const openNewTopic = (sectionId: string) => {
    setEditingTopic(null);
    setTargetSectionId(sectionId);
    setTopTitle('');
    setTopDesc('');
    setTopUrl('');
    setTopNotes('');
    setTopDifficulty((roadmap?.difficulty as Difficulty) || 'BEGINNER');
    setTopPriority('MEDIUM');
    setTopStatus('NOT_STARTED');
    setTopEst(60);
    setTopObjectivesText('');
    setTopSubtopicsText('');
    setTopicModalOpen(true);
  };

  const openEditTopic = (topic: TopicDetail) => {
    setEditingTopic(topic);
    setTargetSectionId(topic.sectionId);
    setTopTitle(topic.title);
    setTopDesc(topic.description || '');
    setTopUrl(topic.resources?.find((r) => Boolean(getSafeUrl(r.url, false)))?.url || '');
    setTopNotes(topic.notes || '');
    setTopDifficulty(topic.difficulty as Difficulty);
    setTopPriority(topic.priority as Priority);
    setTopStatus(topic.status);
    setTopEst(topic.estimatedMinutes || 60);
    setTopObjectivesText((topic.learningObjectives || []).join('\n'));
    setTopSubtopicsText((topic.subtopics || []).map((s) => s.title).join('\n'));
    setTopicModalOpen(true);
  };

  const handleSectionDragEnd = (event: DragEndEvent) => {
    if (!roadmap) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIdx = roadmap.sections.findIndex((s) => s.id === active.id);
    const newIdx = roadmap.sections.findIndex((s) => s.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;

    const reordered = arrayMove(roadmap.sections, oldIdx, newIdx);
    queryClient.setQueryData(['roadmap', id], { ...roadmap, sections: reordered });
    reorderSectionsMutation.mutate(reordered.map((s) => s.id));
  };

  const handleTopicDragEnd = (sectionId: string, event: DragEndEvent) => {
    if (!roadmap) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const sec = roadmap.sections.find((s) => s.id === sectionId);
    if (!sec) return;
    const oldIdx = sec.topics.findIndex((t) => t.id === active.id);
    const newIdx = sec.topics.findIndex((t) => t.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;

    const reorderedTopics = arrayMove(sec.topics, oldIdx, newIdx);
    const nextSections = roadmap.sections.map((s) =>
      s.id === sectionId ? { ...s, topics: reorderedTopics } : s,
    );
    queryClient.setQueryData(['roadmap', id], { ...roadmap, sections: nextSections });

    reorderTopicsMutation.mutate(
      reorderedTopics.map((t, index) => ({
        id: t.id,
        sectionId,
        orderIndex: index,
      })),
    );
  };

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!roadmap) return null;

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <Link
                to={`/roadmaps/${roadmap.id}`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-navy-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Roadmap View
              </Link>
              <h2 className="font-display text-2xl font-extrabold text-navy-900">
                Editing: {roadmap.title}
              </h2>
              <p className="text-xs text-slate-500">
                Drag handles to reorder sections or topics. Progress ({roadmap.progress.percentage}
                %) updates dynamically from topic statuses.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setMetaModalOpen(true)}>
                <Settings2 className="h-4 w-4" />
                Roadmap Details
              </Button>
              <Link to={`/roadmaps/${roadmap.id}`}>
                <Button variant="outline" size="sm">
                  <Eye className="h-4 w-4" />
                  View Mode
                </Button>
              </Link>
              <Button variant="gradient" size="sm" onClick={openNewSection}>
                <Plus className="h-4 w-4" />
                Add Section
              </Button>
            </div>
          </div>
          <Progress value={roadmap.progress.percentage} className="mt-4" />
        </CardContent>
      </Card>

      {roadmap.sections.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center">
            <p className="text-sm text-slate-600">
              Start structuring your roadmap by adding your first learning section or phase.
            </p>
            <Button variant="gradient" className="mt-4" onClick={openNewSection}>
              <Plus className="h-4 w-4" />
              Add First Section
            </Button>
          </CardContent>
        </Card>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleSectionDragEnd}
        >
          <SortableContext
            items={roadmap.sections.map((s) => s.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-5">
              {roadmap.sections.map((section) => (
                <SortableSectionCard
                  key={section.id}
                  section={section}
                  onAddTopic={openNewTopic}
                  onEditSection={openEditSection}
                  onDeleteSection={(s) => setDeleteSectionTarget(s)}
                  onEditTopic={openEditTopic}
                  onDeleteTopic={(t) => setDeleteTopicTarget(t)}
                  onTopicDragEnd={handleTopicDragEnd}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {/* Roadmap Metadata Dialog */}
      <CreateRoadmapDialog
        open={metaModalOpen}
        onClose={() => setMetaModalOpen(false)}
        titleText="Edit Roadmap Details"
        submitLabel="Save Changes"
        loading={updateMetaMutation.isPending}
        initialValues={{
          title: roadmap.title,
          description: roadmap.description,
          category: roadmap.category,
          difficulty: roadmap.difficulty as Difficulty,
          targetDurationDays: roadmap.targetDurationDays,
          dailyStudyMinutes: roadmap.dailyStudyMinutes,
          visibility: roadmap.visibility as 'PRIVATE' | 'PUBLIC',
          status: roadmap.status as 'ACTIVE' | 'COMPLETED' | 'PAUSED' | 'ARCHIVED',
        }}
        onSubmit={async (values) => {
          await updateMetaMutation.mutateAsync(values);
        }}
      />

      {/* Section Dialog */}
      <Dialog
        open={sectionModalOpen}
        onClose={() => setSectionModalOpen(false)}
        title={editingSection ? 'Edit Section' : 'Add Section'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveSectionMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="sec-phase">Phase Label (optional)</Label>
            <Input
              id="sec-phase"
              placeholder="e.g. Phase 1: Foundations"
              value={secPhase}
              onChange={(e) => setSecPhase(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="sec-title">Section Title</Label>
            <Input
              id="sec-title"
              required
              placeholder="e.g. Core Language Fundamentals"
              value={secTitle}
              onChange={(e) => setSecTitle(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="sec-desc">Description</Label>
            <Textarea
              id="sec-desc"
              value={secDesc}
              onChange={(e) => setSecDesc(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSectionModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="gradient"
              loading={saveSectionMutation.isPending}
            >
              {editingSection ? 'Save Section' : 'Create Section'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Topic Dialog */}
      <Dialog
        open={topicModalOpen}
        onClose={() => setTopicModalOpen(false)}
        title={editingTopic ? 'Edit Topic' : 'Add Topic'}
        maxWidth="max-w-2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveTopicMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="top-title">Topic Title</Label>
            <Input
              id="top-title"
              required
              value={topTitle}
              onChange={(e) => setTopTitle(e.target.value)}
              placeholder="e.g. Gradient Descent & Backpropagation"
            />
          </div>

          <div>
            <Label htmlFor="top-desc">Description</Label>
            <Textarea
              id="top-desc"
              value={topDesc}
              onChange={(e) => setTopDesc(e.target.value)}
              placeholder="Summarize what you will learn in this topic"
            />
          </div>

          <div>
            <Label htmlFor="top-url">Link URL (optional)</Label>
            <Input
              id="top-url"
              type="url"
              value={topUrl}
              onChange={(e) => setTopUrl(e.target.value)}
              placeholder="https://docs.example.com/topic-guide"
            />
            {topUrl.trim() && !getSafeUrl(topUrl, false) ? (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                Enter a valid URL starting with https:// or http://
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-slate-500">
                Clicking the link tag on the flowchart redirects to this URL.
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <Label htmlFor="top-status">Status</Label>
              <Select
                id="top-status"
                value={topStatus}
                onChange={(e) => setTopStatus(e.target.value as TopicStatus)}
              >
                <option value="NOT_STARTED">Not Started</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
                <option value="ON_HOLD">On Hold</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="top-diff">Difficulty</Label>
              <Select
                id="top-diff"
                value={topDifficulty}
                onChange={(e) => setTopDifficulty(e.target.value as Difficulty)}
              >
                <option value="BEGINNER">Beginner</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="ADVANCED">Advanced</option>
                <option value="EXPERT">Expert</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="top-prio">Priority</Label>
              <Select
                id="top-prio"
                value={topPriority}
                onChange={(e) => setTopPriority(e.target.value as Priority)}
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="top-est">Est. Minutes</Label>
              <Input
                id="top-est"
                type="number"
                min={5}
                value={topEst}
                onChange={(e) => setTopEst(Number(e.target.value) || 30)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="top-obj">Learning Objectives (one per line)</Label>
              <Textarea
                id="top-obj"
                value={topObjectivesText}
                onChange={(e) => setTopObjectivesText(e.target.value)}
                placeholder="Understand chain rule&#10;Implement SGD from scratch"
              />
            </div>
            <div>
              <Label htmlFor="top-sub">Subtopics (one per line)</Label>
              <Textarea
                id="top-sub"
                value={topSubtopicsText}
                onChange={(e) => setTopSubtopicsText(e.target.value)}
                placeholder="Loss functions&#10;Learning rate scheduling"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="top-notes">Detailed Personal Notes</Label>
            <Textarea
              id="top-notes"
              value={topNotes}
              onChange={(e) => setTopNotes(e.target.value)}
              placeholder="Write study notes, key formulas, or implementation reminders..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setTopicModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="gradient" loading={saveTopicMutation.isPending}>
              {editingTopic ? 'Save Topic' : 'Add Topic'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteSectionTarget)}
        onClose={() => setDeleteSectionTarget(null)}
        onConfirm={() =>
          deleteSectionTarget && deleteSectionMutation.mutate(deleteSectionTarget.id)
        }
        title="Delete Section"
        message={`Delete section "${deleteSectionTarget?.title}" and all its topics?`}
        confirmLabel="Delete Section"
        loading={deleteSectionMutation.isPending}
      />

      <ConfirmDialog
        open={Boolean(deleteTopicTarget)}
        onClose={() => setDeleteTopicTarget(null)}
        onConfirm={() =>
          deleteTopicTarget && deleteTopicMutation.mutate(deleteTopicTarget.id)
        }
        title="Delete Topic"
        message={`Delete topic "${deleteTopicTarget?.title}"?`}
        confirmLabel="Delete Topic"
        loading={deleteTopicMutation.isPending}
      />
    </div>
  );
}
