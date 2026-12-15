import type { TopicStatus } from '@zuno/shared';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  Columns3,
  ExternalLink,
  GitFork,
  Kanban,
  ListChecks,
  PauseCircle,
  Play,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import {
  DIFFICULTY_LABELS,
  RESOURCE_TYPE_LABELS,
  STATUS_LABELS,
  cn,
  formatMinutes,
} from '../../lib/utils';
import type { RoadmapFull, TopicDetail } from '../../pages/RoadmapDetailPage';
import { Badge, statusBadgeVariant } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Dialog } from '../ui/dialog';
import { Select, Textarea } from '../ui/input';
import { Progress } from '../ui/progress';

export type RoadmapViewMode = 'graph' | 'timeline' | 'kanban' | 'list';

function StatusIcon({ status }: { status: TopicStatus }) {
  switch (status) {
    case 'COMPLETED':
      return <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" />;
    case 'IN_PROGRESS':
      return <Sparkles className="h-4.5 w-4.5 shrink-0 text-blue-600" />;
    case 'ON_HOLD':
      return <PauseCircle className="h-4.5 w-4.5 shrink-0 text-amber-600" />;
    default:
      return <Circle className="h-4.5 w-4.5 shrink-0 text-slate-300" />;
  }
}

function topicCardBorder(status: TopicStatus) {
  switch (status) {
    case 'COMPLETED':
      return 'border-emerald-300 bg-emerald-50/35 hover:border-emerald-400';
    case 'IN_PROGRESS':
      return 'border-blue-300 bg-blue-50/40 hover:border-blue-500 shadow-soft';
    case 'ON_HOLD':
      return 'border-amber-300 bg-amber-50/35 hover:border-amber-400';
    default:
      return 'border-slate-200 bg-white hover:border-blue-300';
  }
}

export function RoadmapVisualizer({
  roadmap,
  onStatusChange,
  onToggleSubtopic,
  onSaveNotes,
  onStudyTopic,
  onQuizTopic,
  savingNotes = false,
}: {
  roadmap: RoadmapFull;
  onStatusChange: (topicId: string, status: TopicStatus) => void;
  onToggleSubtopic: (topic: TopicDetail, subtopicId: string) => void;
  onSaveNotes: (topicId: string, notes: string) => void;
  onStudyTopic: (topicId: string) => void;
  onQuizTopic: (topicId: string) => void;
  savingNotes?: boolean;
}) {
  const [viewMode, setViewMode] = useState<RoadmapViewMode>('graph');
  const [inspectedTopicId, setInspectedTopicId] = useState<string | null>(null);
  const [expandedListTopicId, setExpandedListTopicId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [editingNotes, setEditingNotes] = useState(false);

  const allTopics = roadmap.sections.flatMap((s) => s.topics);
  const inspectedTopic = allTopics.find((t) => t.id === inspectedTopicId) || null;

  const openInspector = (topic: TopicDetail) => {
    setInspectedTopicId(topic.id);
    setNotesDraft(topic.notes || '');
    setEditingNotes(false);
  };

  const viewTabs: Array<{ id: RoadmapViewMode; label: string; icon: typeof GitFork }> = [
    { id: 'graph', label: 'Visual Roadmap', icon: GitFork },
    { id: 'timeline', label: 'Phase Columns', icon: Columns3 },
    { id: 'kanban', label: 'Status Board', icon: Kanban },
    { id: 'list', label: 'Detailed List', icon: ListChecks },
  ];

  return (
    <div className="space-y-6">
      {/* View Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {viewTabs.map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all',
                  active
                    ? 'zuno-gradient-bg text-white shadow-soft'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 px-1">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Completed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            In Progress
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            On Hold
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
            Not Started
          </span>
        </div>
      </div>

      {/* 1. VISUAL FLOWCHART / GRAPH VIEW */}
      {viewMode === 'graph' && (
        <div className="relative rounded-3xl border border-slate-200/90 bg-gradient-to-b from-slate-50/70 via-white to-slate-50/60 p-5 sm:p-8">
          <div className="mx-auto max-w-5xl space-y-10">
            {roadmap.sections.map((section, sIdx) => {
              const completedInSec = section.topics.filter(
                (t) => t.status === 'COMPLETED',
              ).length;
              const secPct =
                section.topics.length === 0
                  ? 0
                  : Math.round((completedInSec / section.topics.length) * 100);

              return (
                <div key={section.id} className="relative">
                  {/* Connector line from previous phase */}
                  {sIdx > 0 && (
                    <div className="mx-auto -mt-10 mb-2 flex flex-col items-center">
                      <div className="h-8 w-0.5 bg-gradient-to-b from-blue-300 to-violet-500" />
                      <div className="h-2.5 w-2.5 rotate-45 border-b-2 border-r-2 border-violet-500 -mt-1.5" />
                    </div>
                  )}

                  {/* Phase Hub Node */}
                  <div className="mx-auto max-w-xl rounded-2xl border-2 border-navy-900/15 bg-white p-5 shadow-soft">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-7 items-center rounded-lg zuno-gradient-bg px-2.5 text-xs font-bold text-white">
                          {section.phaseLabel || `Phase ${sIdx + 1}`}
                        </span>
                        <h3 className="font-display text-lg font-extrabold text-navy-900">
                          {section.title}
                        </h3>
                      </div>
                      <Badge variant="blue">
                        {completedInSec}/{section.topics.length} done ({secPct}%)
                      </Badge>
                    </div>
                    {section.description && (
                      <p className="mt-1.5 text-xs text-slate-600">{section.description}</p>
                    )}
                    <Progress value={secPct} className="mt-3 h-1.5" />
                  </div>

                  {/* Branch Connector Stem */}
                  {section.topics.length > 0 && (
                    <div className="mx-auto flex flex-col items-center">
                      <div className="h-6 w-0.5 bg-blue-300" />
                      <div className="hidden h-0.5 w-2/3 bg-gradient-to-r from-blue-200 via-blue-400 to-violet-300 md:block" />
                    </div>
                  )}

                  {/* Topic Nodes Grid */}
                  <div className="mt-3 grid gap-4 md:grid-cols-2">
                    {section.topics.map((topic, tIdx) => (
                      <div
                        key={topic.id}
                        className={cn(
                          'group relative rounded-2xl border-2 p-4 transition-all cursor-pointer',
                          topicCardBorder(topic.status),
                        )}
                        onClick={() => openInspector(topic)}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <StatusIcon status={topic.status} />
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Node {sIdx + 1}.{tIdx + 1} · {topic.priority}
                              </span>
                              <h4 className="font-display text-sm font-bold text-navy-900 group-hover:text-blue-600">
                                {topic.title}
                              </h4>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-600 border border-slate-200 shrink-0">
                            <Clock className="h-3 w-3" />
                            {formatMinutes(topic.estimatedMinutes)}
                          </span>
                        </div>

                        {topic.description && (
                          <p className="mt-2 text-xs text-slate-600 line-clamp-2">
                            {topic.description}
                          </p>
                        )}

                        {/* Subtopic Branches */}
                        {topic.subtopics?.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2.5">
                            {topic.subtopics.slice(0, 4).map((st) => (
                              <span
                                key={st.id}
                                className={cn(
                                  'rounded-md border px-2 py-0.5 text-[11px] font-medium',
                                  st.completed
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 line-through'
                                    : 'border-slate-200 bg-white text-slate-700',
                                )}
                              >
                                {st.title}
                              </span>
                            ))}
                            {topic.subtopics.length > 4 && (
                              <span className="text-[11px] font-medium text-slate-400 px-1">
                                +{topic.subtopics.length - 4} more
                              </span>
                            )}
                          </div>
                        )}

                        <div
                          className="mt-3 flex items-center justify-between gap-2 pt-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600">
                            Inspect node
                            <ChevronRight className="h-3 w-3" />
                          </span>
                          {roadmap.isOwner && (
                            <Select
                              value={topic.status}
                              onChange={(e) =>
                                onStatusChange(topic.id, e.target.value as TopicStatus)
                              }
                              className="h-7 w-32 text-[11px]"
                              aria-label={`Change status for ${topic.title}`}
                            >
                              <option value="NOT_STARTED">Not Started</option>
                              <option value="IN_PROGRESS">In Progress</option>
                              <option value="COMPLETED">Completed</option>
                              <option value="ON_HOLD">On Hold</option>
                            </Select>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. HORIZONTAL PHASE COLUMNS / TIMELINE VIEW */}
      {viewMode === 'timeline' && (
        <div className="flex gap-5 overflow-x-auto pb-4">
          {roadmap.sections.map((section, sIdx) => {
            const completed = section.topics.filter(
              (t) => t.status === 'COMPLETED',
            ).length;
            const pct =
              section.topics.length === 0
                ? 0
                : Math.round((completed / section.topics.length) * 100);

            return (
              <div
                key={section.id}
                className="w-80 shrink-0 rounded-2xl border border-slate-200 bg-white shadow-soft flex flex-col"
              >
                <div className="border-b border-slate-100 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                      {section.phaseLabel || `Phase ${sIdx + 1}`}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {completed}/{section.topics.length}
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-base font-bold text-navy-900">
                    {section.title}
                  </h3>
                  <Progress value={pct} className="mt-2.5 h-1.5" />
                </div>

                <div className="flex-1 space-y-2.5 bg-slate-50/60 p-3">
                  {section.topics.map((topic) => (
                    <div
                      key={topic.id}
                      onClick={() => openInspector(topic)}
                      className={cn(
                        'cursor-pointer rounded-xl border p-3 transition-all',
                        topicCardBorder(topic.status),
                      )}
                    >
                      <div className="flex items-start gap-2">
                        <StatusIcon status={topic.status} />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-navy-900">
                            {topic.title}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {formatMinutes(topic.estimatedMinutes)} ·{' '}
                            {topic.subtopics?.length || 0} subtopics
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. KANBAN BOARD VIEW */}
      {viewMode === 'kanban' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {(
            [
              { status: 'NOT_STARTED', title: 'Not Started', dot: 'bg-slate-400' },
              { status: 'IN_PROGRESS', title: 'In Progress', dot: 'bg-blue-600' },
              { status: 'COMPLETED', title: 'Completed', dot: 'bg-emerald-600' },
              { status: 'ON_HOLD', title: 'On Hold', dot: 'bg-amber-500' },
            ] as Array<{ status: TopicStatus; title: string; dot: string }>
          ).map((col) => {
            const colTopics = allTopics.filter((t) => t.status === col.status);
            return (
              <div
                key={col.status}
                className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5"
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${col.dot}`} />
                    <h4 className="text-sm font-bold text-navy-900">{col.title}</h4>
                  </div>
                  <Badge variant="slate">{colTopics.length}</Badge>
                </div>

                <div className="space-y-2.5">
                  {colTopics.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-white/70 p-4 text-center text-xs text-slate-400">
                      No topics
                    </p>
                  ) : (
                    colTopics.map((topic) => (
                      <div
                        key={topic.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                      >
                        <button
                          type="button"
                          onClick={() => openInspector(topic)}
                          className="text-left font-semibold text-sm text-navy-900 hover:text-blue-600"
                        >
                          {topic.title}
                        </button>
                        <p className="mt-1 text-xs text-slate-500">
                          {formatMinutes(topic.estimatedMinutes)} · {topic.priority}
                        </p>
                        {roadmap.isOwner && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {col.status !== 'IN_PROGRESS' && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => onStatusChange(topic.id, 'IN_PROGRESS')}
                              >
                                Start
                              </Button>
                            )}
                            {col.status !== 'COMPLETED' && (
                              <Button
                                variant="primary"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => onStatusChange(topic.id, 'COMPLETED')}
                              >
                                Complete
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. DETAILED LIST VIEW */}
      {viewMode === 'list' && (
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
                {section.topics.map((topic) => {
                  const expanded = expandedListTopicId === topic.id;
                  return (
                    <div key={topic.id} className="p-5 transition hover:bg-slate-50/60">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedListTopicId(expanded ? null : topic.id)
                          }
                          className="flex flex-1 items-start gap-3 text-left"
                        >
                          <StatusIcon status={topic.status} />
                          <div>
                            <h4 className="font-semibold text-navy-900">{topic.title}</h4>
                            {topic.description && (
                              <p className="mt-0.5 text-xs text-slate-500">
                                {topic.description}
                              </p>
                            )}
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span>
                                {formatMinutes(topic.actualMinutes)} /{' '}
                                {formatMinutes(topic.estimatedMinutes)}
                              </span>
                              <span>· {DIFFICULTY_LABELS[topic.difficulty]}</span>
                              <span>· Priority: {topic.priority}</span>
                            </div>
                          </div>
                        </button>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openInspector(topic)}
                          >
                            Details
                          </Button>
                          {roadmap.isOwner && (
                            <Select
                              value={topic.status}
                              onChange={(e) =>
                                onStatusChange(topic.id, e.target.value as TopicStatus)
                              }
                              className="h-9 w-36 text-xs"
                              aria-label={`Status for ${topic.title}`}
                            >
                              <option value="NOT_STARTED">Not Started</option>
                              <option value="IN_PROGRESS">In Progress</option>
                              <option value="COMPLETED">Completed</option>
                              <option value="ON_HOLD">On Hold</option>
                            </Select>
                          )}
                        </div>
                      </div>

                      {expanded && (
                        <div className="mt-4 ml-8 space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                          {topic.subtopics?.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-xs font-semibold uppercase text-slate-500">
                                Subtopics
                              </p>
                              {topic.subtopics.map((st) => (
                                <label
                                  key={st.id}
                                  className="flex items-center gap-2 text-sm text-slate-700"
                                >
                                  <input
                                    type="checkbox"
                                    checked={st.completed}
                                    disabled={!roadmap.isOwner}
                                    onChange={() => onToggleSubtopic(topic, st.id)}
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
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* TOPIC NODE INSPECTOR DIALOG */}
      <Dialog
        open={Boolean(inspectedTopic)}
        onClose={() => setInspectedTopicId(null)}
        title={inspectedTopic?.title || 'Topic Details'}
        description={
          inspectedTopic
            ? `${DIFFICULTY_LABELS[inspectedTopic.difficulty]} · Priority ${inspectedTopic.priority} · Est. ${formatMinutes(inspectedTopic.estimatedMinutes)}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {inspectedTopic && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
              <Badge variant={statusBadgeVariant(inspectedTopic.status)}>
                {STATUS_LABELS[inspectedTopic.status]}
              </Badge>
              {roadmap.isOwner && (
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={inspectedTopic.status}
                    onChange={(e) =>
                      onStatusChange(inspectedTopic.id, e.target.value as TopicStatus)
                    }
                    className="h-8 w-36 text-xs"
                  >
                    <option value="NOT_STARTED">Not Started</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="ON_HOLD">On Hold</option>
                  </Select>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onStudyTopic(inspectedTopic.id)}
                  >
                    <Play className="h-3.5 w-3.5 text-blue-600" />
                    Study
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onQuizTopic(inspectedTopic.id)}
                  >
                    <BookOpen className="h-3.5 w-3.5 text-violet-600" />
                    Quiz Me
                  </Button>
                </div>
              )}
            </div>

            {inspectedTopic.description && (
              <p className="text-sm text-slate-700 leading-relaxed">
                {inspectedTopic.description}
              </p>
            )}

            {inspectedTopic.learningObjectives?.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Learning Objectives
                </p>
                <ul className="mt-2 list-disc pl-5 space-y-1 text-sm text-slate-700">
                  {inspectedTopic.learningObjectives.map((obj, idx) => (
                    <li key={idx}>{obj}</li>
                  ))}
                </ul>
              </div>
            )}

            {inspectedTopic.subtopics?.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Subtopics Checklist
                </p>
                <div className="mt-2 space-y-2">
                  {inspectedTopic.subtopics.map((st) => (
                    <label
                      key={st.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={st.completed}
                        disabled={!roadmap.isOwner}
                        onChange={() => onToggleSubtopic(inspectedTopic, st.id)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <span className={st.completed ? 'line-through text-slate-400' : ''}>
                        {st.title}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {roadmap.isOwner && (
              <div>
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Personal Notes
                  </p>
                  {!editingNotes && (
                    <button
                      type="button"
                      onClick={() => {
                        setNotesDraft(inspectedTopic.notes || '');
                        setEditingNotes(true);
                      }}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      Edit notes
                    </button>
                  )}
                </div>
                {editingNotes ? (
                  <div className="mt-2 space-y-2">
                    <Textarea
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      placeholder="Write study notes, takeaways, or formulas..."
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingNotes(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={savingNotes}
                        onClick={() => {
                          onSaveNotes(inspectedTopic.id, notesDraft);
                          setEditingNotes(false);
                        }}
                      >
                        Save Notes
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                    {inspectedTopic.notes || 'No personal notes yet.'}
                  </p>
                )}
              </div>
            )}

            {inspectedTopic.resources?.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Resources
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {inspectedTopic.resources.map((res) => (
                    <div
                      key={res.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-navy-900">{res.title}</p>
                        <span className="text-slate-500">
                          {RESOURCE_TYPE_LABELS[res.type] || res.type}
                        </span>
                      </div>
                      {res.url && (
                        <a
                          href={res.url}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-2 text-blue-600 hover:text-blue-700"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
