import type { TopicStatus } from '@zuno/shared';
import {
  BookOpen,
  Check,
  CheckCircle2,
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
      return 'border-emerald-400 bg-white hover:border-emerald-500 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.22)]';
    case 'IN_PROGRESS':
      return 'border-blue-500 bg-white hover:border-blue-600 shadow-[0_10px_28px_-8px_rgba(37,99,235,0.22)]';
    case 'ON_HOLD':
      return 'border-amber-300 bg-white hover:border-amber-400 shadow-soft';
    default:
      return 'border-slate-200/90 bg-white/95 hover:border-blue-400 shadow-soft';
  }
}

function edgeStrokeColor(status: TopicStatus) {
  switch (status) {
    case 'COMPLETED':
      return '#10B981';
    case 'IN_PROGRESS':
      return '#2563EB';
    case 'ON_HOLD':
      return '#F59E0B';
    default:
      return '#CBD5E1';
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

function NodeGlyph({ status }: { status: TopicStatus }) {
  if (status === 'COMPLETED') {
    return (
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-2xs">
        <Check className="h-3 w-3 stroke-[3]" />
      </span>
    );
  }
  if (status === 'IN_PROGRESS') {
    return (
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-amber-400 border-r-blue-500 bg-amber-50/70">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      </span>
    );
  }
  if (status === 'ON_HOLD') {
    return (
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
        <PauseCircle className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-slate-300 bg-slate-50" />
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
  width: number;
  left: number;
  top: number;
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
  const subtopics = topic?.subtopics || [];

  const innerContent = (
    <div
      className={cn(
        'flex h-full flex-col justify-between p-4',
        isInProgress ? 'rounded-[14px] bg-white' : '',
      )}
    >
      {/* Top Row: Glyph + Meta + Status Pill */}
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <NodeGlyph status={status} />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {labelPrefix ? `${labelPrefix} · ` : ''}
                {topic?.priority || nodePriority || DIFFICULTY_LABELS[nodeDifficulty || 'BEGINNER']}
              </p>
              <h5 className="mt-0.5 font-display text-[13px] font-bold leading-snug text-navy-900 line-clamp-1">
                {topic?.title || nodeTitle}
              </h5>
            </div>
          </div>

          {status === 'COMPLETED' ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
              <Check className="h-2.5 w-2.5 stroke-[3]" />
              Completed
            </span>
          ) : status === 'IN_PROGRESS' ? (
            <span className="inline-flex shrink-0 items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700">
              {pct > 0 ? `In Progress · ${pct}%` : 'In Progress'}
            </span>
          ) : status === 'ON_HOLD' ? (
            <span className="inline-flex shrink-0 items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700">
              On Hold
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
              <Clock className="h-2.5 w-2.5" />
              {formatMinutes(estMins)}
            </span>
          )}
        </div>

        {/* Subtopic Checklist Pills OR Concise Description */}
        {subtopics.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {subtopics.slice(0, 3).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (topic && onToggleSubtopic) {
                    onToggleSubtopic(topic, st.id);
                  }
                }}
                className={cn(
                  'inline-flex max-w-[140px] items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors',
                  st.completed
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                    : 'border-slate-200 bg-slate-50/90 text-slate-700 hover:border-blue-300 hover:bg-white',
                )}
                title={st.title}
              >
                {st.completed ? (
                  <Check className="h-3 w-3 shrink-0 text-emerald-600 stroke-[2.5]" />
                ) : (
                  <span className="h-2.5 w-2.5 shrink-0 rounded-[3px] border border-slate-300 bg-white" />
                )}
                <span className="truncate">{st.title}</span>
              </button>
            ))}
            {subtopics.length > 3 && (
              <span className="self-center px-1 text-[10px] font-semibold text-slate-400">
                +{subtopics.length - 3}
              </span>
            )}
          </div>
        ) : (
          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500 line-clamp-1">
            {topic?.description || nodeDescription || 'Click to view notes, resources & quiz'}
          </p>
        )}
      </div>

      {/* Bottom Footer */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
        <span className="text-[11px] font-medium text-slate-500">
          {status === 'COMPLETED'
            ? completedDate
              ? `Finished ${completedDate}`
              : `Done · ${formatMinutes(actualMins || estMins)}`
            : status === 'IN_PROGRESS'
              ? `${formatMinutes(actualMins)} / ${formatMinutes(estMins)}`
              : `Est. ${formatMinutes(estMins)}`}
        </span>

        {topic && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen?.();
            }}
            className={cn(
              'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all',
              status === 'COMPLETED'
                ? 'border border-slate-200 bg-white text-navy-900 hover:border-slate-300 hover:bg-slate-50'
                : status === 'IN_PROGRESS'
                  ? 'bg-[#0B1221] text-white shadow-2xs hover:bg-slate-800'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-white hover:text-blue-700',
            )}
          >
            {status === 'COMPLETED'
              ? 'Review Node'
              : status === 'IN_PROGRESS'
                ? remainingMins > 0
                  ? `Continue (${formatMinutes(remainingMins)} left)`
                  : 'Continue Node'
                : 'Open Node'}
          </button>
        )}
      </div>
    </div>
  );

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
      style={{
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
      }}
      className={cn(
        'absolute rounded-2xl transition-all',
        topic ? 'cursor-pointer hover:-translate-y-0.5' : '',
        isInProgress
          ? 'bg-gradient-to-r from-amber-400 via-amber-300 to-blue-500 p-[2px] shadow-[0_12px_30px_-8px_rgba(37,99,235,0.28)]'
          : cn('border-2', topicCardBorder(status)),
      )}
    >
      {innerContent}
    </div>
  );
}

interface GraphPhaseLayout {
  section: RoadmapFull['sections'][number];
  sIdx: number;
  hubX: number;
  hubY: number;
  state: 'completed' | 'active' | 'upcoming';
  topicPositions: Array<{
    topic: TopicDetail;
    tIdx: number;
    side: 'left' | 'right';
    x: number; // center X of node card
    y: number; // top Y of node card
  }>;
}

const CANVAS_WIDTH = 980;
const HUB_X = 490;
const LEFT_NODE_CENTER_X = 195;
const RIGHT_NODE_CENTER_X = 785;
const NODE_WIDTH = 342;
const NODE_HALF_W = NODE_WIDTH / 2;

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

  const openInspector = (topic: TopicDetail) => {
    setInspectedTopicId(topic.id);
    setNotesDraft(topic.notes || '');
    setEditingNotes(false);
  };

  // Compute deterministic coordinates for SVG node-and-edge graph
  const graphLayout = useMemo(() => {
    const phases: GraphPhaseLayout[] = [];
    let cursorY = 152; // below hero roadmap banner
    let priorPhaseHasPending = false;

    roadmap.sections.forEach((section, sIdx) => {
      const completedInSec = section.topics.filter((t) => t.status === 'COMPLETED').length;
      const inProgressInSec = section.topics.filter((t) => t.status === 'IN_PROGRESS').length;
      const allDone = section.topics.length > 0 && completedInSec === section.topics.length;
      const state: GraphPhaseLayout['state'] = allDone
        ? 'completed'
        : completedInSec > 0 || inProgressInSec > 0 || !priorPhaseHasPending
          ? 'active'
          : 'upcoming';

      if (!allDone) {
        priorPhaseHasPending = true;
      }

      const visibleTopics = showCompleted
        ? section.topics
        : section.topics.filter((t) => t.status !== 'COMPLETED');

      const hubY = cursorY;
      const topicPositions: GraphPhaseLayout['topicPositions'] = [];
      const rowY = hubY + 124;

      // Pair visible topics into left/right rows so branches never cross
      for (let i = 0; i < visibleTopics.length; i++) {
        const side: 'left' | 'right' = i % 2 === 0 ? 'left' : 'right';
        const rowIndex = Math.floor(i / 2);
        const y = rowY + rowIndex * 182;
        const x = side === 'left' ? LEFT_NODE_CENTER_X : RIGHT_NODE_CENTER_X;
        const originalIdx = section.topics.findIndex((t) => t.id === visibleTopics[i].id);
        topicPositions.push({
          topic: visibleTopics[i],
          tIdx: originalIdx >= 0 ? originalIdx : i,
          side,
          x,
          y,
        });
      }

      const rowsCount = Math.ceil(visibleTopics.length / 2);
      cursorY =
        visibleTopics.length === 0 ? hubY + 128 : rowY + rowsCount * 182 + 34;

      phases.push({
        section,
        sIdx,
        hubX: HUB_X,
        hubY,
        state,
        topicPositions,
      });
    });

    return {
      phases,
      totalHeight: Math.max(460, cursorY + 36),
    };
  }, [roadmap.sections, showCompleted]);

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

              <div className="hidden md:flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
                  aria-label="Zoom out roadmap"
                  className="rounded-lg p-1 text-slate-600 hover:bg-white"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="w-11 text-center font-semibold text-navy-900">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.15).toFixed(2))))}
                  aria-label="Zoom in roadmap"
                  className="rounded-lg p-1 text-slate-600 hover:bg-white"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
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

      {/* 1. INTERACTIVE 2D SVG NODE-AND-EDGE FLOWCHART */}
      {viewMode === 'graph' && customGraph && (
        <div className="rounded-3xl border border-slate-200/90 bg-slate-50/75 bg-[radial-gradient(#CBD5E1_1px,transparent_1px)] [background-size:18px_18px] p-4 sm:p-6">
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
                {/* Hero Learning Roadmap Banner */}
                <div
                  style={{
                    left: `${Math.max(24, customGraph.width / 2 - 240)}px`,
                    top: '8px',
                    width: '480px',
                  }}
                  className="absolute rounded-2xl zuno-gradient-bg px-6 py-3.5 text-white shadow-[0_18px_38px_-12px_rgba(37,99,235,0.45)]"
                >
                  <p className="text-center text-[10px] font-bold uppercase tracking-widest text-blue-100">
                    Learning Roadmap
                  </p>
                  <h3 className="mt-0.5 text-center font-display text-base font-extrabold text-white truncate">
                    {roadmap.title}
                  </h3>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-medium text-blue-100">
                    <span>
                      {roadmap.progress.percentage}% Complete &bull;{' '}
                      {roadmap.progress.completedTopics} / {roadmap.progress.totalTopics} Topics Finished
                      {totalEstimatedMinutes > 0
                        ? ` • ${formatMinutes(totalActualMinutes)} / ${formatMinutes(totalEstimatedMinutes)} Done`
                        : ''}
                    </span>
                    <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white">
                      {roadmap.progress.inProgressTopics > 0
                        ? `${roadmap.progress.inProgressTopics} Active`
                        : roadmap.progress.percentage === 100
                          ? 'Completed'
                          : 'Custom Graph'}
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-300 to-white transition-all duration-500"
                      style={{ width: `${roadmap.progress.percentage}%` }}
                    />
                  </div>
                </div>

                <svg
                  width={customGraph.width}
                  height={customGraph.height}
                  viewBox={`0 0 ${customGraph.width} ${customGraph.height}`}
                  className="pointer-events-none absolute inset-0"
                  aria-hidden="true"
                >
                  <defs>
                    <marker
                      id="zuno-view-arrow-completed"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#10B981" />
                    </marker>
                    <marker
                      id="zuno-view-arrow-progress"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#2563EB" />
                    </marker>
                    <marker
                      id="zuno-view-arrow-hold"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#F59E0B" />
                    </marker>
                    <marker
                      id="zuno-view-arrow-default"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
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
                        : tgtStatus === 'IN_PROGRESS'
                          ? '#2563EB'
                          : tgtStatus === 'ON_HOLD'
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
                            className="fill-slate-600 text-[10px] font-semibold"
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
                        className="absolute rounded-2xl border-2 border-[#0B1221] bg-[#0B1221] p-4 text-white shadow-elevated"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-md bg-blue-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                            Phase Node
                          </span>
                        </div>
                        <h4 className="mt-2 font-display text-sm font-bold text-white line-clamp-1">
                          {node.title}
                        </h4>
                        {node.description && (
                          <p className="mt-1 text-[11px] text-slate-300 line-clamp-2">
                            {node.description}
                          </p>
                        )}
                      </div>
                    );
                  }

                  if (!showCompleted && topic?.status === 'COMPLETED') {
                    return null;
                  }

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
                      onOpen={topic ? () => openInspector(topic) : undefined}
                      onToggleSubtopic={roadmap.isOwner ? onToggleSubtopic : undefined}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mobile Responsive Custom Node List */}
          <div className="space-y-4 md:hidden">
            {roadmap.sections.map((section, sIdx) => (
              <div key={section.id} className="space-y-2.5">
                <div className="rounded-2xl bg-[#0B1221] p-4 text-white">
                  <span className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-bold uppercase">
                    {section.phaseLabel || `Phase ${sIdx + 1}`}
                  </span>
                  <h4 className="mt-1 font-display text-base font-bold">{section.title}</h4>
                </div>
                <div className="ml-4 border-l-2 border-blue-300 pl-4 space-y-2">
                  {section.topics
                    .filter((t) => showCompleted || t.status !== 'COMPLETED')
                    .map((topic) => (
                      <div
                        key={topic.id}
                        onClick={() => openInspector(topic)}
                        className={cn(
                          'cursor-pointer rounded-xl border-2 p-3',
                          topicCardBorder(topic.status),
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <StatusIcon status={topic.status} />
                            <span className="font-semibold text-sm text-navy-900 truncate">
                              {topic.title}
                            </span>
                          </div>
                          <Badge variant={statusBadgeVariant(topic.status)}>
                            {STATUS_LABELS[topic.status]}
                          </Badge>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {viewMode === 'graph' && !customGraph && (
        <div className="rounded-3xl border border-slate-200/90 bg-slate-50/75 bg-[radial-gradient(#CBD5E1_1px,transparent_1px)] [background-size:18px_18px] p-4 sm:p-6">
          {/* Desktop Interactive SVG Flowchart Canvas */}
          <div className="hidden md:block overflow-x-auto">
            <div
              className="mx-auto origin-top transition-transform duration-150"
              style={{
                width: `${CANVAS_WIDTH}px`,
                height: `${graphLayout.totalHeight * zoom}px`,
              }}
            >
              <div
                className="relative"
                style={{
                  width: `${CANVAS_WIDTH}px`,
                  height: `${graphLayout.totalHeight}px`,
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                }}
              >
                {/* SVG Edges & Central Spine Layer */}
                <svg
                  width={CANVAS_WIDTH}
                  height={graphLayout.totalHeight}
                  viewBox={`0 0 ${CANVAS_WIDTH} ${graphLayout.totalHeight}`}
                  className="pointer-events-none absolute inset-0"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="zunoSpineGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563EB" />
                      <stop offset="100%" stopColor="#7C3AED" />
                    </linearGradient>
                    <linearGradient id="zunoBranchRightProgress" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#10B981" />
                      <stop offset="45%" stopColor="#F59E0B" />
                      <stop offset="100%" stopColor="#2563EB" />
                    </linearGradient>
                    <linearGradient id="zunoBranchLeftProgress" x1="1" y1="0" x2="0" y2="0">
                      <stop offset="0%" stopColor="#10B981" />
                      <stop offset="45%" stopColor="#F59E0B" />
                      <stop offset="100%" stopColor="#2563EB" />
                    </linearGradient>
                  </defs>

                  {/* Root -> First Phase Spine */}
                  {graphLayout.phases[0] && (
                    <path
                      d={`M ${HUB_X} 112 L ${HUB_X} ${graphLayout.phases[0].hubY}`}
                      stroke="url(#zunoSpineGrad)"
                      strokeWidth="3"
                      strokeDasharray="6 4"
                      fill="none"
                    />
                  )}

                  {/* Phase -> Next Phase Spine & Smooth Y-Fork Bezier Branches */}
                  {graphLayout.phases.map((phase, idx) => {
                    const nextPhase = graphLayout.phases[idx + 1];
                    const hubBottomY = phase.hubY + 94;

                    return (
                      <g key={phase.section.id}>
                        {nextPhase && (
                          <path
                            d={`M ${HUB_X} ${hubBottomY} L ${HUB_X} ${nextPhase.hubY}`}
                            stroke={
                              nextPhase.state === 'upcoming'
                                ? '#CBD5E1'
                                : 'url(#zunoSpineGrad)'
                            }
                            strokeWidth="2.8"
                            strokeDasharray={
                              nextPhase.state === 'upcoming' ? '6 5' : undefined
                            }
                            fill="none"
                          />
                        )}

                        {phase.topicPositions.map((tp) => {
                          const startX = HUB_X;
                          const startY = hubBottomY;
                          const targetX =
                            tp.side === 'left'
                              ? tp.x + NODE_HALF_W
                              : tp.x - NODE_HALF_W;
                          const targetY = tp.y + 72;
                          const ctrlX1 = HUB_X;
                          const ctrlY1 = targetY;
                          const ctrlX2 =
                            tp.side === 'left' ? targetX + 72 : targetX - 72;
                          const ctrlY2 = targetY;

                          const stroke =
                            tp.topic.status === 'IN_PROGRESS'
                              ? tp.side === 'right'
                                ? 'url(#zunoBranchRightProgress)'
                                : 'url(#zunoBranchLeftProgress)'
                              : edgeStrokeColor(tp.topic.status);
                          const dotColor =
                            tp.topic.status === 'IN_PROGRESS'
                              ? '#2563EB'
                              : edgeStrokeColor(tp.topic.status);

                          return (
                            <g key={tp.topic.id}>
                              <path
                                d={`M ${startX} ${startY} C ${ctrlX1} ${ctrlY1}, ${ctrlX2} ${ctrlY2}, ${targetX} ${targetY}`}
                                stroke={stroke}
                                strokeWidth={
                                  tp.topic.status === 'COMPLETED' ||
                                  tp.topic.status === 'IN_PROGRESS'
                                    ? '3'
                                    : '2.2'
                                }
                                strokeDasharray={
                                  tp.topic.status === 'NOT_STARTED' ? '6 5' : undefined
                                }
                                fill="none"
                              />
                              <circle cx={targetX} cy={targetY} r="4" fill={dotColor} />
                            </g>
                          );
                        })}
                      </g>
                    );
                  })}
                </svg>

                {/* Root Learning Roadmap Hero Card */}
                <div
                  style={{ left: `${HUB_X - 240}px`, top: '8px', width: '480px' }}
                  className="absolute rounded-2xl zuno-gradient-bg px-6 py-4 text-white shadow-[0_18px_38px_-12px_rgba(37,99,235,0.45)]"
                >
                  <p className="text-center text-[10px] font-bold uppercase tracking-widest text-blue-100">
                    Learning Roadmap
                  </p>
                  <h3 className="mt-0.5 text-center font-display text-base font-extrabold text-white truncate">
                    {roadmap.title}
                  </h3>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-medium text-blue-100">
                    <span className="truncate">
                      {roadmap.progress.percentage}% Complete &bull;{' '}
                      {roadmap.progress.completedTopics} / {roadmap.progress.totalTopics} Topics Finished
                      {totalEstimatedMinutes > 0
                        ? ` • ${formatMinutes(totalActualMinutes)} / ${formatMinutes(totalEstimatedMinutes)} Done`
                        : ''}
                    </span>
                    <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-white">
                      {roadmap.progress.inProgressTopics > 0
                        ? `${roadmap.progress.inProgressTopics} In Progress`
                        : roadmap.progress.percentage === 100
                          ? 'Completed'
                          : `${roadmap.progress.totalTopics} Topics`}
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-300 to-white transition-all duration-500"
                      style={{ width: `${roadmap.progress.percentage}%` }}
                    />
                  </div>
                </div>

                {/* Phase Hub Nodes & Interactive Topic Nodes */}
                {graphLayout.phases.map((phase) => {
                  const completedInSec = phase.section.topics.filter(
                    (t) => t.status === 'COMPLETED',
                  ).length;
                  const pct =
                    phase.section.topics.length === 0
                      ? 0
                      : Math.round(
                          (completedInSec / phase.section.topics.length) * 100,
                        );
                  const prevPhase =
                    phase.sIdx > 0 ? graphLayout.phases[phase.sIdx - 1] : null;
                  const isUpcoming = phase.state === 'upcoming';

                  return (
                    <div key={phase.section.id}>
                      {/* Phase Hub */}
                      {isUpcoming ? (
                        <div
                          style={{
                            left: `${phase.hubX - 180}px`,
                            top: `${phase.hubY}px`,
                            width: '360px',
                          }}
                          className="absolute rounded-2xl border border-slate-200/90 bg-white/95 px-5 py-3.5 text-navy-900 shadow-soft"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                              {phase.section.phaseLabel || `Phase ${phase.sIdx + 1}`}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500">
                              Up Next &bull; 0/{phase.section.topics.length}
                            </span>
                          </div>
                          <h4 className="mt-1.5 font-display text-sm font-bold text-navy-900 truncate">
                            {phase.section.title}
                          </h4>
                          <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                            {prevPhase
                              ? `Prerequisite: Complete ${prevPhase.section.phaseLabel || `Phase ${prevPhase.sIdx + 1}`}`
                              : phase.section.description || `${phase.section.topics.length} topics queued`}
                          </p>
                        </div>
                      ) : (
                        <div
                          style={{
                            left: `${phase.hubX - 180}px`,
                            top: `${phase.hubY}px`,
                            width: '360px',
                          }}
                          className="absolute rounded-2xl border-2 border-[#0B1221] bg-[#0B1221] px-5 py-3.5 text-white shadow-[0_14px_30px_-10px_rgba(11,18,33,0.45)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-md bg-blue-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                              {phase.section.phaseLabel || `Phase ${phase.sIdx + 1}`}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                              <Check className="h-3 w-3" />
                              {pct === 100
                                ? 'Completed'
                                : pct >= 40 && pct <= 65
                                  ? `Halfway · ${pct}%`
                                  : `${completedInSec}/${phase.section.topics.length} · ${pct}%`}
                            </span>
                          </div>
                          <h4 className="mt-1.5 font-display text-sm font-bold text-white truncate">
                            {phase.section.title}
                          </h4>
                          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-blue-400 transition-all duration-500"
                              style={{ width: `${Math.max(pct, 6)}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Topic Nodes */}
                      {phase.topicPositions.map((tp) => (
                        <GraphTopicNodeCard
                          key={tp.topic.id}
                          topic={tp.topic}
                          nodeTitle={tp.topic.title}
                          nodeDescription={tp.topic.description}
                          nodeDifficulty={tp.topic.difficulty}
                          nodePriority={tp.topic.priority}
                          estimatedMinutes={tp.topic.estimatedMinutes}
                          labelPrefix={`${phase.sIdx + 1}.${tp.tIdx + 1}`}
                          width={NODE_WIDTH}
                          left={tp.x - NODE_HALF_W}
                          top={tp.y}
                          onOpen={() => openInspector(tp.topic)}
                          onToggleSubtopic={roadmap.isOwner ? onToggleSubtopic : undefined}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mobile Responsive Visual Spine */}
          <div className="space-y-6 md:hidden">
            {roadmap.sections.map((section, sIdx) => (
              <div key={section.id} className="space-y-3">
                <div className="rounded-2xl bg-navy-900 p-4 text-white">
                  <span className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-bold uppercase">
                    {section.phaseLabel || `Phase ${sIdx + 1}`}
                  </span>
                  <h4 className="mt-1 font-display text-base font-bold">{section.title}</h4>
                </div>
                <div className="ml-4 border-l-2 border-blue-300 pl-4 space-y-2.5">
                  {section.topics.map((topic) => (
                    <div
                      key={topic.id}
                      onClick={() => openInspector(topic)}
                      className={cn(
                        'cursor-pointer rounded-xl border-2 p-3',
                        topicCardBorder(topic.status),
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <StatusIcon status={topic.status} />
                          <span className="truncate text-sm font-bold text-navy-900">
                            {topic.title}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {formatMinutes(topic.estimatedMinutes)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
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
