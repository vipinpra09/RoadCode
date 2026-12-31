import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  ListVideo,
  Loader2,
  Pause,
  Play,
  Plus,
  Search,
  ShieldCheck,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  X,
  Youtube,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';
import { cn } from '../../lib/utils';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeSearchUrl,
  buildYouTubeWatchUrl,
  formatPlaybackDuration,
  parseYouTubeUrl,
  type ParsedYouTubeResource,
} from '../../lib/youtube';
import type { RoadmapFull } from '../../pages/RoadmapDetailPage';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Input, Label, Select } from '../ui/input';
import { YouTubeZunoChatPanel } from './YouTubeZunoChatPanel';
import {
  useYouTubePlaybackTracker,
  type ActiveYouTubePreview,
} from './youtube/useYouTubePlaybackTracker';

export interface YouTubeRoadmapResource {
  id: string;
  title: string;
  url: string | null;
  type: string;
}

export interface YouTubeRoadmapTopicOption {
  id: string;
  title: string;
}

export interface YouTubeExternalSelection {
  url: string;
  title?: string;
  nonce: number;
}

interface YouTubeLearningSectionProps {
  roadmapId: string;
  roadmapTitle: string;
  isOwner?: boolean;
  trackStudyTime?: boolean;
  enableAiChat?: boolean;
  topicTitles?: string[];
  topics?: YouTubeRoadmapTopicOption[];
  resources?: YouTubeRoadmapResource[];
  externalSelection?: YouTubeExternalSelection | null;
  compact?: boolean;
  inResourcePanel?: boolean;
  showVideoTools?: boolean;
  autoSelectFirstSaved?: boolean;
  studyStudio?: boolean;
  playerHeightPx?: number;
  playerMaxWidthCss?: string;
  onQuickAskAi?: (prompt: string) => void;
  initialTopicId?: string;
  onClosePreview?: () => void;
  playlistContainer?: HTMLElement | null;
  aiContainer?: HTMLElement | null;
}

type ActivePreview = ActiveYouTubePreview;

interface YouTubePlaylistVideoItem {
  videoId: string;
  title: string;
  durationText?: string;
  author?: string;
  thumbnailUrl: string;
  position: number;
}

interface YouTubePlaylistDetails {
  playlistId: string;
  title?: string;
  author?: string;
  source: 'api' | 'page' | 'feed';
  items: YouTubePlaylistVideoItem[];
  truncated: boolean;
}

export function YouTubeLearningSection({
  roadmapId,
  roadmapTitle,
  isOwner = false,
  trackStudyTime = true,
  enableAiChat = true,
  topicTitles = [],
  topics = [],
  resources = [],
  externalSelection = null,
  compact = false,
  inResourcePanel = false,
  showVideoTools = false,
  autoSelectFirstSaved = false,
  studyStudio = false,
  playerHeightPx,
  playerMaxWidthCss,
  onQuickAskAi,
  initialTopicId,
  onClosePreview,
  playlistContainer = null,
  aiContainer = null,
}: YouTubeLearningSectionProps) {
  const { toast } = useToast();
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const toolbarMenuRef = useRef<HTMLDivElement | null>(null);
  const lastHandledNonceRef = useRef<number | null>(null);
  const didAutoSelectRef = useRef(false);
  const defaultQuery = `${roadmapTitle} tutorial`;
  const [searchQuery, setSearchQuery] = useState(defaultQuery);
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [quickPlaylistUrl, setQuickPlaylistUrl] = useState('');
  const [quickPlaylistError, setQuickPlaylistError] = useState<string | null>(null);
  const [isAddingQuickPlaylist, setIsAddingQuickPlaylist] = useState(false);
  const [activePreview, setActivePreview] = useState<ActivePreview | null>(null);
  const [isPlayerLoaded, setIsPlayerLoaded] = useState(false);
  const [embedReady, setEmbedReady] = useState(false);
  const [embedError, setEmbedError] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'playlist' | 'saved'>('saved');

  useEffect(() => {
    if (!toolsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!toolbarMenuRef.current?.contains(event.target as Node)) {
        setToolsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setToolsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [toolsOpen]);

  const activePlaylistId = activePreview?.parsed.playlistId ?? null;
  const playlistQuery = useQuery({
    queryKey: ['youtube-playlist', activePlaylistId],
    queryFn: ({ signal }) =>
      apiRequest<YouTubePlaylistDetails>(`/youtube/playlist/${activePlaylistId}`, { signal }),
    enabled: Boolean(activePlaylistId),
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
  const playlistItems = useMemo(
    () => playlistQuery.data?.items ?? [],
    [playlistQuery.data?.items],
  );

  useEffect(() => {
    if (activePlaylistId) {
      setSidebarTab('playlist');
    } else {
      setSidebarTab('saved');
    }
  }, [activePlaylistId]);

  const {
    trackingEnabled,
    setTrackingEnabled,
    selectedTopicId,
    setSelectedTopicId,
    isPlaying,
    setIsPlaying,
    sessionSeconds,
    unsyncedSeconds,
    totalUnsyncedSeconds,
    unsyncedSecondsRef,
    savedMinutes,
    isSavingTime,
    storageUnavailable,
    iframeRef,
    flushStudyTime,
    handleIframeLoad,
    trackedEmbedUrl,
  } = useYouTubePlaybackTracker({
    roadmapId,
    roadmapTitle,
    isOwner,
    trackStudyTime,
    isPlayerLoaded,
    activePreview,
    initialTopicId,
  });

  const suggestions = useMemo(() => {
    const unique = new Set<string>();
    const items: string[] = [];
    for (const raw of topicTitles) {
      const title = raw.trim();
      if (!title) continue;
      const key = title.toLowerCase();
      if (unique.has(key)) continue;
      unique.add(key);
      items.push(title);
      if (items.length >= 6) break;
    }
    return items;
  }, [topicTitles]);

  const savedVideos = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; title: string; parsed: ParsedYouTubeResource }> = [];
    for (const res of resources) {
      if (!res.url) continue;
      const parsed = parseYouTubeUrl(res.url);
      if (!parsed) continue;
      if (seen.has(parsed.canonicalWatchUrl)) continue;
      seen.add(parsed.canonicalWatchUrl);
      list.push({
        id: res.id,
        title: res.title || (parsed.kind === 'playlist' ? 'YouTube Playlist' : 'YouTube Video'),
        parsed,
      });
    }
    return list;
  }, [resources]);

  const saveResourceMutation = useMutation({
    mutationFn: (preview: ActivePreview) =>
      apiRequest<YouTubeRoadmapResource & { description?: string; verified?: boolean }>(
        '/resources',
        {
          method: 'POST',
          body: JSON.stringify({
            title: preview.title,
            url: preview.parsed.canonicalWatchUrl,
            type: 'YOUTUBE',
            visibility: 'PRIVATE',
            roadmapId,
            description:
              preview.parsed.kind === 'playlist'
                ? 'Saved YouTube learning playlist'
                : 'Saved YouTube learning video',
          }),
        },
      ),
    onSuccess: (created, preview) => {
      toast({ variant: 'success', title: 'Saved to roadmap resources' });
      setActivePreview((curr) =>
        curr && curr.parsed.canonicalWatchUrl === preview.parsed.canonicalWatchUrl
          ? { ...curr, isSaved: true }
          : curr,
      );
      queryClient.setQueryData<RoadmapFull>(['roadmap', roadmapId], (current) => {
        if (!current) return current;
        const existing = current.resources || [];
        if (existing.some((r) => r.id === created.id)) return current;
        return {
          ...current,
          resources: [
            {
              id: created.id,
              title: created.title,
              url: created.url,
              type: created.type,
              description: created.description ?? '',
              verified: Boolean(created.verified),
            },
            ...existing,
          ],
        };
      });
      queryClient.invalidateQueries({ queryKey: ['resources'], refetchType: 'none' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save video',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim() || defaultQuery;
    const url = buildYouTubeSearchUrl(trimmed);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleLoadUrlSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setUrlError('Paste a YouTube video or playlist URL to preview it.');
      return;
    }

    const parsed = parseYouTubeUrl(trimmed);
    if (!parsed) {
      setUrlError(
        'Enter a valid YouTube video or playlist URL (youtube.com/watch?v=..., youtu.be/..., shorts, live, or playlist?list=...).',
      );
      return;
    }

    const alreadySaved = savedVideos.some(
      (item) => item.parsed.canonicalWatchUrl === parsed.canonicalWatchUrl,
    );
    if (unsyncedSecondsRef.current >= 30) {
      void flushStudyTime(1, false);
    }
    setUrlError(null);
    setIsPlayerLoaded(false);
    setIsPlaying(false);
    setActivePreview({
      title:
        parsed.kind === 'playlist'
          ? `${roadmapTitle} — Playlist`
          : `${roadmapTitle} — Video`,
      parsed,
      isSaved: alreadySaved,
    });
  };

  const handleQuickAddPlaylist = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickPlaylistUrl.trim();
    if (!trimmed) {
      setQuickPlaylistError('Paste a YouTube playlist or video link.');
      return;
    }

    const parsed = parseYouTubeUrl(trimmed);
    if (!parsed) {
      setQuickPlaylistError('Enter a valid YouTube playlist or video URL.');
      return;
    }

    if (savedVideos.some((v) => v.parsed.canonicalWatchUrl === parsed.canonicalWatchUrl)) {
      setQuickPlaylistError(null);
      setQuickPlaylistUrl('');
      toast({ title: 'Already saved in this roadmap' });
      setSidebarTab('saved');
      return;
    }

    setQuickPlaylistError(null);
    setIsAddingQuickPlaylist(true);

    let resolvedTitle =
      parsed.kind === 'playlist' ? `${roadmapTitle} Playlist` : `${roadmapTitle} Video`;
    if (parsed.playlistId) {
      try {
        const details = await apiRequest<YouTubePlaylistDetails>(
          `/youtube/playlist/${parsed.playlistId}`,
        );
        if (details.title?.trim()) {
          resolvedTitle = details.title.trim();
        }
      } catch {
        // Fallback to default title if playlist metadata lookup fails
      }
    }

    try {
      await saveResourceMutation.mutateAsync({
        title: resolvedTitle,
        parsed,
        isSaved: false,
      });
      setQuickPlaylistUrl('');
      setSidebarTab('saved');
    } catch (err) {
      setQuickPlaylistError(err instanceof Error ? err.message : 'Could not add playlist right now.');
    } finally {
      setIsAddingQuickPlaylist(false);
    }
  };

  const quickAddPlaylistBar = isOwner ? (
    <form
      onSubmit={(e) => void handleQuickAddPlaylist(e)}
      noValidate
      className="shrink-0 border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-2.5"
    >
      <div className="flex items-center gap-1.5">
        <input
          type="url"
          aria-label="Paste playlist link"
          value={quickPlaylistUrl}
          onChange={(e) => {
            setQuickPlaylistUrl(e.target.value);
            if (quickPlaylistError) setQuickPlaylistError(null);
          }}
          placeholder="Paste playlist link..."
          className={cn(
            'h-8 min-w-0 flex-1 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 text-xs text-[var(--rc-text)] placeholder:text-[var(--rc-placeholder)] focus:border-[var(--rc-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--rc-primary)]',
            quickPlaylistError && 'border-[var(--rc-error)] focus:border-[var(--rc-error)]',
          )}
        />
        <button
          type="submit"
          disabled={isAddingQuickPlaylist || saveResourceMutation.isPending}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[var(--rc-button)] px-2.5 text-xs font-semibold text-[var(--rc-button-text)] transition hover:bg-[var(--rc-button-hover)] disabled:opacity-50"
        >
          {isAddingQuickPlaylist ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Add Playlist</span>
        </button>
      </div>
      {quickPlaylistError && (
        <p role="alert" className="mt-1 text-[11px] font-medium text-[var(--rc-danger-text)]">
          {quickPlaylistError}
        </p>
      )}
    </form>
  ) : null;

  const activeSavedIndex = useMemo(() => {
    if (!activePreview) return -1;
    return savedVideos.findIndex(
      (item) => item.parsed.canonicalWatchUrl === activePreview.parsed.canonicalWatchUrl,
    );
  }, [activePreview, savedVideos]);

  const activePlaylistIndex = useMemo(() => {
    if (!activePreview?.parsed.videoId || playlistItems.length === 0) return -1;
    return playlistItems.findIndex((item) => item.videoId === activePreview.parsed.videoId);
  }, [activePreview?.parsed.videoId, playlistItems]);

  const showPlaylistTab = Boolean(activePlaylistId);
  const activeTab: 'playlist' | 'saved' =
    showPlaylistTab && (sidebarTab === 'playlist' || savedVideos.length === 0)
      ? 'playlist'
      : 'saved';
  const showPlaylistSidebar = savedVideos.length > 0 || showPlaylistTab;

  const handleSelectSaved = (
    item: {
      title: string;
      parsed: ParsedYouTubeResource;
    },
    autoLoad = false,
  ) => {
    if (unsyncedSecondsRef.current >= 30) {
      void flushStudyTime(1, false);
    }
    setUrlError(null);
    setIsPlayerLoaded(autoLoad);
    setIsPlaying(false);
    setSidebarTab(item.parsed.playlistId ? 'playlist' : 'saved');
    setActivePreview({
      title: item.title,
      parsed: item.parsed,
      isSaved: true,
    });
  };

  const handleSelectPlaylistVideo = (item: YouTubePlaylistVideoItem) => {
    if (!activePlaylistId) return;
    const embedUrl = buildYouTubeEmbedUrl(item.videoId, activePlaylistId);
    const canonicalWatchUrl = buildYouTubeWatchUrl(item.videoId, activePlaylistId);
    if (!embedUrl || !canonicalWatchUrl) return;

    if (unsyncedSecondsRef.current >= 30) {
      void flushStudyTime(1, false);
    }
    setUrlError(null);
    setIsPlaying(false);
    setIsPlayerLoaded(true);
    setSidebarTab('playlist');
    setActivePreview({
      title: item.title,
      parsed: {
        kind: 'video',
        videoId: item.videoId,
        playlistId: activePlaylistId,
        canonicalWatchUrl,
        embedUrl,
        sourceUrl: canonicalWatchUrl,
      },
      isSaved: true,
    });
  };

  const handleStepSaved = (delta: -1 | 1) => {
    if (savedVideos.length === 0) return;
    const nextIndex =
      activeSavedIndex === -1
        ? 0
        : (activeSavedIndex + delta + savedVideos.length) % savedVideos.length;
    handleSelectSaved(savedVideos[nextIndex], isPlayerLoaded);
  };

  const handleStepPlaylist = (delta: -1 | 1) => {
    if (playlistItems.length === 0) return;
    const nextIndex =
      activePlaylistIndex === -1
        ? 0
        : (activePlaylistIndex + delta + playlistItems.length) % playlistItems.length;
    handleSelectPlaylistVideo(playlistItems[nextIndex]);
  };

  const handleUnloadPlayer = () => {
    setEmbedReady(false);
    setEmbedError(false);
    setIsPlaying(false);
    setIsPlayerLoaded(false);
    if (unsyncedSecondsRef.current >= 30) {
      void flushStudyTime(1, false);
    }
  };

  const handleClearPreview = () => {
    handleUnloadPlayer();
    setActivePreview(null);
    onClosePreview?.();
  };

  const handleCopyLink = async () => {
    if (!activePreview) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(activePreview.parsed.canonicalWatchUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1600);
    } catch {
      toast({ variant: 'error', title: 'Could not copy link', description: `Copy this link manually: ${activePreview.parsed.canonicalWatchUrl}` });
    }
  };

  const dispatchQuickAsk = (prompt: string) => {
    onQuickAskAi?.(prompt);
    window.dispatchEvent(new CustomEvent('roadcode:zuno-ask', { detail: { prompt } }));
  };

  useEffect(() => {
    if (!externalSelection) return;
    if (lastHandledNonceRef.current === externalSelection.nonce) return;
    lastHandledNonceRef.current = externalSelection.nonce;

    const parsed = parseYouTubeUrl(externalSelection.url);
    if (!parsed) return;

    if (unsyncedSecondsRef.current >= 30) {
      void flushStudyTime(1, false);
    }

    const alreadySaved = savedVideos.some(
      (item) => item.parsed.canonicalWatchUrl === parsed.canonicalWatchUrl,
    );
    setUrlError(null);
    setUrlInput(parsed.canonicalWatchUrl);
    setEmbedReady(false);
    setEmbedError(false);
    setIsPlaying(false);
    setActivePreview({
      title:
        externalSelection.title?.trim() ||
        (parsed.kind === 'playlist'
          ? `${roadmapTitle} — Playlist`
          : `${roadmapTitle} — Video`),
      parsed,
      isSaved: alreadySaved,
    });
    setIsPlayerLoaded(true);

    if (!inResourcePanel && !studyStudio) {
      requestAnimationFrame(() => sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    }
  }, [externalSelection, flushStudyTime, roadmapTitle, savedVideos, inResourcePanel, studyStudio]);

  useEffect(() => {
    if (!autoSelectFirstSaved || didAutoSelectRef.current) return;
    if (externalSelection || activePreview || savedVideos.length === 0) return;
    didAutoSelectRef.current = true;
    const first = savedVideos[0];
    setUrlError(null);
    setIsPlayerLoaded(false);
    setIsPlaying(false);
    setSidebarTab(first.parsed.playlistId ? 'playlist' : 'saved');
    setActivePreview({
      title: first.title,
      parsed: first.parsed,
      isSaved: true,
    });
  }, [autoSelectFirstSaved, externalSelection, activePreview, savedVideos, setIsPlaying]);

  const stageWidthStyle =
    studyStudio && playerMaxWidthCss && !playerHeightPx
      ? { maxWidth: playerMaxWidthCss }
      : undefined;

  const canStep =
    (activeTab === 'playlist' && playlistItems.length > 1) ||
    (activeTab === 'saved' && savedVideos.length > 1);

  return (
    <Card
      ref={sectionRef}
      id="roadmap-videos-section"
      className={cn(
        'scroll-mt-24',
        studyStudio ? 'overflow-visible' : 'overflow-hidden',
        compact
          ? 'border-0 shadow-none bg-transparent dark:bg-transparent'
          : 'border-[var(--rc-border)]',
      )}
    >
      <CardContent className={cn(compact ? 'p-0' : 'p-5 sm:p-7 space-y-6')}>
        {/* Section Header */}
        {!compact && (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] text-red-600 dark:text-red-400">
                <Youtube className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-xl font-bold text-[var(--rc-text)]">
                    Learn with YouTube
                  </h3>
                  <Badge variant="slate" className="gap-1">
                    <ShieldCheck className="h-3 w-3 text-[var(--rc-success)]" />
                    Privacy-Enhanced
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-[var(--rc-text-secondary)]">
                  Search official YouTube tutorials or paste any video/playlist link to watch on
                  demand without leaving your roadmap.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Compact Single-Row Study Studio Toolbar */}
        {studyStudio && (
          <div ref={toolbarMenuRef} className="relative mx-auto w-full" style={stageWidthStyle}>
            <div className="flex flex-col gap-1.5 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-1.5 sm:flex-row sm:items-center sm:gap-2">
              <form
                onSubmit={handleSearchSubmit}
                className="flex min-w-0 flex-1 items-center gap-1.5"
              >
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--rc-placeholder)]"
                    aria-hidden="true"
                  />
                  <input
                    id="yt-search-input"
                    type="search"
                    aria-label="Search YouTube Tutorials"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Search ${roadmapTitle} tutorials…`}
                    className="h-8 w-full min-w-0 rounded-lg border border-transparent bg-[var(--rc-bg-secondary)] pl-8 pr-2 text-xs text-[var(--rc-text)] placeholder:text-[var(--rc-placeholder)] transition-colors focus:border-[var(--rc-primary)] focus:bg-[var(--rc-surface)] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  aria-label="Search YouTube"
                  title="Open YouTube search in a new tab"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2.5 text-xs font-medium text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[var(--rc-danger-text)]" aria-hidden="true" />
                  <span className="hidden xl:inline">Search</span>
                </button>
              </form>

              <span className="hidden h-5 w-px shrink-0 bg-[var(--rc-border)] sm:block" aria-hidden="true" />

              <form
                onSubmit={handleLoadUrlSubmit}
                noValidate
                className="flex min-w-0 flex-[1.2] items-center gap-1.5"
              >
                <div className="relative min-w-0 flex-1">
                  <Link2
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--rc-placeholder)]"
                    aria-hidden="true"
                  />
                  <input
                    id="yt-url-input"
                    type="url"
                    aria-label="Paste Video or Playlist URL"
                    value={urlInput}
                    onChange={(e) => {
                      setUrlInput(e.target.value);
                      if (urlError) setUrlError(null);
                    }}
                    placeholder="Paste YouTube video or playlist URL…"
                    aria-invalid={Boolean(urlError)}
                    aria-describedby={urlError ? 'yt-url-error' : undefined}
                    className={cn(
                      'h-8 w-full min-w-0 rounded-lg border border-transparent bg-[var(--rc-bg-secondary)] pl-8 pr-2 text-xs text-[var(--rc-text)] placeholder:text-[var(--rc-placeholder)] transition-colors focus:border-[var(--rc-primary)] focus:bg-[var(--rc-surface)] focus:outline-none',
                      urlError && 'border-[var(--rc-error)] focus:border-[var(--rc-error)]',
                    )}
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[var(--rc-button)] px-3 text-xs font-semibold text-[var(--rc-button-text)] transition-colors hover:bg-[var(--rc-button-hover)]"
                >
                  <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>Load</span>
                </button>
                <button
                  type="button"
                  onClick={() => setToolsOpen((prev) => !prev)}
                  aria-expanded={toolsOpen}
                  aria-label="Video options and topic suggestions"
                  title="Topics & options"
                  className={cn(
                    'inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-xs font-medium transition-colors',
                    toolsOpen
                      ? 'border-[var(--rc-primary)] bg-[var(--rc-wash)] text-[var(--rc-primary)]'
                      : 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <ChevronDown
                    className={cn('h-3 w-3 transition-transform', toolsOpen && 'rotate-180')}
                    aria-hidden="true"
                  />
                </button>
              </form>
            </div>

            {urlError && (
              <p
                id="yt-url-error"
                role="alert"
                className="mt-1.5 px-1 text-xs font-medium text-[var(--rc-danger-text)]"
              >
                {urlError}
              </p>
            )}

            {toolsOpen && (
              <div
                role="region"
                aria-label="Video options"
                className="mt-1.5 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-3 shadow-elevated sm:absolute sm:right-0 sm:z-30 sm:w-[min(28rem,100%)]"
              >
                {suggestions.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-[var(--rc-text-secondary)]">
                      Quick search topics
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.map((topic) => {
                        const value = `${roadmapTitle} ${topic} tutorial`;
                        return (
                          <button
                            key={topic}
                            type="button"
                            onClick={() => {
                              setSearchQuery(value);
                              setToolsOpen(false);
                            }}
                            className="max-w-[200px] truncate rounded-full border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2.5 py-1 text-[11px] font-medium text-[var(--rc-text)] transition-colors hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-primary)]"
                          >
                            {topic}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activePreview && (
                  <div
                    className={cn(
                      'flex flex-wrap items-center gap-1.5',
                      suggestions.length > 0 && 'mt-3 border-t border-[var(--rc-border)] pt-2.5',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => void handleCopyLink()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2.5 text-xs font-medium text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[var(--rc-success)]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy link
                        </>
                      )}
                    </button>
                    {isPlayerLoaded && (
                      <button
                        type="button"
                        onClick={() => {
                          handleUnloadPlayer();
                          setToolsOpen(false);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2.5 text-xs font-medium text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
                      >
                        Unload player
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        handleClearPreview();
                        setToolsOpen(false);
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2.5 text-xs font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-danger-bg)] hover:text-[var(--rc-danger-text)]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Clear player
                    </button>
                  </div>
                )}

                <p className="mt-2.5 flex items-center gap-1.5 border-t border-[var(--rc-border)] pt-2 text-[11px] text-[var(--rc-text-secondary)]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--rc-success)]" aria-hidden="true" />
                  <span>
                    Uses privacy-enhanced <span className="font-mono">youtube-nocookie.com</span> embeds on demand.
                  </span>
                </p>
              </div>
            )}
          </div>
        )}

        {/* Search + Paste URL Grid (non-Study Studio views) */}
        {!studyStudio && (!compact || showVideoTools) && (
        <div className={cn('grid gap-4', !inResourcePanel && 'lg:grid-cols-2', inResourcePanel && 'mb-3')}>
          {/* Search YouTube Panel */}
          <form
            onSubmit={handleSearchSubmit}
            className={cn(
              'flex flex-col justify-between rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)]',
              compact ? 'p-3' : 'p-4',
            )}
          >
            <div className={cn(compact ? 'space-y-2' : 'space-y-3')}>
              {!compact && (
                <div>
                  <Label htmlFor="yt-search-input" className="mb-1 flex items-center gap-1.5">
                    <Search className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                    Search YouTube Tutorials
                  </Label>
                  <p className="text-xs text-[var(--rc-text-secondary)]">
                    Opens an official YouTube search results page in a new tab.
                  </p>
                </div>
              )}

              <div className={cn("flex flex-col gap-2", !inResourcePanel && "sm:flex-row")}>
                <Input
                  id="yt-search-input"
                  type="search"
                  aria-label={compact ? 'Search YouTube Tutorials' : undefined}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search "${roadmapTitle}" tutorials...`}
                  className={cn('flex-1', compact && 'h-8 text-xs')}
                />
                <Button
                  type="submit"
                  size={compact ? 'sm' : 'md'}
                  className="bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:text-white dark:hover:bg-red-500 sm:shrink-0"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Search YouTube
                </Button>
              </div>
            </div>

            {(!compact || studyStudio) && suggestions.length > 0 && (
              <div className={cn('flex flex-wrap items-center gap-1.5', studyStudio ? 'mt-2' : 'mt-3.5')}>
                <span className="mr-1 text-[11px] font-medium text-[var(--rc-text-secondary)]">
                  Topics:
                </span>
                {suggestions.map((topic) => {
                  const value = `${roadmapTitle} ${topic} tutorial`;
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setSearchQuery(value)}
                      className="max-w-[180px] truncate rounded-full border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--rc-text-secondary)] transition-colors hover:border-red-400 hover:text-[var(--rc-danger-text)]"
                    >
                      {topic}
                    </button>
                  );
                })}
              </div>
            )}
          </form>

          {/* Paste Video or Playlist URL Panel */}
          <form
            onSubmit={handleLoadUrlSubmit}
            noValidate
            className={cn(
              'flex flex-col justify-between rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)]',
              compact ? 'p-3' : 'p-4',
            )}
          >
            <div className={cn(compact ? 'space-y-2' : 'space-y-3')}>
              {!compact && (
                <div>
                  <Label htmlFor="yt-url-input" className="mb-1 flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 text-[var(--rc-primary)]" />
                    Paste Video or Playlist URL
                  </Label>
                  <p className="text-xs text-[var(--rc-text-secondary)]">
                    Validates the ID locally and plays via youtube-nocookie.com only when requested.
                  </p>
                </div>
              )}

              <div className={cn("flex flex-col gap-2", !inResourcePanel && "sm:flex-row")}>
                <Input
                  id="yt-url-input"
                  type="url"
                  aria-label={compact ? 'Paste Video or Playlist URL' : undefined}
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (urlError) setUrlError(null);
                  }}
                  placeholder="https://www.youtube.com/watch?v=... or playlist link"
                  aria-invalid={Boolean(urlError)}
                  aria-describedby={urlError ? 'yt-url-error' : undefined}
                  className={cn(
                    'flex-1',
                    compact && 'h-8 text-xs',
                    urlError && 'border-[var(--rc-error)] focus:border-[var(--rc-error)] focus:ring-[var(--rc-error)]',
                  )}
                />
                <Button
                  type="submit"
                  variant="primary"
                  size={compact ? 'sm' : 'md'}
                  className="sm:shrink-0"
                >
                  <Play className="h-3.5 w-3.5" />
                  Load Preview
                </Button>
              </div>

              {urlError && (
                <p
                  id="yt-url-error"
                  role="alert"
                  className="text-xs font-medium text-[var(--rc-danger-text)]"
                >
                  {urlError}
                </p>
              )}
            </div>

            {!compact && (
              <p className="mt-3 text-[11px] text-[var(--rc-text-secondary)]">
                Supports standard watch links, <span className="font-mono">youtu.be</span>, Shorts,
                Live streams, embed links, and playlists.
              </p>
            )}
          </form>
        </div>
        )}

        {showVideoTools && !savedVideos.length && !activePreview && !studyStudio && (
          <p className="text-sm text-[var(--rc-text-secondary)]">No videos are attached to this roadmap yet.</p>
        )}
        {studyStudio && !activePreview && (
          <div
            style={
              playerHeightPx
                ? { height: `${playerHeightPx}px` }
                : stageWidthStyle
            }
            className={cn(
              'relative mx-auto mt-2.5 flex w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest-deep)] px-6 text-center text-[#edf4ec]',
              !playerHeightPx && 'aspect-video',
            )}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] text-[var(--rc-mint)]">
              <Youtube className="h-7 w-7" aria-hidden="true" />
            </div>
            <div className="max-w-md space-y-1">
              <p className="text-base font-bold text-[#edf4ec]">
                Ready to watch &amp; learn
              </p>
              <p className="text-xs leading-relaxed text-[var(--rc-forest-muted)]">
                Paste a YouTube video or playlist URL above, search tutorials, or pick a saved lesson from the Playlist panel.
              </p>
            </div>
          </div>
        )}
        {/* Saved YouTube Resources from Roadmap (shown as grid until player opens) */}
        {savedVideos.length > 0 && !activePreview && !(studyStudio && playlistContainer) && (
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--rc-text-secondary)]">
              Attached Roadmap Videos ({savedVideos.length})
            </p>
            <div className={cn("grid gap-2.5", !inResourcePanel && "sm:grid-cols-2 lg:grid-cols-3")}>
              {savedVideos.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-3 transition-colors hover:border-[var(--rc-primary)]"
                >
                  <button
                    type="button"
                    onClick={() => handleSelectSaved(item)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--rc-danger-bg)] text-red-600 dark:text-red-400">
                      {item.parsed.kind === 'playlist' ? (
                        <ListVideo className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Play className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-[var(--rc-text)]">
                        {item.title}
                      </span>
                      <span className="block text-[11px] capitalize text-[var(--rc-text-secondary)]">
                        {item.parsed.kind}
                      </span>
                    </span>
                  </button>
                  <a
                    href={item.parsed.canonicalWatchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Watch ${item.title} on YouTube`}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Lazy-Loaded Official YouTube Embed Area (+ Side Playlist & Zuno AI) */}
        {activePreview && (
          <div className={cn('grid grid-cols-1 items-stretch gap-3', !inResourcePanel && 'lg:grid-cols-12', studyStudio && 'mt-2.5')}>
          <div
            style={studyStudio ? stageWidthStyle : undefined}
            className={cn(
              'mx-auto flex w-full flex-col',
              studyStudio
                ? 'bg-transparent'
                : compact
                  ? 'overflow-hidden rounded-none border-0 bg-[var(--rc-surface)]'
                  : 'overflow-hidden rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-soft',
              !inResourcePanel && (playlistContainer || aiContainer ? 'lg:col-span-12' : 'lg:col-span-8'),
            )}
          >
            {/* Player Header Bar (only in non-Study Studio mode — Study Studio puts title/controls cleanly beneath the video) */}
            {!studyStudio && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-4 py-2.5 text-[var(--rc-text)]">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <Badge
                  variant={activePreview.parsed.kind === 'playlist' ? 'blue' : 'red'}
                  className="shrink-0 capitalize"
                >
                  {activePreview.parsed.kind}
                </Badge>
                <p className={cn('text-sm font-semibold', inResourcePanel ? 'min-w-0 break-words' : 'truncate')}>{activePreview.title}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {isOwner && !activePreview.isSaved && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={saveResourceMutation.isPending}
                    onClick={() => saveResourceMutation.mutate(activePreview)}
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Save to Roadmap
                  </Button>
                )}
                <button
                  type="button"
                  onClick={handleClearPreview}
                  aria-label="Close YouTube preview"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            )}

            {/* Facade Placeholder vs Mounted Official IFrame */}
            <div
              style={studyStudio && playerHeightPx ? { height: `${playerHeightPx}px` } : undefined}
              className={cn(
                'relative flex w-full items-center justify-center overflow-hidden bg-[var(--rc-forest-deep)]',
                studyStudio && 'rounded-xl border border-[var(--rc-border)] shadow-soft',
                !(studyStudio && playerHeightPx) && 'aspect-video',
              )}
            >
              {isPlayerLoaded ? (
                <>
                {(inResourcePanel || studyStudio) && !embedReady && !embedError && (
                  <span role="status" className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg bg-[#10251e]/90 px-2.5 py-1 text-xs font-medium text-[#edf4ec]">Loading video…</span>
                )}
                {(inResourcePanel || studyStudio) && embedError && (
                  <p role="alert" className="absolute inset-x-3 top-3 z-10 rounded-lg bg-[var(--rc-danger-button)] p-2.5 text-xs text-[#fffdf8]">The embedded video could not load. Use the YouTube link below.</p>
                )}
                <iframe
                  ref={iframeRef}
                  src={trackedEmbedUrl ?? activePreview.parsed.embedUrl}
                  title={activePreview.title}
                  onLoad={() => {
                    setEmbedReady(true);
                    handleIframeLoad();
                  }}
                  onError={() => setEmbedError(true)}
                  className="h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  loading="lazy"
                />
                </>
              ) : inResourcePanel ? (
                <div className="flex h-full items-center justify-center p-2">
                  <Button type="button" onClick={() => setIsPlayerLoaded(true)}><Play size={16} /> Load player</Button>
                </div>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--rc-forest-deep)] px-4 py-3 text-center text-[#edf4ec] sm:gap-3.5 sm:px-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-red-400/40 bg-red-500/15 text-red-300 shadow-lg sm:h-14 sm:w-14">
                    {activePreview.parsed.kind === 'playlist' ? (
                      <ListVideo className="h-5 w-5 sm:h-7 sm:w-7" aria-hidden="true" />
                    ) : (
                      <Play className="h-5 w-5 fill-current sm:h-7 sm:w-7" aria-hidden="true" />
                    )}
                  </div>
                  <div className="max-w-md space-y-1">
                    <p className="text-sm font-bold text-[#edf4ec] sm:text-base">
                      Ready to load {activePreview.parsed.kind} player
                    </p>
                    <p className="hidden text-xs leading-relaxed text-[var(--rc-forest-muted)] sm:block">
                      Nothing is fetched from YouTube until you click below. Embeds use{' '}
                      <span className="font-mono text-[var(--rc-mint)]">youtube-nocookie.com</span>.
                    </p>
                    <p className="hidden font-mono text-[11px] text-[var(--rc-forest-muted)] sm:block">
                      {activePreview.parsed.videoId
                        ? `Video ID: ${activePreview.parsed.videoId}`
                        : `Playlist ID: ${activePreview.parsed.playlistId}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      onClick={() => setIsPlayerLoaded(true)}
                      className="h-8 bg-red-600 px-3 text-xs text-white hover:bg-red-500 dark:bg-red-600 dark:text-white dark:hover:bg-red-500 sm:h-10 sm:px-4 sm:text-sm"
                    >
                      <Play className="h-3.5 w-3.5 fill-current sm:h-4 sm:w-4" />
                      Load Player
                    </Button>
                    <a
                      href={activePreview.parsed.canonicalWatchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] px-3 text-xs font-semibold text-[#edf4ec] transition-colors hover:bg-[#193b2f] sm:h-10 sm:gap-2 sm:px-4 sm:text-sm"
                    >
                      <ExternalLink className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      Watch on YouTube
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Clean metadata + controls strip beneath the video (Study Studio) */}
            {studyStudio ? (
              <div className="mt-2 space-y-2">
                {/* Row 1: Title, Prev/Next, Study Timer, Topic Selector */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--rc-wash)] text-[var(--rc-primary)]"
                      aria-hidden="true"
                    >
                      {activePreview.parsed.kind === 'playlist' ? (
                        <ListVideo className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3 w-3 fill-current" />
                      )}
                    </span>
                    <p
                      title={activePreview.title}
                      className="truncate font-display text-sm font-bold text-[var(--rc-text)] sm:text-[15px]"
                    >
                      {activePreview.title}
                    </p>
                    {isOwner && !activePreview.isSaved && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        loading={saveResourceMutation.isPending}
                        onClick={() => saveResourceMutation.mutate(activePreview)}
                        className="h-7 shrink-0 px-2 text-[11px]"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        Save
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {canStep && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            activeTab === 'playlist' ? handleStepPlaylist(-1) : handleStepSaved(-1)
                          }
                          aria-label="Previous video in player"
                          title="Previous video"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
                        >
                          <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            activeTab === 'playlist' ? handleStepPlaylist(1) : handleStepSaved(1)
                          }
                          aria-label="Next video in player"
                          title="Next video"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
                        >
                          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    {trackStudyTime && (
                      <button
                        type="button"
                        onClick={() => setTrackingEnabled((v) => !v)}
                        aria-pressed={trackingEnabled}
                        title="Toggle automatic study time tracking"
                        className={cn(
                          'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition-colors',
                          trackingEnabled
                            ? isPlaying
                              ? 'border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]'
                              : 'border-[var(--rc-border)] bg-[var(--rc-wash)] text-[var(--rc-primary)]'
                            : 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)]',
                        )}
                      >
                        {trackingEnabled ? (
                          isPlaying ? (
                            <Clock className="h-3 w-3 animate-pulse" aria-hidden="true" />
                          ) : (
                            <Pause className="h-3 w-3" aria-hidden="true" />
                          )
                        ) : (
                          <Clock className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span className="tabular-nums">
                          {trackingEnabled
                            ? isPlaying
                              ? `Counting ${formatPlaybackDuration(sessionSeconds)}`
                              : sessionSeconds > 0
                                ? `Paused ${formatPlaybackDuration(sessionSeconds)}`
                                : 'Track time'
                            : 'Tracking off'}
                        </span>
                      </button>
                    )}

                    {trackStudyTime && trackingEnabled && <span className="text-[11px] text-[var(--rc-text-secondary)]">Tracking pauses when this tab is hidden.</span>}
                    {trackStudyTime && storageUnavailable && <span role="alert" className="text-[11px] text-[var(--rc-danger-text)]">Study time cannot be saved: browser storage is unavailable.</span>}

                    {trackStudyTime && savedMinutes > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--rc-success-text)]">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {formatPlaybackDuration(Math.round(savedMinutes * 60))}
                      </span>
                    )}

                    {trackStudyTime && trackingEnabled && Math.max(unsyncedSeconds, totalUnsyncedSeconds) >= 30 && (
                      <button
                        type="button"
                        disabled={isSavingTime}
                        onClick={() => void flushStudyTime(1, false)}
                        className="h-7 rounded-lg border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-2 text-[11px] font-semibold text-[var(--rc-success-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        {isSavingTime ? 'Saving…' : 'Save'}
                      </button>
                    )}

                    {trackStudyTime && isOwner && topics.length > 0 && trackingEnabled && (
                      <Select
                        id="yt-topic-select"
                        aria-label="Topic for study time"
                        value={selectedTopicId}
                        onChange={(e) => setSelectedTopicId(e.target.value)}
                        className="h-7 w-auto max-w-[170px] rounded-lg px-2 py-0 text-[11px]"
                      >
                        <option value="">General roadmap</option>
                        {topics.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                      </Select>
                    )}
                  </div>
                </div>

                {/* Row 2: Contextual AI actions + quiet external link */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rc-border)] pt-2">
                  {enableAiChat ? (
                    <div role="group" aria-label="Ask Zuno AI actions" className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--rc-text-secondary)]">
                        <Sparkles className="h-3 w-3 text-[var(--rc-primary)]" aria-hidden="true" />
                        <span className="hidden sm:inline">Ask Zuno:</span>
                      </span>
                      {[
                        {
                          label: 'Summarize',
                          prompt: `Summarize the key ideas of "${activePreview.title}" in clear bullet points.`,
                        },
                        {
                          label: 'Key takeaways',
                          prompt: `List the top 5 practical takeaways to remember from "${activePreview.title}".`,
                        },
                        {
                          label: 'Quiz me',
                          prompt: `Ask me 3 quick practice questions to test my understanding of "${activePreview.title}".`,
                        },
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => dispatchQuickAsk(chip.prompt)}
                          className="h-7 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 text-[11px] font-medium text-[var(--rc-text)] transition-colors hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-primary)]"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[11px] text-[var(--rc-text-secondary)]">
                      Sign in to use Zuno AI study actions.
                    </span>
                  )}

                  <div className="flex items-center gap-1.5">
                    <a
                      href={activePreview.parsed.canonicalWatchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      <span>YouTube</span>
                    </a>
                    {isPlayerLoaded && (
                      <button
                        type="button"
                        onClick={handleUnloadPlayer}
                        className="inline-flex h-7 items-center rounded-lg px-2 text-[11px] font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                      >
                        Unload
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
            <>
            {/* Study Time Tracker & Fallback Footer Bar (non-Study Studio) */}
            {trackStudyTime && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-4 py-2.5 text-xs text-[var(--rc-text)]">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTrackingEnabled((v) => !v)}
                    aria-pressed={trackingEnabled}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                      trackingEnabled
                        ? isPlaying
                          ? 'border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]'
                          : 'border-[var(--rc-border)] bg-[var(--rc-wash)] text-[var(--rc-primary)]'
                        : 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)]',
                    )}
                  >
                    {trackingEnabled ? (
                      isPlaying ? (
                        <Clock className="h-3 w-3 animate-pulse" aria-hidden="true" />
                      ) : (
                        <Pause className="h-3 w-3" aria-hidden="true" />
                      )
                    ) : (
                      <Clock className="h-3 w-3" aria-hidden="true" />
                    )}
                    {trackingEnabled
                      ? isPlaying
                        ? `Counting ${formatPlaybackDuration(sessionSeconds)}`
                        : sessionSeconds > 0
                          ? `Paused ${formatPlaybackDuration(sessionSeconds)}`
                          : 'Auto-track Study Time'
                      : 'Tracking Off'}
                  </button>

                  {trackingEnabled && <span className="text-[11px] text-[var(--rc-text-secondary)]">Tracking pauses when this tab is hidden.</span>}
                  {storageUnavailable && <span role="alert" className="text-[11px] text-[var(--rc-danger-text)]">Study time cannot be saved: browser storage is unavailable.</span>}

                  {savedMinutes > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--rc-success-text)]">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      {formatPlaybackDuration(Math.round(savedMinutes * 60))} logged
                    </span>
                  )}

                  {trackingEnabled && Math.max(unsyncedSeconds, totalUnsyncedSeconds) >= 30 && (
                    <button
                      type="button"
                      disabled={isSavingTime}
                      onClick={() => void flushStudyTime(1, false)}
                      className="rounded-lg border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rc-success-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {isSavingTime ? 'Saving…' : 'Save now'}
                    </button>
                  )}
                </div>

                {isOwner && topics.length > 0 && trackingEnabled && (
                  <div className={cn('flex items-center gap-2', inResourcePanel && 'min-w-0 w-full')}>
                    <label htmlFor="yt-topic-select" className="text-[11px] text-[var(--rc-text-secondary)]">
                      Topic:
                    </label>
                    <Select
                      id="yt-topic-select"
                      value={selectedTopicId}
                      onChange={(e) => setSelectedTopicId(e.target.value)}
                      className={cn('h-8 w-auto max-w-[200px] px-2.5 py-1 text-xs', inResourcePanel && 'min-w-0 flex-1')}
                    >
                      <option value="">General roadmap time</option>
                      {topics.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </div>
            )}

            {(!compact || inResourcePanel) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-4 py-2.5 text-xs text-[var(--rc-text-secondary)]">
              <p>
                If playback is unavailable due to embedding or age restrictions, open it directly
                on YouTube.
              </p>
              <div className="flex items-center gap-2">
                {isPlayerLoaded && (
                  <button
                    type="button"
                    onClick={handleUnloadPlayer}
                    className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 py-1 font-medium text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
                  >
                    Unload Player
                  </button>
                )}
                <a
                  href={activePreview.parsed.canonicalWatchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--rc-button)] px-2.5 py-1 font-semibold text-[var(--rc-button-text)] transition-colors hover:bg-[var(--rc-button-hover)]"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  Watch on YouTube
                </a>
              </div>
            </div>
            )}
            </>
            )}
          </div>

          {(() => {
            const playlistEl = showPlaylistSidebar ? (
            <aside
              aria-label="Roadmap video playlist"
              className={cn(
                'flex min-h-0 flex-col overflow-hidden bg-[var(--rc-surface)] text-[var(--rc-text)]',
                playlistContainer
                  ? 'h-full flex-1 rounded-none border-0 shadow-none'
                  : 'h-[280px] rounded-xl border border-[var(--rc-border)] shadow-soft lg:h-auto lg:flex-1',
              )}
            >
              <div className="shrink-0 space-y-1.5 border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <ListVideo className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold uppercase tracking-wider text-[var(--rc-text)]">
                        {activeTab === 'playlist'
                          ? playlistQuery.data?.title || 'Playlist'
                          : 'Saved Videos'}
                      </p>
                      <p className="text-[11px] text-[var(--rc-text-secondary)]">
                        {activeTab === 'playlist'
                          ? playlistQuery.isLoading
                            ? 'Loading playlist videos...'
                            : playlistItems.length > 0
                              ? activePlaylistIndex >= 0
                                ? `${activePlaylistIndex + 1} / ${playlistItems.length} videos`
                                : `${playlistItems.length} videos`
                              : 'Playlist unavailable'
                          : activeSavedIndex >= 0
                            ? `${activeSavedIndex + 1} / ${savedVideos.length} videos`
                            : `${savedVideos.length} saved`}
                      </p>
                    </div>
                  </div>

                  {((activeTab === 'playlist' && playlistItems.length > 1) ||
                    (activeTab === 'saved' && savedVideos.length > 1)) && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          activeTab === 'playlist' ? handleStepPlaylist(-1) : handleStepSaved(-1)
                        }
                        aria-label="Previous video"
                        title="Previous video"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
                      >
                        <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          activeTab === 'playlist' ? handleStepPlaylist(1) : handleStepSaved(1)
                        }
                        aria-label="Next video"
                        title="Next video"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
                      >
                        <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                {showPlaylistTab && savedVideos.length > 0 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSidebarTab('playlist')}
                      className={cn(
                        'rounded-md px-2 py-1 text-[11px] font-semibold transition-colors',
                        activeTab === 'playlist'
                          ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                          : 'text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
                      )}
                    >
                      Playlist{playlistItems.length > 0 ? ` (${playlistItems.length})` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSidebarTab('saved')}
                      className={cn(
                        'rounded-md px-2 py-1 text-[11px] font-semibold transition-colors',
                        activeTab === 'saved'
                          ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                          : 'text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
                      )}
                    >
                      Saved ({savedVideos.length})
                    </button>
                  </div>
                )}
              </div>

              {quickAddPlaylistBar}

              {activeTab === 'playlist' ? (
                playlistQuery.isLoading ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-xs text-[var(--rc-text-secondary)]">
                    <Loader2 className="h-5 w-5 animate-spin text-red-500" aria-hidden="true" />
                    <span>Loading videos in this playlist...</span>
                  </div>
                ) : playlistQuery.isError || playlistItems.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 p-5 text-center text-xs text-[var(--rc-text-secondary)]">
                    <AlertCircle className="h-5 w-5 text-[var(--rc-warning)]" aria-hidden="true" />
                    <p>
                      Could not fetch the full video list right now. You can still play the
                      playlist inside the player or open it on YouTube.
                    </p>
                    <a
                      href={`https://www.youtube.com/playlist?list=${activePlaylistId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-1.5 font-semibold text-[var(--rc-text)] hover:bg-[var(--rc-wash)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Open playlist on YouTube
                    </a>
                  </div>
                ) : (
                  <>
                    <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-2">
                      {playlistItems.map((item, idx) => {
                        const isSelected = idx === activePlaylistIndex;
                        const watchUrl =
                          buildYouTubeWatchUrl(item.videoId, activePlaylistId) ||
                          `https://www.youtube.com/watch?v=${item.videoId}`;
                        return (
                          <div
                            key={item.videoId}
                            className={cn(
                              'flex items-center gap-2 rounded-lg p-1.5 transition-colors',
                              isSelected
                                ? 'bg-[var(--rc-wash)] ring-1 ring-[var(--rc-primary)]/40'
                                : 'hover:bg-[var(--rc-bg-secondary)]',
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectPlaylistVideo(item)}
                              aria-current={isSelected ? 'true' : undefined}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              <span
                                className={cn(
                                  'flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold',
                                  isSelected ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]' : 'text-[var(--rc-text-secondary)]',
                                )}
                              >
                                {isSelected ? (
                                  <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                                ) : (
                                  idx + 1
                                )}
                              </span>
                              <img
                                src={item.thumbnailUrl}
                                alt=""
                                loading="lazy"
                                className="h-11 w-20 shrink-0 rounded-md bg-[var(--rc-bg-secondary)] object-cover"
                              />
                              <span className="min-w-0 flex-1">
                                <span
                                  className={cn(
                                    'line-clamp-2 text-[11px] font-semibold leading-snug',
                                    isSelected ? 'text-[var(--rc-primary)]' : 'text-[var(--rc-text)]',
                                  )}
                                >
                                  {item.title}
                                </span>
                                {(item.durationText || item.author) && (
                                  <span className="mt-0.5 block truncate text-[10px] text-[var(--rc-text-secondary)]">
                                    {[item.durationText, item.author].filter(Boolean).join(' · ')}
                                  </span>
                                )}
                              </span>
                            </button>
                            <a
                              href={watchUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Watch ${item.title} on YouTube`}
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          </div>
                        );
                      })}
                    </div>
                    {playlistQuery.data?.truncated && (
                      <div className="border-t border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-2 text-[10px] text-[var(--rc-text-secondary)]">
                        Showing first {playlistItems.length} videos ·{' '}
                        <a
                          href={`https://www.youtube.com/playlist?list=${activePlaylistId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[var(--rc-danger-text)] hover:underline"
                        >
                          View all on YouTube
                        </a>
                      </div>
                    )}
                  </>
                )
              ) : (
                <div className="min-h-0 flex-1 divide-y divide-[var(--rc-border)] overflow-y-auto overscroll-contain p-2">
                  {savedVideos.map((item, idx) => {
                    const isSelected = idx === activeSavedIndex;
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          'flex items-center gap-2 rounded-lg p-2 transition-colors',
                          isSelected
                            ? 'bg-[var(--rc-wash)] ring-1 ring-[var(--rc-primary)]/40'
                            : 'hover:bg-[var(--rc-bg-secondary)]',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectSaved(item, isPlayerLoaded)}
                          aria-current={isSelected ? 'true' : undefined}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <span
                            className={cn(
                              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold',
                              isSelected
                                ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                                : 'bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)]',
                            )}
                          >
                            {isSelected ? (
                              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                            ) : (
                              idx + 1
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={cn(
                                'block truncate text-xs font-semibold',
                                isSelected ? 'text-[var(--rc-primary)]' : 'text-[var(--rc-text)]',
                              )}
                            >
                              {item.title}
                            </span>
                            <span className="mt-0.5 block text-[10px] capitalize text-[var(--rc-text-secondary)]">
                              {isSelected ? `Now selected · ${item.parsed.kind}` : item.parsed.kind}
                            </span>
                          </span>
                        </button>
                        <a
                          href={item.parsed.canonicalWatchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Watch ${item.title} on YouTube`}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>
            ) : playlistContainer ? (
              <div className="flex h-full flex-col">
                {quickAddPlaylistBar}
                <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-[var(--rc-text-secondary)]">
                  Load a YouTube video or playlist to view its videos here.
                </div>
              </div>
            ) : null;

            const aiEl = (
              <YouTubeZunoChatPanel
                roadmapId={roadmapId}
                roadmapTitle={roadmapTitle}
                activeVideoTitle={activePreview.title}
                enabled={enableAiChat}
                compactHeader={studyStudio}
                className={cn(
                  'min-h-0',
                  aiContainer
                    ? 'h-full flex-1 rounded-none border-0'
                    : showPlaylistSidebar
                      ? 'h-[300px] lg:h-auto lg:flex-1'
                      : 'h-[380px] lg:h-auto lg:flex-1',
                )}
              />
            );

            if (playlistContainer || aiContainer) {
              return (
                <>
                  {playlistContainer && playlistEl ? createPortal(playlistEl, playlistContainer) : null}
                  {aiContainer ? createPortal(aiEl, aiContainer) : null}
                </>
              );
            }

            if (inResourcePanel) return playlistEl;

            return (
              <div className="relative flex flex-col gap-3 lg:col-span-4 lg:min-h-0">
                <div className="flex flex-col gap-3 lg:absolute lg:inset-0">
                  {playlistEl}
                  {aiEl}
                </div>
              </div>
            );
          })()}
          </div>
        )}
        {!activePreview && aiContainer
          ? createPortal(
              <YouTubeZunoChatPanel
                roadmapId={roadmapId}
                roadmapTitle={roadmapTitle}
                enabled={enableAiChat}
                compactHeader={studyStudio}
                className="h-full min-h-0 flex-1 rounded-none border-0"
              />,
              aiContainer,
            )
          : null}
        {!activePreview && playlistContainer
          ? createPortal(
              <div className="flex h-full min-h-0 flex-col bg-[var(--rc-surface)]">
                {quickAddPlaylistBar}
                {savedVideos.length > 0 ? (
                  <div className="min-h-0 flex-1 divide-y divide-[var(--rc-border)] overflow-y-auto overscroll-contain p-2">
                    {savedVideos.map((item, idx) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2 rounded-lg p-2 transition-colors hover:bg-[var(--rc-wash)]"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectSaved(item, false)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--rc-bg-secondary)] text-[11px] font-bold text-[var(--rc-text-secondary)]">
                            {idx + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold text-[var(--rc-text)]">
                              {item.title}
                            </span>
                            <span className="mt-0.5 block text-[10px] capitalize text-[var(--rc-text-secondary)]">
                              {item.parsed.kind}
                            </span>
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-[var(--rc-text-secondary)]">
                    Load a YouTube video or playlist to view its videos here.
                  </div>
                )}
              </div>,
              playlistContainer,
            )
          : null}
      </CardContent>
    </Card>
  );
}
