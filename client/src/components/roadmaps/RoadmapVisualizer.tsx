import type { RoadmapAttachmentItem, TopicStatus } from '@roadcode/shared';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ExternalLink,
  Flag,
  GitFork,
  ListVideo,
  Maximize2,
  Paperclip,
  Play,
  Sparkles,
  X,
  Youtube,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import {
  DIFFICULTY_LABELS,
  RESOURCE_TYPE_LABELS,
  STATUS_LABELS,
  cn,
  formatMinutes,
  getSafeUrl,
} from '../../lib/utils';
import { parseYouTubeUrl, buildYouTubeSearchUrl } from '../../lib/youtube';
import type { RoadmapFull, TopicDetail } from '../../pages/RoadmapDetailPage';
import { Badge, statusBadgeVariant } from '../ui/badge';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Select, Textarea } from '../ui/input';
import { RoadmapAttachmentsModal } from './RoadmapAttachmentsModal';
import { RoadmapAttachmentViewerPanel } from './RoadmapAttachmentViewerPanel';
import {
  formatLinkHost,
  getTopicProgressPct,
  GraphTopicNodeCard,
  NodeUrlTag,
  OpenYouTubeContext,
  PhasePlaylistsContext,
  PhasePlaylistTags,
  StatusIcon,
  type PhasePlaylistLink,
} from './visualizer/graphNodePrimitives';

type RoadmapViewMode = 'graph';

export function RoadmapVisualizer({
  roadmap,
  onStatusChange,
  onToggleSubtopic,
  onSaveNotes,
  onStudyTopic: _onStudyTopic,
  onQuizTopic,
  onVideosClick,
  onOpenYouTube,
  onOpenZunoAi: _onOpenZunoAi,
  savingNotes = false,
  mainMode = 'roadmap',
  onMainModeChange,
  renderYoutubePlayer,
  compactPreview = false,
}: {
  roadmap: RoadmapFull;
  onStatusChange: (topicId: string, status: TopicStatus) => void;
  onToggleSubtopic: (topic: TopicDetail, subtopicId: string) => void;
  onSaveNotes: (topicId: string, notes: string) => void;
  onStudyTopic?: (topicId: string) => void;
  onQuizTopic: (topicId: string) => void;
  onVideosClick?: () => void;
  onOpenYouTube?: (url: string, title?: string) => void;
  onOpenZunoAi?: () => void;
  savingNotes?: boolean;
  mainMode?: 'roadmap' | 'youtube';
  onMainModeChange?: (mode: 'roadmap' | 'youtube') => void;
  renderYoutubePlayer?: (slots: {
    playlistContainer: HTMLElement | null;
    aiContainer: HTMLElement | null;
  }) => React.ReactNode;
  compactPreview?: boolean;
}) {
  const [viewMode, setViewMode] = useState<RoadmapViewMode>('graph');
  const [flowchartStyle, setFlowchartStyle] = useState<
    'roadcode-flow' | 'tree' | 'mindmap' | 'flow' | 'custom'
  >(() => (roadmap.graphData?.nodes?.length ? 'custom' : 'roadcode-flow'));
  const [zoom, setZoom] = useState<number>(compactPreview ? 0.75 : 1);
  const [showCompleted, setShowCompleted] = useState<boolean>(true);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const panRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const [focusedTopicId, setFocusedTopicId] = useState<string | null>(null);
  const [inspectedTopicId, setInspectedTopicId] = useState<string | null>(null);
  const { user } = useAuth();
  const [notesDraft, setNotesDraft] = useState('');
  const [editingNotes, setEditingNotes] = useState(false);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [attachmentsList, setAttachmentsList] = useState<RoadmapAttachmentItem[]>(
    roadmap.attachments ?? [],
  );
  const [viewedAttachment, setViewedAttachment] = useState<RoadmapAttachmentItem | null>(null);
  const [attachmentCount, setAttachmentCount] = useState<number>(
    roadmap.attachments?.length ?? 0,
  );
  const [dockTab, setDockTab] = useState<'attachment' | 'playlist' | 'ai' | null>(null);
  const [leftPanePct, setLeftPanePct] = useState<number>(58);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const [playlistSlotEl, setPlaylistSlotEl] = useState<HTMLDivElement | null>(null);
  const [aiSlotEl, setAiSlotEl] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleStartResize = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    setIsResizing(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      setLeftPanePct(Math.min(75, Math.max(35, Number(pct.toFixed(1)))));
    };

    const onPointerUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const frame = requestAnimationFrame(() => {
      if (el.scrollWidth > el.clientWidth) {
        el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [roadmap.id, flowchartStyle, compactPreview]);

  useEffect(() => {
    if (viewedAttachment) {
      setDockTab('attachment');
    }
  }, [viewedAttachment]);

  useEffect(() => {
    if (mainMode === 'youtube') {
      setDockTab('playlist');
    }
  }, [mainMode]);

  const isDockOpen = Boolean(renderYoutubePlayer ? dockTab : viewedAttachment);

  useEffect(() => {
    const next = roadmap.attachments ?? [];
    setAttachmentsList(next);
    setAttachmentCount(next.length);
  }, [roadmap.id, roadmap.attachments]);

  const handleAttachmentsChange = useCallback((items: RoadmapAttachmentItem[]) => {
    setAttachmentsList((prev) => {
      if (
        prev.length === items.length &&
        prev.every((p, idx) => p.id === items[idx]?.id)
      ) {
        return prev;
      }
      return items;
    });
    setViewedAttachment((current) => {
      if (!current) return null;
      // Keep Study Material sheets open even though they are not in roadmap.attachments
      if (current.storageType === 'object' && current.fileUrl) return current;
      return items.some((i) => i.id === current.id) ? current : null;
    });
  }, []);

  const getAttachmentDownloadUrl = useCallback(
    (att: RoadmapAttachmentItem, inline = false) => {
      if (att.fileUrl && getSafeUrl(att.fileUrl)) {
        return att.fileUrl;
      }
      const basePath =
        roadmap.isOwner || user
          ? `/api/v1/roadmaps/${roadmap.id}/attachments/${att.id}/download`
          : `/api/v1/roadmaps/public/${roadmap.id}/attachments/${att.id}/download`;
      return inline ? `${basePath}?inline=1` : basePath;
    },
    [roadmap.id, roadmap.isOwner, user],
  );

  const handleOpenAttachmentFile = useCallback((att: RoadmapAttachmentItem) => {
    setAttachmentsOpen(false);
    setViewedAttachment(att);
    window.dispatchEvent(
      new CustomEvent('roadcode:sidebar-collapsed', { detail: { collapsed: true } }),
    );
  }, []);

  const handleVideosClick = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined);
    }
    if (onMainModeChange) {
      onMainModeChange(mainMode === 'youtube' ? 'roadmap' : 'youtube');
      return;
    }
    if (onVideosClick) {
      onVideosClick();
      return;
    }
    const target = document.getElementById('roadmap-videos-section');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    window.open(
      buildYouTubeSearchUrl(`${roadmap.title} tutorial`),
      '_blank',
      'noopener,noreferrer',
    );
  }, [mainMode, onMainModeChange, onVideosClick, roadmap.title]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === scrollContainerRef.current);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const allTopics = (roadmap.sections || []).flatMap((s) => s.topics || []);

  const { sectionUrlMap, phasePlaylistsMap } = useMemo(() => {
    const sMap = new Map<string, string>();
    const pMap = new Map<string, PhasePlaylistLink[]>();
    const raw = roadmap.graphData;

    (roadmap.resources || []).forEach((r) => {
      if (!r.sectionId || !r.url) return;
      const safe = getSafeUrl(r.url, false);
      if (!safe || !parseYouTubeUrl(safe)) return;
      const upperTitle = (r.title || '').toUpperCase();
      const lang: 'EN' | 'HI' | 'YT' =
        upperTitle.startsWith('EN:') || upperTitle.includes('[EN]') || upperTitle.includes('(ENGLISH)')
          ? 'EN'
          : upperTitle.startsWith('HI:') || upperTitle.includes('[HI]') || upperTitle.includes('(HINDI)')
            ? 'HI'
            : 'YT';
      const list = pMap.get(r.sectionId) || [];
      if (!list.some((item) => item.url === safe)) {
        list.push({ id: r.id, title: r.title, url: safe, lang });
        list.sort((a, b) => a.lang.localeCompare(b.lang));
        pMap.set(r.sectionId, list);
      }
    });

    const isSafeKey = (key: string) =>
      key !== '__proto__' && key !== 'constructor' && key !== 'prototype';
    const rawSectionNodeMap = raw?.sectionNodeMap;
    const getMappedSectionId = (nodeId: string): string | undefined => {
      if (!rawSectionNodeMap || !isSafeKey(nodeId)) return undefined;
      return Object.prototype.hasOwnProperty.call(rawSectionNodeMap, nodeId)
        ? rawSectionNodeMap[nodeId]
        : undefined;
    };

    if (raw?.nodes) {
      const secById = new Set(roadmap.sections.map((s) => s.id));
      const secByTitle = new Map(
        roadmap.sections.map((s) => [s.title.trim().toLowerCase(), s.id]),
      );
      raw.nodes.forEach((n) => {
        const safe = getSafeUrl(n.url, false);
        if (!safe || n.kind !== 'PHASE') return;
        const mappedId = getMappedSectionId(n.id);
        const secId =
          (mappedId && secById.has(mappedId) ? mappedId : undefined) ||
          secByTitle.get(n.title.trim().toLowerCase());
        if (secId) sMap.set(secId, safe);
      });
    }

    return { sectionUrlMap: sMap, phasePlaylistsMap: pMap };
  }, [roadmap.graphData, roadmap.resources, roadmap.sections]);
  const inspectedTopic = allTopics.find((t) => t.id === inspectedTopicId) || null;
  const totalEstimatedMinutes = allTopics.reduce((sum, t) => sum + (t.estimatedMinutes || 0), 0);
  const totalActualMinutes = allTopics.reduce((sum, t) => sum + (t.actualMinutes || 0), 0);
  const nextMilestone =
    allTopics.find((t) => t.status === 'IN_PROGRESS') ||
    allTopics.find((t) => t.status === 'NOT_STARTED') ||
    null;

  const companionTopic =
    allTopics.find((t) => t.id === focusedTopicId) || nextMilestone || allTopics[0] || null;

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

    const isSafeKey = (key: string) =>
      key !== '__proto__' && key !== 'constructor' && key !== 'prototype';
    const lookupRecord = (record: Record<string, string> | undefined, key: string): string | undefined => {
      if (!record || !isSafeKey(key)) return undefined;
      return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
    };

    const topicById = new Map<string, TopicDetail>();
    const sectionById = new Map<string, RoadmapFull['sections'][number]>();
    roadmap.sections.forEach((s) => {
      sectionById.set(s.id, s);
      s.topics.forEach((t) => topicById.set(t.id, t));
    });

    const topicNodeMap = raw.topicNodeMap;
    const sectionNodeMap = raw.sectionNodeMap;
    const nodeW = 300;
    const nodeH = 148;

    const reservedTopicIds = new Set<string>();
    raw.nodes.forEach((n) => {
      if (n.kind !== 'TOPIC') return;
      const mappedId = lookupRecord(topicNodeMap, n.id);
      if (mappedId && topicById.has(mappedId)) {
        reservedTopicIds.add(mappedId);
      }
    });

    const mappedTopicIds = new Set<string>();
    const phaseNodeIdBySectionId = new Map<string, string>();
    const sectionIdByTitle = new Map(
      roadmap.sections.map((s) => [s.title.trim().toLowerCase(), s.id]),
    );

    const baseNodes = raw.nodes.map((n) => {
      if (n.kind === 'PHASE') {
        const mappedSecId = lookupRecord(sectionNodeMap, n.id);
        const resolvedSecId =
          (mappedSecId && sectionById.has(mappedSecId) ? mappedSecId : undefined) ||
          (n.id.startsWith('phase-') && sectionById.has(n.id.slice('phase-'.length))
            ? n.id.slice('phase-'.length)
            : undefined) ||
          sectionIdByTitle.get(n.title.trim().toLowerCase());
        if (resolvedSecId && !phaseNodeIdBySectionId.has(resolvedSecId)) {
          phaseNodeIdBySectionId.set(resolvedSecId, n.id);
        }
        return { ...n, topic: null as TopicDetail | null };
      }

      const mappedId = lookupRecord(topicNodeMap, n.id);
      const topic =
        (mappedId && !mappedTopicIds.has(mappedId) ? topicById.get(mappedId) : undefined) ||
        allTopics.find(
          (t) =>
            !mappedTopicIds.has(t.id) &&
            !reservedTopicIds.has(t.id) &&
            t.title.trim().toLowerCase() === n.title.trim().toLowerCase(),
        );
      if (topic) {
        mappedTopicIds.add(topic.id);
      }
      return {
        ...n,
        topic: topic || null,
      };
    });

    const baseEdges = [...(raw.edges || [])];

    // Surface synced/unmapped sections and topics below the user's custom layout
    // without mutating stored graphData or existing node positions/IDs.
    let rawMinX = Infinity;
    let rawMaxY = 0;
    baseNodes.forEach((n) => {
      rawMinX = Math.min(rawMinX, n.x);
      rawMaxY = Math.max(rawMaxY, n.y);
    });
    const baseX = Number.isFinite(rawMinX) ? rawMinX : 40;
    let cursorY = rawMaxY + 210;
    const usedNodeIds = new Set(baseNodes.map((n) => n.id));
    const usedEdgeIds = new Set(baseEdges.map((e) => e.id));
    const uniqueId = (prefix: string, rawId: string, used: Set<string>) => {
      let candidate = `${prefix}-${rawId}`;
      let suffix = 1;
      while (used.has(candidate) || !isSafeKey(candidate)) {
        candidate = `${prefix}-${rawId}-${suffix++}`;
      }
      used.add(candidate);
      return candidate;
    };

    roadmap.sections.forEach((section) => {
      const unmappedTopics = section.topics.filter((t) => !mappedTopicIds.has(t.id));
      let parentPhaseNodeId = phaseNodeIdBySectionId.get(section.id);
      const isMissingSection = !parentPhaseNodeId;

      if (isMissingSection && unmappedTopics.length > 0) {
        parentPhaseNodeId = uniqueId('unsynced-phase', section.id, usedNodeIds);
        baseNodes.push({
          id: parentPhaseNodeId,
          kind: 'PHASE',
          title: section.title,
          description: section.description || '',
          difficulty: 'BEGINNER',
          priority: 'MEDIUM',
          estimatedMinutes: 60,
          x: baseX,
          y: cursorY,
          topic: null,
        });
        phaseNodeIdBySectionId.set(section.id, parentPhaseNodeId);
      }

      if (unmappedTopics.length === 0) return;

      const parentNode = baseNodes.find((n) => n.id === parentPhaseNodeId);
      const startX = (parentNode ? parentNode.x : baseX) + 360;
      const startY = isMissingSection ? cursorY : cursorY;

      unmappedTopics.forEach((topic, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const topicNodeId = uniqueId('unsynced-topic', topic.id, usedNodeIds);
        const safeDifficulty =
          topic.difficulty === 'INTERMEDIATE' ||
          topic.difficulty === 'ADVANCED' ||
          topic.difficulty === 'EXPERT'
            ? topic.difficulty
            : 'BEGINNER';
        const safePriority =
          topic.priority === 'LOW' ||
          topic.priority === 'HIGH' ||
          topic.priority === 'CRITICAL'
            ? topic.priority
            : 'MEDIUM';
        baseNodes.push({
          id: topicNodeId,
          kind: 'TOPIC',
          title: topic.title,
          description: topic.description || '',
          difficulty: safeDifficulty,
          priority: safePriority,
          estimatedMinutes: topic.estimatedMinutes,
          x: startX + col * 340,
          y: startY + row * 190,
          topic,
        });
        mappedTopicIds.add(topic.id);

        if (parentPhaseNodeId) {
          baseEdges.push({
            id: uniqueId('unsynced-edge', `${parentPhaseNodeId}-${topicNodeId}`, usedEdgeIds),
            source: parentPhaseNodeId,
            target: topicNodeId,
            label: '',
          });
        }
      });

      const rowsUsed = Math.ceil(unmappedTopics.length / 3);
      cursorY += rowsUsed * 190 + 40;
    });

    let minX = Infinity;
    let minY = Infinity;
    let maxX = 0;
    let maxY = 0;
    baseNodes.forEach((n) => {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + nodeW);
      maxY = Math.max(maxY, n.y + nodeH);
    });

    const offsetX = minX < 36 ? 36 - minX : 0;
    const offsetY = minY < 36 ? 36 - minY : 0;

    const nodes = baseNodes.map((n) => ({
      ...n,
      x: n.x + offsetX,
      y: n.y + offsetY + 118,
    }));

    return {
      nodes,
      edges: baseEdges,
      nodeW,
      nodeH,
      width: Math.max(960, maxX + offsetX + 64),
      height: Math.max(520, maxY + offsetY + 180),
    };
  }, [roadmap.graphData, roadmap.sections, allTopics]);

  // Helper: 90-degree rounded-corner orthogonal bracket (Horizontal Flow image style)
  const orthogonalBracketPath = (sx: number, sy: number, tx: number, ty: number) => {
    if (Math.abs(sy - ty) < 2) {
      return `M ${sx} ${sy} L ${tx} ${ty}`;
    }
    const midX = sx + Math.min(34, Math.max(18, (tx - sx) * 0.45));
    const r = Math.min(10, Math.abs(ty - sy) / 2, Math.abs(tx - midX) / 2, Math.abs(midX - sx) / 2);
    const dy = ty > sy ? 1 : -1;
    return `M ${sx} ${sy} L ${midX - r} ${sy} Q ${midX} ${sy} ${midX} ${sy + dy * r} L ${midX} ${ty - dy * r} Q ${midX} ${ty} ${midX + r} ${ty} L ${tx} ${ty}`;
  };

  // 1) MIND MAP LAYOUT (Bidirectional organic Mind Map from Image 1)
  const mindMapGraph = useMemo(() => {
    const MINDMAP_PALETTES = [
      {
        line: '#D97706',
        phaseCls:
          'bg-[#FDE68A] text-[#17231d] border-[#D97706] dark:bg-amber-400/25 dark:text-amber-100 dark:border-amber-300/60',
        topicCls:
          'bg-[#FEF3C7] text-[#17231d] border-[#F59E0B] dark:bg-amber-400/20 dark:text-amber-100 dark:border-amber-300/50',
        subCls:
          'bg-[#FFFBEB] text-[#17231d] border-[#FCD34D] dark:bg-amber-400/15 dark:text-amber-200 dark:border-amber-300/40',
      },
      {
        line: '#0D9488',
        phaseCls:
          'bg-[#5EEAD4] text-[#17231d] border-[#0D9488] dark:bg-teal-400/25 dark:text-teal-100 dark:border-teal-300/60',
        topicCls:
          'bg-[#99F6E4] text-[#17231d] border-[#14B8A6] dark:bg-teal-400/20 dark:text-teal-100 dark:border-teal-300/50',
        subCls:
          'bg-[#CCFBF1] text-[#17231d] border-[#5EEAD4] dark:bg-teal-400/15 dark:text-teal-200 dark:border-teal-300/40',
      },
      {
        line: '#EA580C',
        phaseCls:
          'bg-[#EA580C] text-white border-[#C2410C] dark:bg-orange-500/30 dark:text-orange-100 dark:border-orange-300/60',
        topicCls:
          'bg-[#FED7AA] text-[#17231d] border-[#F97316] dark:bg-orange-500/20 dark:text-orange-100 dark:border-orange-300/50',
        subCls:
          'bg-[#FFEDD5] text-[#7C2D12] border-[#FB923C] dark:bg-orange-500/15 dark:text-orange-200 dark:border-orange-300/40',
      },
      {
        line: '#205A41',
        phaseCls:
          'bg-[#164532] text-[#fffdf8] border-[#112c23] dark:bg-[#263d2f] dark:text-[#bdeec6] dark:border-[#426353]',
        topicCls:
          'bg-[#e1eddf] text-[#17231d] border-[#8a9b86] dark:bg-[#1f3327] dark:text-[#edf4ec] dark:border-[#556e5f]',
        subCls:
          'bg-[#f3f3e9] text-[#17231d] border-[#b8c2b3] dark:bg-[#17251d] dark:text-[#b7c5bb] dark:border-[#426353]',
      },
    ];

    const W = 1780;
    const CX = 890;
    const ROOT_W = 216;
    const ROOT_H = 54;
    const PHASE_W = 178;
    const PHASE_H = 48;
    const TOPIC_W = 188;
    const TOPIC_H = 44;
    const SUB_W = 166;
    const SUB_H = 34;
    const SUB_STEP = 42;
    const TOPIC_GAP = 14;
    const PHASE_GAP = 34;

    interface MindSubNode {
      id: string;
      title: string;
      completed: boolean;
      subtopicId: string;
      parentTopic: TopicDetail;
      x: number;
      y: number;
      paletteIdx: number;
      side: 'left' | 'right';
    }
    interface MindTopicNode {
      id: string;
      topic: TopicDetail;
      labelPrefix: string;
      x: number;
      y: number;
      blockH: number;
      paletteIdx: number;
      side: 'left' | 'right';
      subs: MindSubNode[];
    }
    interface MindPhaseNode {
      id: string;
      title: string;
      phaseLabel: string;
      state: 'completed' | 'active' | 'upcoming';
      done: number;
      total: number;
      x: number;
      y: number;
      blockH: number;
      paletteIdx: number;
      side: 'left' | 'right';
      topics: MindTopicNode[];
    }
    interface MindEdge {
      id: string;
      sourceId: string;
      targetId: string;
      d: string;
      color: string;
      dotted?: boolean;
      label?: string;
      midX?: number;
      midY?: number;
      sx?: number;
      sy?: number;
      tx?: number;
      ty?: number;
    }

    // Build logical branches (if only 1 phase exists, split its topics Left/Right for symmetry)
    const rawBranches: Array<{
      id: string;
      title: string;
      phaseLabel: string;
      state: 'completed' | 'active' | 'upcoming';
      done: number;
      total: number;
      sIdx: number;
      topics: TopicDetail[];
      side: 'left' | 'right';
      paletteIdx: number;
    }> = [];

    if (phaseStatuses.length === 1 && phaseStatuses[0].section.topics.length >= 2) {
      const p = phaseStatuses[0];
      const vis = showCompleted
        ? p.section.topics
        : p.section.topics.filter((t) => t.status !== 'COMPLETED');
      const half = Math.ceil(vis.length / 2);
      rawBranches.push({
        id: `${p.section.id}-L`,
        title: p.section.title,
        phaseLabel: p.section.phaseLabel || 'Phase 1',
        state: p.state,
        done: p.done,
        total: p.total,
        sIdx: 0,
        topics: vis.slice(0, half),
        side: 'left',
        paletteIdx: 0,
      });
      rawBranches.push({
        id: `${p.section.id}-R`,
        title: `${p.section.title} (Cont.)`,
        phaseLabel: p.section.phaseLabel || 'Phase 1',
        state: p.state,
        done: p.done,
        total: p.total,
        sIdx: 0,
        topics: vis.slice(half),
        side: 'right',
        paletteIdx: 1,
      });
    } else {
      const half = Math.ceil(phaseStatuses.length / 2);
      phaseStatuses.forEach((p, sIdx) => {
        const vis = showCompleted
          ? p.section.topics
          : p.section.topics.filter((t) => t.status !== 'COMPLETED');
        rawBranches.push({
          id: p.section.id,
          title: p.section.title,
          phaseLabel: p.section.phaseLabel || `Phase ${sIdx + 1}`,
          state: p.state,
          done: p.done,
          total: p.total,
          sIdx,
          topics: vis,
          side: sIdx < half ? 'left' : 'right',
          paletteIdx: sIdx % MINDMAP_PALETTES.length,
        });
      });
    }

    const measureBranch = (b: (typeof rawBranches)[number]) => {
      const topicBlocks = b.topics.map((t) => {
        const subCount = Math.min(3, t.subtopics?.length || 0);
        return Math.max(54, subCount * SUB_STEP);
      });
      const sumTopics =
        topicBlocks.reduce((acc, h) => acc + h, 0) +
        Math.max(0, topicBlocks.length - 1) * TOPIC_GAP;
      return {
        topicBlocks,
        blockH: Math.max(76, sumTopics),
      };
    };

    const leftBranches = rawBranches.filter((b) => b.side === 'left');
    const rightBranches = rawBranches.filter((b) => b.side === 'right');

    const leftTotalH =
      leftBranches.reduce((acc, b) => acc + measureBranch(b).blockH, 0) +
      Math.max(0, leftBranches.length - 1) * PHASE_GAP;
    const rightTotalH =
      rightBranches.reduce((acc, b) => acc + measureBranch(b).blockH, 0) +
      Math.max(0, rightBranches.length - 1) * PHASE_GAP;

    const H = Math.max(560, leftTotalH + 96, rightTotalH + 96);
    const CY = H / 2;

    const phases: MindPhaseNode[] = [];
    const edges: MindEdge[] = [];
    const topicNodeById = new Map<string, MindTopicNode>();

    const placeSide = (list: typeof rawBranches, totalSideH: number) => {
      let curY = CY - totalSideH / 2;
      list.forEach((b) => {
        const { topicBlocks, blockH } = measureBranch(b);
        const side = b.side;
        const pColor = MINDMAP_PALETTES[b.paletteIdx].line;

        const phaseX = side === 'left' ? CX - ROOT_W / 2 - 92 - PHASE_W : CX + ROOT_W / 2 + 92;
        const phaseY = curY + blockH / 2 - PHASE_H / 2;

        const topicNodes: MindTopicNode[] = [];
        let tCurY = curY;

        b.topics.forEach((t, tIdx) => {
          const tBlockH = topicBlocks[tIdx];
          const topicX = side === 'left' ? phaseX - 78 - TOPIC_W : phaseX + PHASE_W + 78;
          const topicY = tCurY + tBlockH / 2 - TOPIC_H / 2;

          const visSubs = (t.subtopics || []).slice(0, 3);
          const subTotalH = visSubs.length * SUB_STEP - (visSubs.length > 0 ? SUB_STEP - SUB_H : 0);
          let subCurY = topicY + TOPIC_H / 2 - subTotalH / 2;

          const subNodes: MindSubNode[] = visSubs.map((st) => {
            const subX = side === 'left' ? topicX - 64 - SUB_W : topicX + TOPIC_W + 64;
            const subNode: MindSubNode = {
              id: `sub-${st.id}`,
              title: st.title,
              completed: st.completed,
              subtopicId: st.id,
              parentTopic: t,
              x: subX,
              y: subCurY,
              paletteIdx: b.paletteIdx,
              side,
            };

            const tsx = side === 'left' ? topicX : topicX + TOPIC_W;
            const tsy = topicY + TOPIC_H / 2;
            const stx = side === 'left' ? subX + SUB_W : subX;
            const sty = subCurY + SUB_H / 2;
            const smx = (tsx + stx) / 2;
            edges.push({
              id: `e-${t.id}-${st.id}`,
              sourceId: t.id,
              targetId: subNode.id,
              d: `M ${tsx} ${tsy} C ${smx} ${tsy}, ${smx} ${sty}, ${stx} ${sty}`,
              color: pColor,
            });

            subCurY += SUB_STEP;
            return subNode;
          });

          const tNode: MindTopicNode = {
            id: t.id,
            topic: t,
            labelPrefix: `${b.sIdx + 1}.${tIdx + 1}`,
            x: topicX,
            y: topicY,
            blockH: tBlockH,
            paletteIdx: b.paletteIdx,
            side,
            subs: subNodes,
          };
          topicNodes.push(tNode);
          topicNodeById.set(t.id, tNode);

          // Curve: Phase -> Topic
          const psx = side === 'left' ? phaseX : phaseX + PHASE_W;
          const psy = phaseY + PHASE_H / 2;
          const ttx = side === 'left' ? topicX + TOPIC_W : topicX;
          const tty = topicY + TOPIC_H / 2;
          const pmx = (psx + ttx) / 2;
          edges.push({
            id: `e-${b.id}-${t.id}`,
            sourceId: b.id,
            targetId: t.id,
            d: `M ${psx} ${psy} C ${pmx} ${psy}, ${pmx} ${tty}, ${ttx} ${tty}`,
            color: pColor,
          });

          tCurY += tBlockH + TOPIC_GAP;
        });

        const phaseNode: MindPhaseNode = {
          id: b.id,
          title: b.title,
          phaseLabel: b.phaseLabel,
          state: b.state,
          done: b.done,
          total: b.total,
          x: phaseX,
          y: phaseY,
          blockH,
          paletteIdx: b.paletteIdx,
          side,
          topics: topicNodes,
        };
        phases.push(phaseNode);

        // Curve: Root -> Phase
        const rsx = side === 'left' ? CX - ROOT_W / 2 : CX + ROOT_W / 2;
        const rsy = CY;
        const ptx = side === 'left' ? phaseX + PHASE_W : phaseX;
        const pty = phaseY + PHASE_H / 2;
        const rmx = (rsx + ptx) / 2;
        edges.push({
          id: `e-root-${b.id}`,
          sourceId: '__root__',
          targetId: b.id,
          d: `M ${rsx} ${rsy} C ${rmx} ${rsy}, ${rmx} ${pty}, ${ptx} ${pty}`,
          color: pColor,
        });

        curY += blockH + PHASE_GAP;
      });
    };

    placeSide(leftBranches, leftTotalH);
    placeSide(rightBranches, rightTotalH);

    // Dotted "Connection" arcs (from prerequisites OR adjacent cross-phase links, just like Image 1)
    const addConnectionArc = (src: MindTopicNode, tgt: MindTopicNode, label = 'Connection') => {
      const sameLeft = src.side === 'left' && tgt.side === 'left';
      const sameRight = src.side === 'right' && tgt.side === 'right';
      const sx = sameLeft ? src.x : src.x + TOPIC_W;
      const sy = src.y + TOPIC_H / 2;
      const tx = sameLeft ? tgt.x : sameRight ? tgt.x + TOPIC_W : tgt.x;
      const ty = tgt.y + TOPIC_H / 2;
      const offset = sameLeft ? -48 : sameRight ? 48 : 0;
      const qx = (sx + tx) / 2 + offset;
      const qy = (sy + ty) / 2;
      const midX = 0.25 * sx + 0.5 * qx + 0.25 * tx;
      const midY = 0.25 * sy + 0.5 * qy + 0.25 * ty;
      edges.push({
        id: `conn-${src.id}-${tgt.id}`,
        sourceId: src.id,
        targetId: tgt.id,
        d: `M ${sx} ${sy} Q ${qx} ${qy}, ${tx} ${ty}`,
        color: '#8a9b86',
        dotted: true,
        label,
        midX,
        midY,
        sx,
        sy,
        tx,
        ty,
      });
    };

    const byTitle = new Map<string, MindTopicNode>();
    topicNodeById.forEach((tn) => byTitle.set(tn.topic.title.trim().toLowerCase(), tn));

    let addedCrossArcs = 0;
    topicNodeById.forEach((tgt) => {
      (tgt.topic.prerequisites || []).forEach((pre) => {
        const src = byTitle.get(pre.trim().toLowerCase());
        if (src && src.id !== tgt.id && addedCrossArcs < 4) {
          addConnectionArc(src, tgt);
          addedCrossArcs++;
        }
      });
    });

    if (addedCrossArcs === 0) {
      [leftBranches, rightBranches].forEach((sideList) => {
        for (let i = 0; i < sideList.length - 1; i++) {
          const pA = phases.find((p) => p.id === sideList[i].id);
          const pB = phases.find((p) => p.id === sideList[i + 1].id);
          if (pA && pB && pA.topics.length > 0 && pB.topics.length > 0) {
            addConnectionArc(pA.topics[pA.topics.length - 1], pB.topics[0]);
          }
        }
      });
    }

    return {
      width: W,
      height: H,
      cx: CX,
      cy: CY,
      rootW: ROOT_W,
      rootH: ROOT_H,
      phaseW: PHASE_W,
      phaseH: PHASE_H,
      topicW: TOPIC_W,
      topicH: TOPIC_H,
      subW: SUB_W,
      subH: SUB_H,
      palettes: MINDMAP_PALETTES,
      phases,
      edges,
    };
  }, [phaseStatuses, showCompleted]);

  // 2) HORIZONTAL FLOW GRAPH (Left-to-Right rounded bracket layout from Image 2)
  const horizontalFlowGraph = useMemo(() => {
    const NODE_W = 248;
    const NODE_H = 74;
    const PHASE_W = 224;
    const COL_GAP = 72;
    const ROW_GAP = 22;

    interface HNode {
      id: string;
      kind: 'root' | 'phase' | 'topic';
      title: string;
      subtitle: string;
      x: number;
      y: number;
      w: number;
      h: number;
      active: boolean;
      completed: boolean;
      topic?: TopicDetail;
    }
    interface HEdge {
      id: string;
      sourceId: string;
      targetId: string;
      d: string;
      accent?: 'amber' | 'emerald' | 'default';
      tx: number;
      ty: number;
    }

    const visiblePhases = phaseStatuses.map((p) => ({
      meta: p,
      topics: showCompleted
        ? p.section.topics
        : p.section.topics.filter((t) => t.status !== 'COMPLETED'),
    }));

    const maxStack = Math.max(1, ...visiblePhases.map((p) => p.topics.length));
    const H = Math.max(420, maxStack * (NODE_H + ROW_GAP) + 120);
    const MID_Y = 38 + NODE_H / 2;

    const nodes: HNode[] = [];
    const edges: HEdge[] = [];

    let curX = 36;
    const rootNode: HNode = {
      id: '__hroot__',
      kind: 'root',
      title: roadmap.title,
      subtitle: `${roadmap.progress.percentage}% complete · ${roadmap.progress.completedTopics}/${roadmap.progress.totalTopics} topics`,
      x: curX,
      y: MID_Y - NODE_H / 2,
      w: 224,
      h: NODE_H,
      active: false,
      completed: roadmap.progress.percentage === 100,
    };
    nodes.push(rootNode);
    let prevNodeId = rootNode.id;
    let prevOutX = curX + 224;
    let prevOutY = MID_Y;
    curX += 224 + COL_GAP;

    visiblePhases.forEach((p, sIdx) => {
      const pNode: HNode = {
        id: `hphase-${p.meta.section.id}`,
        kind: 'phase',
        title: p.meta.section.phaseLabel || `Phase ${sIdx + 1}`,
        subtitle: `${p.meta.section.title} · ${p.meta.done}/${p.meta.total}`,
        x: curX,
        y: MID_Y - NODE_H / 2,
        w: PHASE_W,
        h: NODE_H,
        active: p.meta.state === 'active',
        completed: p.meta.state === 'completed',
      };
      nodes.push(pNode);

      edges.push({
        id: `he-prev-${pNode.id}`,
        sourceId: prevNodeId,
        targetId: pNode.id,
        d: orthogonalBracketPath(prevOutX, prevOutY, pNode.x, MID_Y),
        accent: pNode.completed ? 'emerald' : pNode.active ? 'amber' : 'default',
        tx: pNode.x,
        ty: MID_Y,
      });

      const stackX = curX + PHASE_W + COL_GAP;
      let tyCursor = 38;

      p.topics.forEach((t, tIdx) => {
        const tNode: HNode = {
          id: t.id,
          kind: 'topic',
          title: t.title,
          subtitle:
            t.status === 'IN_PROGRESS'
              ? `In Progress · ${formatMinutes(t.estimatedMinutes)}`
              : t.status === 'COMPLETED'
                ? `Completed · ${formatMinutes(t.actualMinutes || t.estimatedMinutes)}`
                : `${sIdx + 1}.${tIdx + 1} · ${formatMinutes(t.estimatedMinutes)}`,
          x: stackX,
          y: tyCursor,
          w: NODE_W,
          h: NODE_H,
          active: t.status === 'IN_PROGRESS',
          completed: t.status === 'COMPLETED',
          topic: t,
        };
        nodes.push(tNode);

        edges.push({
          id: `he-${pNode.id}-${t.id}`,
          sourceId: pNode.id,
          targetId: t.id,
          d: orthogonalBracketPath(pNode.x + PHASE_W, MID_Y, tNode.x, tNode.y + NODE_H / 2),
          accent:
            t.status === 'IN_PROGRESS' ? 'amber' : t.status === 'COMPLETED' ? 'emerald' : 'default',
          tx: tNode.x,
          ty: tNode.y + NODE_H / 2,
        });

        tyCursor += NODE_H + ROW_GAP;
      });

      if (p.topics.length > 0) {
        const anchorTopic =
          nodes.find((n) => n.topic && n.topic.status === 'IN_PROGRESS' && n.x === stackX) ||
          nodes[nodes.length - 1];
        prevNodeId = anchorTopic.id;
        prevOutX = stackX + NODE_W;
        prevOutY = anchorTopic.y + NODE_H / 2;
        curX = stackX + NODE_W + COL_GAP;
      } else {
        prevNodeId = pNode.id;
        prevOutX = curX + PHASE_W;
        prevOutY = MID_Y;
        curX = curX + PHASE_W + COL_GAP;
      }
    });

    return {
      width: Math.max(940, curX + 20),
      height: H,
      nodes,
      edges,
    };
  }, [phaseStatuses, showCompleted, roadmap.title, roadmap.progress]);

  // -1) ROADCODE CLASSIC FLOWCHART STRUCTURE
  const roadcodeFlowGraph = useMemo(() => {
    const W = 1160;
    const CX = W / 2; // 580
    const ROOT_W = 300;
    const ROOT_H = 52;
    const HUB_W = 320;
    const HUB_H = 60;
    const TOPIC_W = 216;
    const TOPIC_H = 44;
    const SUB_W = 168;
    const SUB_H = 30;
    const SUB_GAP = 8;

    const LEFT_TOPIC_X = CX - 108 - TOPIC_W; // 256
    const RIGHT_TOPIC_X = CX + 108; // 688
    const LEFT_SUB_X = LEFT_TOPIC_X - 46 - SUB_W; // 42
    const RIGHT_SUB_X = RIGHT_TOPIC_X + TOPIC_W + 46; // 950

    interface RmSubNode {
      id: string;
      subtopicId: string;
      title: string;
      completed: boolean;
      x: number;
      y: number;
    }

    interface RmTopicNode {
      topic: TopicDetail;
      sIdx: number;
      numIdx: number;
      side: 'left' | 'right';
      x: number;
      y: number;
      subs: RmSubNode[];
    }

    interface RmEdge {
      id: string;
      sourceId: string;
      targetId: string;
      d: string;
      kind: 'spine' | 'branch' | 'sub';
      status: TopicStatus;
      sIdx: number;
    }

    const phases: Array<{
      meta: (typeof phaseStatuses)[number];
      sIdx: number;
      hubY: number;
      topics: RmTopicNode[];
    }> = [];
    const edges: RmEdge[] = [];

    let cursorY = 118; // below root title node

    phaseStatuses.forEach((meta, sIdx) => {
      const hubY = cursorY;
      const hubId = `rmhub-${meta.section.id}`;
      const hubBottomY = hubY + HUB_H;

      if (sIdx === 0) {
        edges.push({
          id: `rm-root-${meta.section.id}`,
          sourceId: '__rmroot__',
          targetId: hubId,
          d: `M ${CX} ${24 + ROOT_H} L ${CX} ${hubY}`,
          kind: 'spine',
          status: meta.state === 'completed' ? 'COMPLETED' : 'IN_PROGRESS',
          sIdx,
        });
      }

      const visible = showCompleted
        ? meta.section.topics
        : meta.section.topics.filter((t) => t.status !== 'COMPLETED');

      const leftTopics = visible.filter((_, i) => i % 2 === 0);
      const rightTopics = visible.filter((_, i) => i % 2 === 1);

      const measureBlockH = (t: TopicDetail) => {
        const subCount = Math.min(4, t.subtopics?.length || 0);
        if (subCount === 0) return TOPIC_H;
        return Math.max(TOPIC_H, subCount * SUB_H + (subCount - 1) * SUB_GAP);
      };

      const placedTopics: RmTopicNode[] = [];

      const placeColumn = (list: TopicDetail[], side: 'left' | 'right', startY: number) => {
        let yCursor = startY;
        list.forEach((topic) => {
          const origIdx = meta.section.topics.findIndex((t) => t.id === topic.id);
          const numIdx = (origIdx >= 0 ? origIdx : 0) + 1;
          const blockH = measureBlockH(topic);
          const topicX = side === 'left' ? LEFT_TOPIC_X : RIGHT_TOPIC_X;
          const topicY = yCursor + blockH / 2 - TOPIC_H / 2;
          const topicCy = topicY + TOPIC_H / 2;

          // Dashed curved/orthogonal branch from central spine to topic node
          const anchorX = side === 'left' ? topicX + TOPIC_W : topicX;
          const ctrlDx = (anchorX - CX) * 0.55;
          const spineAnchorY = Math.max(hubBottomY + 6, topicCy - 18);
          edges.push({
            id: `rm-branch-${topic.id}`,
            sourceId: hubId,
            targetId: topic.id,
            d: `M ${CX} ${spineAnchorY} C ${CX + ctrlDx} ${spineAnchorY}, ${anchorX - ctrlDx * 0.45} ${topicCy}, ${anchorX} ${topicCy}`,
            kind: 'branch',
            status: topic.status,
            sIdx,
          });

          // Outer subtopic leaves
          const visSubs = (Array.isArray(topic.subtopics) ? topic.subtopics : []).slice(0, 4);
          const subTotalH =
            visSubs.length > 0 ? visSubs.length * SUB_H + (visSubs.length - 1) * SUB_GAP : 0;
          let subY = topicCy - subTotalH / 2;
          const subs: RmSubNode[] = visSubs.map((st) => {
            const subX = side === 'left' ? LEFT_SUB_X : RIGHT_SUB_X;
            const sx = side === 'left' ? topicX : topicX + TOPIC_W;
            const tx = side === 'left' ? subX + SUB_W : subX;
            const ty = subY + SUB_H / 2;
            const dx = (tx - sx) * 0.5;
            edges.push({
              id: `rm-sub-${topic.id}-${st.id}`,
              sourceId: topic.id,
              targetId: `rmsub-${st.id}`,
              d: `M ${sx} ${topicCy} C ${sx + dx} ${topicCy}, ${tx - dx} ${ty}, ${tx} ${ty}`,
              kind: 'sub',
              status: st.completed ? 'COMPLETED' : 'NOT_STARTED',
              sIdx,
            });
            const node: RmSubNode = {
              id: `rmsub-${st.id}`,
              subtopicId: st.id,
              title: st.title,
              completed: st.completed,
              x: subX,
              y: subY,
            };
            subY += SUB_H + SUB_GAP;
            return node;
          });

          placedTopics.push({
            topic,
            sIdx,
            numIdx,
            side,
            x: topicX,
            y: topicY,
            subs,
          });

          yCursor += blockH + 20;
        });
        return yCursor;
      };

      const startTopicsY = hubBottomY + 26;
      const leftEndY = placeColumn(leftTopics, 'left', startTopicsY);
      const rightEndY = placeColumn(rightTopics, 'right', startTopicsY + 14);
      const sectionEndY = Math.max(hubBottomY + 34, leftEndY, rightEndY);

      if (placedTopics.length > 0) {
        const lastSpineY = Math.max(...placedTopics.map((t) => t.y + TOPIC_H / 2));
        edges.push({
          id: `rm-spine-in-${meta.section.id}`,
          sourceId: hubId,
          targetId: hubId,
          d: `M ${CX} ${hubBottomY} L ${CX} ${lastSpineY}`,
          kind: 'spine',
          status:
            meta.state === 'completed'
              ? 'COMPLETED'
              : meta.state === 'active'
                ? 'IN_PROGRESS'
                : 'NOT_STARTED',
          sIdx,
        });
      }

      phases.push({ meta, sIdx, hubY, topics: placedTopics });

      const nextHubY = sectionEndY + 26;
      if (sIdx < phaseStatuses.length - 1) {
        const nextMeta = phaseStatuses[sIdx + 1];
        const spineStart =
          placedTopics.length > 0
            ? Math.max(...placedTopics.map((t) => t.y + TOPIC_H / 2))
            : hubBottomY;
        edges.push({
          id: `rm-spine-next-${meta.section.id}`,
          sourceId: hubId,
          targetId: `rmhub-${nextMeta.section.id}`,
          d: `M ${CX} ${spineStart} L ${CX} ${nextHubY}`,
          kind: 'spine',
          status:
            nextMeta.state === 'completed'
              ? 'COMPLETED'
              : nextMeta.state === 'active'
                ? 'IN_PROGRESS'
                : 'NOT_STARTED',
          sIdx,
        });
      }

      cursorY = nextHubY;
    });

    const maxBottom =
      phases.length === 0
        ? 420
        : Math.max(
            420,
            ...phases.flatMap((p) => [
              p.hubY + HUB_H + 56,
              ...p.topics.flatMap((t) => [
                t.y + TOPIC_H + 48,
                ...t.subs.map((s) => s.y + SUB_H + 40),
              ]),
            ]),
          );

    return {
      width: W,
      height: maxBottom,
      cx: CX,
      rootW: ROOT_W,
      rootH: ROOT_H,
      hubW: HUB_W,
      hubH: HUB_H,
      topicW: TOPIC_W,
      topicH: TOPIC_H,
      subW: SUB_W,
      subH: SUB_H,
      phases,
      edges,
    };
  }, [phaseStatuses, showCompleted]);

  // 0) OPTION 1 — TOP-DOWN ORTHOGONAL ROADMAP TREE (Default Studio Tree)
  const orthogonalTreeGraph = useMemo(() => {
    const W = 1000;
    const CX = 500;
    const NODE_W = 356;
    const NODE_H = 116;
    const LEFT_X = 72; // ends at 428
    const RIGHT_X = 572; // starts at 572
    const HUB_W = 340;
    const HUB_H = 46;
    const ROW_STEP = 148;
    const STAGGER_Y = 34;

    interface TreeTopicPlacement {
      topic: TopicDetail;
      sIdx: number;
      numIdx: number;
      side: 'left' | 'right';
      x: number;
      y: number;
      elbowStartY: number;
    }
    interface TreeEdge {
      id: string;
      sourceId: string;
      targetId: string;
      d: string;
      status: TopicStatus;
      dotX?: number;
      dotY?: number;
      isSpine?: boolean;
    }

    const phases: Array<{
      meta: (typeof phaseStatuses)[number];
      sIdx: number;
      hubY: number;
      topics: TreeTopicPlacement[];
    }> = [];
    const edges: TreeEdge[] = [];

    let cursorY = 128; // below hero pill

    phaseStatuses.forEach((meta, sIdx) => {
      const hubY = cursorY;
      const hubId = `thub-${meta.section.id}`;
      const hubBottomY = hubY + HUB_H;

      // Vertical spine from hero/previous phase down to this Phase Pill
      if (sIdx === 0) {
        edges.push({
          id: `t-hero-${meta.section.id}`,
          sourceId: '__troot__',
          targetId: hubId,
          d: `M ${CX} 88 L ${CX} ${hubY}`,
          status: meta.state === 'completed' ? 'COMPLETED' : 'IN_PROGRESS',
          isSpine: true,
        });
      }

      const visible = showCompleted
        ? meta.section.topics
        : meta.section.topics.filter((t) => t.status !== 'COMPLETED');

      const placedTopics: TreeTopicPlacement[] = [];
      const topicCursorY = hubBottomY + 34;

      visible.forEach((topic, idx) => {
        const origIdx = meta.section.topics.findIndex((t) => t.id === topic.id);
        const numIdx = (origIdx >= 0 ? origIdx : idx) + 1;
        const side: 'left' | 'right' = idx % 2 === 0 ? 'left' : 'right';
        const row = Math.floor(idx / 2);
        const x = side === 'left' ? LEFT_X : RIGHT_X;
        const y = topicCursorY + row * ROW_STEP + (side === 'right' ? STAGGER_Y : 0);
        const cy = y + NODE_H / 2;
        const elbowStartY = Math.max(hubBottomY + 4, cy - 32);
        const cardAnchorX = side === 'left' ? x + NODE_W : x;
        const dx = side === 'left' ? -1 : 1;
        const r = 14;

        placedTopics.push({
          topic,
          sIdx,
          numIdx,
          side,
          x,
          y,
          elbowStartY,
        });

        edges.push({
          id: `tbranch-${topic.id}`,
          sourceId: hubId,
          targetId: topic.id,
          d: `M ${CX} ${elbowStartY} L ${CX} ${cy - r} Q ${CX} ${cy} ${CX + dx * r} ${cy} L ${cardAnchorX} ${cy}`,
          status: topic.status,
          dotX: cardAnchorX,
          dotY: cy,
        });
      });

      const lastTopicBottom =
        placedTopics.length === 0
          ? hubBottomY + 42
          : Math.max(...placedTopics.map((p) => p.y + NODE_H));
      const trunkEndY =
        placedTopics.length === 0
          ? hubBottomY + 26
          : Math.max(...placedTopics.map((p) => p.y + NODE_H / 2)) - 14;

      // Central spine running cleanly through all topic branch forks
      if (placedTopics.length > 0) {
        edges.push({
          id: `tspine-in-${meta.section.id}`,
          sourceId: hubId,
          targetId: hubId,
          d: `M ${CX} ${hubBottomY} L ${CX} ${trunkEndY}`,
          status:
            meta.state === 'completed'
              ? 'COMPLETED'
              : meta.state === 'active'
                ? 'IN_PROGRESS'
                : 'NOT_STARTED',
          isSpine: true,
        });
      }

      phases.push({ meta, sIdx, hubY, topics: placedTopics });

      const nextHubY = lastTopicBottom + 48;
      if (sIdx < phaseStatuses.length - 1) {
        const nextMeta = phaseStatuses[sIdx + 1];
        edges.push({
          id: `tspine-link-${meta.section.id}`,
          sourceId: hubId,
          targetId: `thub-${nextMeta.section.id}`,
          d: `M ${CX} ${placedTopics.length > 0 ? trunkEndY : hubBottomY} L ${CX} ${nextHubY}`,
          status:
            nextMeta.state === 'completed'
              ? 'COMPLETED'
              : nextMeta.state === 'active'
                ? 'IN_PROGRESS'
                : 'NOT_STARTED',
          isSpine: true,
        });
      }

      cursorY = nextHubY;
    });

    const maxBottom =
      phases.length === 0
        ? 420
        : Math.max(
            420,
            ...phases.flatMap((p) => [
              p.hubY + HUB_H + 60,
              ...p.topics.map((t) => t.y + NODE_H + 54),
            ]),
          );

    return {
      width: W,
      height: maxBottom,
      cx: CX,
      nodeW: NODE_W,
      nodeH: NODE_H,
      hubW: HUB_W,
      hubH: HUB_H,
      phases,
      edges,
    };
  }, [phaseStatuses, showCompleted]);

  // Connected nodes lookup for hover dependency highlighting
  const connectedToHover = useMemo(() => {
    const ids = new Set<string>();
    if (!hoveredId) return ids;
    ids.add(hoveredId);
    const activeEdges =
      flowchartStyle === 'custom' && customGraph
        ? customGraph.edges.map((e) => ({ sourceId: e.source, targetId: e.target }))
        : flowchartStyle === 'roadcode-flow'
          ? roadcodeFlowGraph.edges
          : flowchartStyle === 'flow'
            ? horizontalFlowGraph.edges
            : flowchartStyle === 'mindmap'
              ? mindMapGraph.edges
              : orthogonalTreeGraph.edges;
    activeEdges.forEach((e) => {
      if (e.sourceId === hoveredId) ids.add(e.targetId);
      if (e.targetId === hoveredId) ids.add(e.sourceId);
    });
    return ids;
  }, [
    hoveredId,
    flowchartStyle,
    customGraph,
    roadcodeFlowGraph.edges,
    horizontalFlowGraph.edges,
    mindMapGraph.edges,
    orthogonalTreeGraph.edges,
  ]);

  const activeGraph =
    flowchartStyle === 'flow' ? horizontalFlowGraph :
    flowchartStyle === 'tree' ? orthogonalTreeGraph :
    flowchartStyle === 'mindmap' ? mindMapGraph :
    flowchartStyle === 'custom' && customGraph ? customGraph : roadcodeFlowGraph;
  const graphWidth = activeGraph.width;
  const graphHeight = activeGraph.height;

  const fitGraph = useCallback((overview = false) => {
    const viewport = scrollContainerRef.current;
    if (!viewport || viewport.clientWidth === 0 || viewport.clientHeight === 0) return;
    const widthRatio = (viewport.clientWidth - 40) / graphWidth;
    const heightRatio = (viewport.clientHeight - 40) / graphHeight;
    setZoom(overview
      ? Math.max(0.05, Math.min(1, widthRatio, heightRatio))
      : Math.max(0.65, Math.min(1, widthRatio)));
    viewport.scrollTo({ top: 0, left: 0 });
  }, [graphWidth, graphHeight]);

  useEffect(() => {
    if (mainMode !== 'roadmap' || !window.matchMedia('(min-width: 768px)').matches) return;
    const frame = requestAnimationFrame(() => fitGraph());
    return () => cancelAnimationFrame(frame);
  }, [flowchartStyle, mainMode, fitGraph]);

  const viewTabs: Array<{ id: RoadmapViewMode; label: string; icon: typeof GitFork }> = [
    { id: 'graph', label: 'Visual Flowchart', icon: GitFork },
  ];

  return (
    <OpenYouTubeContext.Provider value={onOpenYouTube}>
    <PhasePlaylistsContext.Provider value={phasePlaylistsMap}>
    <div className={compactPreview ? '' : 'space-y-6'}>
      {/* View Switcher Bar */}
      {!compactPreview && (
        <div
          ref={toolbarRef}
          className="scroll-mt-24 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-3 shadow-sm transition-all"
        >
        <div className="flex flex-wrap items-center gap-1.5">
          {viewTabs.map((tab) => {
            const Icon = tab.icon;
            const active = mainMode === 'roadmap' && viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                title={tab.label}
                aria-label={tab.label}
                aria-pressed={active}
                onClick={() => {
                  onMainModeChange?.('roadmap');
                  setViewMode(tab.id);
                }}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
                  active
                    ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)] shadow-sm'
                    : 'text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            title="Attachment"
            aria-label="Attachment"
            aria-haspopup="dialog"
            aria-expanded={attachmentsOpen}
            onClick={() => setAttachmentsOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3.5 py-2 text-xs font-semibold text-[var(--rc-text)] transition-all hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-primary)]"
          >
            <Paperclip className="h-3.5 w-3.5 shrink-0" />
            <span>Attachment</span>
            {attachmentCount > 0 && (
              <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[var(--rc-button)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[var(--rc-button-text)]">
                {attachmentCount}
              </span>
            )}
          </button>

          {renderYoutubePlayer ? (
            <>
              <button
                type="button"
                aria-pressed={mainMode === 'youtube'}
                onClick={handleVideosClick}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-all',
                  mainMode === 'youtube'
                    ? 'border-red-600 bg-red-600 text-white shadow-sm ring-2 ring-red-500/30'
                    : 'border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] text-[var(--rc-danger-text)] hover:border-red-400',
                )}
              >
                {mainMode === 'youtube' ? (
                  <>
                    <GitFork className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Roadmap</span>
                  </>
                ) : (
                  <>
                    <Youtube className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>YouTube</span>
                  </>
                )}
              </button>

              <button
                type="button"
                aria-pressed={dockTab === 'playlist'}
                onClick={() => {
                  setDockTab((prev) => (prev === 'playlist' ? null : 'playlist'));
                }}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-all',
                  dockTab === 'playlist'
                    ? 'border-red-600 bg-red-600 text-white shadow-sm'
                    : 'border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-text)] hover:border-red-400 hover:bg-[var(--rc-danger-bg)] hover:text-[var(--rc-danger-text)]',
                )}
              >
                <ListVideo className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Playlist</span>
              </button>

              <button
                type="button"
                aria-pressed={dockTab === 'ai'}
                onClick={() => {
                  setDockTab((prev) => (prev === 'ai' ? null : 'ai'));
                }}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-all',
                  dockTab === 'ai'
                    ? 'border-[var(--rc-button)] bg-[var(--rc-button)] text-[var(--rc-button-text)] shadow-sm'
                    : 'border-[var(--rc-border)] bg-[var(--rc-wash)] text-[var(--rc-primary)] hover:border-[var(--rc-primary)]',
                )}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Zuno AI</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleVideosClick}
              className="inline-flex items-center gap-2 rounded-lg border border-red-600 bg-red-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:border-red-700 hover:bg-red-700 active:scale-[0.98]"
            >
              <Youtube className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Videos</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 px-1 text-xs text-[var(--rc-text-secondary)]">
          {mainMode === 'roadmap' && viewMode === 'graph' && (
            <>
              <div className="inline-flex items-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-0.5">
                <button
                  type="button"
                  aria-pressed={flowchartStyle === 'roadcode-flow'}
                  onClick={() => setFlowchartStyle('roadcode-flow')}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-semibold transition',
                    flowchartStyle === 'roadcode-flow'
                      ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                      : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                  )}
                >
                  Roadcode Flow
                </button>
                <button
                  type="button"
                  aria-pressed={flowchartStyle === 'tree'}
                  onClick={() => setFlowchartStyle('tree')}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-semibold transition',
                    flowchartStyle === 'tree'
                      ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                      : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                  )}
                >
                  Roadmap Tree
                </button>
                <button
                  type="button"
                  aria-pressed={flowchartStyle === 'mindmap'}
                  onClick={() => setFlowchartStyle('mindmap')}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-semibold transition',
                    flowchartStyle === 'mindmap'
                      ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                      : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                  )}
                >
                  Mind Map
                </button>
                <button
                  type="button"
                  aria-pressed={flowchartStyle === 'flow'}
                  onClick={() => setFlowchartStyle('flow')}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-semibold transition',
                    flowchartStyle === 'flow'
                      ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                      : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                  )}
                >
                  Flow Graph
                </button>
                {customGraph && (
                  <button
                    type="button"
                    aria-pressed={flowchartStyle === 'custom'}
                    onClick={() => setFlowchartStyle('custom')}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-semibold transition',
                      flowchartStyle === 'custom'
                        ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                        : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                    )}
                  >
                    Arrow Graph
                  </button>
                )}
              </div>

              {nextMilestone && (
                <div className="hidden lg:flex items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-1.5 text-[var(--rc-text-secondary)]">
                  <Flag className="h-3.5 w-3.5 text-[var(--rc-primary)]" />
                  <span className="font-medium text-[var(--rc-text-secondary)]">
                    Next Milestone:
                  </span>
                  <span className="max-w-[180px] truncate font-semibold text-[var(--rc-text)]">
                    {nextMilestone.title}
                  </span>
                </div>
              )}

              <button
                type="button"
                role="switch"
                aria-checked={showCompleted}
                onClick={() => setShowCompleted((v) => !v)}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--rc-text)] transition hover:bg-[var(--rc-wash)]"
              >
                <span
                  className={cn(
                    'flex h-4 w-7 items-center rounded-full p-0.5 transition-colors',
                    showCompleted ? 'bg-[var(--rc-button)]' : 'bg-[var(--rc-border)]',
                  )}
                >
                  <span
                    className={cn(
                      'h-3 w-3 rounded-full shadow-sm transition-transform',
                      showCompleted
                        ? 'translate-x-3 bg-[var(--rc-button-text)]'
                        : 'translate-x-0 bg-[#fffdf8]',
                    )}
                  />
                </span>
                <span>Show Completed</span>
              </button>
            </>
          )}
        </div>
        </div>
      )}

      <div
        ref={splitContainerRef}
        className={cn(
          isDockOpen
            ? 'flex flex-col overflow-hidden rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-soft lg:flex-row lg:items-stretch'
            : 'block',
        )}
      >
        <div
          style={isDockOpen && isDesktop ? { width: `${leftPanePct}%` } : undefined}
          className={cn(
            'min-w-0',
            isDockOpen && 'lg:shrink-0',
            isResizing && 'pointer-events-none select-none',
          )}
        >
          {renderYoutubePlayer && (
            <div className={mainMode === 'youtube' ? 'block' : 'hidden'}>
              {renderYoutubePlayer({
                playlistContainer: playlistSlotEl,
                aiContainer: aiSlotEl,
              })}
            </div>
          )}
          <div className={mainMode === 'roadmap' ? 'block' : 'hidden'}>
      {/* 1. FULL-WIDTH INTERACTIVE 2D NODE-AND-EDGE CANVAS */}
      {viewMode === 'graph' && (
        <div className="relative w-full">
          <div
            ref={scrollContainerRef}
            onPointerDown={(e) => {
              const target = e.target as HTMLElement;
              if (target.closest('button, a, input, textarea, select, [role="button"]')) {
                return;
              }
              const el = scrollContainerRef.current;
              if (!el) return;
              panRef.current = {
                active: true,
                startX: e.clientX,
                startY: e.clientY,
                scrollLeft: el.scrollLeft,
                scrollTop: el.scrollTop,
              };
              setIsPanning(true);
            }}
            onPointerMove={(e) => {
              if (!panRef.current.active || !scrollContainerRef.current) return;
              const dx = e.clientX - panRef.current.startX;
              const dy = e.clientY - panRef.current.startY;
              scrollContainerRef.current.scrollLeft = panRef.current.scrollLeft - dx;
              scrollContainerRef.current.scrollTop = panRef.current.scrollTop - dy;
            }}
            onPointerUp={() => {
              panRef.current.active = false;
              setIsPanning(false);
            }}
            onPointerLeave={() => {
              panRef.current.active = false;
              setIsPanning(false);
            }}
            className={cn(
              'w-full border border-[var(--rc-border)] p-4 sm:p-5 md:select-none fullscreen:h-screen fullscreen:min-h-0 fullscreen:overflow-auto fullscreen:rounded-none',
              compactPreview
                ? 'h-[460px] overflow-auto rounded-xl'
                : 'rounded-xl md:h-[72vh] md:min-h-[620px] md:overflow-auto',
              flowchartStyle === 'flow'
                ? 'bg-[var(--rc-bg-secondary)]'
                : flowchartStyle === 'tree' || flowchartStyle === 'roadcode-flow'
                  ? 'roadcode-dot-canvas'
                  : 'bg-[var(--rc-surface)]',
              isPanning ? 'cursor-grabbing' : 'md:cursor-grab',
            )}
          >
            {flowchartStyle === 'custom' && customGraph ? (
              <>
                <div className="hidden md:block">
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
                        className="absolute rounded-xl border border-[var(--rc-border)] bg-[var(--rc-wash)] px-5 py-3.5 shadow-soft backdrop-blur-sm"
                      >
                        <p className="truncate text-[11px] font-bold uppercase tracking-wider text-[var(--rc-primary)]">
                          Learning Roadmap &bull; {roadmap.title}
                        </p>
                        <p className="mt-1 truncate text-xs font-medium text-[var(--rc-text-secondary)]">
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
                          <filter id="zunoCustomGlow" x="-20%" y="-20%" width="140%" height="140%">
                            <feGaussianBlur stdDeviation="3.5" result="blur" />
                            <feMerge>
                              <feMergeNode in="blur" />
                              <feMergeNode in="SourceGraphic" />
                            </feMerge>
                          </filter>
                          <marker
                            id="zuno-view-arrow-completed"
                            viewBox="0 0 10 10"
                            refX="8"
                            refY="5"
                            markerWidth="7"
                            markerHeight="7"
                            orient="auto-start-reverse"
                          >
                            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--rc-success)" />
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
                            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--rc-warning)" />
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
                            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--rc-warning)" />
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
                            <path d="M 0 1.5 L 10 5 L 0 8.5 z" className="fill-[#8a9b86] dark:fill-[#556e5f]" />
                          </marker>
                        </defs>

                        {customGraph.edges.map((edge) => {
                          const src = customGraph.nodes.find((n) => n.id === edge.source);
                          const tgt = customGraph.nodes.find((n) => n.id === edge.target);
                          if (!src || !tgt) return null;
                          if (
                            !showCompleted &&
                            (src.topic?.status === 'COMPLETED' || tgt.topic?.status === 'COMPLETED')
                          ) {
                            return null;
                          }

                          const sx = src.x + customGraph.nodeW;
                          const sy = src.y + customGraph.nodeH / 2;
                          const tx = tgt.x;
                          const ty = tgt.y + customGraph.nodeH / 2;
                          const dx = Math.max(48, Math.abs(tx - sx) * 0.45);
                          const pathD = `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;

                          const tgtStatus = tgt.topic?.status;
                          const isIncident =
                            hoveredId !== null &&
                            (edge.source === hoveredId || edge.target === hoveredId);
                          const stroke =
                            tgtStatus === 'COMPLETED'
                              ? 'var(--rc-success)'
                              : tgtStatus === 'IN_PROGRESS' || tgtStatus === 'ON_HOLD'
                                ? 'var(--rc-warning)'
                                : 'currentColor';
                          const markerId =
                            tgtStatus === 'COMPLETED'
                              ? 'zuno-view-arrow-completed'
                              : tgtStatus === 'IN_PROGRESS'
                                ? 'zuno-view-arrow-progress'
                                : tgtStatus === 'ON_HOLD'
                                  ? 'zuno-view-arrow-hold'
                                  : 'zuno-view-arrow-default';

                          return (
                            <g
                              key={edge.id}
                              style={{
                                opacity: hoveredId && !isIncident ? 0.22 : 1,
                                transition: 'opacity 180ms ease',
                              }}
                              filter={isIncident ? 'url(#zunoCustomGlow)' : undefined}
                            >
                              <path
                                d={pathD}
                                stroke={stroke}
                                strokeWidth={isIncident ? '3.4' : '2.6'}
                                fill="none"
                                className={cn(
                                  tgtStatus !== 'COMPLETED' &&
                                    tgtStatus !== 'IN_PROGRESS' &&
                                    tgtStatus !== 'ON_HOLD' &&
                                    'text-[#8a9b86] dark:text-[#556e5f]',
                                  tgtStatus === 'IN_PROGRESS' && 'roadcode-flow-pulse',
                                )}
                                markerEnd={`url(#${markerId})`}
                              />
                              {edge.label && (
                                <text
                                  x={(sx + tx) / 2}
                                  y={(sy + ty) / 2 - 8}
                                  textAnchor="middle"
                                  className="fill-[var(--rc-text-secondary)] text-[10px] font-semibold"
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
                          const safePhaseUrl = getSafeUrl(node.url, false);
                          return (
                            <div
                              key={node.id}
                              onMouseEnter={() => setHoveredId(node.id)}
                              onMouseLeave={() => setHoveredId(null)}
                              style={{
                                left: `${node.x}px`,
                                top: `${node.y}px`,
                                width: `${customGraph.nodeW}px`,
                                minHeight: '112px',
                              }}
                              className="absolute rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4 text-[var(--rc-text)] shadow-elevated"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="rounded-md bg-[var(--rc-button)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--rc-button-text)]">
                                  Phase Node
                                </span>
                                {safePhaseUrl && (
                                  <a
                                    href={safePhaseUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    title={safePhaseUrl}
                                    className="inline-flex max-w-[140px] items-center gap-1 rounded-md border border-[var(--rc-border)] bg-[var(--rc-wash)] px-2 py-0.5 text-[10px] font-semibold text-[var(--rc-primary)] transition-colors hover:border-[var(--rc-primary)]"
                                  >
                                    <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                    <span className="truncate">{formatLinkHost(safePhaseUrl)}</span>
                                  </a>
                                )}
                              </div>
                              <h4 className="mt-2 font-display text-sm font-bold line-clamp-1">
                                {node.title}
                              </h4>
                              {node.description && (
                                <p className="mt-1 text-[11px] text-[var(--rc-text-secondary)] line-clamp-2">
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
                            dimmed={hoveredId !== null && !connectedToHover.has(node.id)}
                            highlighted={hoveredId !== null && connectedToHover.has(node.id)}
                            onHoverChange={(h) => setHoveredId(h ? node.id : null)}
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
                      <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4">
                        <span className="rounded bg-[var(--rc-button)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--rc-button-text)]">
                          {section.phaseLabel || `Phase ${sIdx + 1}`}
                        </span>
                        <h4 className="mt-1 font-display text-base font-bold text-[var(--rc-text)]">
                          {section.title}
                        </h4>
                        <PhasePlaylistTags sectionId={section.id} className="mt-2" />
                      </div>
                      <div className="space-y-2.5 border-l-2 border-[#8a9b86] pl-3 dark:border-[#556e5f]">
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
            ) : flowchartStyle === 'roadcode-flow' ? (
              /* ROADCODE CLASSIC VISUAL FLOWCHART STRUCTURE*/
              <>
                <div className="hidden md:block">
                  <div
                    className="mx-auto origin-top transition-transform duration-150"
                    style={{
                      width: `${roadcodeFlowGraph.width * zoom}px`,
                      height: `${roadcodeFlowGraph.height * zoom}px`,
                    }}
                  >
                    <div
                      className="relative"
                      style={{
                        width: `${roadcodeFlowGraph.width}px`,
                        height: `${roadcodeFlowGraph.height}px`,
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      <svg
                        width={roadcodeFlowGraph.width}
                        height={roadcodeFlowGraph.height}
                        viewBox={`0 0 ${roadcodeFlowGraph.width} ${roadcodeFlowGraph.height}`}
                        className="pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      >
                        {roadcodeFlowGraph.edges.map((edge) => {
                          const isIncident =
                            hoveredId !== null &&
                            (edge.sourceId === hoveredId || edge.targetId === hoveredId);
                          const isDone = edge.status === 'COMPLETED';
                          const isActive = edge.status === 'IN_PROGRESS';
                          const phaseLineColors = [
                            '#D97706',
                            '#0D9488',
                            '#0891B2',
                            '#559E79',
                            '#EA580C',
                          ];
                          const phaseColor = phaseLineColors[edge.sIdx % phaseLineColors.length];
                          const stroke = isDone ? 'var(--rc-success)' : isActive ? 'var(--rc-warning)' : phaseColor;

                          return (
                            <path
                              key={edge.id}
                              d={edge.d}
                              fill="none"
                              stroke={stroke}
                              strokeWidth={
                                isIncident
                                  ? 2.8
                                  : edge.kind === 'spine'
                                    ? 2.8
                                    : edge.kind === 'branch'
                                      ? 2.1
                                      : 1.6
                              }
                              strokeLinecap="round"
                              strokeDasharray={
                                edge.kind === 'spine'
                                  ? undefined
                                  : edge.kind === 'branch'
                                    ? '6 4'
                                    : '3 3'
                              }
                              style={{
                                opacity: hoveredId ? (isIncident ? 1 : 0.25) : 0.9,
                                transition: 'opacity 180ms ease',
                              }}
                              className={
                                isActive && edge.kind === 'branch' ? 'roadcode-flow-pulse' : undefined
                              }
                            />
                          );
                        })}
                      </svg>

                      {/* Root Roadmap Title Box */}
                      <div
                        style={{
                          left: `${roadcodeFlowGraph.cx - roadcodeFlowGraph.rootW / 2}px`,
                          top: '24px',
                          width: `${roadcodeFlowGraph.rootW}px`,
                          height: `${roadcodeFlowGraph.rootH}px`,
                        }}
                        className="absolute flex items-center justify-between gap-2 rounded-[5px] border-2 border-[#17231d] bg-[#FDFF88] px-4 text-[#17231d] shadow-[2px_2px_0_0_#17231d] dark:border-[#bdeec6]/70 dark:bg-[#FDE047] dark:text-[#13291f]"
                      >
                        <span className="font-display text-sm font-extrabold truncate">
                          {roadmap.title}
                        </span>
                        <span className="shrink-0 rounded-md border border-[#17231d]/20 bg-[#fffdf8]/85 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#17231d] dark:border-[#13291f]/30 dark:bg-[#13291f]/85 dark:text-[#FEF08A]">
                          {roadmap.progress.percentage}%
                        </span>
                      </div>

                      {/* Phase Milestone Spine Boxes + Left/Right Topic Nodes + Outer Subtopic Leaves */}
                      {roadcodeFlowGraph.phases.map((phase) => {
                        const hubId = `rmhub-${phase.meta.section.id}`;
                        const isUpcoming = phase.meta.state === 'upcoming';
                        const isPhaseDone = phase.meta.state === 'completed';
                        const phaseColorSets = [
                          {
                            hub: 'border-[#17231d] bg-[#FEF08A] text-[#17231d] shadow-[2px_2px_0_0_#17231d] dark:border-amber-300/60 dark:bg-amber-400/25 dark:text-amber-100',
                            topic:
                              'bg-[#FEF08A] text-[#17231d] hover:bg-[#FDE047] dark:border-amber-300/60 dark:bg-amber-400/20 dark:text-amber-100',
                            sub: 'bg-[#FEF9C3] text-[#17231d] hover:bg-[#FEF08A] dark:border-amber-200/50 dark:bg-amber-400/15 dark:text-amber-100',
                          },
                          {
                            hub: 'border-[#17231d] bg-[#99F6E4] text-[#17231d] shadow-[2px_2px_0_0_#17231d] dark:border-teal-300/60 dark:bg-teal-500/25 dark:text-teal-100',
                            topic:
                              'bg-[#99F6E4] text-[#17231d] hover:bg-[#5EEAD4] dark:border-teal-300/60 dark:bg-teal-500/20 dark:text-teal-100',
                            sub: 'bg-[#CCFBF1] text-[#17231d] hover:bg-[#99F6E4] dark:border-teal-200/50 dark:bg-teal-500/15 dark:text-teal-100',
                          },
                          {
                            hub: 'border-[#17231d] bg-[#CFFAFE] text-[#17231d] shadow-[2px_2px_0_0_#17231d] dark:border-cyan-300/60 dark:bg-cyan-500/25 dark:text-cyan-100',
                            topic:
                              'bg-[#CFFAFE] text-[#17231d] hover:bg-[#A5F3FC] dark:border-cyan-300/60 dark:bg-cyan-500/20 dark:text-cyan-100',
                            sub: 'bg-[#ECFEFF] text-[#17231d] hover:bg-[#CFFAFE] dark:border-cyan-200/50 dark:bg-cyan-500/15 dark:text-cyan-100',
                          },
                          {
                            hub: 'border-[#17231d] bg-[#e1eddf] text-[#17231d] shadow-[2px_2px_0_0_#17231d] dark:border-[#556e5f] dark:bg-[#263d2f] dark:text-[#bdeec6]',
                            topic:
                              'bg-[#e1eddf] text-[#17231d] hover:bg-[#d1e4cf] dark:border-[#556e5f] dark:bg-[#1f3327] dark:text-[#edf4ec]',
                            sub: 'bg-[#f3f3e9] text-[#17231d] hover:bg-[#e1eddf] dark:border-[#426353] dark:bg-[#17251d] dark:text-[#b7c5bb]',
                          },
                          {
                            hub: 'border-[#17231d] bg-[#FED7AA] text-[#17231d] shadow-[2px_2px_0_0_#17231d] dark:border-orange-300/60 dark:bg-orange-500/25 dark:text-orange-100',
                            topic:
                              'bg-[#FED7AA] text-[#17231d] hover:bg-[#FDBA74] dark:border-orange-300/60 dark:bg-orange-500/20 dark:text-orange-100',
                            sub: 'bg-[#FFEDD5] text-[#17231d] hover:bg-[#FED7AA] dark:border-orange-200/50 dark:bg-orange-500/15 dark:text-orange-100',
                          },
                        ];
                        const pPalette = phaseColorSets[phase.sIdx % phaseColorSets.length];

                        return (
                          <div key={phase.meta.section.id}>
                            {/* Central Phase Milestone Node */}
                            <div
                              onMouseEnter={() => setHoveredId(hubId)}
                              onMouseLeave={() => setHoveredId(null)}
                              style={{
                                left: `${roadcodeFlowGraph.cx - roadcodeFlowGraph.hubW / 2}px`,
                                top: `${phase.hubY}px`,
                                width: `${roadcodeFlowGraph.hubW}px`,
                                height: `${roadcodeFlowGraph.hubH}px`,
                              }}
                              className={cn(
                                'absolute flex items-center justify-between gap-2 rounded-[5px] border-2 px-3.5 transition-opacity',
                                isPhaseDone
                                  ? 'border-[var(--rc-success)] bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]'
                                  : isUpcoming
                                    ? 'border-[#17231d] bg-[var(--rc-surface)] text-[var(--rc-text)] dark:border-[var(--rc-border)]'
                                    : pPalette.hub,
                                hoveredId !== null && !connectedToHover.has(hubId) && 'opacity-35',
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="shrink-0 rounded bg-[#17231d]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase dark:bg-white/10">
                                  {phase.meta.section.phaseLabel || `P${phase.sIdx + 1}`}
                                </span>
                                <span title={phase.meta.section.title} className="min-w-0 break-words font-display text-xs font-bold leading-tight">
                                  {phase.meta.section.title}
                                </span>
                                <PhasePlaylistTags sectionId={phase.meta.section.id} />
                              </div>
                              <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums opacity-80">
                                {phase.meta.done}/{phase.meta.total}
                              </span>
                            </div>

                            {/* Branching Topic Nodes & Outer Subtopic Leaves */}
                            {phase.topics.map((tp) => {
                              const status = tp.topic.status;
                              const isDone = status === 'COMPLETED';
                              const isActive = status === 'IN_PROGRESS';
                              const isHold = status === 'ON_HOLD';
                              const dimmed =
                                hoveredId !== null && !connectedToHover.has(tp.topic.id);

                              const nextStatus: TopicStatus = isDone
                                ? 'NOT_STARTED'
                                : isActive
                                  ? 'COMPLETED'
                                  : 'IN_PROGRESS';

                              return (
                                <div key={tp.topic.id}>
                                  {/* Topic Node Box */}
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    onMouseEnter={() => setHoveredId(tp.topic.id)}
                                    onMouseLeave={() => setHoveredId(null)}
                                    onClick={() => openInspector(tp.topic)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        openInspector(tp.topic);
                                      }
                                    }}
                                    style={{
                                      left: `${tp.x}px`,
                                      top: `${tp.y}px`,
                                      width: `${roadcodeFlowGraph.topicW}px`,
                                      height: `${roadcodeFlowGraph.topicH}px`,
                                    }}
                                    className={cn(
                                      'group absolute flex cursor-pointer items-center justify-between gap-2 rounded-[5px] border-2 border-[#17231d] px-3 transition-[transform,box-shadow,opacity] duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] dark:border-[var(--rc-border)]',
                                      dimmed && 'opacity-35',
                                      tp.topic.id === companionTopic?.id &&
                                        'ring-2 ring-[var(--rc-primary)] ring-offset-2 ring-offset-[var(--rc-bg-secondary)]',
                                      isDone
                                        ? 'border-[var(--rc-success)] bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]'
                                        : isActive
                                          ? 'border-[var(--rc-primary)] bg-[var(--rc-wash)] text-[var(--rc-text)] ring-2 ring-[var(--rc-primary)]'
                                          : isHold
                                            ? 'border-[var(--rc-warning)] bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)]'
                                            : pPalette.topic,
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        'truncate text-xs font-semibold',
                                        isDone && 'line-through decoration-[var(--rc-success)]',
                                      )}
                                    >
                                      {tp.topic.title}
                                    </span>

                                    {roadmap.isOwner ? (
                                      <button
                                        type="button"
                                        aria-label={`Cycle status for ${tp.topic.title}`}
                                        title="Click to cycle status"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onStatusChange(tp.topic.id, nextStatus);
                                        }}
                                        className={cn(
                                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                                          isDone
                                            ? 'border-[var(--rc-success)] bg-[var(--rc-success)] text-[var(--rc-button-text)]'
                                            : isActive
                                              ? 'border-[var(--rc-primary)] bg-[var(--rc-primary)] text-[var(--rc-button-text)]'
                                              : isHold
                                                ? 'border-[var(--rc-warning)] bg-[var(--rc-warning)] text-[var(--rc-surface)]'
                                                : 'border-[#8a9b86] bg-[var(--rc-surface)] text-transparent hover:border-[var(--rc-primary)] dark:border-[#556e5f]',
                                        )}
                                      >
                                        <Check className="h-3 w-3" aria-hidden="true" />
                                      </button>
                                    ) : (
                                      <StatusIcon status={status} />
                                    )}
                                  </div>

                                  {/* Outer Subtopic Leaf Boxes */}
                                  {tp.subs.map((st) => (
                                    <button
                                      key={st.id}
                                      type="button"
                                      onMouseEnter={() => setHoveredId(st.id)}
                                      onMouseLeave={() => setHoveredId(null)}
                                      onClick={() => {
                                        if (roadmap.isOwner) {
                                          onToggleSubtopic(tp.topic, st.subtopicId);
                                        } else {
                                          openInspector(tp.topic);
                                        }
                                      }}
                                      style={{
                                        left: `${st.x}px`,
                                        top: `${st.y}px`,
                                        width: `${roadcodeFlowGraph.subW}px`,
                                        height: `${roadcodeFlowGraph.subH}px`,
                                      }}
                                      title={st.title}
                                      className={cn(
                                        'absolute flex items-center justify-between gap-1.5 rounded-[5px] border-2 border-[#17231d] px-2.5 text-left text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] dark:border-[var(--rc-border)]',
                                        hoveredId !== null &&
                                          !connectedToHover.has(st.id) &&
                                          'opacity-35',
                                        st.completed
                                          ? 'border-[var(--rc-success)] bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]'
                                          : pPalette.sub,
                                      )}
                                    >
                                      <span
                                        className={cn(
                                          'truncate',
                                          st.completed && 'line-through opacity-80',
                                        )}
                                      >
                                        {st.title}
                                      </span>
                                      <span
                                        className={cn(
                                          'h-2 w-2 shrink-0 rounded-full',
                                          st.completed
                                            ? 'bg-[var(--rc-success)]'
                                            : 'bg-[#8a9b86] dark:bg-[#556e5f]',
                                        )}
                                      />
                                    </button>
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Mobile Roadcode Flow Spine */}
                <div className="space-y-4 md:hidden">
                  {phaseStatuses.map((phase, sIdx) => (
                    <div key={phase.section.id} className="space-y-2">
                      <div className="flex items-center justify-between gap-2 rounded-lg border-2 border-[#17231d] bg-[#FEF08A] px-3.5 py-2.5 text-[#17231d] dark:border-[var(--rc-forest-line)] dark:bg-[var(--rc-forest)] dark:text-[var(--rc-mint)]">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold">
                            {phase.section.phaseLabel || `P${sIdx + 1}`}: {phase.section.title}
                          </span>
                          <PhasePlaylistTags sectionId={phase.section.id} />
                        </div>
                        <span className="font-mono text-xs font-bold tabular-nums shrink-0">
                          {phase.done}/{phase.total}
                        </span>
                      </div>
                      <div className="ml-3 space-y-2 border-l-2 border-[var(--rc-primary)] pl-3">
                        {phase.section.topics
                          .filter((t) => showCompleted || t.status !== 'COMPLETED')
                          .map((topic) => (
                            <button
                              key={topic.id}
                              type="button"
                              onClick={() => openInspector(topic)}
                              className="flex w-full items-center justify-between gap-2 rounded-lg border-2 border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-2 text-left text-xs font-semibold text-[var(--rc-text)]"
                            >
                              <span className="truncate">{topic.title}</span>
                              <StatusIcon status={topic.status} />
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : flowchartStyle === 'tree' ? (
              /* OPTION 1 — TOP-DOWN ORTHOGONAL ROADMAP TREE (Day & Night Studio UI) */
              <>
                <div className="hidden md:block">
                  <div
                    className="mx-auto origin-top transition-transform duration-150"
                    style={{
                      width: `${orthogonalTreeGraph.width * zoom}px`,
                      height: `${orthogonalTreeGraph.height * zoom}px`,
                    }}
                  >
                    <div
                      className="relative"
                      style={{
                        width: `${orthogonalTreeGraph.width}px`,
                        height: `${orthogonalTreeGraph.height}px`,
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      {/* Orthogonal Spine & 90° Rounded Elbow Connectors */}
                      <svg
                        width={orthogonalTreeGraph.width}
                        height={orthogonalTreeGraph.height}
                        viewBox={`0 0 ${orthogonalTreeGraph.width} ${orthogonalTreeGraph.height}`}
                        className="pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      >
                        {orthogonalTreeGraph.edges.map((edge) => {
                          const isIncident =
                            hoveredId !== null &&
                            (edge.sourceId === hoveredId || edge.targetId === hoveredId);
                          const isCompleted = edge.status === 'COMPLETED';
                          const isInProgress = edge.status === 'IN_PROGRESS';
                          const isOnHold = edge.status === 'ON_HOLD';

                          const stroke = isCompleted
                            ? 'var(--rc-success)'
                            : isInProgress
                              ? 'var(--rc-primary)'
                              : isOnHold
                                ? 'var(--rc-warning)'
                                : 'currentColor';

                          return (
                            <g
                              key={edge.id}
                              style={{
                                opacity: hoveredId ? (isIncident ? 1 : 0.25) : 0.92,
                                transition: 'opacity 180ms ease',
                              }}
                            >
                              <path
                                d={edge.d}
                                stroke={stroke}
                                strokeWidth={isIncident ? 3.2 : edge.isSpine ? 2.6 : 2.3}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeDasharray={
                                  edge.status === 'NOT_STARTED' && !edge.isSpine ? '5 4' : undefined
                                }
                                fill="none"
                                className={cn(
                                  !isCompleted &&
                                    !isInProgress &&
                                    !isOnHold &&
                                    'text-[#8a9b86] dark:text-[#556e5f]',
                                  isInProgress && !edge.isSpine && 'roadcode-flow-pulse',
                                )}
                              />
                              {edge.dotX !== undefined && edge.dotY !== undefined && (
                                <circle
                                  cx={edge.dotX}
                                  cy={edge.dotY}
                                  r="4.2"
                                  fill={
                                    isCompleted
                                      ? 'var(--rc-success)'
                                      : isInProgress
                                        ? 'var(--rc-primary)'
                                        : isOnHold
                                          ? 'var(--rc-warning)'
                                          : '#8a9b86'
                                  }
                                />
                              )}
                            </g>
                          );
                        })}
                      </svg>

                      {/* Hero Root Pill */}
                      <div
                        style={{
                          left: `${orthogonalTreeGraph.cx - 240}px`,
                          top: '18px',
                          width: '480px',
                          height: '70px',
                        }}
                        className="absolute flex flex-col justify-center rounded-full bg-[var(--rc-forest)] px-7 text-[#edf4ec] shadow-elevated dark:border dark:border-[var(--rc-forest-line)] dark:bg-[var(--rc-forest-deep)]"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-display text-sm font-extrabold truncate">
                            {roadmap.title}
                          </span>
                          <span className="shrink-0 rounded-full border border-[#bdeec6]/40 bg-[#bdeec6]/15 px-2.5 py-0.5 text-[11px] font-bold text-[var(--rc-mint)]">
                            {roadmap.progress.percentage}%
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                            <div
                              className="h-full rounded-full bg-[var(--rc-mint)] transition-all duration-500"
                              style={{ width: `${roadmap.progress.percentage}%` }}
                            />
                          </div>
                          <span className="shrink-0 text-[10px] font-medium text-[var(--rc-forest-muted)]">
                            {roadmap.progress.completedTopics}/{roadmap.progress.totalTopics} topics
                          </span>
                        </div>
                      </div>

                      {/* Phase Hub Pills & Symmetrical Milestone Cards */}
                      {orthogonalTreeGraph.phases.map((phase) => {
                        const hubId = `thub-${phase.meta.section.id}`;
                        const isUpcoming = phase.meta.state === 'upcoming';
                        return (
                          <div key={phase.meta.section.id}>
                            <div
                              onMouseEnter={() => setHoveredId(hubId)}
                              onMouseLeave={() => setHoveredId(null)}
                              style={{
                                left: `${orthogonalTreeGraph.cx - orthogonalTreeGraph.hubW / 2}px`,
                                top: `${phase.hubY}px`,
                                width: `${orthogonalTreeGraph.hubW}px`,
                                height: `${orthogonalTreeGraph.hubH}px`,
                              }}
                              className={cn(
                                'absolute flex items-center justify-between gap-2 rounded-full border px-5 shadow-soft transition-all',
                                isUpcoming
                                  ? 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)]'
                                  : 'border-[var(--rc-forest)] bg-[var(--rc-forest)] text-[#edf4ec] dark:border-[var(--rc-forest-line)] dark:bg-[var(--rc-forest-deep)]',
                                hoveredId !== null && !connectedToHover.has(hubId) && 'opacity-40',
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={cn(
                                    'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0',
                                    isUpcoming
                                      ? 'bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)]'
                                      : 'bg-[var(--rc-mint)] text-[#13291f]',
                                  )}
                                >
                                  {phase.meta.section.phaseLabel || `Phase ${phase.sIdx + 1}`}
                                </span>
                                <span className="font-display text-xs font-bold truncate">
                                  {phase.meta.section.title}
                                </span>
                                <PhasePlaylistTags sectionId={phase.meta.section.id} />
                                <NodeUrlTag url={sectionUrlMap.get(phase.meta.section.id)} />
                              </div>
                              <span
                                className={cn(
                                  'text-[11px] font-semibold shrink-0',
                                  phase.meta.state === 'completed'
                                    ? 'text-[var(--rc-mint)]'
                                    : isUpcoming
                                      ? 'text-[var(--rc-text-secondary)]'
                                      : 'text-[var(--rc-forest-muted)]',
                                )}
                              >
                                {phase.meta.done}/{phase.meta.total}
                              </span>
                            </div>

                            {phase.topics.map((tp) => {
                              const status = tp.topic.status;
                              const pct = getTopicProgressPct(tp.topic);
                              const isCompleted = status === 'COMPLETED';
                              const isInProgress = status === 'IN_PROGRESS';
                              const isOnHold = status === 'ON_HOLD';
                              const dimmed =
                                hoveredId !== null && !connectedToHover.has(tp.topic.id);

                              const cardBody = (
                                <div className="flex h-full flex-col justify-between p-3.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-start gap-2.5 min-w-0">
                                      <StatusIcon status={status} />
                                      <div className="min-w-0">
                                        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--rc-text-secondary)]">
                                          {phase.sIdx + 1}.{tp.numIdx} &bull; {tp.topic.priority}
                                        </p>
                                        <h5
                                          className={cn(
                                            'mt-0.5 font-display text-xs font-bold leading-snug line-clamp-1',
                                            status === 'NOT_STARTED'
                                              ? 'text-[var(--rc-text-secondary)]'
                                              : 'text-[var(--rc-text)]',
                                          )}
                                        >
                                          {tp.topic.title}
                                        </h5>
                                      </div>
                                    </div>

                                    {isCompleted ? (
                                      <span className="shrink-0 rounded-full border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--rc-success-text)]">
                                        Done
                                      </span>
                                    ) : isInProgress ? (
                                      <span className="shrink-0 rounded-full border border-[var(--rc-border)] bg-[var(--rc-wash)] px-2 py-0.5 text-[10px] font-bold text-[var(--rc-primary)]">
                                        {pct > 0 ? `${pct}%` : 'Active'}
                                      </span>
                                    ) : isOnHold ? (
                                      <span className="shrink-0 rounded-full border border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--rc-warning-text)]">
                                        Hold
                                      </span>
                                    ) : (
                                      <span className="shrink-0 text-[10px] font-semibold text-[var(--rc-text-secondary)]">
                                        {formatMinutes(tp.topic.estimatedMinutes)}
                                      </span>
                                    )}
                                  </div>

                                  {isInProgress ? (
                                    <div className="space-y-1.5">
                                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--rc-bg-secondary)]">
                                        <div
                                          className="h-full rounded-full bg-[var(--rc-primary)] transition-all duration-300"
                                          style={{ width: `${Math.max(pct, 12)}%` }}
                                        />
                                      </div>
                                      <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--rc-text-secondary)]">
                                        <span>
                                          {tp.topic.subtopics.length > 0
                                            ? `${tp.topic.subtopics.filter((s) => s.completed).length}/${tp.topic.subtopics.length} subtopics`
                                            : formatMinutes(tp.topic.estimatedMinutes)}
                                        </span>
                                        <span className="font-semibold text-[var(--rc-primary)]">
                                          Inspect &rarr;
                                        </span>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--rc-text-secondary)]">
                                      <span className="truncate">
                                        {tp.topic.subtopics.length > 0
                                          ? `${tp.topic.subtopics.filter((s) => s.completed).length}/${tp.topic.subtopics.length} subtopics`
                                          : tp.topic.description || 'Click to open notes & quiz'}
                                      </span>
                                      <span className="shrink-0 font-semibold text-[var(--rc-text)]">
                                        {formatMinutes(tp.topic.estimatedMinutes)}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              );

                              return (
                                <div
                                  key={tp.topic.id}
                                  role="button"
                                  tabIndex={0}
                                  onMouseEnter={() => setHoveredId(tp.topic.id)}
                                  onMouseLeave={() => setHoveredId(null)}
                                  onClick={() => openInspector(tp.topic)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      openInspector(tp.topic);
                                    }
                                  }}
                                  style={{
                                    left: `${tp.x}px`,
                                    top: `${tp.y}px`,
                                    width: `${orthogonalTreeGraph.nodeW}px`,
                                    height: `${orthogonalTreeGraph.nodeH}px`,
                                  }}
                                  className={cn(
                                    'absolute cursor-pointer rounded-xl transition-all hover:-translate-y-0.5',
                                    dimmed && 'opacity-40',
                                    tp.topic.id === companionTopic?.id &&
                                      'ring-2 ring-[var(--rc-primary)] ring-offset-2 ring-offset-[var(--rc-bg-secondary)]',
                                    isInProgress
                                      ? 'border-2 border-[var(--rc-primary)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow-soft)]'
                                      : isCompleted
                                        ? 'border-2 border-[var(--rc-success)] bg-[var(--rc-surface)] shadow-soft'
                                        : isOnHold
                                          ? 'border-2 border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)]'
                                          : 'border border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-sm hover:border-[var(--rc-primary)]',
                                  )}
                                >
                                  {cardBody}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Mobile Orthogonal Tree Spine */}
                <div className="space-y-5 md:hidden">
                  {phaseStatuses.map((phase, sIdx) => (
                    <div key={phase.section.id} className="space-y-2.5">
                      <div className="rounded-xl bg-[var(--rc-forest)] p-4 text-[#edf4ec]">
                        <span className="rounded bg-[var(--rc-mint)] px-2 py-0.5 text-[10px] font-bold uppercase text-[#13291f]">
                          {phase.section.phaseLabel || `Phase ${sIdx + 1}`}
                        </span>
                        <h4 className="mt-1 font-display text-base font-bold text-[#edf4ec]">
                          {phase.section.title}
                        </h4>
                        <PhasePlaylistTags sectionId={phase.section.id} className="mt-2" />
                      </div>
                      <div className="ml-3 space-y-2.5 border-l-2 border-[var(--rc-primary)] pl-3">
                        {phase.section.topics
                          .filter((t) => showCompleted || t.status !== 'COMPLETED')
                          .map((topic, idx) => (
                            <GraphTopicNodeCard
                              key={topic.id}
                              topic={topic}
                              nodeTitle={topic.title}
                              estimatedMinutes={topic.estimatedMinutes}
                              labelPrefix={`${sIdx + 1}.${idx + 1}`}
                              selected={topic.id === companionTopic?.id}
                              onOpen={() => openInspector(topic)}
                              onToggleSubtopic={roadmap.isOwner ? onToggleSubtopic : undefined}
                            />
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : flowchartStyle === 'flow' ? (
              /* LEFT-TO-RIGHT HORIZONTAL ORTHOGONAL FLOW (Image 2 Style) */
              <>
                <div className="hidden md:block">
                  <div
                    className="mx-auto origin-top transition-transform duration-150"
                    style={{
                      width: `${horizontalFlowGraph.width * zoom}px`,
                      height: `${horizontalFlowGraph.height * zoom}px`,
                    }}
                  >
                    <div
                      className="relative"
                      style={{
                        width: `${horizontalFlowGraph.width}px`,
                        height: `${horizontalFlowGraph.height}px`,
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      <svg
                        width={horizontalFlowGraph.width}
                        height={horizontalFlowGraph.height}
                        viewBox={`0 0 ${horizontalFlowGraph.width} ${horizontalFlowGraph.height}`}
                        className="pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      >
                        {horizontalFlowGraph.edges.map((edge) => {
                          const isIncident =
                            hoveredId !== null &&
                            (edge.sourceId === hoveredId || edge.targetId === hoveredId);
                          const stroke =
                            edge.accent === 'emerald'
                              ? 'var(--rc-success)'
                              : edge.accent === 'amber'
                                ? 'var(--rc-warning)'
                                : '#8a9b86';
                          return (
                            <g
                              key={edge.id}
                              style={{
                                opacity: hoveredId ? (isIncident ? 1 : 0.25) : 0.72,
                                transition: 'opacity 180ms ease',
                              }}
                            >
                              <path
                                d={edge.d}
                                stroke={stroke}
                                strokeWidth={isIncident ? 2.4 : 1.75}
                                fill="none"
                              />
                              {edge.accent === 'amber' && (
                                <circle cx={edge.tx - 2} cy={edge.ty} r="3.5" fill="#D97706" />
                              )}
                            </g>
                          );
                        })}
                      </svg>

                      {horizontalFlowGraph.nodes.map((node) => {
                        const topic = node.topic;
                        const isHighlight = node.kind === 'topic' && node.active;
                        return (
                          <div
                            key={node.id}
                            role={topic ? 'button' : undefined}
                            tabIndex={topic ? 0 : undefined}
                            onMouseEnter={() => setHoveredId(node.id)}
                            onMouseLeave={() => setHoveredId(null)}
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
                              width: `${node.w}px`,
                              height: `${node.h}px`,
                            }}
                            className={cn(
                              'absolute flex flex-col justify-center rounded-xl border px-4 py-3 transition-all',
                              topic ? 'cursor-pointer hover:-translate-y-0.5' : '',
                              hoveredId !== null && !connectedToHover.has(node.id) && 'opacity-40',
                              isHighlight
                                ? 'border-[var(--rc-forest)] bg-[var(--rc-forest)] text-[#edf4ec] shadow-elevated dark:border-[var(--rc-mint)] dark:bg-[var(--rc-button)] dark:text-[var(--rc-button-text)]'
                                : node.completed
                                  ? 'border-[var(--rc-success)] bg-[var(--rc-surface)] text-[var(--rc-text)]'
                                  : 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm',
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-display text-sm font-bold truncate">
                                {node.title}
                              </p>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {node.completed && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--rc-success)]" />
                                )}
                              </div>
                            </div>
                            <p
                              className={cn(
                                'mt-0.5 text-xs truncate',
                                isHighlight
                                  ? 'text-[var(--rc-forest-muted)] dark:text-[#13291f]/80'
                                  : 'text-[var(--rc-text-secondary)]',
                              )}
                            >
                              {node.subtitle}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Mobile Horizontal Flow fallback */}
                <div className="space-y-4 md:hidden">
                  {phaseStatuses.map((phase, sIdx) => (
                    <div key={phase.section.id} className="space-y-2">
                      <div className="rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-3 text-[#edf4ec]">
                        <p className="text-xs font-bold uppercase text-[var(--rc-mint)]">
                          {phase.section.phaseLabel || `Phase ${sIdx + 1}`}
                        </p>
                        <p className="text-sm font-bold">{phase.section.title}</p>
                        <PhasePlaylistTags sectionId={phase.section.id} className="mt-2" />
                      </div>
                      <div className="ml-3 space-y-2 border-l border-[#8a9b86] pl-3 dark:border-[#556e5f]">
                        {phase.section.topics
                          .filter((t) => showCompleted || t.status !== 'COMPLETED')
                          .map((topic) => (
                            <button
                              key={topic.id}
                              type="button"
                              onClick={() => openInspector(topic)}
                              className="w-full rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-3 text-left"
                            >
                              <p className="text-sm font-bold text-[var(--rc-text)]">
                                {topic.title}
                              </p>
                              <p className="text-xs text-[var(--rc-text-secondary)]">
                                {STATUS_LABELS[topic.status]} ·{' '}
                                {formatMinutes(topic.estimatedMinutes)}
                              </p>
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              /* BIDIRECTIONAL ORGANIC MIND MAP (Image 1 Style - Default) */
              <>
                <div className="hidden md:block">
                  <div
                    className="mx-auto origin-top transition-transform duration-150"
                    style={{
                      width: `${mindMapGraph.width * zoom}px`,
                      height: `${mindMapGraph.height * zoom}px`,
                    }}
                  >
                    <div
                      className="relative"
                      style={{
                        width: `${mindMapGraph.width}px`,
                        height: `${mindMapGraph.height}px`,
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      {/* Curved Mind Map Branches & Dotted "Connection" Arcs */}
                      <svg
                        width={mindMapGraph.width}
                        height={mindMapGraph.height}
                        viewBox={`0 0 ${mindMapGraph.width} ${mindMapGraph.height}`}
                        className="pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      >
                        {mindMapGraph.edges.map((edge) => {
                          const isIncident =
                            hoveredId !== null &&
                            (edge.sourceId === hoveredId || edge.targetId === hoveredId);

                          if (edge.dotted) {
                            return (
                              <g
                                key={edge.id}
                                style={{
                                  opacity: hoveredId ? (isIncident ? 1 : 0.25) : 0.9,
                                  transition: 'opacity 180ms ease',
                                }}
                              >
                                <path
                                  d={edge.d}
                                  stroke="currentColor"
                                  strokeWidth="2.4"
                                  strokeDasharray="2 6"
                                  strokeLinecap="round"
                                  fill="none"
                                  className="text-[#8a9b86] dark:text-[#556e5f]"
                                />
                                {edge.sx !== undefined && edge.sy !== undefined && (
                                  <circle
                                    cx={edge.sx}
                                    cy={edge.sy}
                                    r="3.5"
                                    className="fill-[#8a9b86] dark:fill-[#556e5f]"
                                  />
                                )}
                                {edge.tx !== undefined && edge.ty !== undefined && (
                                  <circle
                                    cx={edge.tx}
                                    cy={edge.ty}
                                    r="3.5"
                                    className="fill-[#8a9b86] dark:fill-[#556e5f]"
                                  />
                                )}
                                {edge.label &&
                                  edge.midX !== undefined &&
                                  edge.midY !== undefined && (
                                    <g>
                                      <rect
                                        x={edge.midX - 38}
                                        y={edge.midY - 10}
                                        width="76"
                                        height="20"
                                        rx="10"
                                        className="fill-[var(--rc-surface)]"
                                      />
                                      <text
                                        x={edge.midX}
                                        y={edge.midY + 3.5}
                                        textAnchor="middle"
                                        className="fill-[var(--rc-text)] text-[11px] font-bold"
                                      >
                                        {edge.label}
                                      </text>
                                    </g>
                                  )}
                              </g>
                            );
                          }

                          return (
                            <path
                              key={edge.id}
                              d={edge.d}
                              stroke={edge.color}
                              strokeWidth={isIncident ? 4 : 3}
                              strokeLinecap="round"
                              fill="none"
                              style={{
                                opacity: hoveredId ? (isIncident ? 1 : 0.2) : 0.92,
                                transition: 'opacity 180ms ease, stroke-width 180ms ease',
                              }}
                            />
                          );
                        })}
                      </svg>

                      {/* Center Root Pill Node */}
                      <div
                        style={{
                          left: `${mindMapGraph.cx - mindMapGraph.rootW / 2}px`,
                          top: `${mindMapGraph.cy - mindMapGraph.rootH / 2}px`,
                          width: `${mindMapGraph.rootW}px`,
                          height: `${mindMapGraph.rootH}px`,
                        }}
                        className="absolute flex flex-col items-center justify-center rounded-full bg-[var(--rc-forest)] px-5 text-[#edf4ec] shadow-elevated dark:border dark:border-[var(--rc-forest-line)] dark:bg-[var(--rc-forest-deep)]"
                      >
                        <span className="font-display text-sm font-extrabold truncate max-w-full">
                          {roadmap.title}
                        </span>
                        <span className="text-[10px] font-medium text-[var(--rc-mint)]">
                          {roadmap.progress.percentage}% &bull; {roadmap.progress.completedTopics}/
                          {roadmap.progress.totalTopics} Topics
                        </span>
                      </div>

                      {/* Phase, Topic & Leaf Subtopic Pills */}
                      {mindMapGraph.phases.map((phase) => {
                        const palette = mindMapGraph.palettes[phase.paletteIdx];
                        return (
                          <div key={phase.id}>
                            {/* Layer 1: Phase Pill */}
                            <div
                              onMouseEnter={() => setHoveredId(phase.id)}
                              onMouseLeave={() => setHoveredId(null)}
                              style={{
                                left: `${phase.x}px`,
                                top: `${phase.y}px`,
                                width: `${mindMapGraph.phaseW}px`,
                                height: `${mindMapGraph.phaseH}px`,
                              }}
                              className={cn(
                                'absolute flex flex-col items-center justify-center rounded-full border px-4 shadow-soft transition-all',
                                palette.phaseCls,
                                hoveredId !== null &&
                                  !connectedToHover.has(phase.id) &&
                                  'opacity-35',
                              )}
                            >
                              <span className="font-display text-xs font-extrabold truncate max-w-full">
                                {phase.title}
                              </span>
                              <span className="text-[10px] opacity-80">
                                {phase.phaseLabel} · {phase.done}/{phase.total}
                              </span>
                            </div>

                            {/* Layer 2: Topic Pills */}
                            {phase.topics.map((tp) => {
                              const status = tp.topic.status;
                              return (
                                <div key={tp.id}>
                                  <button
                                    type="button"
                                    onMouseEnter={() => setHoveredId(tp.id)}
                                    onMouseLeave={() => setHoveredId(null)}
                                    onClick={() => openInspector(tp.topic)}
                                    style={{
                                      left: `${tp.x}px`,
                                      top: `${tp.y}px`,
                                      width: `${mindMapGraph.topicW}px`,
                                      height: `${mindMapGraph.topicH}px`,
                                    }}
                                    className={cn(
                                      'absolute flex items-center justify-between gap-2 rounded-full border px-3.5 text-left shadow-soft transition-all hover:scale-[1.03]',
                                      palette.topicCls,
                                      hoveredId !== null &&
                                        !connectedToHover.has(tp.id) &&
                                        'opacity-35',
                                      tp.id === companionTopic?.id &&
                                        'ring-2 ring-[var(--rc-primary)] ring-offset-2 ring-offset-[var(--rc-surface)]',
                                    )}
                                  >
                                    <span className="truncate text-xs font-bold">
                                      {tp.labelPrefix} {tp.topic.title}
                                    </span>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                      {status === 'COMPLETED' ? (
                                        <Check className="h-3.5 w-3.5 shrink-0 stroke-[3]" />
                                      ) : status === 'IN_PROGRESS' ? (
                                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-white ring-2 ring-current animate-pulse" />
                                      ) : null}
                                    </div>
                                  </button>

                                  {/* Layer 3: Subtopic Leaf Pills */}
                                  {tp.subs.map((st) => (
                                    <button
                                      key={st.id}
                                      type="button"
                                      onMouseEnter={() => setHoveredId(st.id)}
                                      onMouseLeave={() => setHoveredId(null)}
                                      onClick={() => {
                                        if (roadmap.isOwner) {
                                          onToggleSubtopic(st.parentTopic, st.subtopicId);
                                        } else {
                                          openInspector(st.parentTopic);
                                        }
                                      }}
                                      style={{
                                        left: `${st.x}px`,
                                        top: `${st.y}px`,
                                        width: `${mindMapGraph.subW}px`,
                                        height: `${mindMapGraph.subH}px`,
                                      }}
                                      className={cn(
                                        'absolute flex items-center justify-between gap-1.5 rounded-full border px-3 text-left text-[11px] font-semibold transition-all hover:scale-[1.03]',
                                        palette.subCls,
                                        hoveredId !== null &&
                                          !connectedToHover.has(st.id) &&
                                          'opacity-35',
                                      )}
                                      title={st.title}
                                    >
                                      <span
                                        className={cn(
                                          'truncate',
                                          st.completed && 'line-through opacity-75',
                                        )}
                                      >
                                        {st.title}
                                      </span>
                                      {st.completed && (
                                        <Check className="h-3 w-3 shrink-0 stroke-[2.5]" />
                                      )}
                                    </button>
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Mobile Responsive Mind Map Spine */}
                <div className="space-y-5 md:hidden">
                  {phaseStatuses.map((phase, sIdx) => (
                    <div key={phase.section.id} className="space-y-2.5">
                      <div className="rounded-xl bg-[var(--rc-forest)] p-4 text-[#edf4ec]">
                        <span className="rounded bg-[var(--rc-mint)] px-2 py-0.5 text-[10px] font-bold uppercase text-[#13291f]">
                          {phase.section.phaseLabel || `Phase ${sIdx + 1}`}
                        </span>
                        <h4 className="mt-1 font-display text-base font-bold text-[#edf4ec]">
                          {phase.section.title}
                        </h4>
                        <PhasePlaylistTags sectionId={phase.section.id} className="mt-2" />
                      </div>
                      <div className="ml-3 space-y-2.5 border-l-2 border-[var(--rc-primary)] pl-3">
                        {phase.section.topics
                          .filter((t) => showCompleted || t.status !== 'COMPLETED')
                          .map((topic, idx) => (
                            <GraphTopicNodeCard
                              key={topic.id}
                              topic={topic}
                              nodeTitle={topic.title}
                              estimatedMinutes={topic.estimatedMinutes}
                              labelPrefix={`${sIdx + 1}.${idx + 1}`}
                              selected={topic.id === companionTopic?.id}
                              onOpen={() => openInspector(topic)}
                              onToggleSubtopic={roadmap.isOwner ? onToggleSubtopic : undefined}
                            />
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Floating Legend Pill (Bottom-Left) */}
          <div className="pointer-events-auto absolute bottom-3 left-3 z-20 hidden sm:flex items-center gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-1.5 text-[11px] font-medium text-[var(--rc-text-secondary)] shadow-sm">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--rc-success)]" />
              Completed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--rc-primary)]" />
              In Progress
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--rc-warning)]" />
              On Hold
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#8a9b86] dark:bg-[#556e5f]" />
              Not Started
            </span>
          </div>

          {flowchartStyle === 'flow' && (
            <button
              type="button"
              aria-label="Show the full flow graph"
              onClick={() => fitGraph(true)}
              className="absolute bottom-14 right-3 z-20 hidden h-16 w-32 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] p-1 hover:border-[var(--rc-primary)] focus-visible:outline-2 focus-visible:outline-[var(--rc-primary)] md:block"
            >
              <svg viewBox={`0 0 ${horizontalFlowGraph.width} ${horizontalFlowGraph.height}`} className="h-full w-full" aria-hidden="true">
                {horizontalFlowGraph.nodes.map((node) => (
                  <rect key={node.id} x={node.x} y={node.y} width={node.w} height={node.h}
                    className={node.kind === 'topic' ? 'fill-[#8a9b86] dark:fill-[#556e5f]' : 'fill-[var(--rc-primary)]'} />
                ))}
              </svg>
            </button>
          )}

          {/* Floating Zoom Controls (Bottom-Right) */}
          <div
            className={cn(
              'pointer-events-auto absolute bottom-3 right-3 z-20 items-center gap-1 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] px-1.5 py-1 text-xs shadow-sm',
              compactPreview ? 'flex' : 'hidden md:flex',
            )}
          >
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.05, Number((z - 0.1).toFixed(2))))}
              aria-label="Zoom out roadmap"
              className="rounded-lg p-1 text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="w-11 text-center font-semibold text-[var(--rc-text)]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
              aria-label="Zoom in roadmap"
              className="rounded-lg p-1 text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fitGraph(true)}
              aria-label="Fit roadmap to view"
              title="Fit to view"
              className="rounded-lg p-1 text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  if (document.fullscreenElement) {
                    await document.exitFullscreen();
                    setIsFullscreen(false);
                  } else if (scrollContainerRef.current?.requestFullscreen) {
                    await scrollContainerRef.current.requestFullscreen();
                    setIsFullscreen(true);
                  }
                } catch {
                  setIsFullscreen(false);
                }
              }}
              aria-label={isFullscreen ? 'Exit roadmap fullscreen' : 'Open roadmap fullscreen'}
              title={isFullscreen ? 'Exit fullscreen' : 'Open full screen'}
              className="rounded-lg p-1 text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

          </div>
        </div>

        {isDockOpen && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize study dock"
              onPointerDown={handleStartResize}
              title="Drag to resize"
              className="hidden lg:flex w-2 shrink-0 cursor-col-resize items-center justify-center border-x border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] transition-colors hover:bg-[var(--rc-wash)]"
            >
              <span className="h-10 w-0.5 rounded-full bg-[#8a9b86] dark:bg-[#556e5f]" />
            </div>

            <div
              className={cn(
                'min-w-0 flex-1 bg-[var(--rc-surface)]',
                isResizing && 'pointer-events-none select-none',
              )}
            >
              <div className="flex h-[78vh] min-h-[500px] max-h-[840px] flex-col overflow-hidden">
              {/* Clean Underline Tab Header */}
              <div className="flex items-center justify-between gap-2 border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2">
                <div className="flex min-w-0 flex-1 items-center">
                  {renderYoutubePlayer && (
                    <button
                      type="button"
                      onClick={() => setDockTab('playlist')}
                      className={cn(
                        'flex-1 truncate border-b-2 px-2 py-3 text-center text-xs font-semibold transition-colors',
                        dockTab === 'playlist'
                          ? 'border-[var(--rc-primary)] text-[var(--rc-primary)]'
                          : 'border-transparent text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                      )}
                    >
                      Playlist
                    </button>
                  )}

                  {(mainMode === 'roadmap' || attachmentCount > 0 || Boolean(viewedAttachment)) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!viewedAttachment && attachmentsList.length > 0) {
                          setViewedAttachment(attachmentsList[0]);
                        } else if (!viewedAttachment) {
                          setAttachmentsOpen(true);
                          return;
                        }
                        setDockTab('attachment');
                      }}
                      className={cn(
                        'inline-flex flex-1 items-center justify-center gap-1.5 truncate border-b-2 px-2 py-3 text-xs font-semibold transition-colors',
                        dockTab === 'attachment'
                          ? 'border-[var(--rc-primary)] text-[var(--rc-primary)]'
                          : 'border-transparent text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                      )}
                    >
                      <span>Attachments</span>
                      {attachmentCount > 0 && (
                        <span className="rounded-full bg-[var(--rc-wash)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[var(--rc-primary)]">
                          {attachmentCount}
                        </span>
                      )}
                    </button>
                  )}

                  {renderYoutubePlayer && (
                    <button
                      type="button"
                      onClick={() => setDockTab('ai')}
                      className={cn(
                        'flex-1 truncate border-b-2 px-2 py-3 text-center text-xs font-semibold transition-colors',
                        dockTab === 'ai'
                          ? 'border-[var(--rc-primary)] text-[var(--rc-primary)]'
                          : 'border-transparent text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                      )}
                    >
                      Zuno AI
                    </button>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label="Close study dock"
                    onClick={() => {
                      setViewedAttachment(null);
                      setDockTab(null);
                    }}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--rc-text-secondary)] transition hover:bg-[var(--rc-danger-bg)] hover:text-[var(--rc-danger-text)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Tab Body */}
              <div className="min-h-0 flex-1 overflow-hidden">
                <div className={cn('h-full', dockTab === 'attachment' ? 'block' : 'hidden')}>
                  {viewedAttachment ? (
                    <RoadmapAttachmentViewerPanel
                      embedded
                      attachment={viewedAttachment}
                      attachments={attachmentsList}
                      getDownloadUrl={getAttachmentDownloadUrl}
                      onSelect={setViewedAttachment}
                      onClose={() => {
                        setViewedAttachment(null);
                        setDockTab(null);
                      }}
                      onOpenYouTube={(url, title) => {
                        onMainModeChange?.('youtube');
                        onOpenYouTube?.(url, title);
                      }}
                    />
                  ) : null}
                </div>

                <div
                  ref={setPlaylistSlotEl}
                  className={cn('h-full flex flex-col', dockTab === 'playlist' ? 'flex' : 'hidden')}
                />
                <div
                  ref={setAiSlotEl}
                  className={cn('h-full flex flex-col', dockTab === 'ai' ? 'flex' : 'hidden')}
                />
              </div>
            </div>
          </div>
          </>
        )}
      </div>

      {/* TOPIC NODE INSPECTOR DIALOG */}
      <Dialog
        open={Boolean(inspectedTopic)}
        onClose={() => setInspectedTopicId(null)}
        title={inspectedTopic?.title || 'Topic Details'}
        description={
          inspectedTopic
            ? `${DIFFICULTY_LABELS[inspectedTopic.difficulty]} · Priority ${inspectedTopic.priority}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {inspectedTopic && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3">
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
                    onClick={() => onQuizTopic(inspectedTopic.id)}
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[var(--rc-primary)]" />
                    Quiz Me
                  </Button>
                </div>
              )}
            </div>

            {inspectedTopic.description ? (
              <p className="text-sm leading-relaxed text-[var(--rc-text)]">{inspectedTopic.description}</p>
            ) : !roadmap.isOwner && !inspectedTopic.learningObjectives?.length && !inspectedTopic.resources?.length && !inspectedTopic.subtopics?.length ? (
              <p className="text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                This topic has no study guide yet. Review the other topics in this phase or open the roadmap’s videos for related lessons.
              </p>
            ) : null}

            <p className="text-sm text-[var(--rc-text-secondary)]">
              Estimated study time: {formatMinutes(inspectedTopic.estimatedMinutes)}
            </p>

            {inspectedTopic.prerequisites?.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold">Prerequisites</h4>
                <ul className="mt-1 list-disc pl-5 text-sm text-[var(--rc-text-secondary)]">
                  {inspectedTopic.prerequisites.map((title, index) => <li key={index}>{title}</li>)}
                </ul>
              </div>
            )}

            {inspectedTopic.learningObjectives?.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--rc-text-secondary)]">
                  Learning Objectives
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--rc-text)]">
                  {inspectedTopic.learningObjectives.map((obj, idx) => (
                    <li key={idx}>{obj}</li>
                  ))}
                </ul>
              </div>
            )}

            {inspectedTopic.subtopics?.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--rc-text-secondary)]">
                  Subtopics Checklist
                </p>
                <div className="mt-2 space-y-2">
                  {inspectedTopic.subtopics.map((st) => (
                    <label
                      key={st.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-2 text-sm hover:bg-[var(--rc-wash)]"
                    >
                      <input
                        type="checkbox"
                        checked={st.completed}
                        disabled={!roadmap.isOwner}
                        onChange={() => onToggleSubtopic(inspectedTopic, st.id)}
                        className="h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)]"
                      />
                      <span className={st.completed ? 'line-through text-[var(--rc-text-secondary)]' : ''}>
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
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--rc-text-secondary)]">
                    Personal Notes
                  </p>
                  {!editingNotes && (
                    <button
                      type="button"
                      onClick={() => {
                        setNotesDraft(inspectedTopic.notes || '');
                        setEditingNotes(true);
                      }}
                      className="text-xs font-semibold text-[var(--rc-primary)] hover:underline"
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
                      <Button variant="outline" size="sm" onClick={() => setEditingNotes(false)}>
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
                  <p className="mt-1.5 whitespace-pre-wrap rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3 text-sm text-[var(--rc-text)]">
                    {inspectedTopic.notes || 'No personal notes yet.'}
                  </p>
                )}
              </div>
            )}

            {inspectedTopic.resources?.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--rc-text-secondary)]">
                  Resources
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {inspectedTopic.resources.map((res) => {
                    const safeUrl = getSafeUrl(res.url, true);
                    return (
                      <div
                        key={res.id}
                        className="flex items-center justify-between rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[var(--rc-text)]">{res.title}</p>
                          <span className="text-[var(--rc-text-secondary)]">
                            {RESOURCE_TYPE_LABELS[res.type] || res.type}
                          </span>
                        </div>
                        {safeUrl &&
                          (onOpenYouTube && parseYouTubeUrl(safeUrl) ? (
                            <button
                              type="button"
                              onClick={() => {
                                onOpenYouTube(safeUrl, res.title);
                                setInspectedTopicId(null);
                              }}
                              title={`Play in built-in YouTube player: ${safeUrl}`}
                              className="ml-2 inline-flex items-center gap-1 rounded-md border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-2 py-1 text-[11px] font-semibold text-[var(--rc-danger-text)] transition hover:opacity-90"
                            >
                              <Play className="h-3 w-3 fill-current" />
                              Play
                            </button>
                          ) : (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ml-2 text-[var(--rc-primary)] hover:text-[var(--rc-primary-hover)]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </Dialog>

      <RoadmapAttachmentsModal
        open={attachmentsOpen}
        onClose={() => setAttachmentsOpen(false)}
        roadmapId={roadmap.id}
        roadmapTitle={roadmap.title}
        isOwner={roadmap.isOwner}
        initialAttachments={attachmentsList}
        onCountChange={setAttachmentCount}
        onAttachmentsChange={handleAttachmentsChange}
        onOpenFile={handleOpenAttachmentFile}
      />
    </div>
    </PhasePlaylistsContext.Provider>
    </OpenYouTubeContext.Provider>
  );
}
