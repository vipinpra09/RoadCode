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
      return 'border-emerald-400 bg-emerald-50/50 hover:border-emerald-500 shadow-soft';
    case 'IN_PROGRESS':
      return 'border-blue-500 bg-blue-50/50 hover:border-blue-600 shadow-soft';
    case 'ON_HOLD':
      return 'border-amber-400 bg-amber-50/45 hover:border-amber-500';
    default:
      return 'border-slate-300 bg-white hover:border-blue-400 shadow-2xs';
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
      return '#94A3B8';
  }
}

interface GraphPhaseLayout {
  section: RoadmapFull['sections'][number];
  sIdx: number;
  hubX: number;
  hubY: number;
  topicPositions: Array<{
    topic: TopicDetail;
    tIdx: number;
    side: 'left' | 'right';
    x: number; // center X of node card
    y: number; // top Y of node card
  }>;
}

const CANVAS_WIDTH = 960;
const HUB_X = 480;
const LEFT_NODE_CENTER_X = 185;
const RIGHT_NODE_CENTER_X = 775;
const NODE_WIDTH = 310;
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

  // Compute deterministic coordinates for SVG node-and-edge graph
  const graphLayout = useMemo(() => {
    const phases: GraphPhaseLayout[] = [];
    let cursorY = 128; // below root title node

    roadmap.sections.forEach((section, sIdx) => {
      const hubY = cursorY;
      const topicPositions: GraphPhaseLayout['topicPositions'] = [];
      let rowY = hubY + 112;

      // Pair topics into left/right rows so edges never cross
      for (let i = 0; i < section.topics.length; i++) {
        const side: 'left' | 'right' = i % 2 === 0 ? 'left' : 'right';
        const rowIndex = Math.floor(i / 2);
        const y = rowY + rowIndex * 156;
        const x = side === 'left' ? LEFT_NODE_CENTER_X : RIGHT_NODE_CENTER_X;
        topicPositions.push({
          topic: section.topics[i],
          tIdx: i,
          side,
          x,
          y,
        });
      }

      const rowsCount = Math.ceil(section.topics.length / 2);
      cursorY =
        section.topics.length === 0 ? hubY + 135 : rowY + rowsCount * 156 + 44;

      phases.push({
        section,
        sIdx,
        hubX: HUB_X,
        hubY,
        topicPositions,
      });
    });

    return {
      phases,
      totalHeight: Math.max(420, cursorY + 30),
    };
  }, [roadmap.sections]);

  const customGraph = useMemo(() => {
    const raw = roadmap.graphData;
    if (!raw || !raw.nodes || raw.nodes.length === 0) return null;

    const topicById = new Map<string, TopicDetail>();
    roadmap.sections.forEach((s) => s.topics.forEach((t) => topicById.set(t.id, t)));

    const topicNodeMap = raw.topicNodeMap || {};
    const nodeW = 248;
    const nodeH = 92;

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
        y: n.y + offsetY,
        topic: topic || null,
      };
    });

    return {
      nodes,
      edges: raw.edges || [],
      nodeW,
      nodeH,
      width: Math.max(920, maxX + offsetX + 64),
      height: Math.max(460, maxY + offsetY + 64),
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
        <div className="rounded-3xl border border-slate-200/90 bg-slate-50/70 bg-[radial-gradient(#CBD5E1_1px,transparent_1px)] [background-size:18px_18px] p-4 sm:p-6">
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
                          strokeWidth="2.5"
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
                          minHeight: `${customGraph.nodeH}px`,
                        }}
                        className="absolute rounded-2xl border-2 border-navy-900 bg-navy-900 p-3.5 text-white shadow-elevated"
                      >
                        <span className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          Phase Node
                        </span>
                        <h4 className="mt-1.5 font-display text-sm font-bold text-white line-clamp-1">
                          {node.title}
                        </h4>
                        {node.description && (
                          <p className="mt-0.5 text-[11px] text-blue-100 line-clamp-1">
                            {node.description}
                          </p>
                        )}
                      </div>
                    );
                  }

                  const status: TopicStatus = topic?.status || 'NOT_STARTED';
                  return (
                    <div
                      key={node.id}
                      role={topic ? 'button' : undefined}
                      tabIndex={topic ? 0 : undefined}
                      onClick={() => topic && openInspector(topic)}
                      onKeyDown={(e) => {
                        if (topic && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          openInspector(topic);
                        }
                      }}
                      style={{
                        left: `${node.x}px`,
                        top: `${node.y}px`,
                        width: `${customGraph.nodeW}px`,
                        minHeight: `${customGraph.nodeH}px`,
                      }}
                      className={cn(
                        'absolute rounded-2xl border-2 p-3 transition-all',
                        topic ? 'cursor-pointer hover:-translate-y-0.5' : '',
                        topicCardBorder(status),
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <StatusIcon status={status} />
                          <div className="min-w-0">
                            <h5 className="font-display text-xs font-bold text-navy-900 line-clamp-1">
                              {topic?.title || node.title}
                            </h5>
                            <p className="mt-0.5 text-[10px] text-slate-500">
                              {DIFFICULTY_LABELS[topic?.difficulty || node.difficulty || 'BEGINNER']}
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 shrink-0">
                          <Clock className="h-2.5 w-2.5" />
                          {formatMinutes(topic?.estimatedMinutes ?? node.estimatedMinutes ?? 60)}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center justify-between text-[10px] font-semibold text-blue-600">
                        <span>{STATUS_LABELS[status]}</span>
                        {topic && (
                          <span className="inline-flex items-center gap-0.5">
                            Open node
                            <ChevronRight className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mobile Responsive Custom Node List */}
          <div className="space-y-4 md:hidden">
            {roadmap.sections.map((section, sIdx) => (
              <div key={section.id} className="space-y-2.5">
                <div className="rounded-2xl bg-navy-900 p-4 text-white">
                  <span className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-bold uppercase">
                    {section.phaseLabel || `Phase ${sIdx + 1}`}
                  </span>
                  <h4 className="mt-1 font-display text-base font-bold">{section.title}</h4>
                </div>
                <div className="ml-4 border-l-2 border-blue-300 pl-4 space-y-2">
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
        <div className="rounded-3xl border border-slate-200/90 bg-slate-50/70 bg-[radial-gradient(#CBD5E1_1px,transparent_1px)] [background-size:18px_18px] p-4 sm:p-6">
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
                  </defs>

                  {/* Root -> First Phase Spine */}
                  {graphLayout.phases[0] && (
                    <path
                      d={`M ${HUB_X} 68 L ${HUB_X} ${graphLayout.phases[0].hubY}`}
                      stroke="url(#zunoSpineGrad)"
                      strokeWidth="3"
                      strokeDasharray="6 4"
                      fill="none"
                    />
                  )}

                  {/* Phase -> Next Phase Spine & Phase -> Topic Cubic Bezier Branches */}
                  {graphLayout.phases.map((phase, idx) => {
                    const nextPhase = graphLayout.phases[idx + 1];
                    const hubBottomY = phase.hubY + 74;

                    return (
                      <g key={phase.section.id}>
                        {nextPhase && (
                          <path
                            d={`M ${HUB_X} ${hubBottomY} L ${HUB_X} ${nextPhase.hubY}`}
                            stroke="url(#zunoSpineGrad)"
                            strokeWidth="3"
                            fill="none"
                          />
                        )}

                        {phase.topicPositions.map((tp) => {
                          const startX = HUB_X;
                          const startY = hubBottomY + 12;
                          const targetX =
                            tp.side === 'left'
                              ? tp.x + NODE_HALF_W
                              : tp.x - NODE_HALF_W;
                          const targetY = tp.y + 52;
                          const ctrlX1 = HUB_X;
                          const ctrlY1 = targetY;
                          const ctrlX2 =
                            tp.side === 'left' ? targetX + 70 : targetX - 70;
                          const ctrlY2 = targetY;
                          const stroke = edgeStrokeColor(tp.topic.status);

                          return (
                            <g key={tp.topic.id}>
                              <path
                                d={`M ${startX} ${startY} C ${ctrlX1} ${ctrlY1}, ${ctrlX2} ${ctrlY2}, ${targetX} ${targetY}`}
                                stroke={stroke}
                                strokeWidth={
                                  tp.topic.status === 'IN_PROGRESS' ? '2.8' : '2.2'
                                }
                                strokeDasharray={
                                  tp.topic.status === 'NOT_STARTED' ? '5 4' : undefined
                                }
                                fill="none"
                              />
                              <circle cx={targetX} cy={targetY} r="4.5" fill={stroke} />
                            </g>
                          );
                        })}
                      </g>
                    );
                  })}
                </svg>

                {/* Root Roadmap Node */}
                <div
                  style={{ left: `${HUB_X - 180}px`, top: '12px', width: '360px' }}
                  className="absolute rounded-2xl zuno-gradient-bg px-5 py-3.5 text-center text-white shadow-elevated"
                >
                  <p className="text-[10px] font-bold uppercase tracking-widest text-blue-100">
                    Learning Roadmap
                  </p>
                  <h3 className="font-display text-sm font-extrabold text-white truncate">
                    {roadmap.title}
                  </h3>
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

                  return (
                    <div key={phase.section.id}>
                      {/* Phase Hub */}
                      <div
                        style={{
                          left: `${phase.hubX - 165}px`,
                          top: `${phase.hubY}px`,
                          width: '330px',
                        }}
                        className="absolute rounded-2xl border-2 border-navy-900 bg-navy-900 px-4 py-3 text-white shadow-elevated"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                            {phase.section.phaseLabel || `Phase ${phase.sIdx + 1}`}
                          </span>
                          <span className="text-[11px] font-semibold text-blue-200">
                            {completedInSec}/{phase.section.topics.length} · {pct}%
                          </span>
                        </div>
                        <h4 className="mt-1 font-display text-sm font-bold text-white truncate">
                          {phase.section.title}
                        </h4>
                      </div>

                      {/* Topic Nodes */}
                      {phase.topicPositions.map((tp) => {
                        const { topic } = tp;
                        return (
                          <div
                            key={topic.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => openInspector(topic)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openInspector(topic);
                              }
                            }}
                            style={{
                              left: `${tp.x - NODE_HALF_W}px`,
                              top: `${tp.y}px`,
                              width: `${NODE_WIDTH}px`,
                            }}
                            className={cn(
                              'absolute cursor-pointer rounded-2xl border-2 p-3.5 transition-all hover:-translate-y-0.5',
                              topicCardBorder(topic.status),
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2 min-w-0">
                                <StatusIcon status={topic.status} />
                                <div className="min-w-0">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                    {phase.sIdx + 1}.{tp.tIdx + 1} · {topic.priority}
                                  </span>
                                  <h5 className="font-display text-xs font-bold text-navy-900 line-clamp-1">
                                    {topic.title}
                                  </h5>
                                </div>
                              </div>
                              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 shrink-0">
                                <Clock className="h-2.5 w-2.5" />
                                {formatMinutes(topic.estimatedMinutes)}
                              </span>
                            </div>

                            {topic.subtopics?.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {topic.subtopics.slice(0, 3).map((st) => (
                                  <span
                                    key={st.id}
                                    className={cn(
                                      'max-w-[130px] truncate rounded border px-1.5 py-0.5 text-[10px] font-medium',
                                      st.completed
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 line-through'
                                        : 'border-slate-200 bg-white text-slate-700',
                                    )}
                                  >
                                    {st.title}
                                  </span>
                                ))}
                                {topic.subtopics.length > 3 && (
                                  <span className="text-[10px] text-slate-400 px-1">
                                    +{topic.subtopics.length - 3}
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-blue-600">
                              <span>{STATUS_LABELS[topic.status]}</span>
                              <span className="inline-flex items-center gap-0.5">
                                Open node
                                <ChevronRight className="h-3 w-3" />
                              </span>
                            </div>
                          </div>
                        );
                      })}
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
