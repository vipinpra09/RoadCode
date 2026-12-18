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
import type { GeneratedRoadmap } from '@roadcode/shared';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Link2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type React from 'react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Input, Textarea } from '../ui/input';

type SectionDraft = GeneratedRoadmap['sections'][number];
type TopicDraft = SectionDraft['topics'][number];

function SortableTopicCard({
  id,
  topic,
  sIdx,
  tIdx,
  totalTopics,
  sections,
  onUpdate,
  onMoveUp,
  onMoveDown,
  onMoveToSection,
  onRemove,
}: {
  id: string;
  topic: TopicDraft;
  sIdx: number;
  tIdx: number;
  totalTopics: number;
  sections: SectionDraft[];
  onUpdate: (patch: Partial<TopicDraft>) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onMoveToSection: (targetSectionIdx: number) => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900/60"
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Drag to reorder topic ${topic.title}`}
          title="Drag to reorder node"
          className="mt-1.5 cursor-grab rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-navy-900 active:cursor-grabbing dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <GripVertical className="h-4 w-4" />
        </button>

        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap gap-2">
            <Input
              value={topic.title}
              onChange={(e) => onUpdate({ title: e.target.value })}
              className="flex-1 font-medium"
            />
            <Input
              type="number"
              min={10}
              value={topic.estimatedMinutes}
              onChange={(e) =>
                onUpdate({
                  estimatedMinutes: Number(e.target.value) || 30,
                })
              }
              className="w-24"
              title="Estimated minutes"
            />
          </div>
          <Input
            value={topic.description}
            onChange={(e) => onUpdate({ description: e.target.value })}
            placeholder="Topic description"
            className="text-xs text-slate-600"
          />
          <div className="relative">
            <Link2
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              type="url"
              value={topic.recommendedResources?.[0]?.url ?? ''}
              onChange={(e) => {
                const nextUrl = e.target.value;
                const rest = (topic.recommendedResources ?? []).slice(1);
                if (!nextUrl.trim()) {
                  onUpdate({ recommendedResources: rest });
                  return;
                }
                const existingFirst = topic.recommendedResources?.[0];
                onUpdate({
                  recommendedResources: [
                    {
                      title: existingFirst?.title || topic.title || 'Reference',
                      type: existingFirst?.type || 'DOCUMENTATION',
                      url: nextUrl,
                      description: existingFirst?.description || '',
                      verified: existingFirst?.verified ?? true,
                    },
                    ...rest,
                  ],
                });
              }}
              placeholder="Resource link (https://...)"
              aria-label={`Resource link for ${topic.title}`}
              className="pl-8 text-xs text-slate-600"
            />
          </div>
          {sections.length > 1 && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Phase:</span>
              <select
                value={sIdx}
                disabled={totalTopics <= 1}
                onChange={(e) => onMoveToSection(Number(e.target.value))}
                aria-label={`Move topic ${topic.title} to another phase`}
                title={
                  totalTopics <= 1
                    ? 'A phase must keep at least one topic'
                    : 'Move node to another phase'
                }
                className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {sections.map((sec, idx) => (
                  <option key={idx} value={idx}>
                    {sec.phaseLabel ? `${sec.phaseLabel}: ${sec.title}` : sec.title}
                  </option>
                ))}
              </select>
            </div>
          )}
          {topic.subtopics.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {topic.subtopics.map((st, stIdx) => (
                <Badge key={stIdx} variant="slate">
                  {st}
                </Badge>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={onMoveUp}
            disabled={tIdx === 0}
            aria-label="Move node up"
            title="Move node up"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-navy-900 disabled:opacity-30 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={tIdx >= totalTopics - 1}
            aria-label="Move node down"
            title="Move node down"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-navy-900 disabled:opacity-30 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            disabled={totalTopics <= 1}
            aria-label="Remove topic"
            title="Remove node"
            className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function SortablePhaseCard({
  id,
  section,
  sIdx,
  totalSections,
  sections,
  onUpdatePhaseLabel,
  onUpdatePhaseTitle,
  onMovePhaseUp,
  onMovePhaseDown,
  onAddTopic,
  onRemovePhase,
  onUpdateTopic,
  onMoveTopic,
  onMoveTopicToSection,
  onRemoveTopic,
  onReorderTopics,
  sensors,
}: {
  id: string;
  section: SectionDraft;
  sIdx: number;
  totalSections: number;
  sections: SectionDraft[];
  onUpdatePhaseLabel: (value: string) => void;
  onUpdatePhaseTitle: (value: string) => void;
  onMovePhaseUp: () => void;
  onMovePhaseDown: () => void;
  onAddTopic: () => void;
  onRemovePhase: () => void;
  onUpdateTopic: (tIdx: number, patch: Partial<TopicDraft>) => void;
  onMoveTopic: (fromIdx: number, toIdx: number) => void;
  onMoveTopicToSection: (tIdx: number, targetSectionIdx: number) => void;
  onRemoveTopic: (tIdx: number) => void;
  onReorderTopics: (oldIndex: number, newIndex: number) => void;
  sensors: ReturnType<typeof useSensors>;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.65 : 1,
  };

  const topicIds = section.topics.map((_, tIdx) => `topic-${sIdx}-${tIdx}`);

  const handleTopicDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = topicIds.indexOf(String(active.id));
    const newIndex = topicIds.indexOf(String(over.id));
    if (oldIndex !== -1 && newIndex !== -1) {
      onReorderTopics(oldIndex, newIndex);
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/40"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-1 items-center gap-2">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag to reorder phase ${section.title}`}
            title="Drag to reorder phase"
            className="cursor-grab rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-navy-900 active:cursor-grabbing dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <div className="flex-1 space-y-2 sm:flex sm:gap-2 sm:space-y-0">
            <Input
              value={section.phaseLabel || ''}
              onChange={(e) => onUpdatePhaseLabel(e.target.value)}
              placeholder="Phase label"
              className="bg-white sm:w-44"
            />
            <Input
              value={section.title}
              onChange={(e) => onUpdatePhaseTitle(e.target.value)}
              className="bg-white font-semibold"
            />
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onMovePhaseUp}
            disabled={sIdx === 0}
            aria-label="Move phase up"
            title="Move phase up"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onMovePhaseDown}
            disabled={sIdx >= totalSections - 1}
            aria-label="Move phase down"
            title="Move phase down"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onAddTopic}>
            <Plus className="h-3.5 w-3.5" />
            Add Topic
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRemovePhase}
            disabled={totalSections <= 1}
            title="Remove phase"
          >
            <Trash2 className="h-3.5 w-3.5 text-red-500" />
          </Button>
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleTopicDragEnd}
      >
        <SortableContext items={topicIds} strategy={verticalListSortingStrategy}>
          <div className="space-y-2.5">
            {section.topics.map((topic, tIdx) => (
              <SortableTopicCard
                key={topicIds[tIdx]}
                id={topicIds[tIdx]}
                topic={topic}
                sIdx={sIdx}
                tIdx={tIdx}
                totalTopics={section.topics.length}
                sections={sections}
                onUpdate={(patch) => onUpdateTopic(tIdx, patch)}
                onMoveUp={() => onMoveTopic(tIdx, tIdx - 1)}
                onMoveDown={() => onMoveTopic(tIdx, tIdx + 1)}
                onMoveToSection={(targetIdx) => onMoveTopicToSection(tIdx, targetIdx)}
                onRemove={() => onRemoveTopic(tIdx)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}

export function RoadmapPreviewEditor({
  draft,
  onChange,
  onSave,
  onRegenerate,
  onCancel,
  saving = false,
  regenerating = false,
  badgeLabel = 'Editable Preview — Not Saved Yet',
}: {
  draft: GeneratedRoadmap;
  onChange: (next: GeneratedRoadmap) => void;
  onSave: () => void;
  onRegenerate?: () => void;
  onCancel: () => void;
  saving?: boolean;
  regenerating?: boolean;
  badgeLabel?: string;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const updateTopic = (sIdx: number, tIdx: number, patch: Partial<TopicDraft>) => {
    const sections = draft.sections.map((s, si) =>
      si !== sIdx
        ? s
        : {
            ...s,
            topics: s.topics.map((t, ti) => (ti !== tIdx ? t : { ...t, ...patch })),
          },
    );
    onChange({ ...draft, sections });
  };

  const removeTopic = (sIdx: number, tIdx: number) => {
    const sections = draft.sections.map((s, si) =>
      si !== sIdx
        ? s
        : { ...s, topics: s.topics.filter((_, ti) => ti !== tIdx) },
    );
    onChange({ ...draft, sections });
  };

  const addTopic = (sIdx: number) => {
    const sections = draft.sections.map((s, si) =>
      si !== sIdx
        ? s
        : {
            ...s,
            topics: [
              ...s.topics,
              {
                title: 'New Custom Topic',
                description: 'Edit description and objectives before saving.',
                difficulty: draft.difficulty,
                priority: 'MEDIUM' as const,
                estimatedMinutes: 60,
                prerequisites: [],
                learningObjectives: [],
                subtopics: [],
                recommendedResources: [],
              },
            ],
          },
    );
    onChange({ ...draft, sections });
  };

  const reorderTopics = (sIdx: number, oldIndex: number, newIndex: number) => {
    if (
      oldIndex < 0 ||
      newIndex < 0 ||
      oldIndex === newIndex ||
      oldIndex >= draft.sections[sIdx].topics.length ||
      newIndex >= draft.sections[sIdx].topics.length
    ) {
      return;
    }
    const sections = draft.sections.map((s, si) =>
      si !== sIdx ? s : { ...s, topics: arrayMove(s.topics, oldIndex, newIndex) },
    );
    onChange({ ...draft, sections });
  };

  const moveTopicToSection = (fromSectionIdx: number, tIdx: number, targetSectionIdx: number) => {
    if (
      fromSectionIdx === targetSectionIdx ||
      targetSectionIdx < 0 ||
      targetSectionIdx >= draft.sections.length ||
      draft.sections[fromSectionIdx].topics.length <= 1
    ) {
      return;
    }
    const topicToMove = draft.sections[fromSectionIdx].topics[tIdx];
    if (!topicToMove) return;

    const sections = draft.sections.map((s, si) => {
      if (si === fromSectionIdx) {
        return { ...s, topics: s.topics.filter((_, ti) => ti !== tIdx) };
      }
      if (si === targetSectionIdx) {
        return { ...s, topics: [...s.topics, topicToMove] };
      }
      return s;
    });
    onChange({ ...draft, sections });
  };

  const reorderSections = (oldIndex: number, newIndex: number) => {
    if (
      oldIndex < 0 ||
      newIndex < 0 ||
      oldIndex === newIndex ||
      oldIndex >= draft.sections.length ||
      newIndex >= draft.sections.length
    ) {
      return;
    }
    onChange({
      ...draft,
      sections: arrayMove(draft.sections, oldIndex, newIndex),
    });
  };

  const addSection = () => {
    const nextNum = draft.sections.length + 1;
    onChange({
      ...draft,
      sections: [
        ...draft.sections,
        {
          title: `New Phase ${nextNum}`,
          phaseLabel: `Phase ${nextNum}`,
          description: '',
          topics: [
            {
              title: 'New Topic',
              description: 'Add topic description and objectives.',
              difficulty: draft.difficulty,
              priority: 'MEDIUM' as const,
              estimatedMinutes: 60,
              prerequisites: [],
              learningObjectives: [],
              subtopics: [],
              recommendedResources: [],
            },
          ],
        },
      ],
    });
  };

  const removeSection = (sIdx: number) => {
    if (draft.sections.length <= 1) return;
    onChange({
      ...draft,
      sections: draft.sections.filter((_, i) => i !== sIdx),
    });
  };

  const phaseIds = draft.sections.map((_, sIdx) => `phase-${sIdx}`);

  const handlePhaseDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = phaseIds.indexOf(String(active.id));
    const newIndex = phaseIds.indexOf(String(over.id));
    if (oldIndex !== -1 && newIndex !== -1) {
      reorderSections(oldIndex, newIndex);
    }
  };

  return (
    <Card className="border-blue-200 shadow-elevated">
      <CardHeader className="border-b border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge variant="violet" className="mb-2">
              {badgeLabel}
            </Badge>
            <CardTitle>Review &amp; Customize Before Saving</CardTitle>
          </div>
          <div className="flex flex-wrap gap-2">
            {onRegenerate && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRegenerate}
                loading={regenerating}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerate
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={onCancel}>
              <X className="h-3.5 w-3.5" />
              Cancel
            </Button>
            <Button variant="gradient" size="sm" onClick={onSave} loading={saving}>
              <Save className="h-3.5 w-3.5" />
              Save Roadmap
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Roadmap Title
            </label>
            <Input
              value={draft.title}
              onChange={(e) => onChange({ ...draft, title: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Category
            </label>
            <Input
              value={draft.category}
              onChange={(e) => onChange({ ...draft, category: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Description
          </label>
          <Textarea
            value={draft.description}
            onChange={(e) => onChange({ ...draft, description: e.target.value })}
          />
        </div>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handlePhaseDragEnd}
        >
          <SortableContext items={phaseIds} strategy={verticalListSortingStrategy}>
            <div className="space-y-4">
              {draft.sections.map((section, sIdx) => (
                <SortablePhaseCard
                  key={phaseIds[sIdx]}
                  id={phaseIds[sIdx]}
                  section={section}
                  sIdx={sIdx}
                  totalSections={draft.sections.length}
                  sections={draft.sections}
                  sensors={sensors}
                  onUpdatePhaseLabel={(val) => {
                    const sections = draft.sections.map((s, i) =>
                      i === sIdx ? { ...s, phaseLabel: val } : s,
                    );
                    onChange({ ...draft, sections });
                  }}
                  onUpdatePhaseTitle={(val) => {
                    const sections = draft.sections.map((s, i) =>
                      i === sIdx ? { ...s, title: val } : s,
                    );
                    onChange({ ...draft, sections });
                  }}
                  onMovePhaseUp={() => reorderSections(sIdx, sIdx - 1)}
                  onMovePhaseDown={() => reorderSections(sIdx, sIdx + 1)}
                  onAddTopic={() => addTopic(sIdx)}
                  onRemovePhase={() => removeSection(sIdx)}
                  onUpdateTopic={(tIdx, patch) => updateTopic(sIdx, tIdx, patch)}
                  onMoveTopic={(fromIdx, toIdx) => reorderTopics(sIdx, fromIdx, toIdx)}
                  onMoveTopicToSection={(tIdx, targetIdx) =>
                    moveTopicToSection(sIdx, tIdx, targetIdx)
                  }
                  onRemoveTopic={(tIdx) => removeTopic(sIdx, tIdx)}
                  onReorderTopics={(oldIdx, newIdx) => reorderTopics(sIdx, oldIdx, newIdx)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>

        <Button type="button" variant="outline" size="sm" onClick={addSection}>
          <Plus className="h-3.5 w-3.5" />
          Add Phase
        </Button>
      </CardContent>
    </Card>
  );
}
