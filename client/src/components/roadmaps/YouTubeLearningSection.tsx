import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  BookmarkPlus,
  CheckCircle2,
  Clock,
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
  X,
  Youtube,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';
import { cn } from '../../lib/utils';
import {
  YOUTUBE_MESSAGE_ORIGINS,
  YOUTUBE_PLAYER_STATE,
  buildYouTubeEmbedUrl,
  buildYouTubeSearchUrl,
  buildYouTubeWatchUrl,
  formatPlaybackDuration,
  parseYouTubePlayerState,
  parseYouTubeUrl,
  type ParsedYouTubeResource,
} from '../../lib/youtube';
import type { RoadmapFull } from '../../pages/RoadmapDetailPage';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Input, Label, Select } from '../ui/input';
import { YouTubeZunoChatPanel } from './YouTubeZunoChatPanel';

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
  playlistContainer?: HTMLElement | null;
  aiContainer?: HTMLElement | null;
}

interface ActivePreview {
  title: string;
  parsed: ParsedYouTubeResource;
  isSaved: boolean;
}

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
  playlistContainer = null,
  aiContainer = null,
}: YouTubeLearningSectionProps) {
  const { toast } = useToast();
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const lastHandledNonceRef = useRef<number | null>(null);
  const defaultQuery = `${roadmapTitle} tutorial`;
  const [searchQuery, setSearchQuery] = useState(defaultQuery);
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [quickPlaylistUrl, setQuickPlaylistUrl] = useState('');
  const [quickPlaylistError, setQuickPlaylistError] = useState<string | null>(null);
  const [isAddingQuickPlaylist, setIsAddingQuickPlaylist] = useState(false);
  const [activePreview, setActivePreview] = useState<ActivePreview | null>(null);
  const [isPlayerLoaded, setIsPlayerLoaded] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'playlist' | 'saved'>('saved');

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

  // Study time tracking for official YouTube playback events
  const [trackingEnabled, setTrackingEnabled] = useState(true);
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [unsyncedSeconds, setUnsyncedSeconds] = useState(0);
  const [savedMinutes, setSavedMinutes] = useState(0);
  const [isSavingTime, setIsSavingTime] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const handshakeTimerRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);
  const sessionStartedAtRef = useRef<string | null>(null);
  const unsyncedSecondsRef = useRef(0);
  const isFlushingRef = useRef(false);
  const activePreviewRef = useRef<ActivePreview | null>(null);
  const selectedTopicIdRef = useRef('');
  const trackingActive = trackStudyTime && trackingEnabled;
  const trackingActiveRef = useRef(trackingActive);

  useEffect(() => {
    activePreviewRef.current = activePreview;
  }, [activePreview]);

  useEffect(() => {
    selectedTopicIdRef.current = selectedTopicId;
  }, [selectedTopicId]);

  useEffect(() => {
    trackingActiveRef.current = trackingActive;
  }, [trackingActive]);

  const flushStudyTime = useCallback(
    async (minSeconds = 60, keepalive = false) => {
      if (!trackingActiveRef.current || isFlushingRef.current) return;
      const pending = unsyncedSecondsRef.current;
      if (pending < minSeconds) return;

      const minutesToLog = Math.max(1, Math.floor(pending >= 60 ? pending / 60 : 1));
      const secondsConsumed = pending >= 60 ? minutesToLog * 60 : pending;
      const preview = activePreviewRef.current;
      const startedAt =
        sessionStartedAtRef.current || new Date(Date.now() - secondsConsumed * 1000).toISOString();
      const endedAt = new Date().toISOString();

      isFlushingRef.current = true;
      setIsSavingTime(true);
      unsyncedSecondsRef.current = Math.max(0, pending - secondsConsumed);
      setUnsyncedSeconds(unsyncedSecondsRef.current);
      sessionStartedAtRef.current = unsyncedSecondsRef.current > 0 ? endedAt : null;

      try {
        const payload = {
          roadmapId: isOwner ? roadmapId : null,
          topicId: isOwner && selectedTopicIdRef.current ? selectedTopicIdRef.current : null,
          startedAt,
          endedAt,
          durationMinutes: minutesToLog,
          notes: preview
            ? `YouTube study: ${preview.title} (${preview.parsed.canonicalWatchUrl})`
            : `YouTube study: ${roadmapTitle}`,
          completed: true,
        };
        await apiRequest('/study-sessions', {
          method: 'POST',
          body: JSON.stringify(payload),
          ...(keepalive ? { keepalive: true } : {}),
        });
        setSavedMinutes((prev) => prev + minutesToLog);
        queryClient.invalidateQueries({ queryKey: ['study-sessions'], refetchType: 'none' });
        queryClient.invalidateQueries({ queryKey: ['analytics'], refetchType: 'none' });
        if (isOwner) {
          queryClient.invalidateQueries({ queryKey: ['roadmaps'], refetchType: 'none' });
        }
      } catch {
        // Restore unsynced seconds so playback time can retry on the next sync
        unsyncedSecondsRef.current += secondsConsumed;
        setUnsyncedSeconds(unsyncedSecondsRef.current);
      } finally {
        isFlushingRef.current = false;
        setIsSavingTime(false);
      }
    },
    [isOwner, roadmapId, roadmapTitle],
  );

  // Stop handshake timer helper
  const clearHandshakeTimer = useCallback(() => {
    if (handshakeTimerRef.current !== null) {
      window.clearInterval(handshakeTimerRef.current);
      handshakeTimerRef.current = null;
    }
  }, []);

  // Listen to official YouTube IFrame postMessage state changes
  useEffect(() => {
    if (!isPlayerLoaded) {
      setIsPlaying(false);
      lastTickRef.current = null;
      clearHandshakeTimer();
      return;
    }

    const handleMessage = (event: MessageEvent) => {
      if (!YOUTUBE_MESSAGE_ORIGINS.has(event.origin)) return;
      if (iframeRef.current?.contentWindow && event.source !== iframeRef.current.contentWindow) {
        return;
      }

      const state = parseYouTubePlayerState(event.data);
      if (state === null) return;

      clearHandshakeTimer();
      if (state === YOUTUBE_PLAYER_STATE.PLAYING) {
        setIsPlaying(true);
        if (!lastTickRef.current) lastTickRef.current = Date.now();
        if (!sessionStartedAtRef.current) sessionStartedAtRef.current = new Date().toISOString();
      } else {
        setIsPlaying(false);
        lastTickRef.current = null;
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      clearHandshakeTimer();
    };
  }, [isPlayerLoaded, clearHandshakeTimer]);

  // Accumulate active watch time while video is playing
  useEffect(() => {
    if (!isPlayerLoaded || !isPlaying || !trackingActive) {
      lastTickRef.current = null;
      return;
    }

    if (!lastTickRef.current) lastTickRef.current = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const prev = lastTickRef.current ?? now;
      lastTickRef.current = now;
      const deltaSec = Math.min(5, Math.max(0, (now - prev) / 1000));
      if (deltaSec <= 0) return;

      unsyncedSecondsRef.current += deltaSec;
      setUnsyncedSeconds(unsyncedSecondsRef.current);
      setSessionSeconds((s) => s + deltaSec);

      if (unsyncedSecondsRef.current >= 60) {
        void flushStudyTime(60, false);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isPlayerLoaded, isPlaying, trackingActive, flushStudyTime]);

  // Flush remaining watch time when hiding tab, closing window, or unmounting
  useEffect(() => {
    const flushOnExit = () => {
      if (unsyncedSecondsRef.current >= 30) {
        void flushStudyTime(30, true);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushOnExit();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushOnExit);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushOnExit);
      flushOnExit();
    };
  }, [flushStudyTime]);

  const sendYouTubeListeningHandshake = useCallback(() => {
    const target = iframeRef.current?.contentWindow;
    if (!target) return;
    target.postMessage(
      JSON.stringify({ event: 'listening', id: 'roadcode-yt-player', channel: 'widget' }),
      'https://www.youtube-nocookie.com',
    );
    target.postMessage(
      JSON.stringify({
        event: 'command',
        func: 'addEventListener',
        args: ['onStateChange'],
        id: 'roadcode-yt-player',
        channel: 'widget',
      }),
      'https://www.youtube-nocookie.com',
    );
  }, []);

  const handleIframeLoad = useCallback(() => {
    sendYouTubeListeningHandshake();
    clearHandshakeTimer();
    let attempts = 0;
    handshakeTimerRef.current = window.setInterval(() => {
      attempts += 1;
      sendYouTubeListeningHandshake();
      if (attempts >= 6) {
        clearHandshakeTimer();
      }
    }, 500);
  }, [sendYouTubeListeningHandshake, clearHandshakeTimer]);

  const trackedEmbedUrl = useMemo(() => {
    if (!activePreview) return null;
    const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
    return (
      buildYouTubeEmbedUrl(activePreview.parsed.videoId, activePreview.parsed.playlistId, {
        enableJsApi: true,
        origin,
      }) ?? activePreview.parsed.embedUrl
    );
  }, [activePreview]);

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
      void flushStudyTime(30, false);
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
    } finally {
      setIsAddingQuickPlaylist(false);
    }
  };

  const quickAddPlaylistBar = isOwner ? (
    <form
      onSubmit={(e) => void handleQuickAddPlaylist(e)}
      noValidate
      className="shrink-0 border-b border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/80"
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
            'h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-navy-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100',
            quickPlaylistError && 'border-red-500 focus:border-red-500',
          )}
        />
        <button
          type="submit"
          disabled={isAddingQuickPlaylist || saveResourceMutation.isPending}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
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
        <p role="alert" className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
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
      void flushStudyTime(30, false);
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
      void flushStudyTime(30, false);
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
    setIsPlaying(false);
    setIsPlayerLoaded(false);
    if (unsyncedSecondsRef.current >= 30) {
      void flushStudyTime(30, false);
    }
  };

  const handleClearPreview = () => {
    handleUnloadPlayer();
    setActivePreview(null);
  };

  useEffect(() => {
    if (!externalSelection) return;
    if (lastHandledNonceRef.current === externalSelection.nonce) return;
    lastHandledNonceRef.current = externalSelection.nonce;

    const parsed = parseYouTubeUrl(externalSelection.url);
    if (!parsed) return;

    if (unsyncedSecondsRef.current >= 30) {
      void flushStudyTime(30, false);
    }

    const alreadySaved = savedVideos.some(
      (item) => item.parsed.canonicalWatchUrl === parsed.canonicalWatchUrl,
    );
    setUrlError(null);
    setUrlInput(parsed.canonicalWatchUrl);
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

    requestAnimationFrame(() => {
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [externalSelection, flushStudyTime, roadmapTitle, savedVideos]);

  return (
    <Card
      ref={sectionRef}
      id="roadmap-videos-section"
      className={cn(
        'scroll-mt-24 overflow-hidden',
        compact
          ? 'border-0 shadow-none bg-transparent dark:bg-transparent'
          : 'border-slate-200/90 dark:border-slate-800/80',
      )}
    >
      {!compact && (
        <div className="h-1 w-full bg-gradient-to-r from-red-500 via-rose-500 to-blue-600" />
      )}
      <CardContent className={cn(compact ? 'p-0' : 'p-5 sm:p-7 space-y-6')}>
        {/* Section Header */}
        {!compact && (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-red-200 bg-red-50 text-red-600 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-400">
                <Youtube className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-xl font-bold text-navy-900 dark:text-slate-100">
                    Learn with YouTube
                  </h3>
                  <Badge variant="slate" className="gap-1">
                    <ShieldCheck className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    Privacy-Enhanced
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Search official YouTube tutorials or paste any video/playlist link to watch on
                  demand without leaving your roadmap.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Search + Paste URL Grid */}
        {!compact && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Search YouTube Panel */}
          <form
            onSubmit={handleSearchSubmit}
            className={cn(
              'flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-[#0B1221]/80',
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
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Opens an official YouTube search results page in a new tab.
                  </p>
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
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
                  className="bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500 sm:shrink-0"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Search YouTube
                </Button>
              </div>
            </div>

            {!compact && suggestions.length > 0 && (
              <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                  Topics:
                </span>
                {suggestions.map((topic) => {
                  const value = `${roadmapTitle} ${topic} tutorial`;
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setSearchQuery(value)}
                      className="max-w-[180px] truncate rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-red-300 hover:text-red-700 dark:border-slate-700/80 dark:bg-[#11192C] dark:text-slate-300 dark:hover:border-red-500/50 dark:hover:text-red-300"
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
              'flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-[#0B1221]/80',
              compact ? 'p-3' : 'p-4',
            )}
          >
            <div className={cn(compact ? 'space-y-2' : 'space-y-3')}>
              {!compact && (
                <div>
                  <Label htmlFor="yt-url-input" className="mb-1 flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    Paste Video or Playlist URL
                  </Label>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Validates the ID locally and plays via youtube-nocookie.com only when requested.
                  </p>
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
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
                    urlError && 'border-red-500 focus:border-red-500 focus:ring-red-500/15',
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
                  className="text-xs font-medium text-red-600 dark:text-red-400"
                >
                  {urlError}
                </p>
              )}
            </div>

            {!compact && (
              <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                Supports standard watch links, <span className="font-mono">youtu.be</span>, Shorts,
                Live streams, embed links, and playlists.
              </p>
            )}
          </form>
        </div>
        )}

        {/* Saved YouTube Resources from Roadmap (shown as grid until player opens) */}
        {savedVideos.length > 0 && !activePreview && (
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Attached Roadmap Videos ({savedVideos.length})
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {savedVideos.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#11192C]/80 dark:hover:border-slate-700"
                >
                  <button
                    type="button"
                    onClick={() => handleSelectSaved(item)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
                      {item.parsed.kind === 'playlist' ? (
                        <ListVideo className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Play className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-navy-900 dark:text-slate-100">
                        {item.title}
                      </span>
                      <span className="block text-[11px] capitalize text-slate-500 dark:text-slate-400">
                        {item.parsed.kind}
                      </span>
                    </span>
                  </button>
                  <a
                    href={item.parsed.canonicalWatchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Watch ${item.title} on YouTube`}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-navy-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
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
          <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
          <div
            className={cn(
              'flex flex-col overflow-hidden bg-white dark:bg-slate-950/95',
              compact ? 'rounded-none border-0' : 'rounded-2xl border border-slate-200 shadow-soft dark:border-slate-700/80',
              playlistContainer || aiContainer ? 'lg:col-span-12' : 'lg:col-span-8',
            )}
          >
            {/* Player Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-navy-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
              <div className="flex min-w-0 items-center gap-2">
                <Badge
                  variant={activePreview.parsed.kind === 'playlist' ? 'blue' : 'red'}
                  className="shrink-0 capitalize"
                >
                  {activePreview.parsed.kind}
                </Badge>
                <p className="truncate text-sm font-semibold">{activePreview.title}</p>
              </div>
              <div className="flex items-center gap-2">
                {isOwner && !activePreview.isSaved && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={saveResourceMutation.isPending}
                    onClick={() => saveResourceMutation.mutate(activePreview)}
                    className="border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 hover:text-white dark:border-slate-700 dark:bg-slate-800"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Save to Roadmap
                  </Button>
                )}
                <button
                  type="button"
                  onClick={handleClearPreview}
                  aria-label="Close YouTube preview"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200 hover:text-navy-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Facade Placeholder vs Mounted Official IFrame */}
            <div className="relative aspect-video w-full bg-[#060A14]">
              {isPlayerLoaded ? (
                <iframe
                  ref={iframeRef}
                  src={trackedEmbedUrl ?? activePreview.parsed.embedUrl}
                  title={activePreview.title}
                  onLoad={handleIframeLoad}
                  className="h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  loading="lazy"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-gradient-to-br from-slate-900 via-[#0F172A] to-slate-950 px-6 text-center text-white">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/15 text-red-400 shadow-lg">
                    {activePreview.parsed.kind === 'playlist' ? (
                      <ListVideo className="h-8 w-8" aria-hidden="true" />
                    ) : (
                      <Play className="h-8 w-8 fill-current" aria-hidden="true" />
                    )}
                  </div>
                  <div className="max-w-md space-y-1.5">
                    <p className="text-base font-bold text-white">
                      Ready to load {activePreview.parsed.kind} player
                    </p>
                    <p className="text-xs leading-relaxed text-slate-300">
                      Nothing is fetched from YouTube until you click below. Embeds use{' '}
                      <span className="font-mono text-slate-100">youtube-nocookie.com</span>.
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {activePreview.parsed.videoId
                        ? `Video ID: ${activePreview.parsed.videoId}`
                        : `Playlist ID: ${activePreview.parsed.playlistId}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <Button
                      type="button"
                      onClick={() => setIsPlayerLoaded(true)}
                      className="bg-red-600 text-white hover:bg-red-500"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Load Player
                    </Button>
                    <a
                      href={activePreview.parsed.canonicalWatchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Watch on YouTube
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Study Time Tracker & Fallback Footer Bar */}
            {trackStudyTime && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-200">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTrackingEnabled((v) => !v)}
                    aria-pressed={trackingEnabled}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                      trackingEnabled
                        ? isPlaying
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/50 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-200'
                        : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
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

                  {savedMinutes > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      {savedMinutes}m logged
                    </span>
                  )}

                  {trackingEnabled && unsyncedSeconds >= 30 && (
                    <button
                      type="button"
                      disabled={isSavingTime}
                      onClick={() => void flushStudyTime(30, false)}
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
                    >
                      {isSavingTime ? 'Saving…' : 'Save now'}
                    </button>
                  )}
                </div>

                {isOwner && topics.length > 0 && trackingEnabled && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="yt-topic-select" className="text-[11px] text-slate-400">
                      Topic:
                    </label>
                    <Select
                      id="yt-topic-select"
                      value={selectedTopicId}
                      onChange={(e) => setSelectedTopicId(e.target.value)}
                      className="h-8 w-auto max-w-[200px] border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-100"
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

            {!compact && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/95 px-4 py-2.5 text-xs text-slate-300">
              <p>
                If playback is unavailable due to embedding or age restrictions, open it directly
                on YouTube.
              </p>
              <div className="flex items-center gap-2">
                {isPlayerLoaded && (
                  <button
                    type="button"
                    onClick={handleUnloadPlayer}
                    className="rounded-lg border border-slate-700 px-2.5 py-1 font-medium text-slate-200 transition-colors hover:bg-slate-800"
                  >
                    Unload Player
                  </button>
                )}
                <a
                  href={activePreview.parsed.canonicalWatchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1 font-semibold text-white transition-colors hover:bg-slate-700"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  Watch on YouTube
                </a>
              </div>
            </div>
            )}
          </div>

          {(() => {
            const playlistEl = showPlaylistSidebar ? (
            <aside
              aria-label="Roadmap video playlist"
              className={cn(
                'flex min-h-0 flex-col overflow-hidden bg-white text-navy-900 dark:bg-slate-950/95 dark:text-slate-100',
                playlistContainer
                  ? 'h-full flex-1'
                  : 'h-[280px] rounded-2xl border border-slate-200 shadow-soft dark:border-slate-800 lg:h-auto lg:flex-1',
              )}
            >
              <div className="shrink-0 space-y-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <ListVideo className="h-4 w-4 shrink-0 text-red-500 dark:text-red-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold uppercase tracking-wider text-navy-900 dark:text-slate-100">
                        {activeTab === 'playlist'
                          ? playlistQuery.data?.title || 'Playlist'
                          : 'Saved Videos'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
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
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 transition-colors hover:bg-slate-700 hover:text-white"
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
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 transition-colors hover:bg-slate-700 hover:text-white"
                      >
                        <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                {showPlaylistTab && savedVideos.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSidebarTab('playlist')}
                      className={cn(
                        'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors',
                        activeTab === 'playlist'
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white',
                      )}
                    >
                      Playlist{playlistItems.length > 0 ? ` (${playlistItems.length})` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSidebarTab('saved')}
                      className={cn(
                        'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors',
                        activeTab === 'saved'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white',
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
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-xs text-slate-400">
                    <Loader2 className="h-5 w-5 animate-spin text-red-400" aria-hidden="true" />
                    <span>Loading videos in this playlist...</span>
                  </div>
                ) : playlistQuery.isError || playlistItems.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 p-5 text-center text-xs text-slate-400">
                    <AlertCircle className="h-5 w-5 text-amber-400" aria-hidden="true" />
                    <p>
                      Could not fetch the full video list right now. You can still play the
                      playlist inside the player or open it on YouTube.
                    </p>
                    <a
                      href={`https://www.youtube.com/playlist?list=${activePlaylistId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-100 hover:bg-slate-700"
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
                              'flex items-center gap-2 rounded-xl p-1.5 transition-colors',
                              isSelected
                                ? 'bg-red-50 ring-1 ring-red-300 dark:bg-red-500/15 dark:ring-red-500/40'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800/80',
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
                                  isSelected ? 'bg-red-600 text-white' : 'text-slate-500 dark:text-slate-400',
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
                                className="h-11 w-20 shrink-0 rounded-md bg-slate-100 object-cover dark:bg-slate-800"
                              />
                              <span className="min-w-0 flex-1">
                                <span
                                  className={cn(
                                    'line-clamp-2 text-[11px] font-semibold leading-snug',
                                    isSelected ? 'text-red-700 dark:text-white' : 'text-slate-800 dark:text-slate-200',
                                  )}
                                >
                                  {item.title}
                                </span>
                                {(item.durationText || item.author) && (
                                  <span className="mt-0.5 block truncate text-[10px] text-slate-500 dark:text-slate-400">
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
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-700 hover:text-white"
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          </div>
                        );
                      })}
                    </div>
                    {playlistQuery.data?.truncated && (
                      <div className="border-t border-slate-200 bg-slate-50 px-3 py-2 text-[10px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-400">
                        Showing first {playlistItems.length} videos ·{' '}
                        <a
                          href={`https://www.youtube.com/playlist?list=${activePlaylistId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-red-600 hover:underline dark:text-red-400"
                        >
                          View all on YouTube
                        </a>
                      </div>
                    )}
                  </>
                )
              ) : (
                <div className="min-h-0 flex-1 divide-y divide-slate-800/80 overflow-y-auto overscroll-contain p-2">
                  {savedVideos.map((item, idx) => {
                    const isSelected = idx === activeSavedIndex;
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          'flex items-center gap-2 rounded-xl p-2 transition-colors',
                          isSelected
                            ? 'bg-red-500/15 ring-1 ring-red-500/40'
                            : 'hover:bg-slate-800/80',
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
                                ? 'bg-red-600 text-white'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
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
                                isSelected ? 'text-red-700 dark:text-white' : 'text-slate-800 dark:text-slate-200',
                              )}
                            >
                              {item.title}
                            </span>
                            <span className="mt-0.5 block text-[10px] capitalize text-slate-500 dark:text-slate-400">
                              {isSelected ? `Now selected · ${item.parsed.kind}` : item.parsed.kind}
                            </span>
                          </span>
                        </button>
                        <a
                          href={item.parsed.canonicalWatchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Watch ${item.title} on YouTube`}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-700 hover:text-white"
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
                <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400">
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
                className="h-full min-h-0 flex-1 rounded-none border-0"
              />,
              aiContainer,
            )
          : null}
        {!activePreview && playlistContainer
          ? createPortal(
              <div className="flex h-full flex-col">
                {quickAddPlaylistBar}
                <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Load a YouTube video or playlist to view its videos here.
                </div>
              </div>,
              playlistContainer,
            )
          : null}
      </CardContent>
    </Card>
  );
}
