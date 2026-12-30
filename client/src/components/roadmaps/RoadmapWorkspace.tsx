import type { RoadmapAttachmentItem } from '@roadcode/shared';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock3,
  Columns3,
  FileSpreadsheet,
  GitFork,
  List,
  ListVideo,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Rows2,
  Paperclip,
  Play,
  Search,
  Sparkles,
  Youtube,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { cn, formatMinutes, getSafeUrl } from '../../lib/utils';
import type { RoadmapFull } from '../../pages/RoadmapDetailPage';
import { Badge } from '../ui/badge';
import { Button, buttonVariants } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Progress } from '../ui/progress';
import { RoadmapAttachmentsModal } from './RoadmapAttachmentsModal';
import { RoadmapAttachmentViewerPanel } from './RoadmapAttachmentViewerPanel';
import { YouTubeLearningSection, type YouTubeExternalSelection } from './YouTubeLearningSection';
import { WorkspaceGraph } from './visualizer/WorkspaceGraph';
import { WorkspaceStatus, topicStateLabel } from './visualizer/WorkspaceStatus';
import { WorkspaceTopicPanel, type WorkspaceTopicActions } from './visualizer/WorkspaceTopicPanel';
import { getWorkspaceTopics } from './visualizer/workspaceTopics';

type WorkspaceView = 'graph' | 'timeline' | 'study' | 'classic';
type Panel = 'topic' | 'youtube' | 'attachment';
type StudyBoxKey = 'playlist' | 'ai' | 'docs';
type StudyLayout = 'below' | 'beside';
const DEFAULT_STUDY_LEFT_PCT = 66;
const MIN_STUDY_LEFT_PCT = 40;
const MAX_STUDY_LEFT_PCT = 82;
const DEFAULT_STUDIO_HEIGHT_PX = 480;
const MIN_STUDIO_HEIGHT_PX = 280;
const MAX_STUDIO_HEIGHT_PX = 780;
const STUDIO_HEIGHT_PRESETS = [
  { label: 'Standard', height: 360 },
  { label: 'Large', height: 480 },
  { label: 'Max', height: 640 },
] as const;
const desktopQuery = '(min-width: 1024px)';
const borders = 'border-[var(--rc-border)]';
const surface = 'bg-[var(--rc-surface)]';

function subscribeToDesktop(callback: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function navigateTopicButtons(event: KeyboardEvent<HTMLElement>) {
  if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
    return;
  const buttons = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
      '[data-topic-nav], [data-workspace-node]',
    ),
  ].filter((button) => !button.closest('[hidden]'));
  const index = buttons.indexOf(event.target as HTMLButtonElement);
  if (index === -1) return;
  event.preventDefault();
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? buttons.length - 1
        : Math.max(
            0,
            Math.min(
              buttons.length - 1,
              index + (['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1),
            ),
          );
  buttons[next]?.focus();
}

export function RoadmapWorkspace({
  roadmap,
  title,
  cloned,
  actions,
  menu,
  notice,
  emptyState,
  classic,
}: {
  roadmap: RoadmapFull;
  title: string;
  cloned: boolean;
  actions: WorkspaceTopicActions;
  menu: ReactNode;
  notice?: ReactNode;
  emptyState: ReactNode;
  classic: ReactNode;
}) {
  const desktop = useSyncExternalStore(
    subscribeToDesktop,
    () => window.matchMedia(desktopQuery).matches,
    () => false,
  );
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStudyMode = searchParams.get('mode') === 'study';
  const [view, setView] = useState<WorkspaceView>(() => (initialStudyMode ? 'study' : 'graph'));
  const [selectedId, setSelectedId] = useState<string>();
  const [reveal, setReveal] = useState<{ topicId?: string; phaseId?: string } | null>(null);
  const [query, setQuery] = useState('');
  const [phaseOverrides, setPhaseOverrides] = useState<Record<string, boolean>>({});
  const [expandedId, setExpandedId] = useState<string>();
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [resourcesOpen, setResourcesOpen] = useState(true);
  const [mobileResourcesOpen, setMobileResourcesOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>('topic');
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [attachmentList, setAttachmentList] = useState(roadmap.attachments ?? []);
  const [attachment, setAttachment] = useState<RoadmapAttachmentItem | undefined>(
    () => roadmap.attachments?.[0],
  );
  const [externalVideo, setExternalVideo] = useState<YouTubeExternalSelection | null>(null);
  const [studyBoxes, setStudyBoxes] = useState<Record<StudyBoxKey, boolean>>({
    playlist: true,
    ai: true,
    docs: true,
  });
  const [theaterMode, setTheaterMode] = useState(false);
  const [studyLayout, setStudyLayout] = useState<StudyLayout>('below');
  const [studyLeftPct, setStudyLeftPct] = useState<number>(DEFAULT_STUDY_LEFT_PCT);
  const [studioHeightPx, setStudioHeightPx] = useState<number>(DEFAULT_STUDIO_HEIGHT_PX);
  const [isStudyResizing, setIsStudyResizing] = useState(false);
  const [studyPlaylistSlot, setStudyPlaylistSlot] = useState<HTMLDivElement | null>(null);
  const [studyAiSlot, setStudyAiSlot] = useState<HTMLDivElement | null>(null);
  const studySplitRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const outlineRef = useRef<HTMLElement>(null);
  const model = useMemo(() => getWorkspaceTopics(roadmap.sections), [roadmap.sections]);
  const firstTopicId = model.byId.keys().next().value;
  const active =
    model.byId.get(selectedId ?? '') ??
    model.byId.get(model.currentId ?? '') ??
    model.byId.get(firstTopicId ?? '');
  const activeSection = roadmap.sections.find((section) => section.id === active?.sectionId);
  const normalizedQuery = query.trim().toLowerCase();
  const visibleSections = useMemo(
    () =>
      !normalizedQuery
        ? roadmap.sections
        : roadmap.sections.flatMap((section) => {
            if (
              section.title.toLowerCase().includes(normalizedQuery) ||
              section.phaseLabel?.toLowerCase().includes(normalizedQuery)
            )
              return [section];
            const topics = section.topics.filter((topic) =>
              topic.title.toLowerCase().includes(normalizedQuery),
            );
            return topics.length ? [{ ...section, topics }] : [];
          }),
    [roadmap.sections, normalizedQuery],
  );
  const youtubeTopics = useMemo(
    () =>
      Array.from(model.byId.values(), ({ id, title: topicTitle }) => ({ id, title: topicTitle })),
    [model.byId],
  );
  const youtubeTopicTitles = useMemo(
    () => youtubeTopics.map((topic) => topic.title),
    [youtubeTopics],
  );
  const youtubeResources = useMemo(() => {
    const links = [
      ...(roadmap.resources ?? []),
      ...Array.from(model.byId.values()).flatMap((topic) => topic.resources ?? []),
    ];
    for (const node of roadmap.graphData?.nodes ?? []) {
      const safeUrl = getSafeUrl(node.url, false);
      if (!safeUrl) continue;
      links.push({
        id: `node:${node.id}`,
        title: node.title,
        url: safeUrl,
        description: node.description ?? '',
        type: 'OTHER',
        verified: false,
      });
    }
    return links;
  }, [model.byId, roadmap.graphData?.nodes, roadmap.resources]);
  const activeStudyAttachment =
    attachment && attachmentList.some((item) => item.id === attachment.id)
      ? attachment
      : attachmentList[0];

  useEffect(() => {
    if (searchParams.get('mode') === 'study') {
      setView('study');
      setStudyBoxes({ playlist: true, ai: true, docs: true });
      setTheaterMode(false);
      window.dispatchEvent(
        new CustomEvent('roadcode:sidebar-collapsed', { detail: { collapsed: true } }),
      );
    }
  }, [searchParams]);

  const handleStudyResizeStart = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const container = studySplitRef.current;
    if (!container) return;
    setIsStudyResizing(true);

    const onMove = (moveEvent: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      setStudyLeftPct(
        Math.min(MAX_STUDY_LEFT_PCT, Math.max(MIN_STUDY_LEFT_PCT, Number(pct.toFixed(1)))),
      );
    };

    const onUp = () => {
      setIsStudyResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, []);

  const handleStudyResizeKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setStudyLeftPct((prev) => Math.max(MIN_STUDY_LEFT_PCT, Number((prev - 3).toFixed(1))));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setStudyLeftPct((prev) => Math.min(MAX_STUDY_LEFT_PCT, Number((prev + 3).toFixed(1))));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setStudyLeftPct(MIN_STUDY_LEFT_PCT);
    } else if (event.key === 'End') {
      event.preventDefault();
      setStudyLeftPct(MAX_STUDY_LEFT_PCT);
    }
  }, []);

  const handleStudioHeightResizeStart = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = studioHeightPx;
    setIsStudyResizing(true);

    const onMove = (moveEvent: PointerEvent) => {
      const next = startHeight + (moveEvent.clientY - startY);
      setStudioHeightPx(Math.min(MAX_STUDIO_HEIGHT_PX, Math.max(MIN_STUDIO_HEIGHT_PX, Math.round(next))));
    };

    const onUp = () => {
      setIsStudyResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [studioHeightPx]);

  const handleStudioHeightKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setStudioHeightPx((prev) => Math.max(MIN_STUDIO_HEIGHT_PX, prev - 24));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setStudioHeightPx((prev) => Math.min(MAX_STUDIO_HEIGHT_PX, prev + 24));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setStudioHeightPx(MIN_STUDIO_HEIGHT_PX);
    } else if (event.key === 'End') {
      event.preventDefault();
      setStudioHeightPx(MAX_STUDIO_HEIGHT_PX);
    }
  }, []);

  const handleQuickAskAi = useCallback(() => {
    setTheaterMode(false);
    setStudyBoxes((prev) => ({ ...prev, ai: true }));
  }, []);

  const toggleStudyBox = useCallback((box: StudyBoxKey) => {
    setTheaterMode(false);
    setStudyBoxes((prev) => ({ ...prev, [box]: !prev[box] }));
  }, []);

  const soloStudyBox = useCallback((box: StudyBoxKey) => {
    setTheaterMode(false);
    setStudyBoxes((prev) => {
      const isSolo =
        prev[box] &&
        Object.entries(prev).every(([key, open]) => (key === box ? open : !open));
      if (isSolo) {
        return { playlist: true, ai: true, docs: true };
      }
      return {
        playlist: box === 'playlist',
        ai: box === 'ai',
        docs: box === 'docs',
      };
    });
  }, []);

  const hasOpenStudyBox = studyBoxes.playlist || studyBoxes.ai || studyBoxes.docs;
  const showStudySideColumn = !theaterMode && hasOpenStudyBox;
  const openStudyBoxCount =
    Number(studyBoxes.playlist) + Number(studyBoxes.ai) + Number(studyBoxes.docs);

  const openPanel = useCallback(
    (next: Panel) => {
      setPanel(next);
      if (desktop) setResourcesOpen(true);
      else setMobileResourcesOpen(true);
    },
    [desktop],
  );

  const selectTopic = useCallback(
    (id: string) => {
      setSelectedId(id);
      openPanel('topic');
    },
    [openPanel],
  );

  const jumpToTopic = (id: string) => {
    if (view === 'classic') setView('graph');
    setQuery('');
    setExpandedId(id);
    setReveal({ topicId: id });
    selectTopic(id);
    requestAnimationFrame(() => {
      const topic = [
        ...(timelineRef.current?.querySelectorAll<HTMLElement>('[data-topic-nav]') ?? []),
      ].find((node) => node.dataset.topicNav === id);
      if (timelineRef.current && desktop && topic) {
        const viewport = timelineRef.current;
        viewport.scrollTop +=
          topic.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 12;
      } else {
        topic?.scrollIntoView?.({ block: 'center' });
      }
    });
  };

  const syncModeParam = useCallback(
    (next: WorkspaceView) => {
      const nextParams = new URLSearchParams(searchParams);
      if (next === 'study') {
        nextParams.set('mode', 'study');
      } else {
        nextParams.delete('mode');
      }
      if (nextParams.toString() !== searchParams.toString()) {
        setSearchParams(nextParams, { replace: true });
      }
    },
    [searchParams, setSearchParams],
  );

  const openStudyStudio = useCallback(() => {
    const nextTopic = model.currentId ?? active?.id;
    if (nextTopic) setSelectedId(nextTopic);
    if (!attachment && attachmentList.length > 0) {
      setAttachment(attachmentList[0]);
    }
    setStudyBoxes({ playlist: true, ai: true, docs: true });
    setTheaterMode(false);
    setView('study');
    const wasStudyParam = searchParams.get('mode') === 'study';
    syncModeParam('study');
    if (wasStudyParam) {
      window.dispatchEvent(
        new CustomEvent('roadcode:sidebar-collapsed', { detail: { collapsed: true } }),
      );
    }
  }, [active?.id, attachment, attachmentList, model.currentId, searchParams, syncModeParam]);

  const changeView = (next: WorkspaceView) => {
    setView(next);
    syncModeParam(next);
    if (next === 'graph' && active) setReveal({ topicId: active.id });
    if (next === 'timeline' && active) setExpandedId(active.id);
    if (next === 'study') {
      if (!attachment && attachmentList.length > 0) setAttachment(attachmentList[0]);
      setStudyBoxes({ playlist: true, ai: true, docs: true });
      setTheaterMode(false);
    }
  };

  const getDownloadUrl = useCallback(
    (file: RoadmapAttachmentItem, inline?: boolean) => {
      if (file.fileUrl && getSafeUrl(file.fileUrl)) return file.fileUrl;
      const prefix = roadmap.isOwner || user ? '/api/v1/roadmaps' : '/api/v1/roadmaps/public';
      return `${prefix}/${roadmap.id}/attachments/${file.id}/download${inline ? '?inline=1' : ''}`;
    },
    [roadmap.id, roadmap.isOwner, user],
  );
  const onOpenVideo = (url: string, videoTitle?: string) => {
    setExternalVideo({ url, title: videoTitle, nonce: Date.now() });
    if (view !== 'study') {
      openPanel('youtube');
    }
  };

  const panelTitle =
    panel === 'youtube'
      ? 'Roadmap videos'
      : panel === 'attachment'
        ? 'Attachment preview'
        : (active?.title ?? 'Topic resources');
  const resources =
    panel === 'youtube' ? (
      <YouTubeLearningSection
        compact
        inResourcePanel
        showVideoTools
        roadmapId={roadmap.id}
        roadmapTitle={roadmap.title}
        isOwner={roadmap.isOwner}
        topics={youtubeTopics}
        resources={youtubeResources}
        externalSelection={externalVideo}
      />
    ) : panel === 'attachment' && attachment ? (
      <RoadmapAttachmentViewerPanel
        attachment={attachment}
        attachments={attachmentList}
        getDownloadUrl={getDownloadUrl}
        onSelect={setAttachment}
        onClose={() => setPanel('topic')}
        onOpenYouTube={onOpenVideo}
        embedded
      />
    ) : active && activeSection ? (
      <WorkspaceTopicPanel
        key={active.id}
        roadmap={roadmap}
        topic={active}
        section={activeSection}
        prerequisites={model.blocked.get(active.id)}
        actions={{
          ...actions,
          onStatusChange: (id, status) => {
            setSelectedId(id);
            actions.onStatusChange(id, status);
          },
        }}
      />
    ) : (
      <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-[var(--rc-text-secondary)]">
        <BookOpen size={22} aria-hidden="true" />
        Select a topic to see its study materials.
      </div>
    );

  const search = (id: string) => (
    <div className="relative min-w-0 flex-1">
      <Search
        size={15}
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-3.5 text-[var(--rc-text-secondary)]"
      />
      <Input
        id={id}
        aria-label="Search phases and topics"
        type="search"
        placeholder="Find a topic…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setQuery('');
          if (event.key === 'Enter' && normalizedQuery) {
            const first = visibleSections.find((section) => section.topics.length)?.topics[0];
            if (first) jumpToTopic(first.id);
          }
          if (event.key === 'ArrowDown') {
            const first = (
              desktop ? outlineRef.current : timelineRef.current
            )?.querySelector<HTMLElement>('[data-topic-nav]');
            if (first) {
              event.preventDefault();
              first.focus();
            }
          }
        }}
        className="h-11 pl-9 text-sm"
      />
    </div>
  );

  return (
    <div
      className={cn(
        'min-w-0 text-[var(--rc-text)]',
        view !== 'classic' && 'lg:flex lg:h-[max(42rem,calc(100dvh-4rem))] lg:flex-col',
      )}
    >
      <header
        className={cn(
          'sticky top-16 z-20 shrink-0 border-b px-3 py-2.5 shadow-sm sm:px-5',
          surface,
          borders,
        )}
      >
        <div className="flex items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Link
              to={roadmap.isOwner ? '/roadmaps' : '/explore'}
              aria-label={roadmap.isOwner ? 'Back to My Roadmaps' : 'Back to Explore'}
              className={cn(
                buttonVariants({ variant: 'outline', size: 'icon' }),
                'size-11 shrink-0',
              )}
            >
              <ArrowLeft size={17} />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--rc-text-secondary)]">
                <span className="break-words [overflow-wrap:anywhere]">{roadmap.category}</span>
                {cloned && <Badge variant="slate">Cloned</Badge>}
              </div>
              <h1
                title={roadmap.description || undefined}
                className="break-words font-display text-lg font-extrabold leading-snug [overflow-wrap:anywhere] sm:text-xl"
              >
                {title}
              </h1>
            </div>
          </div>
          {menu}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--rc-text-secondary)]">
            <div className="flex items-center gap-1.5">
              <Progress
                value={roadmap.progress.percentage}
                label="Roadmap completion"
                className="h-1.5 w-12 sm:w-16"
              />
              <span className="font-bold tabular-nums text-[var(--rc-text)]">
                {roadmap.progress.percentage}%
              </span>
              <span className="tabular-nums">
                · {roadmap.progress.completedTopics}/{roadmap.progress.totalTopics} topics
              </span>
            </div>
            <span
              className="inline-flex items-center gap-1 whitespace-nowrap"
              title={`Estimated time: ${formatMinutes(roadmap.progress.totalEstimatedMinutes)}`}
            >
              <Clock3 size={14} aria-hidden="true" />{' '}
              {formatMinutes(roadmap.progress.totalActualMinutes)} studied
            </span>
          </div>

          <div className="flex max-w-full flex-wrap items-center gap-1.5">
            {desktop && (
              <div
                role="group"
                aria-label="Roadmap view"
                className="flex flex-wrap items-center rounded-lg bg-[var(--rc-bg-secondary)] p-0.5"
              >
                <Button
                  size="sm"
                  variant={view === 'graph' ? 'outline' : 'ghost'}
                  aria-pressed={view === 'graph'}
                  onClick={() => changeView('graph')}
                >
                  <GitFork size={14} /> Flow Graph
                </Button>
                <Button
                  size="sm"
                  variant={view === 'timeline' ? 'outline' : 'ghost'}
                  aria-pressed={view === 'timeline'}
                  onClick={() => changeView('timeline')}
                >
                  <List size={15} /> Timeline
                </Button>
                <Button
                  size="sm"
                  variant={view === 'study' ? 'outline' : 'ghost'}
                  aria-pressed={view === 'study'}
                  onClick={() => changeView('study')}
                >
                  <Youtube size={15} /> Study Studio
                </Button>
              </div>
            )}
            <Button
              variant="primary"
              className="h-11 px-3 text-xs"
              aria-pressed={view === 'study'}
              onClick={openStudyStudio}
            >
              <Play size={14} aria-hidden="true" />{' '}
              {model.currentId ? 'Resume Learning' : 'Review Roadmap'}
            </Button>
          </div>
        </div>
      </header>

      {notice && <div className="shrink-0 px-3 pt-3 sm:px-5">{notice}</div>}

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-1.5 sm:px-5">
        <Button
          size="sm"
          variant={view === 'study' ? 'secondary' : 'ghost'}
          className="h-11 lg:h-8"
          aria-pressed={view === 'study'}
          onClick={openStudyStudio}
        >
          <Youtube size={16} /> Videos
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-11 lg:h-8"
          onClick={() => {
            if (view === 'classic') setView('graph');
            setAttachmentsOpen(true);
          }}
        >
          <Paperclip size={15} /> Attachments
          {attachmentList.length ? ` (${attachmentList.length})` : ''}
        </Button>
        <Button
          size="sm"
          variant={view === 'classic' ? 'secondary' : 'ghost'}
          className="h-11 lg:h-8"
          aria-pressed={view === 'classic'}
          onClick={() => changeView(view === 'classic' ? 'graph' : 'classic')}
        >
          {view === 'classic' ? 'Learning workspace' : 'More graph layouts'}
        </Button>
      </div>

      {view === 'classic' ? (
        <div className="min-w-0 p-3 sm:p-5">{classic}</div>
      ) : view === 'study' ? (
        <div
          aria-label="Study Studio"
          className={cn('flex min-w-0 flex-col lg:min-h-0 lg:flex-1 lg:overflow-y-auto', surface)}
        >
          {/* Flexible Study Studio controls */}
          <div
            className={cn(
              'sticky top-0 z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-[var(--rc-bg-secondary)] px-3 py-2 sm:px-5',
              borders,
            )}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-[var(--rc-text-secondary)]">
                Boxes:
              </span>
              <Button
                size="sm"
                variant={studyBoxes.playlist && !theaterMode ? 'primary' : 'outline'}
                aria-pressed={studyBoxes.playlist && !theaterMode}
                onClick={() => toggleStudyBox('playlist')}
                className="h-8 text-xs"
              >
                <ListVideo size={14} aria-hidden="true" /> Playlist
              </Button>
              <Button
                size="sm"
                variant={studyBoxes.docs && !theaterMode ? 'primary' : 'outline'}
                aria-pressed={studyBoxes.docs && !theaterMode}
                onClick={() => toggleStudyBox('docs')}
                className="h-8 text-xs"
              >
                <Paperclip size={14} aria-hidden="true" /> Attached Docs
                {attachmentList.length > 0 ? ` (${attachmentList.length})` : ''}
              </Button>
              <Button
                size="sm"
                variant={studyBoxes.ai && !theaterMode ? 'primary' : 'outline'}
                aria-pressed={studyBoxes.ai && !theaterMode}
                onClick={() => toggleStudyBox('ai')}
                className="h-8 text-xs"
              >
                <Sparkles size={14} aria-hidden="true" /> Zuno AI
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {desktop && studyLayout === 'below' && (
                <div
                  role="group"
                  aria-label="YouTube stage size"
                  className="flex items-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] p-0.5"
                >
                  {STUDIO_HEIGHT_PRESETS.map((preset) => {
                    const activePreset = Math.abs(studioHeightPx - preset.height) <= 12;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        aria-pressed={activePreset}
                        onClick={() => setStudioHeightPx(preset.height)}
                        className={cn(
                          'rounded-md px-2 py-1 text-[11px] font-semibold transition-colors',
                          activePreset
                            ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                            : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {desktop && (
                <div
                  role="group"
                  aria-label="Companion panel layout"
                  className="flex items-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={studyLayout === 'below'}
                    onClick={() => setStudyLayout('below')}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors',
                      studyLayout === 'below'
                        ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                        : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                    )}
                  >
                    <Columns3 size={12} aria-hidden="true" /> Side by Side
                  </button>
                  <button
                    type="button"
                    aria-pressed={studyLayout === 'beside'}
                    onClick={() => setStudyLayout('beside')}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors',
                      studyLayout === 'beside'
                        ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                        : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                    )}
                  >
                    <Rows2 size={12} aria-hidden="true" /> Split
                  </button>
                </div>
              )}

              <Button
                size="sm"
                variant={theaterMode ? 'primary' : 'outline'}
                aria-pressed={theaterMode}
                onClick={() => setTheaterMode((prev) => !prev)}
                className="h-8 text-xs"
              >
                {theaterMode ? (
                  <>
                    <Minimize2 size={14} aria-hidden="true" /> Show Boxes
                  </>
                ) : (
                  <>
                    <Maximize2 size={14} aria-hidden="true" /> Wide Video
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Big Flexible YouTube Stage + Side-by-Side (or Split) Playlist / Attached Docs / Zuno AI */}
          <div
            ref={studySplitRef}
            className={cn(
              'flex min-w-0 flex-1 flex-col',
              studyLayout === 'beside' && 'lg:min-h-0 lg:flex-row lg:items-stretch',
            )}
          >
            <section
              aria-label="YouTube video workspace"
              style={
                desktop && studyLayout === 'beside' && showStudySideColumn
                  ? { width: `${studyLeftPct}%` }
                  : { width: '100%' }
              }
              className={cn(
                'min-w-0 shrink-0 p-3 sm:p-4',
                studyLayout === 'below' && 'mx-auto max-w-[1600px]',
                studyLayout === 'beside' && 'lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain',
                isStudyResizing && 'pointer-events-none select-none',
              )}
            >
              <YouTubeLearningSection
                compact
                studyStudio
                showVideoTools
                autoSelectFirstSaved
                playerHeightPx={
                  desktop && studyLayout === 'below'
                    ? theaterMode
                      ? Math.max(studioHeightPx, 620)
                      : studioHeightPx
                    : undefined
                }
                onQuickAskAi={handleQuickAskAi}
                roadmapId={roadmap.id}
                roadmapTitle={roadmap.title}
                isOwner={roadmap.isOwner}
                trackStudyTime={true}
                enableAiChat={Boolean(user)}
                initialTopicId={active?.id}
                topicTitles={youtubeTopicTitles}
                topics={youtubeTopics}
                resources={youtubeResources}
                externalSelection={externalVideo}
                playlistContainer={studyPlaylistSlot}
                aiContainer={studyAiSlot}
              />
            </section>

            {/* Horizontal height resizer (Side-by-Side Below mode) */}
            {desktop && studyLayout === 'below' && showStudySideColumn && (
              <div
                role="separator"
                tabIndex={0}
                aria-orientation="horizontal"
                aria-label="Resize YouTube video height"
                aria-valuemin={MIN_STUDIO_HEIGHT_PX}
                aria-valuemax={MAX_STUDIO_HEIGHT_PX}
                aria-valuenow={studioHeightPx}
                title="Drag or use up/down arrow keys to resize video height (double-click to reset)"
                onPointerDown={handleStudioHeightResizeStart}
                onKeyDown={handleStudioHeightKeyDown}
                onDoubleClick={() => setStudioHeightPx(DEFAULT_STUDIO_HEIGHT_PX)}
                className="flex h-2.5 shrink-0 cursor-row-resize items-center justify-center border-y border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] transition-colors hover:bg-[var(--rc-wash)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--rc-primary)]"
              >
                <span className="h-0.5 w-16 rounded-full bg-[#8a9b86] dark:bg-[#556e5f]" />
              </div>
            )}

            {/* Vertical width resizer (Split Beside mode) */}
            {desktop && studyLayout === 'beside' && showStudySideColumn && (
              <div
                role="separator"
                tabIndex={0}
                aria-orientation="vertical"
                aria-label="Resize YouTube video and study panels"
                aria-valuemin={MIN_STUDY_LEFT_PCT}
                aria-valuemax={MAX_STUDY_LEFT_PCT}
                aria-valuenow={Math.round(studyLeftPct)}
                title="Drag or use arrow keys to resize (double-click to reset)"
                onPointerDown={handleStudyResizeStart}
                onKeyDown={handleStudyResizeKeyDown}
                onDoubleClick={() => setStudyLeftPct(DEFAULT_STUDY_LEFT_PCT)}
                className="flex w-2 shrink-0 cursor-col-resize items-center justify-center border-x border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] transition-colors hover:bg-[var(--rc-wash)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--rc-primary)]"
              >
                <span className="h-12 w-0.5 rounded-full bg-[#8a9b86] dark:bg-[#556e5f]" />
              </div>
            )}

            <aside
              aria-label="Study companion boxes"
              hidden={!showStudySideColumn}
              className={cn(
                'min-w-0 bg-[var(--rc-bg-secondary)] p-3 sm:p-4',
                showStudySideColumn
                  ? studyLayout === 'below'
                    ? cn(
                        'grid gap-3',
                        openStudyBoxCount >= 3
                          ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                          : openStudyBoxCount === 2
                            ? 'grid-cols-1 md:grid-cols-2'
                            : 'grid-cols-1',
                      )
                    : 'flex min-h-0 flex-1 flex-col gap-2.5 lg:overflow-y-auto lg:overscroll-contain'
                  : 'hidden',
                isStudyResizing && 'pointer-events-none select-none',
              )}
            >
              {/* 1. Playlist Box */}
              <section
                aria-label="Playlist box"
                className={cn(
                  'flex-col overflow-hidden rounded-xl border bg-[var(--rc-surface)] shadow-soft',
                  borders,
                  studyLayout === 'below' && !studyBoxes.playlist ? 'hidden' : 'flex',
                  studyBoxes.playlist
                    ? studyLayout === 'below'
                      ? 'h-[460px]'
                      : openStudyBoxCount === 1
                        ? 'min-h-[360px] flex-1'
                        : 'min-h-[220px] flex-1 lg:min-h-[210px]'
                    : 'shrink-0',
                )}
              >
                <div
                  className={cn(
                    'flex shrink-0 items-center justify-between gap-2 bg-[var(--rc-bg-secondary)] px-3 py-2',
                    studyBoxes.playlist && 'border-b border-[var(--rc-border)]',
                  )}
                >
                  <button
                    type="button"
                    aria-expanded={studyBoxes.playlist}
                    onClick={() => toggleStudyBox('playlist')}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-bold uppercase tracking-wider text-[var(--rc-text)]"
                  >
                    <ListVideo className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
                    <span className="truncate">Playlist</span>
                    <ChevronDown
                      size={14}
                      className={cn(
                        'ml-auto shrink-0 text-[var(--rc-text-secondary)] transition-transform',
                        !studyBoxes.playlist && '-rotate-90',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => soloStudyBox('playlist')}
                    aria-label={
                      studyBoxes.playlist && openStudyBoxCount === 1
                        ? 'Show all boxes'
                        : 'Expand Playlist box'
                    }
                    title={
                      studyBoxes.playlist && openStudyBoxCount === 1
                        ? 'Show all boxes'
                        : 'Expand Playlist box'
                    }
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                  >
                    {studyBoxes.playlist && openStudyBoxCount === 1 ? (
                      <Minimize2 size={12} aria-hidden="true" />
                    ) : (
                      <Maximize2 size={12} aria-hidden="true" />
                    )}
                  </button>
                </div>
                <div
                  ref={setStudyPlaylistSlot}
                  className={cn(
                    'min-h-0 flex-1 flex-col overflow-hidden',
                    studyBoxes.playlist ? 'flex' : 'hidden',
                  )}
                />
              </section>

              {/* 2. Attached Docs Box */}
              <section
                aria-label="Attached Docs box"
                className={cn(
                  'flex-col overflow-hidden rounded-xl border bg-[var(--rc-surface)] shadow-soft',
                  borders,
                  studyLayout === 'below' && !studyBoxes.docs ? 'hidden' : 'flex',
                  studyBoxes.docs
                    ? studyLayout === 'below'
                      ? 'h-[460px]'
                      : openStudyBoxCount === 1
                        ? 'min-h-[380px] flex-1'
                        : 'min-h-[240px] flex-1 lg:min-h-[220px]'
                    : 'shrink-0',
                )}
              >
                <div
                  className={cn(
                    'flex shrink-0 items-center justify-between gap-2 bg-[var(--rc-bg-secondary)] px-3 py-2',
                    studyBoxes.docs && 'border-b border-[var(--rc-border)]',
                  )}
                >
                  <button
                    type="button"
                    aria-expanded={studyBoxes.docs}
                    onClick={() => toggleStudyBox('docs')}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-bold uppercase tracking-wider text-[var(--rc-text)]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-[var(--rc-success-text)]" aria-hidden="true" />
                    <span className="truncate">
                      Attached Docs{attachmentList.length ? ` (${attachmentList.length})` : ''}
                    </span>
                    <ChevronDown
                      size={14}
                      className={cn(
                        'ml-auto shrink-0 text-[var(--rc-text-secondary)] transition-transform',
                        !studyBoxes.docs && '-rotate-90',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setAttachmentsOpen(true)}
                      className="rounded-md border border-[var(--rc-border)] bg-[var(--rc-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--rc-text)] hover:bg-[var(--rc-wash)]"
                    >
                      Manage
                    </button>
                    <button
                      type="button"
                      onClick={() => soloStudyBox('docs')}
                      aria-label={
                        studyBoxes.docs && openStudyBoxCount === 1
                          ? 'Show all boxes'
                          : 'Expand Attached Docs box'
                      }
                      title={
                        studyBoxes.docs && openStudyBoxCount === 1
                          ? 'Show all boxes'
                          : 'Expand Attached Docs box'
                      }
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                    >
                      {studyBoxes.docs && openStudyBoxCount === 1 ? (
                        <Minimize2 size={12} aria-hidden="true" />
                      ) : (
                        <Maximize2 size={12} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
                {studyBoxes.docs && (
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    {activeStudyAttachment ? (
                      <RoadmapAttachmentViewerPanel
                        embedded
                        attachment={activeStudyAttachment}
                        attachments={attachmentList}
                        getDownloadUrl={getDownloadUrl}
                        onSelect={setAttachment}
                        onClose={() => toggleStudyBox('docs')}
                        onOpenYouTube={onOpenVideo}
                      />
                    ) : (
                      <div className="flex flex-1 flex-col items-center justify-center gap-2.5 p-5 text-center text-xs text-[var(--rc-text-secondary)]">
                        <Paperclip className="h-5 w-5 text-[var(--rc-primary)]" aria-hidden="true" />
                        <p>No attached documents or sheets yet.</p>
                        {roadmap.isOwner && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setAttachmentsOpen(true)}
                          >
                            <Paperclip size={13} aria-hidden="true" /> Attach Sheet
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* 3. Zuno AI Box */}
              <section
                aria-label="Zuno AI box"
                className={cn(
                  'flex-col overflow-hidden rounded-xl border bg-[var(--rc-surface)] shadow-soft',
                  borders,
                  studyLayout === 'below' && !studyBoxes.ai ? 'hidden' : 'flex',
                  studyBoxes.ai
                    ? studyLayout === 'below'
                      ? 'h-[460px]'
                      : openStudyBoxCount === 1
                        ? 'min-h-[380px] flex-1'
                        : 'min-h-[260px] flex-1 lg:min-h-[230px]'
                    : 'shrink-0',
                )}
              >
                <div
                  className={cn(
                    'flex shrink-0 items-center justify-between gap-2 bg-[var(--rc-bg-secondary)] px-3 py-2',
                    studyBoxes.ai && 'border-b border-[var(--rc-border)]',
                  )}
                >
                  <button
                    type="button"
                    aria-expanded={studyBoxes.ai}
                    onClick={() => toggleStudyBox('ai')}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-bold uppercase tracking-wider text-[var(--rc-text)]"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--rc-primary)]" aria-hidden="true" />
                    <span className="truncate">Zuno AI</span>
                    <ChevronDown
                      size={14}
                      className={cn(
                        'ml-auto shrink-0 text-[var(--rc-text-secondary)] transition-transform',
                        !studyBoxes.ai && '-rotate-90',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => soloStudyBox('ai')}
                    aria-label={
                      studyBoxes.ai && openStudyBoxCount === 1
                        ? 'Show all boxes'
                        : 'Expand Zuno AI box'
                    }
                    title={
                      studyBoxes.ai && openStudyBoxCount === 1
                        ? 'Show all boxes'
                        : 'Expand Zuno AI box'
                    }
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                  >
                    {studyBoxes.ai && openStudyBoxCount === 1 ? (
                      <Minimize2 size={12} aria-hidden="true" />
                    ) : (
                      <Maximize2 size={12} aria-hidden="true" />
                    )}
                  </button>
                </div>
                <div
                  ref={setStudyAiSlot}
                  className={cn(
                    'min-h-0 flex-1 flex-col overflow-hidden',
                    studyBoxes.ai ? 'flex' : 'hidden',
                  )}
                />
              </section>
            </aside>
          </div>
        </div>
      ) : (
        <div
          className={cn('grid min-w-0 lg:min-h-0 lg:flex-1', surface)}
          style={
            desktop
              ? {
                  gridTemplateColumns: `${outlineOpen ? 'minmax(10rem, 17%)' : '2.75rem'} minmax(0, 1fr) ${resourcesOpen ? 'minmax(15.5rem, 27%)' : '2.75rem'}`,
                }
              : undefined
          }
        >
          {desktop && (
            <nav
              ref={outlineRef}
              aria-label="Roadmap outline"
              onKeyDown={navigateTopicButtons}
              className={cn('flex min-h-0 min-w-0 flex-col border-r', borders)}
            >
              <div
                className={cn(
                  'flex min-h-12 shrink-0 items-center justify-between gap-1 border-b px-1',
                  borders,
                  outlineOpen && 'pl-3',
                )}
              >
                {outlineOpen && <h2 className="text-sm font-bold">Outline</h2>}
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={outlineOpen ? 'Collapse outline' : 'Expand outline'}
                  aria-expanded={outlineOpen}
                  onClick={() => setOutlineOpen(!outlineOpen)}
                >
                  {outlineOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
                </Button>
              </div>
              {outlineOpen && (
                <>
                  <div className="p-2.5">{search('outline-search')}</div>
                  <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-2">
                    {visibleSections.length === 0 && (
                      <p role="status" className="px-1 text-sm text-[var(--rc-text-secondary)]">
                        No matching phases or topics.
                      </p>
                    )}
                    {visibleSections.map((section) => {
                      const open = Boolean(normalizedQuery) || (phaseOverrides[section.id] ?? true);
                      const full =
                        roadmap.sections.find((item) => item.id === section.id) ?? section;
                      const done = full.topics.filter(
                        (topic) => topic.status === 'COMPLETED',
                      ).length;
                      return (
                        <div key={section.id} className="rounded-lg border border-transparent">
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-controls={`outline-${section.id}`}
                            onClick={() => {
                              if (normalizedQuery) setQuery('');
                              setPhaseOverrides((previous) => ({
                                ...previous,
                                [section.id]: !open,
                              }));
                              if (!open && view === 'graph') setReveal({ phaseId: section.id });
                            }}
                            className="flex w-full items-start gap-1.5 rounded-lg px-1 py-2 text-left hover:bg-[var(--rc-wash)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--rc-primary)]"
                          >
                            <ChevronRight
                              size={14}
                              className={cn(
                                'mt-0.5 shrink-0 transition-transform',
                                open && 'rotate-90',
                              )}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block break-words text-xs font-bold leading-snug">
                                {section.title}
                              </span>
                              <span className="my-1 block text-[11px] text-[var(--rc-text-secondary)]">
                                {done}/{full.topics.length} complete
                              </span>
                              <Progress
                                className="h-1"
                                label={`${section.title} completion`}
                                value={full.topics.length ? (done / full.topics.length) * 100 : 0}
                              />
                            </span>
                          </button>
                          <ul
                            id={`outline-${section.id}`}
                            hidden={!open}
                            className="space-y-0.5 pt-0.5"
                          >
                            {section.topics.map((topic) => (
                              <li key={topic.id}>
                                <button
                                  type="button"
                                  data-topic-nav={topic.id}
                                  aria-current={topic.id === active?.id ? 'true' : undefined}
                                  aria-label={`${topic.title}, ${topicStateLabel(topic, model.currentId === topic.id, model.blocked.has(topic.id))}`}
                                  onClick={() => jumpToTopic(topic.id)}
                                  className={cn(
                                    'flex min-h-9 w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--rc-primary)]',
                                    topic.id === active?.id
                                      ? 'bg-[var(--rc-wash)] font-semibold text-[var(--rc-primary)]'
                                      : 'hover:bg-[var(--rc-wash)]',
                                  )}
                                >
                                  <WorkspaceStatus
                                    topic={topic}
                                    current={model.currentId === topic.id}
                                    locked={model.blocked.has(topic.id)}
                                  />
                                  <span className="min-w-0 break-words">{topic.title}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </nav>
          )}

          <section
            aria-label="Roadmap workspace"
            onKeyDown={navigateTopicButtons}
            className="flex min-h-0 min-w-0 flex-col"
          >
            {!roadmap.sections.length ? (
              emptyState
            ) : desktop && view === 'graph' ? (
              <WorkspaceGraph
                sections={roadmap.sections}
                selectedId={active?.id}
                currentId={model.currentId}
                blocked={model.blocked}
                onSelect={selectTopic}
                reveal={reveal}
              />
            ) : (
              <div
                ref={timelineRef}
                className="min-h-0 min-w-0 space-y-4 p-3 sm:p-4 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain"
              >
                {!desktop && search('timeline-search')}
                {visibleSections.length === 0 && (
                  <p role="status" className="text-sm text-[var(--rc-text-secondary)]">
                    No matching phases or topics.
                  </p>
                )}
                {visibleSections.map((section) => (
                  <section
                    key={section.id}
                    className="min-w-0 border-l-2 border-[var(--rc-border)] pl-3"
                  >
                    <h2 className="break-words text-base font-bold">{section.title}</h2>
                    {section.phaseLabel && (
                      <p className="break-words text-xs text-[var(--rc-text-secondary)]">
                        {section.phaseLabel}
                      </p>
                    )}
                    <div className="mt-2 space-y-2">
                      {section.topics.length === 0 && (
                        <p className="text-sm text-[var(--rc-text-secondary)]">
                          No topics in this phase yet.
                        </p>
                      )}
                      {section.topics.map((topic) => {
                        const expanded = expandedId === topic.id;
                        const status = topicStateLabel(
                          topic,
                          model.currentId === topic.id,
                          model.blocked.has(topic.id),
                        );
                        return (
                          <div
                            key={topic.id}
                            className={cn(
                              'rounded-xl border',
                              expanded
                                ? 'border-[var(--rc-primary)] bg-[var(--rc-wash)]'
                                : topic.id === active?.id
                                  ? 'border-[var(--rc-primary)]'
                                  : borders,
                            )}
                          >
                            <button
                              type="button"
                              data-topic-nav={topic.id}
                              aria-expanded={expanded}
                              aria-current={topic.id === active?.id ? 'true' : undefined}
                              aria-controls={`timeline-${topic.id}`}
                              onClick={() => setExpandedId(expanded ? undefined : topic.id)}
                              className="flex min-h-14 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--rc-primary)]"
                            >
                              <WorkspaceStatus
                                topic={topic}
                                current={model.currentId === topic.id}
                                locked={model.blocked.has(topic.id)}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block break-words text-sm font-semibold">
                                  {topic.title}
                                </span>
                                <span className="block text-xs text-[var(--rc-text-secondary)]">
                                  {status} · {formatMinutes(topic.estimatedMinutes)}
                                </span>
                              </span>
                              <ChevronDown
                                size={16}
                                className={cn(
                                  'shrink-0 text-[var(--rc-text-secondary)] transition-transform',
                                  expanded && 'rotate-180',
                                )}
                                aria-hidden="true"
                              />
                            </button>
                            <div
                              id={`timeline-${topic.id}`}
                              hidden={!expanded}
                              className="space-y-2 px-3 pb-3"
                            >
                              {topic.description && (
                                <p className="break-words text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                                  {topic.description}
                                </p>
                              )}
                              <Button
                                variant="outline"
                                className="w-full"
                                onClick={() => selectTopic(topic.id)}
                              >
                                <BookOpen size={15} /> Open topic resources
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </section>

          {desktop && (
            <aside
              aria-label="Resource panel"
              className={cn('flex min-h-0 min-w-0 flex-col border-l', borders)}
            >
              <div
                className={cn(
                  'flex min-h-12 shrink-0 items-center justify-between gap-1 border-b px-1',
                  borders,
                  resourcesOpen && 'pl-3',
                )}
              >
                {resourcesOpen && <h2 className="text-sm font-bold">Resources</h2>}
                <Button
                  size="icon"
                  variant="ghost"
                  aria-expanded={resourcesOpen}
                  aria-label={resourcesOpen ? 'Collapse resources' : 'Expand resources'}
                  onClick={() => setResourcesOpen(!resourcesOpen)}
                >
                  {resourcesOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
                </Button>
              </div>
              {resourcesOpen && (
                <div
                  key={`${panel}:${active?.id ?? ''}`}
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
                >
                  <div className={cn('space-y-1 border-b px-3 py-3', borders)}>
                    {panel === 'topic' && activeSection && (
                      <p className="break-words text-xs font-medium text-[var(--rc-primary)]">
                        {activeSection.title}
                      </p>
                    )}
                    <h3
                      aria-live="polite"
                      className="break-words font-display text-base font-bold leading-snug"
                    >
                      {panelTitle}
                    </h3>
                    {panel !== 'topic' && (
                      <Button size="sm" variant="ghost" onClick={() => setPanel('topic')}>
                        <ArrowLeft size={14} /> Back to topic
                      </Button>
                    )}
                  </div>
                  <div className="min-w-0 p-3">{resources}</div>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {!desktop && (
        <Dialog
          open={mobileResourcesOpen}
          title={panelTitle}
          description={panel === 'topic' ? activeSection?.title : undefined}
          maxWidth="max-w-none"
          fullHeight
          onClose={() => setMobileResourcesOpen(false)}
        >
          {resources}
        </Dialog>
      )}
      <RoadmapAttachmentsModal
        open={attachmentsOpen}
        onClose={() => setAttachmentsOpen(false)}
        roadmapId={roadmap.id}
        roadmapTitle={roadmap.title}
        isOwner={roadmap.isOwner}
        initialAttachments={attachmentList}
        onAttachmentsChange={setAttachmentList}
        onOpenFile={(file) => {
          setAttachmentsOpen(false);
          setAttachment(file);
          if (view === 'study') {
            setTheaterMode(false);
            setStudyBoxes((prev) => ({ ...prev, docs: true }));
          } else {
            openPanel('attachment');
          }
        }}
      />
    </div>
  );
}
