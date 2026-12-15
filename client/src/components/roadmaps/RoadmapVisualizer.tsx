import type { TopicStatus } from '@zuno/shared';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  Columns3,
  ExternalLink,
  Flag,
  GitFork,
  Kanban,
  ListChecks,
  PauseCircle,
  Play,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
      return 'border-emerald-400/90 bg-white hover:border-emerald-500 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.22)] dark:border-emerald-500/70 dark:bg-[#0D1A24] dark:shadow-[0_0_26px_-10px_rgba(16,185,129,0.45)]';
    case 'IN_PROGRESS':
      return 'border-amber-400 bg-white hover:border-blue-500 shadow-[0_10px_28px_-8px_rgba(245,158,11,0.25)] dark:border-amber-400/80 dark:bg-[#141726] dark:shadow-[0_0_28px_-10px_rgba(245,158,11,0.4)]';
    case 'ON_HOLD':
      return 'border-amber-300 bg-white hover:border-amber-400 shadow-soft dark:border-amber-500/50 dark:bg-[#161925]';
    default:
      return 'border-slate-200/90 bg-slate-50/90 hover:border-blue-400 shadow-2xs dark:border-slate-700/75 dark:bg-[#121A2B]/90 dark:hover:border-blue-500/60';
  }
}

function formatShortDate(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getTopicProgressPct(topic: TopicDetail): number {
  if (topic.status === 'COMPLETED') return 100;
  if (topic.subtopics && topic.subtopics.length > 0) {
    const done = topic.subtopics.filter((s) => s.completed).length;
    return Math.round((done / topic.subtopics.length) * 100);
  }
  if (topic.estimatedMinutes > 0 && topic.actualMinutes > 0) {
    return Math.min(95, Math.round((topic.actualMinutes / topic.estimatedMinutes) * 100));
  }
  return 0;
}

function CircularRing({ pct }: { pct: number }) {
  const r = 18;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(100, Math.max(0, pct)) / 100) * circ;
  return (
    <svg width="46" height="46" viewBox="0 0 46 46" className="shrink-0" aria-hidden="true">
      <circle
        cx="23"
        cy="23"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="4.5"
        className="text-slate-200 dark:text-slate-700/80"
      />
      <circle
        cx="23"
        cy="23"
        r={r}
        fill="none"
        stroke="#F59E0B"
        strokeWidth="4.5"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 23 23)"
      />
    </svg>
  );
}

function PhaseConnectorArrow({ split = false }: { split?: boolean }) {
  if (split) {
    return (
      <div className="hidden md:flex justify-center py-0.5" aria-hidden="true">
        <svg width="360" height="44" viewBox="0 0 360 44" fill="none">
          <defs>
            <linearGradient id="zunoSplitGradL" x1="180" y1="0" x2="70" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8B5CF6" />
              <stop offset="100%" stopColor="#64748B" />
            </linearGradient>
            <linearGradient id="zunoSplitGradR" x1="180" y1="0" x2="290" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8B5CF6" />
              <stop offset="100%" stopColor="#64748B" />
            </linearGradient>
          </defs>
          <path d="M 180 2 C 180 24, 70 16, 70 40" stroke="url(#zunoSplitGradL)" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M 64 34 L 70 41 L 76 34" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 180 2 C 180 24, 290 16, 290 40" stroke="url(#zunoSplitGradR)" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M 284 34 L 290 41 L 296 34" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    );
  }

  return (
    <div className="flex justify-center py-0.5" aria-hidden="true">
      <svg width="84" height="40" viewBox="0 0 84 40" fill="none">
        <defs>
          <linearGradient id="zunoDownArrowGrad" x1="42" y1="0" x2="42" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="60%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
        <path d="M 42 2 L 42 35" stroke="url(#zunoDownArrowGrad)" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M 35 28 L 42 36 L 49 28" stroke="#8B5CF6" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function GraphTopicNodeCard({
  topic,
  nodeTitle,
  nodeDescription,
  nodeDifficulty,
  nodePriority,
  estimatedMinutes,
  labelPrefix,
  width,
  left,
  top,
  selected = false,
  onOpen,
  onToggleSubtopic,
}: {
  topic: TopicDetail | null;
  nodeTitle: string;
  nodeDescription?: string;
  nodeDifficulty?: string;
  nodePriority?: string;
  estimatedMinutes: number;
  labelPrefix?: string;
  width?: number;
  left?: number;
  top?: number;
  selected?: boolean;
  onOpen?: () => void;
  onToggleSubtopic?: (topic: TopicDetail, subtopicId: string) => void;
}) {
  const status: TopicStatus = topic?.status || 'NOT_STARTED';
  const pct = topic ? getTopicProgressPct(topic) : 0;
  const completedDate = formatShortDate(topic?.completedAt);
  const actualMins = topic?.actualMinutes ?? 0;
  const estMins = topic?.estimatedMinutes ?? estimatedMinutes;
  const remainingMins = Math.max(0, estMins - actualMins);
  const isInProgress = status === 'IN_PROGRESS';
  const isPositioned = left !== undefined && top !== undefined && width !== undefined;
  const subtopics = topic?.subtopics || [];

  return (
    <div
      role={topic ? 'button' : undefined}
      tabIndex={topic ? 0 : undefined}
      onClick={() => topic && onOpen?.()}
      onKeyDown={(e) => {
        if (topic && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onOpen?.();
        }
      }}
      style={
        isPositioned
          ? { left: `${left}px`, top: `${top}px`, width: `${width}px` }
          : undefined
      }
      className={cn(
        'flex flex-col justify-between rounded-2xl border-2 p-4 transition-all',
        isPositioned ? 'absolute' : 'h-full',
        topic ? 'cursor-pointer hover:-translate-y-0.5' : '',
        selected && 'ring-2 ring-violet-500/70 ring-offset-2 dark:ring-offset-[#0D1424]',
        topicCardBorder(status),
      )}
    >
      <div>
        {/* Header Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p
              className={cn(
                'text-[10px] font-bold uppercase tracking-wider',
                topic?.priority === 'CRITICAL'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isInProgress
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-400 dark:text-slate-400',
              )}
            >
              {labelPrefix ? `${labelPrefix} · ` : ''}
              {topic?.priority || nodePriority || DIFFICULTY_LABELS[nodeDifficulty || 'BEGINNER']}
            </p>
            <h5 className="mt-0.5 font-display text-sm font-bold leading-snug text-navy-900 dark:text-white line-clamp-1">
              {topic?.title || nodeTitle}
            </h5>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {formatMinutes(estMins)}
            </p>
          </div>

          {status === 'COMPLETED' ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
              <span>Completed</span>
              <Check className="h-3.5 w-3.5 stroke-[3]" />
            </span>
          ) : isInProgress ? (
            <span className="inline-flex shrink-0 items-center text-[10px] font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              {pct > 0 ? `In Progress (${pct}%)` : 'In Progress'}
            </span>
          ) : status === 'ON_HOLD' ? (
            <span className="inline-flex shrink-0 items-center text-[10px] font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              On Hold
            </span>
          ) : (
            <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
              {DIFFICULTY_LABELS[topic?.difficulty || nodeDifficulty || 'BEGINNER']}
            </span>
          )}
        </div>

        {/* Middle Content: In-Progress checklist + ring, or Subtopics/Blocks */}
        {isInProgress ? (
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              {subtopics.length > 0 ? (
                subtopics.slice(0, 3).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (topic && onToggleSubtopic) onToggleSubtopic(topic, st.id);
                    }}
                    className="flex w-full items-center gap-2 text-left text-xs text-slate-700 hover:text-navy-900 dark:text-slate-300 dark:hover:text-white"
                  >
                    {st.completed ? (
                      <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] bg-emerald-500 text-white">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    ) : (
                      <span className="h-3.5 w-3.5 shrink-0 rounded-[4px] border border-slate-300 dark:border-slate-600" />
                    )}
                    <span className={cn('truncate', st.completed && 'text-slate-500 dark:text-slate-400')}>
                      {st.title}
                    </span>
                  </button>
                ))
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {topic?.description || nodeDescription || 'Currently active milestone'}
                </p>
              )}
            </div>
            <CircularRing pct={pct || 15} />
          </div>
        ) : subtopics.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {subtopics.slice(0, 3).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (topic && onToggleSubtopic) onToggleSubtopic(topic, st.id);
                }}
                className={cn(
                  'inline-flex max-w-[138px] items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-medium transition-colors',
                  st.completed
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-blue-400 dark:border-slate-700 dark:bg-[#192238] dark:text-slate-300 dark:hover:border-blue-500/60',
                )}
                title={st.title}
              >
                <span className="truncate">{st.title}</span>
              </button>
            ))}
            {subtopics.length > 3 && (
              <span className="text-[10px] font-semibold text-slate-400">
                +{subtopics.length - 3}
              </span>
            )}
          </div>
        ) : (
          <div className="mt-3 flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
              {topic?.description || nodeDescription || 'Open node for notes & quiz'}
            </p>
            <div className="flex shrink-0 gap-0.5" aria-hidden="true">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={cn(
                    'h-2.5 w-2 rounded-[2px]',
                    status === 'COMPLETED'
                      ? 'bg-emerald-400'
                      : 'bg-slate-200 dark:bg-slate-700',
                  )}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Footer */}
      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {status === 'COMPLETED'
            ? completedDate
              ? `Finished ${completedDate}`
              : 'Completed'
            : isInProgress
              ? remainingMins > 0
                ? `${formatMinutes(remainingMins)} left`
                : `${formatMinutes(actualMins)} logged`
              : `${subtopics.length || 0} subtopics`}
        </span>

        {topic && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen?.();
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all',
              status === 'COMPLETED'
                ? 'border border-slate-200 bg-white text-navy-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#162033] dark:text-slate-100 dark:hover:bg-slate-800'
                : isInProgress
                  ? 'zuno-gradient-bg text-white shadow-2xs hover:opacity-95'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-[#192238] dark:text-slate-200 dark:hover:border-blue-500',
            )}
          >
            <span>
              {status === 'COMPLETED'
                ? 'Review Node'
                : isInProgress
                  ? 'Continue Learning'
                  : 'Open Node'}
            </span>
            {isInProgress && <ChevronRight className="h-3 w-3" />}
          </button>
        )}
      </div>
    </div>
  );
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
  const [zoom, setZoom] = useState<number>(1);
  const [showCompleted, setShowCompleted] = useState<boolean>(true);
  const [focusedTopicId, setFocusedTopicId] = useState<string | null>(null);
  const [inspectedTopicId, setInspectedTopicId] = useState<string | null>(null);
  const [expandedListTopicId, setExpandedListTopicId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [editingNotes, setEditingNotes] = useState(false);

  const allTopics = roadmap.sections.flatMap((s) => s.topics);
  const inspectedTopic = allTopics.find((t) => t.id === inspectedTopicId) || null;
  const totalEstimatedMinutes = allTopics.reduce((sum, t) => sum + (t.estimatedMinutes || 0), 0);
  const totalActualMinutes = allTopics.reduce((sum, t) => sum + (t.actualMinutes || 0), 0);
  const nextMilestone =
    allTopics.find((t) => t.status === 'IN_PROGRESS') ||
    allTopics.find((t) => t.status === 'NOT_STARTED') ||
    null;

  const companionTopic =
    allTopics.find((t) => t.id === focusedTopicId) ||
    nextMilestone ||
    allTopics[0] ||
    null;

  const openInspector = (topic: TopicDetail) => {
    setFocusedTopicId(topic.id);
    setInspectedTopicId(topic.id);
    setNotesDraft(topic.notes || '');
    setEditingNotes(false);
  };

  const phaseStatuses = useMemo(() => {
    let priorPhasePending = false;
    return roadmap.sections.map((section) => {
      const done = section.topics.filter((t) => t.status === 'COMPLETED').length;
      const inProg = section.topics.filter((t) => t.status === 'IN_PROGRESS').length;
      const total = section.topics.length;
      const allDone = total > 0 && done === total;
      const state: 'completed' | 'active' | 'upcoming' = allDone
        ? 'completed'
        : done > 0 || inProg > 0 || !priorPhasePending
          ? 'active'
          : 'upcoming';
      if (!allDone) priorPhasePending = true;
      const totalMinutes = section.topics.reduce((s, t) => s + (t.estimatedMinutes || 0), 0);
      return {
        section,
        done,
        total,
        pct: total === 0 ? 0 : Math.round((done / total) * 100),
        state,
        totalMinutes,
      };
    });
  }, [roadmap.sections]);

  const customGraph = useMemo(() => {
    const raw = roadmap.graphData;
    if (!raw || !raw.nodes || raw.nodes.length === 0) return null;

    const topicById = new Map<string, TopicDetail>();
    roadmap.sections.forEach((s) => s.topics.forEach((t) => topicById.set(t.id, t)));

    const topicNodeMap = raw.topicNodeMap || {};
    const nodeW = 300;
    const nodeH = 148;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = 0;
    let maxY = 0;
    raw.nodes.forEach((n) => {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + nodeW);
      maxY = Math.max(maxY, n.y + nodeH);
    });

    const offsetX = minX < 36 ? 36 - minX : 0;
    const offsetY = minY < 36 ? 36 - minY : 0;

    const nodes = raw.nodes.map((n) => {
      const mappedId = topicNodeMap[n.id];
      const topic =
        (mappedId ? topicById.get(mappedId) : undefined) ||
        allTopics.find(
          (t) => t.title.trim().toLowerCase() === n.title.trim().toLowerCase(),
        );
      return {
        ...n,
        x: n.x + offsetX,
        y: n.y + offsetY + 118,
        topic: topic || null,
      };
    });

    return {
      nodes,
      edges: raw.edges || [],
      nodeW,
      nodeH,
      width: Math.max(960, maxX + offsetX + 64),
      height: Math.max(520, maxY + offsetY + 180),
    };
  }, [roadmap.graphData, roadmap.sections, allTopics]);

  const viewTabs: Array<{ id: RoadmapViewMode; label: string; icon: typeof GitFork }> = [
    { id: 'graph', label: 'Visual Flowchart', icon: GitFork },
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
          {viewMode === 'graph' && (
            <>
              {nextMilestone && (
                <div className="hidden lg:flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-1.5 text-slate-600">
                  <Flag className="h-3.5 w-3.5 text-blue-600" />
                  <span className="font-medium text-slate-500">Next Milestone:</span>
                  <span className="max-w-[200px] truncate font-semibold text-navy-900">
                    {nextMilestone.title}
                  </span>
                </div>
              )}

              <button
                type="button"
                role="switch"
                aria-checked={showCompleted}
                onClick={() => setShowCompleted((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <span
                  className={cn(
                    'flex h-4 w-7 items-center rounded-full p-0.5 transition-colors',
                    showCompleted ? 'bg-blue-600' : 'bg-slate-300',
                  )}
                >
                  <span
                    className={cn(
                      'h-3 w-3 rounded-full bg-white shadow-2xs transition-transform',
                      showCompleted ? 'translate-x-3' : 'translate-x-0',
                    )}
                  />
                </span>
                <span>Show Completed</span>
              </button>

              {customGraph && (
                <div className="hidden md:flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-1.5 py-1 dark:border-slate-700 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
                    aria-label="Zoom out roadmap"
                    className="rounded-lg p-1 text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-11 text-center font-semibold text-navy-900 dark:text-slate-100">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.15).toFixed(2))))}
                    aria-label="Zoom in roadmap"
                    className="rounded-lg p-1 text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </>
          )}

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

      {/* 1. INTERACTIVE 2D NODE-AND-EDGE CANVAS + STUDY COMPANION */}
      {viewMode === 'graph' && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_325px] items-start">
          {/* LEFT: DOT-GRID INTERACTIVE CANVAS */}
          <div className="rounded-3xl border border-slate-200/90 zuno-dot-canvas p-4 sm:p-5 dark:border-slate-800/80">
            {customGraph ? (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <div
                    className="mx-auto origin-top transition-transform duration-150"
                    style={{
                      width: `${customGraph.width * zoom}px`,
                      height: `${customGraph.height * zoom}px`,
                    }}
                  >
                    <div
                      className="relative"
                      style={{
                        width: `${customGraph.width}px`,
                        height: `${customGraph.height}px`,
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      <div
                        style={{
                          left: `${Math.max(24, customGraph.width / 2 - 260)}px`,
                          top: '8px',
                          width: '520px',
                        }}
                        className="absolute rounded-2xl border border-indigo-400/50 bg-gradient-to-r from-blue-600/10 via-indigo-600/10 to-violet-600/10 px-5 py-3.5 shadow-soft backdrop-blur-xs dark:border-violet-500/40 dark:from-blue-600/20 dark:via-indigo-600/20 dark:to-violet-600/20"
                      >
                        <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300 truncate">
                          Learning Roadmap &bull; {roadmap.title}
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                          {roadmap.progress.percentage}% Complete &bull;{' '}
                          {roadmap.progress.completedTopics} / {roadmap.progress.totalTopics} Topics
                          {totalEstimatedMinutes > 0
                            ? ` • ${formatMinutes(totalActualMinutes)} / ${formatMinutes(totalEstimatedMinutes)}`
                            : ''}
                        </p>
                      </div>

                      <svg
                        width={customGraph.width}
                        height={customGraph.height}
                        viewBox={`0 0 ${customGraph.width} ${customGraph.height}`}
                        className="pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      >
                        <defs>
                          <marker id="zuno-view-arrow-completed" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#10B981" />
                          </marker>
                          <marker id="zuno-view-arrow-progress" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#F59E0B" />
                          </marker>
                          <marker id="zuno-view-arrow-hold" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#F59E0B" />
                          </marker>
                          <marker id="zuno-view-arrow-default" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#64748B" />
                          </marker>
                        </defs>

                        {customGraph.edges.map((edge) => {
                          const src = customGraph.nodes.find((n) => n.id === edge.source);
                          const tgt = customGraph.nodes.find((n) => n.id === edge.target);
                          if (!src || !tgt) return null;
                          if (!showCompleted && (src.topic?.status === 'COMPLETED' || tgt.topic?.status === 'COMPLETED')) {
                            return null;
                          }

                          const sx = src.x + customGraph.nodeW;
                          const sy = src.y + customGraph.nodeH / 2;
                          const tx = tgt.x;
                          const ty = tgt.y + customGraph.nodeH / 2;
                          const dx = Math.max(48, Math.abs(tx - sx) * 0.45);
                          const pathD = `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;

                          const tgtStatus = tgt.topic?.status;
                          const stroke =
                            tgtStatus === 'COMPLETED'
                              ? '#10B981'
                              : tgtStatus === 'IN_PROGRESS' || tgtStatus === 'ON_HOLD'
                                ? '#F59E0B'
                                : '#64748B';
                          const markerId =
                            tgtStatus === 'COMPLETED'
                              ? 'zuno-view-arrow-completed'
                              : tgtStatus === 'IN_PROGRESS'
                                ? 'zuno-view-arrow-progress'
                                : tgtStatus === 'ON_HOLD'
                                  ? 'zuno-view-arrow-hold'
                                  : 'zuno-view-arrow-default';

                          return (
                            <g key={edge.id}>
                              <path
                                d={pathD}
                                stroke={stroke}
                                strokeWidth="2.8"
                                fill="none"
                                markerEnd={`url(#${markerId})`}
                              />
                              {edge.label && (
                                <text
                                  x={(sx + tx) / 2}
                                  y={(sy + ty) / 2 - 8}
                                  textAnchor="middle"
                                  className="fill-slate-500 dark:fill-slate-300 text-[10px] font-semibold"
                                >
                                  {edge.label}
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </svg>

                      {customGraph.nodes.map((node) => {
                        const topic = node.topic;
                        if (node.kind === 'PHASE') {
                          return (
                            <div
                              key={node.id}
                              style={{
                                left: `${node.x}px`,
                                top: `${node.y}px`,
                                width: `${customGraph.nodeW}px`,
                                minHeight: '112px',
                              }}
                              className="absolute rounded-2xl border border-slate-200 bg-white p-4 text-navy-900 shadow-elevated dark:border-slate-700/80 dark:bg-[#0D1424] dark:text-white"
                            >
                              <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                                Phase Node
                              </span>
                              <h4 className="mt-2 font-display text-sm font-bold line-clamp-1">
                                {node.title}
                              </h4>
                              {node.description && (
                                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-300 line-clamp-2">
                                  {node.description}
                                </p>
                              )}
                            </div>
                          );
                        }

                        if (!showCompleted && topic?.status === 'COMPLETED') return null;

                        return (
                          <GraphTopicNodeCard
                            key={node.id}
                            topic={topic}
                            nodeTitle={node.title}
                            nodeDescription={node.description}
                            nodeDifficulty={node.difficulty}
                            nodePriority={node.priority}
                            estimatedMinutes={node.estimatedMinutes ?? 60}
                            width={customGraph.nodeW}
                            left={node.x}
                            top={node.y}
                            selected={topic?.id === companionTopic?.id}
                            onOpen={topic ? () => openInspector(topic) : undefined}
                            onToggleSubtopic={roadmap.isOwner ? onToggleSubtopic : undefined}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Mobile Custom List */}
                <div className="space-y-4 md:hidden">
                  {roadmap.sections.map((section, sIdx) => (
                    <div key={section.id} className="space-y-2.5">
                      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-[#0D1424]">
                        <span className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          {section.phaseLabel || `Phase ${sIdx + 1}`}
                        </span>
                        <h4 className="mt-1 font-display text-base font-bold text-navy-900 dark:text-white">
                          {section.title}
                        </h4>
                      </div>
                      <div className="space-y-2.5 pl-3 border-l-2 border-indigo-400/60">
                        {section.topics
                          .filter((t) => showCompleted || t.status !== 'COMPLETED')
                          .map((topic) => (
                            <GraphTopicNodeCard
                              key={topic.id}
                              topic={topic}
                              nodeTitle={topic.title}
                              estimatedMinutes={topic.estimatedMinutes}
                              onOpen={() => openInspector(topic)}
                              onToggleSubtopic={roadmap.isOwner ? onToggleSubtopic : undefined}
                            />
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              /* STANDARD PHASE-CONTAINER BENTO FLOWCHART (Day & Night OS UI) */
              <div className="space-y-2">
                {/* Gradient-Border Hero Header */}
                <div className="rounded-2xl bg-gradient-to-r from-blue-500/40 via-indigo-500/40 to-violet-500/40 p-[1.5px] shadow-soft">
                  <div className="flex flex-col justify-between gap-3 rounded-[14px] bg-white/95 px-5 py-3.5 dark:bg-[#0E1526]/95 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                        Learning Roadmap &bull; {roadmap.category}
                      </p>
                      <h3 className="mt-0.5 font-display text-base font-extrabold text-navy-900 dark:text-white truncate sm:text-lg">
                        {roadmap.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                        {roadmap.progress.percentage}% Complete &bull;{' '}
                        {roadmap.progress.completedTopics} / {roadmap.progress.totalTopics} Topics
                        {totalEstimatedMinutes > 0
                          ? ` • ${formatMinutes(totalActualMinutes)} / ${formatMinutes(totalEstimatedMinutes)} Done`
                          : ''}
                      </p>
                    </div>
                    <div className="w-full sm:w-44 shrink-0">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <span>Progress</span>
                        <span className="text-navy-900 dark:text-white">
                          {roadmap.progress.percentage}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-500 transition-all duration-500"
                          style={{ width: `${roadmap.progress.percentage}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stacked Phase Container Cards with Connecting Gradient Arrows */}
                {(() => {
                  const splitTail = phaseStatuses.length >= 4;
                  const trunkPhases = splitTail
                    ? phaseStatuses.slice(0, phaseStatuses.length - 2)
                    : phaseStatuses;
                  const tailPhases = splitTail ? phaseStatuses.slice(-2) : [];

                  const renderPhaseBox = (
                    phase: (typeof phaseStatuses)[number],
                    sIdx: number,
                    compactGrid = false,
                  ) => {
                    const visibleTopics = showCompleted
                      ? phase.section.topics
                      : phase.section.topics.filter((t) => t.status !== 'COMPLETED');

                    const gridColsClass = compactGrid
                      ? 'grid-cols-1'
                      : visibleTopics.length >= 3
                        ? 'md:grid-cols-2 xl:grid-cols-3'
                        : visibleTopics.length === 2
                          ? 'md:grid-cols-2'
                          : 'md:grid-cols-1';

                    return (
                      <div
                        className={cn(
                          'rounded-2xl border p-4 sm:p-5 transition-all h-full',
                          phase.state === 'upcoming'
                            ? 'border-slate-200/80 bg-white/80 dark:border-slate-800/80 dark:bg-[#0B111E]/90'
                            : 'border-slate-200/90 bg-white shadow-soft dark:border-slate-700/80 dark:bg-[#0D1424]/95',
                        )}
                      >
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <h4 className="font-display text-xs font-extrabold uppercase tracking-wider text-navy-900 dark:text-slate-100 sm:text-sm">
                              {phase.section.phaseLabel
                                ? `${phase.section.phaseLabel}: `
                                : `PHASE ${sIdx + 1}: `}
                              {phase.section.title}
                            </h4>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {phase.done}/{phase.total} Completed &bull;{' '}
                              {formatMinutes(phase.totalMinutes)}
                            </p>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="hidden sm:block h-2 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-500"
                                style={{
                                  width: `${Math.max(phase.pct, phase.state === 'active' ? 12 : 0)}%`,
                                }}
                              />
                            </div>
                            <span
                              className={cn(
                                'rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                                phase.state === 'completed' || phase.state === 'active'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                                  : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
                              )}
                            >
                              {phase.state === 'completed'
                                ? 'Completed'
                                : phase.state === 'active'
                                  ? 'Active'
                                  : 'Up Next'}
                            </span>
                          </div>
                        </div>

                        {visibleTopics.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-700/80 dark:text-slate-500">
                            {showCompleted
                              ? 'No topics added to this phase yet.'
                              : 'All topics in this phase are completed (toggle Show Completed to view).'}
                          </p>
                        ) : (
                          <div className={cn('grid gap-3.5', gridColsClass)}>
                            {visibleTopics.map((topic, idx) => {
                              const origIdx = phase.section.topics.findIndex(
                                (t) => t.id === topic.id,
                              );
                              const numIdx = (origIdx >= 0 ? origIdx : idx) + 1;
                              return (
                                <GraphTopicNodeCard
                                  key={topic.id}
                                  topic={topic}
                                  nodeTitle={topic.title}
                                  nodeDescription={topic.description}
                                  nodeDifficulty={topic.difficulty}
                                  nodePriority={topic.priority}
                                  estimatedMinutes={topic.estimatedMinutes}
                                  labelPrefix={`${sIdx + 1}.${numIdx}`}
                                  selected={topic.id === companionTopic?.id}
                                  onOpen={() => openInspector(topic)}
                                  onToggleSubtopic={
                                    roadmap.isOwner ? onToggleSubtopic : undefined
                                  }
                                />
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  };

                  return (
                    <>
                      {trunkPhases.map((phase, sIdx) => (
                        <div key={phase.section.id}>
                          <PhaseConnectorArrow />
                          {renderPhaseBox(phase, sIdx)}
                        </div>
                      ))}

                      {tailPhases.length === 2 && (
                        <div>
                          <PhaseConnectorArrow split />
                          <div className="grid gap-4 md:grid-cols-2">
                            {tailPhases.map((phase, tailIdx) =>
                              renderPhaseBox(
                                phase,
                                phaseStatuses.length - 2 + tailIdx,
                                true,
                              ),
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>

          {/* RIGHT: STUDY COMPANION & ZUNO AI PANEL */}
          {companionTopic && (
            <aside className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-[#0D1322] xl:sticky xl:top-20 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Study Companion
                  </p>
                  <h3 className="mt-0.5 font-display text-base font-extrabold text-navy-900 dark:text-white line-clamp-2">
                    {companionTopic.title}
                  </h3>
                </div>
                <Badge variant={statusBadgeVariant(companionTopic.status)}>
                  {STATUS_LABELS[companionTopic.status]}
                </Badge>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-[#121A2D]">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-navy-900 dark:text-slate-100">
                    {companionTopic.subtopics.length > 0
                      ? `Task ${companionTopic.subtopics.filter((s) => s.completed).length} of ${companionTopic.subtopics.length}`
                      : `Topic Progress (${getTopicProgressPct(companionTopic)}%)`}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {formatMinutes(companionTopic.actualMinutes)} /{' '}
                    {formatMinutes(companionTopic.estimatedMinutes)}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
                    style={{ width: `${getTopicProgressPct(companionTopic)}%` }}
                  />
                </div>
              </div>

              {companionTopic.subtopics.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Subtopic Checklist
                  </p>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {companionTopic.subtopics.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        disabled={!roadmap.isOwner}
                        onClick={() =>
                          roadmap.isOwner && onToggleSubtopic(companionTopic, st.id)
                        }
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-left text-xs font-medium text-navy-900 transition hover:border-blue-400 disabled:cursor-default dark:border-slate-800 dark:bg-[#121A2D] dark:text-slate-200 dark:hover:border-blue-500/50"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {st.completed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          ) : (
                            <Circle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <span className={cn('truncate', st.completed && 'line-through text-slate-400')}>
                            {st.title}
                          </span>
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                companionTopic.description && (
                  <p className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-[#121A2D] dark:text-slate-300">
                    {companionTopic.description}
                  </p>
                )
              )}

              {roadmap.isOwner && (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="gradient"
                    size="sm"
                    onClick={() => onStudyTopic(companionTopic.id)}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Study Session
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openInspector(companionTopic)}
                  >
                    Notes &amp; Node
                  </Button>
                </div>
              )}

              <div className="rounded-2xl bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-500 p-[1.5px]">
                <div className="rounded-[14px] bg-white p-4 dark:bg-[#10172A]">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-violet-500" />
                    <span className="text-xs font-bold text-navy-900 dark:text-white">
                      Zuno AI Companion
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {companionTopic.learningObjectives?.[0]
                      ? `Focus: ${companionTopic.learningObjectives[0]}`
                      : `Test your knowledge or inspect notes and resources for "${companionTopic.title}".`}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-[11px] flex-1"
                      onClick={() => onQuizTopic(companionTopic.id)}
                    >
                      Generate Quiz
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-[11px] flex-1"
                      onClick={() => openInspector(companionTopic)}
                    >
                      Inspect Topic
                    </Button>
                  </div>
                </div>
              </div>
            </aside>
          )}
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
